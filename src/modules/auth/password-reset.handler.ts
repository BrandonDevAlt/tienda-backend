import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordResetHandler,
  type PasswordResetAccount,
  type PasswordResetLink,
} from '@nestjs/authentication';
import {
  MAIL_PORT,
  type MailPort,
} from '../../shared/contracts/ports/mail.port.js';
import {
  USER_PORT,
  type UserPort,
} from '../../shared/contracts/ports/user.port.js';

@Injectable()
export class AppPasswordResetHandler extends PasswordResetHandler {
  constructor(
    registry: AuthenticationRegistry,
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(MAIL_PORT) private readonly mail: MailPort,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string): Promise<PasswordResetAccount | null> {
    const credentials = await this.users.findCredentialsByEmail(email);
    return credentials
      ? {
          id: credentials.id,
          email: credentials.email,
          passwordHash: credentials.passwordHash,
        }
      : null;
  }

  async send(link: PasswordResetLink): Promise<void> {
    await this.mail.send({
      to: link.email,
      subject: 'Restablece tu contraseña',
      template: 'password-reset',
      context: { url: link.url },
    });
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.users.updatePasswordHash(userId, passwordHash);
  }
}
