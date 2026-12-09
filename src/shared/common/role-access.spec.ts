import type {
  AuthenticatedUser,
  TenantRole,
} from '../contracts/ports/user.port.js';
import { hasTenantRole } from './role-access.js';

function user(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'u1',
    email: 'a@b.test',
    emailVerified: true,
    isSuperadmin: false,
    memberships: [],
    activeTenantId: 't1',
    roles: ['sales'] satisfies TenantRole[],
    ...overrides,
  };
}

describe('hasTenantRole', () => {
  it('allows a listed role and always allows the owner', () => {
    expect(hasTenantRole(user({ roles: ['production'] }), ['production'])).toBe(
      true,
    );
    expect(hasTenantRole(user({ roles: ['owner'] }), ['production'])).toBe(
      true,
    );
  });

  it('denies other roles, anonymous callers and unverified emails', () => {
    expect(hasTenantRole(user(), ['production'])).toBe(false);
    expect(hasTenantRole(null, ['production'])).toBe(false);
    expect(
      hasTenantRole(user({ emailVerified: false, roles: ['owner'] }), []),
    ).toBe(false);
  });

  it('denies a superadmin without an active tenant', () => {
    const superadmin = user({ isSuperadmin: true, roles: [] });
    delete (superadmin as { activeTenantId?: string }).activeTenantId;

    expect(hasTenantRole(superadmin, ['admin'])).toBe(false);
  });
});
