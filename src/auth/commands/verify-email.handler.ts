import { BadRequestException, Inject } from '@nestjs/common';
import { EmailVerificationService } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { VerifyEmailCommand } from './verify-email.command.js';

@CommandHandler(VerifyEmailCommand)
export class VerifyEmailHandler implements ICommandHandler<VerifyEmailCommand> {
  constructor(
    @Inject(EmailVerificationService)
    private readonly emailVerification: Pick<
      EmailVerificationService,
      'verify'
    >,
  ) {}

  async execute(command: VerifyEmailCommand) {
    const result = await this.emailVerification.verify(command.token);
    if (!result) {
      throw new BadRequestException(
        'El enlace de verificación no es válido o ha expirado',
      );
    }

    return { email: result.email, emailVerified: true };
  }
}
