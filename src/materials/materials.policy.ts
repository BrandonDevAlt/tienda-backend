import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../common/role-access.js';
import type { AuthenticatedUser } from '../contracts/ports/user.port.js';

@Policy()
export class MaterialsPolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production']);
  }

  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production']);
  }

  /** Stock entries and exits. */
  record(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'production']);
  }
}
