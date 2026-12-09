export class SendVerificationCommand {
  constructor(
    readonly userId: string,
    readonly email: string,
    readonly emailVerified: boolean,
  ) {}
}
