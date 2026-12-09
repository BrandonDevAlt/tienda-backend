import { TenantPolicy } from './tenant.policy.js';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';

const user: AuthenticatedUser = {
  id: 'user-id',
  email: 'owner@example.com',
  emailVerified: true,
  isSuperadmin: false,
  memberships: [
    {
      tenantId: 'tenant-id',
      tenantName: 'Tienda',
      roles: ['owner'],
      isOwner: true,
      defaultBranchId: null,
    },
  ],
  activeTenantId: 'tenant-id',
  roles: ['owner'],
};

describe('TenantPolicy', () => {
  it('lets a verified owner view and manage the active business', () => {
    const policy = new TenantPolicy();

    expect(policy.view(user)).toBe(true);
    expect(policy.manage(user)).toBe(true);
  });

  it('does not let an unverified tenant member operate the business', () => {
    const policy = new TenantPolicy();
    const unverifiedUser = { ...user, emailVerified: false };

    expect(policy.view(unverifiedUser)).toBe(false);
    expect(policy.manage(unverifiedUser)).toBe(false);
  });

  it('allows a verified sales member to view but not manage the business', () => {
    const policy = new TenantPolicy();
    const salesUser = {
      ...user,
      memberships: [{ ...user.memberships[0], roles: ['sales'] }],
      roles: ['sales'],
    };

    expect(policy.view(salesUser)).toBe(true);
    expect(policy.manage(salesUser)).toBe(false);
  });

  it('allows superadmins without tenant membership to view and manage', () => {
    const policy = new TenantPolicy();
    const superadmin = {
      ...user,
      emailVerified: false,
      isSuperadmin: true,
      memberships: [],
      activeTenantId: undefined,
      roles: [],
    };

    expect(policy.view(superadmin)).toBe(true);
    expect(policy.manage(superadmin)).toBe(true);
  });
});
