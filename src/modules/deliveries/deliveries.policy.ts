import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../../shared/common/role-access.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

/** A courier (delivery role only) sees and operates just the deliveries assigned to them. */
export function courierScope(user: AuthenticatedUser): string | undefined {
  const isOffice = user.roles.some(
    (role) => role === 'owner' || role === 'admin' || role === 'sales',
  );

  return isOffice ? undefined : user.id;
}

@Policy()
export class DeliveriesPolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'delivery']);
  }

  /** Create, assign, edit and cancel. */
  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales']);
  }

  /** Dispatch, confirm reception and report failure. */
  operate(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'delivery']);
  }

  /** Dispatch an order that still has a balance (rule 14). */
  authorize(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin']);
  }
}
