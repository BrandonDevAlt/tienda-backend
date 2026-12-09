import type { AuthenticatedUser } from '../contracts/ports/user.port.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthenticatedUser;
  }
}
