import { ConflictException, Inject } from '@nestjs/common';
import { EmailVerificationService } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { SendVerificationCommand } from './send-verification.command.js';

@CommandHandler(SendVerificationCommand)
export class SendVerificationHandler
  implements ICommandHandler<SendVerificationCommand>
{
  constructor(
    @Inject(EmailVerificationService)
    private readonly emailVerification: Pick<EmailVerificationService, 'send'>,
  ) {}

  async execute(command: SendVerificationCommand): Promise<void> {
    if (command.emailVerified) {
      throw new ConflictException('El correo electrónico ya está verificado');
    }

    await this.emailVerification.send({
      id: command.userId,
      email: command.email,
    });
  }
}
