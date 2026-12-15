import { Inject, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  USER_PORT,
  type UserPort,
} from '../../../shared/contracts/ports/user.port.js';
import { ChangePasswordCommand } from './change-password.command.js';

/** A signed-in person replaces their password (e.g. the temporary one an admin handed over). */
@CommandHandler(ChangePasswordCommand)
export class ChangePasswordHandler implements ICommandHandler<ChangePasswordCommand> {
  constructor(
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(PasswordHasher)
    private readonly hasher: Pick<PasswordHasher, 'hash' | 'verify'>,
  ) {}

  async execute(command: ChangePasswordCommand): Promise<void> {
    const credentials = await this.users.findCredentialsByEmail(command.email);
    const valid =
      credentials?.id === command.userId &&
      (await this.hasher.verify(
        command.currentPassword,
        credentials.passwordHash,
      ));
    if (!valid) {
      throw new UnauthorizedException('La contraseña actual no es correcta');
    }

    await this.users.updatePasswordHash(
      command.userId,
      await this.hasher.hash(command.newPassword),
    );
  }
}
