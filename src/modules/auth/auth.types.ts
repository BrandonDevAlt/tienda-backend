import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthenticatedUser;
  }
}
