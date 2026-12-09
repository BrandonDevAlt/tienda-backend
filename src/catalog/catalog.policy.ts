import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../common/role-access.js';
import type { AuthenticatedUser } from '../contracts/ports/user.port.js';

@Policy()
export class CatalogPolicy {
  /** Everyone in the business reads the catalog. */
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'production', 'delivery']);
  }

  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production']);
  }
}
