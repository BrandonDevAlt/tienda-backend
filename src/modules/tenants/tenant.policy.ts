import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class TenantPolicy {
  view(user: AuthenticatedUser | null): boolean {
    if (!user || !user.emailVerified) {
      return user?.isSuperadmin ?? false;
    }

    return (
      user.isSuperadmin ||
      (user.activeTenantId !== undefined &&
        user.memberships.some(
          (membership) => membership.tenantId === user.activeTenantId,
        ))
    );
  }

  manage(user: AuthenticatedUser | null): boolean {
    if (!user || (!user.emailVerified && !user.isSuperadmin)) {
      return false;
    }

    return (
      user.isSuperadmin ||
      user.roles.includes('owner') ||
      user.roles.includes('admin')
    );
  }
}
