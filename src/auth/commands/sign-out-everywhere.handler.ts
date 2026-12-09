import { Inject } from '@nestjs/common';
import { SignInService } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { SignOutEverywhereCommand } from './sign-out-everywhere.command.js';

@CommandHandler(SignOutEverywhereCommand)
export class SignOutEverywhereHandler
  implements ICommandHandler<SignOutEverywhereCommand>
{
  constructor(
    @Inject(SignInService)
    private readonly signInService: Pick<
      SignInService,
      'signOutEverywhere'
    >,
  ) {}

  async execute(command: SignOutEverywhereCommand): Promise<void> {
    await this.signInService.signOutEverywhere(command.userId);
  }
}
