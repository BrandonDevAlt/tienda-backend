import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import {
  USER_PORT,
  type AuthenticatedUser,
  type UserPort,
} from '../../shared/contracts/ports/user.port.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthenticatedUser> {
  constructor(
    @Inject(USER_PORT) private readonly users: UserPort,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this, { order: 1 });
  }

  /** Roles and memberships are loaded on every request, never read from the token. */
  protected async validate(
    claims: JwtClaims,
  ): Promise<AuthenticatedUser | null> {
    if (!claims.sub) {
      return null;
    }

    const tenantId =
      typeof claims.tenantId === 'string' ? claims.tenantId : undefined;

    return (
      (await this.users.findAuthenticationUser(
        claims.sub,
        undefined,
        tenantId,
      )) ?? null
    );
  }
}
