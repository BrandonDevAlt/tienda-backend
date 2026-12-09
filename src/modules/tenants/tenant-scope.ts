import { NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

/** The tenant always comes from the session, never from the request body. */
export function requireTenantId(user: AuthenticatedUser): string {
  if (!user.activeTenantId) {
    throw new NotFoundException('No hay un negocio activo');
  }

  return user.activeTenantId;
}
