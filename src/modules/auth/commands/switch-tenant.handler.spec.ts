import { NotFoundException } from '@nestjs/common';
import type { TenantContextPort } from '../../../shared/contracts/ports/tenant-context.port.js';
import type { UserPort } from '../../../shared/contracts/ports/user.port.js';
import { SwitchTenantCommand } from './switch-tenant.command.js';
import { SwitchTenantHandler } from './switch-tenant.handler.js';

describe('SwitchTenantHandler', () => {
  it('returns 404 and does not change context for a non-member tenant', async () => {
    const users: UserPort = {
      findCredentialsByEmail: vi.fn(),
      findAuthenticationUser: vi.fn().mockResolvedValue({
        id: 'user-id',
        email: 'owner@example.com',
        emailVerified: true,
        isSuperadmin: false,
        memberships: [],
        roles: [],
      }),
      markEmailVerified: vi.fn(),
      updatePasswordHash: vi.fn(),
    };
    const setActiveContext = vi.fn();
    const tenantContext: TenantContextPort = { setActiveContext };
    const handler = new SwitchTenantHandler(users, tenantContext, {
      publish: vi.fn(),
    });

    await expect(
      handler.execute(
        new SwitchTenantCommand('user-id', 'session-id', 'other-tenant'),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(setActiveContext).not.toHaveBeenCalled();
  });

  it('uses the membership default branch when switching tenants', async () => {
    const users: UserPort = {
      findCredentialsByEmail: vi.fn(),
      findAuthenticationUser: vi.fn().mockResolvedValue({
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
            defaultBranchId: 'branch-id',
          },
        ],
        activeTenantId: 'tenant-id',
        activeBranchId: 'branch-id',
        roles: ['owner'],
      }),
      markEmailVerified: vi.fn(),
      updatePasswordHash: vi.fn(),
    };
    const setActiveContext = vi.fn().mockResolvedValue(true);
    const tenantContext: TenantContextPort = { setActiveContext };
    const handler = new SwitchTenantHandler(users, tenantContext, {
      publish: vi.fn(),
    });

    await expect(
      handler.execute(
        new SwitchTenantCommand('user-id', 'session-id', 'tenant-id'),
      ),
    ).resolves.toMatchObject({ activeTenantId: 'tenant-id' });

    expect(setActiveContext).toHaveBeenCalledWith(
      'session-id',
      'user-id',
      'tenant-id',
      'branch-id',
    );
  });
});
