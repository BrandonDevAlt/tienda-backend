import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import {
  USER_PORT,
  type AuthenticatedUser,
  type UserPort,
} from '../../shared/contracts/ports/user.port.js';

@Injectable()
export class SessionAuthProvider extends SessionCookieProvider<AuthenticatedUser> {
  constructor(
    @Inject(USER_PORT)
    private readonly users: UserPort,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected async validate(
    session: SessionRecord,
  ): Promise<AuthenticatedUser | null> {
    return (
      (await this.users.findAuthenticationUser(session.userId, session.id)) ??
      null
    );
  }
}
