import { Inject } from '@nestjs/common';
import { PasswordResetService } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { RequestPasswordResetCommand } from './request-password-reset.command.js';

@CommandHandler(RequestPasswordResetCommand)
export class RequestPasswordResetHandler
  implements ICommandHandler<RequestPasswordResetCommand>
{
  constructor(
    @Inject(PasswordResetService)
    private readonly passwordReset: Pick<PasswordResetService, 'request'>,
  ) {}

  execute(command: RequestPasswordResetCommand): Promise<void> {
    // Fire-and-forget on purpose: the answer is identical whether or not the
    // email exists, so the endpoint cannot be used to enumerate accounts.
    this.passwordReset.request(command.email);
    return Promise.resolve();
  }
}
