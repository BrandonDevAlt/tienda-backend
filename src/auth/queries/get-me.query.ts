export class GetMeQuery {
  constructor(
    readonly userId: string,
    readonly sessionId: string,
  ) {}
}
