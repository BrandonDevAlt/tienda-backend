import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../contracts/ports/user.port.js';

@Policy()
export class PlatformPolicy {
  manage(user: AuthenticatedUser | null): boolean {
    return user?.isSuperadmin === true;
  }
}
