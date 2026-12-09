import { Inject } from '@nestjs/common';
import { SignInService } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { SignOutCommand } from './sign-out.command.js';

@CommandHandler(SignOutCommand)
export class SignOutHandler implements ICommandHandler<SignOutCommand> {
  constructor(
    @Inject(SignInService)
    private readonly signInService: Pick<SignInService, 'signOut'>,
  ) {}

  async execute(): Promise<void> {
    await this.signInService.signOut();
  }
}
