import {
  ForbiddenException,
  Inject,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { UserSignedInEvent } from '../../../shared/contracts/events/auth.events.js';
import {
  USER_PORT,
  type UserPort,
} from '../../../shared/contracts/ports/user.port.js';
import {
  IssueTokensCommand,
  RefreshTokensCommand,
  RevokeTokenCommand,
} from './token.commands.js';

@CommandHandler(IssueTokensCommand)
export class IssueTokensHandler implements ICommandHandler<IssueTokensCommand> {
  constructor(
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(PasswordHasher)
    private readonly passwordHasher: Pick<PasswordHasher, 'verify'>,
    @Inject(TokenService)
    private readonly tokens: Pick<TokenService, 'issue'>,
    @Inject(EventBus)
    private readonly events: Pick<EventBus, 'publish'>,
  ) {}

  async execute(command: IssueTokensCommand) {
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

    const issued = await this.tokens.issue(credentials.id, {
      method: 'password',
      claims: user.activeTenantId ? { tenantId: user.activeTenantId } : {},
    });

    this.events.publish(
      new UserSignedInEvent(user.activeTenantId ?? null, user.id, 'token'),
    );

    return { ...issued, user };
  }
}

@CommandHandler(RefreshTokensCommand)
export class RefreshTokensHandler implements ICommandHandler<RefreshTokensCommand> {
  constructor(
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(TokenService)
    private readonly tokens: Pick<TokenService, 'refresh'>,
  ) {}

  execute(command: RefreshTokensCommand) {
    return this.tokens.refresh(command.refreshToken, {
      claims: async (current, userId) => {
        if (!command.tenantId) {
          return current;
        }

        // The tenant is taken from the token pair, never trusted: a switch is
        // only allowed to a tenant where the user has an active membership.
        const user = await this.users.findAuthenticationUser(
          userId,
          undefined,
          command.tenantId,
        );
        if (
          !user?.memberships.some(
            (membership) => membership.tenantId === command.tenantId,
          )
        ) {
          throw new NotFoundException('Negocio no encontrado');
        }

        return { ...current, tenantId: command.tenantId };
      },
    });
  }
}

@CommandHandler(RevokeTokenCommand)
export class RevokeTokenHandler implements ICommandHandler<RevokeTokenCommand> {
  constructor(
    @Inject(TokenService)
    private readonly tokens: Pick<TokenService, 'revoke'>,
  ) {}

  async execute(command: RevokeTokenCommand): Promise<void> {
    await this.tokens.revoke(command.refreshToken);
  }
}
