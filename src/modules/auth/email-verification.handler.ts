import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  type EmailVerificationLink,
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
export class AppEmailVerificationHandler extends EmailVerificationHandler {
  constructor(
    registry: AuthenticationRegistry,
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(MAIL_PORT) private readonly mail: MailPort,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink): Promise<void> {
    await this.mail.send({
      to: link.email,
      subject: 'Verifica tu correo electrónico',
      template: 'email-verification',
      context: { url: link.url },
    });
  }

  markVerified(userId: string, email: string): Promise<boolean> {
    return this.users.markEmailVerified(userId, email);
  }

  isVerified(user: unknown): boolean {
    return (
      typeof user === 'object' &&
      user !== null &&
      'emailVerified' in user &&
      user.emailVerified === true
    );
  }
}
