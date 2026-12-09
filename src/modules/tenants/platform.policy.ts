import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class PlatformPolicy {
  manage(user: AuthenticatedUser | null): boolean {
    return user?.isSuperadmin === true;
  }
}
