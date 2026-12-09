import { BadRequestException, Inject } from '@nestjs/common';
import { PasswordResetService } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ResetPasswordCommand } from './reset-password.command.js';

@CommandHandler(ResetPasswordCommand)
export class ResetPasswordHandler
  implements ICommandHandler<ResetPasswordCommand>
{
  constructor(
    @Inject(PasswordResetService)
    private readonly passwordReset: Pick<PasswordResetService, 'reset'>,
  ) {}

  async execute(command: ResetPasswordCommand): Promise<void> {
    const result = await this.passwordReset.reset(
      command.token,
      command.password,
    );

    if (!result) {
      throw new BadRequestException(
        'El enlace de recuperación no es válido o ya venció',
      );
    }
  }
}
