import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  AuthenticatedUser,
  UserPort,
} from '../../../shared/contracts/ports/user.port.js';
import { IssueTokensCommand, RefreshTokensCommand } from './token.commands.js';
import { IssueTokensHandler, RefreshTokensHandler } from './token.handlers.js';

const user: AuthenticatedUser = {
  id: 'u1',
  email: 'a@b.dev',
  emailVerified: true,
  isSuperadmin: false,
  memberships: [
    {
      tenantId: 't1',
      tenantName: 'Uno',
      roles: ['owner'],
      isOwner: true,
      defaultBranchId: null,
    },
  ],
  activeTenantId: 't1',
  roles: ['owner'],
};

function createUsers(overrides: Partial<UserPort> = {}): UserPort {
  return {
    findCredentialsByEmail: vi.fn().mockResolvedValue({
      id: 'u1',
      email: 'a@b.dev',
      passwordHash: 'hash',
      emailVerified: true,
    }),
    findAuthenticationUser: vi.fn().mockResolvedValue(user),
    markEmailVerified: vi.fn(),
    updatePasswordHash: vi.fn(),
    ...overrides,
  };
}

describe('IssueTokensHandler', () => {
  it('issues tokens carrying only the active tenant id as a claim', async () => {
    const issue = vi
      .fn()
      .mockResolvedValue({ accessToken: 'a', refreshToken: 'r' });
    const handler = new IssueTokensHandler(
      createUsers(),
      { verify: vi.fn().mockResolvedValue(true) },
      { issue },
      { publish: vi.fn() },
    );

    const result = await handler.execute(
      new IssueTokensCommand('a@b.dev', 'pw'),
    );

    expect(issue).toHaveBeenCalledWith('u1', {
      method: 'password',
      claims: { tenantId: 't1' },
    });
    expect(result.accessToken).toBe('a');
  });

  it('answers a wrong password and an unknown email the same way', async () => {
    const verify = vi.fn().mockResolvedValue(false);
    const unknown = new IssueTokensHandler(
      createUsers({
        findCredentialsByEmail: vi.fn().mockResolvedValue(undefined),
      }),
      { verify },
      { issue: vi.fn() },
      { publish: vi.fn() },
    );
    const wrong = new IssueTokensHandler(
      createUsers(),
      { verify },
      { issue: vi.fn() },
      { publish: vi.fn() },
    );

    await expect(
      unknown.execute(new IssueTokensCommand('x@b.dev', 'pw')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      wrong.execute(new IssueTokensCommand('a@b.dev', 'pw')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('refuses unverified accounts', async () => {
    const handler = new IssueTokensHandler(
      createUsers({
        findCredentialsByEmail: vi.fn().mockResolvedValue({
          id: 'u1',
          email: 'a@b.dev',
          passwordHash: 'hash',
          emailVerified: false,
        }),
      }),
      { verify: vi.fn().mockResolvedValue(true) },
      { issue: vi.fn() },
      { publish: vi.fn() },
    );

    await expect(
      handler.execute(new IssueTokensCommand('a@b.dev', 'pw')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('RefreshTokensHandler', () => {
  async function runMapper(tenantId: string | undefined) {
    let mapper:
      | ((
          current: Record<string, unknown>,
          userId: string,
        ) => Promise<Record<string, unknown>> | Record<string, unknown>)
      | undefined;
    const refresh = vi.fn(
      (_token: string, options?: { claims?: typeof mapper }) => {
        mapper = options?.claims;
        return Promise.resolve({
          accessToken: 'a',
          refreshToken: 'r',
          expiresIn: 1,
        });
      },
    );
    const handler = new RefreshTokensHandler(createUsers(), { refresh });
    await handler.execute(new RefreshTokensCommand('rt', tenantId));
    return mapper?.({ tenantId: 't1' }, 'u1');
  }

  it('keeps the current claims when no tenant is requested', async () => {
    await expect(runMapper(undefined)).resolves.toEqual({ tenantId: 't1' });
  });

  it('switches to a tenant where the user has a membership', async () => {
    await expect(runMapper('t1')).resolves.toEqual({ tenantId: 't1' });
  });

  it('answers 404 for a tenant without membership', async () => {
    await expect(runMapper('other')).rejects.toBeInstanceOf(NotFoundException);
  });
});
