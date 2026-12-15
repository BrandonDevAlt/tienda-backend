import { Policy } from '@nestjs/authorization';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

@Policy()
export class UserMetadataPolicy {
  /** Any signed-in user manages their own metadata. */
  own(user: AuthenticatedUser | null): boolean {
    return user !== null;
  }
}
