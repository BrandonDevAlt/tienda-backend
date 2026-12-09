export class IssueTokensCommand {
  constructor(
    public readonly email: string,
    public readonly password: string,
  ) {}
}

export class RefreshTokensCommand {
  constructor(
    public readonly refreshToken: string,
    public readonly tenantId?: string,
  ) {}
}

export class RevokeTokenCommand {
  constructor(public readonly refreshToken: string) {}
}
