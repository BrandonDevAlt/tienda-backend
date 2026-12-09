import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../../shared/common/role-access.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class ReportsPolicy {
  /** Sales figures. */
  sales(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales']);
  }

  /** Income, expenses and profit are for administration. */
  finance(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin']);
  }

  /** Stock, pending orders/deliveries and production by status. */
  operations(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'production']);
  }
}
