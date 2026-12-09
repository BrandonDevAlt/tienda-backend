import type {
  AuthenticatedUser,
  TenantRole,
} from '../contracts/ports/user.port.js';

/**
 * Business data is tenant-scoped: the caller needs a verified email, an active
 * tenant and one of the roles (the owner always passes). Superadmins operate
 * the platform, not a business, so they only pass through a real membership.
 */
export function hasTenantRole(
  user: AuthenticatedUser | null,
  roles: readonly TenantRole[],
): boolean {
  if (!user?.emailVerified || user.activeTenantId === undefined) {
    return false;
  }

  return user.roles.some((role) => role === 'owner' || roles.includes(role));
}
