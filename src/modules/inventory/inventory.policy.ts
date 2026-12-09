import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../../shared/common/role-access.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class InventoryPolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'production', 'delivery']);
  }

  /** Manual entries, exits and adjustments of finished goods. */
  record(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production']);
  }
}
