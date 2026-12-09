import { Policy } from '@nestjs/authorization';
import { hasTenantRole } from '../../shared/common/role-access.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class CustomersPolicy {
  view(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales', 'delivery']);
  }

  manage(user: AuthenticatedUser | null): boolean {
    return hasTenantRole(user, ['admin', 'sales']);
  }
}
