import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../../shared/common/role-access.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

/** Money records are for administration only. */
@Policy()
export class FinancePolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin']);
  }

  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin']);
  }
}
