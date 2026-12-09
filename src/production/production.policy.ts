import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../common/role-access.js';
import type { AuthenticatedUser } from '../contracts/ports/user.port.js';

@Policy()
export class ProductionPolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production', 'sales']);
  }

  /** Plan, start, complete and cancel orders; edit recipes. */
  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production']);
  }
}
