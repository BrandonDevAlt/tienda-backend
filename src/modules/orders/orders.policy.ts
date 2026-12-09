import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../../shared/common/role-access.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class OrdersPolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'delivery']);
  }

  /** Create, edit, confirm, cancel, charge and exchange. */
  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales']);
  }

  deliver(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'delivery']);
  }

  /** Hand over an order that still has a balance (rule 14). */
  authorize(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin']);
  }
}
