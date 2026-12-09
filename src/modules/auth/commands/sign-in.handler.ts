import {
  ForbiddenException,
  Inject,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, SignInService } from '@nestjs/authentication';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { UserSignedInEvent } from '../../../shared/contracts/events/auth.events.js';
import {
  USER_PORT,
  type UserPort,
} from '../../../shared/contracts/ports/user.port.js';
import { SignInCommand } from './sign-in.command.js';

@CommandHandler(SignInCommand)
export class SignInHandler implements ICommandHandler<SignInCommand> {
  constructor(
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(PasswordHasher)
    private readonly passwordHasher: Pick<
      PasswordHasher,
      'verify' | 'needsRehash' | 'hash'
    >,
    @Inject(SignInService)
    private readonly signInService: Pick<SignInService, 'signIn'>,
    @Inject(EventBus)
    private readonly events: Pick<EventBus, 'publish'>,
  ) {}

  async execute(command: SignInCommand) {
    const credentials = await this.users.findCredentialsByEmail(command.email);
    const validPassword = await this.passwordHasher.verify(
      command.password,
      credentials?.passwordHash,
    );

    if (!credentials || !validPassword) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }

    if (!credentials.emailVerified) {
      throw new ForbiddenException(
        'Debes verificar tu correo electrónico antes de iniciar sesión',
      );
    }

    const user = await this.users.findAuthenticationUser(credentials.id);
    if (!user) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }

    if (this.passwordHasher.needsRehash(credentials.passwordHash)) {
      const passwordHash = await this.passwordHasher.hash(command.password);
      await this.users.updatePasswordHash(credentials.id, passwordHash);
    }

    await this.signInService.signIn(credentials.id, { method: 'password' });

    this.events.publish(
      new UserSignedInEvent(user.activeTenantId ?? null, user.id, 'session'),
    );

    return { user };
  }
}
