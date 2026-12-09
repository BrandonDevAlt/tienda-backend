import { TenantsRepository } from '../src/modules/tenants/tenants.repository.js';
import * as schema from '../src/shared/database/schema/index.js';
import {
  createTestApp,
  registerOwner,
  uniqueEmail,
  type TestContext,
} from './support/test-app.js';

/** Repository and constraint tests against the real test database. */
describe('Database constraints and repositories (integration)', () => {
  let ctx: TestContext;
  let repository: TenantsRepository;

  beforeAll(async () => {
    ctx = await createTestApp();
    repository = ctx.app.get(TenantsRepository);
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('rejects a membership default branch that belongs to another tenant', async () => {
    const a = await registerOwner(ctx, 'fk-a');
    const b = await registerOwner(ctx, 'fk-b');
    const [user] = await ctx.db
      .insert(schema.users)
      .values({ email: uniqueEmail('fk'), passwordHash: 'x' })
      .returning({ id: schema.users.id });

    await expect(
      ctx.db.insert(schema.memberships).values({
        userId: user?.id ?? '',
        tenantId: a.tenantId,
        defaultBranchId: b.branchId,
      }),
    ).rejects.toThrow();
  });

  it('keeps branch codes unique per tenant but not across tenants', async () => {
    const a = await registerOwner(ctx, 'code-a');
    const b = await registerOwner(ctx, 'code-b');

    await repository.createBranch(a.tenantId, { name: 'Uno', code: 'shared' });
    await expect(
      repository.createBranch(a.tenantId, { name: 'Dos', code: 'shared' }),
    ).rejects.toThrow();
    await expect(
      repository.createBranch(b.tenantId, { name: 'Uno', code: 'shared' }),
    ).resolves.toMatchObject({ code: 'shared' });
  });

  it('treats user emails as case-insensitively unique', async () => {
    const email = uniqueEmail('Case');
    await ctx.db.insert(schema.users).values({ email, passwordHash: 'x' });

    await expect(
      ctx.db
        .insert(schema.users)
        .values({ email: email.toUpperCase(), passwordHash: 'x' }),
    ).rejects.toThrow();
  });

  it('scopes every repository read and write by tenant', async () => {
    const a = await registerOwner(ctx, 'scope-a');
    const b = await registerOwner(ctx, 'scope-b');

    await expect(
      repository.updateBranch(b.tenantId, a.branchId, { name: 'Hack' }),
    ).resolves.toBeUndefined();
    await expect(
      repository.deactivateBranch(b.tenantId, a.branchId),
    ).resolves.toBe('not_found');

    const { rows } = await repository.listBranches(b.tenantId, 1, 50);
    expect(rows.map((row) => row.id)).toEqual([b.branchId]);

    const members = await repository.listMembers(b.tenantId, 1, 50);
    expect(members.rows.map((row) => row.userId)).toEqual([b.userId]);
  });

  it('never deactivates the last active branch, even under concurrency', async () => {
    const owner = await registerOwner(ctx, 'last');
    const second = await repository.createBranch(owner.tenantId, {
      name: 'Segunda',
      code: 'segunda',
    });

    const results = await Promise.all([
      repository.deactivateBranch(owner.tenantId, owner.branchId),
      repository.deactivateBranch(owner.tenantId, second.id),
    ]);

    expect([...results].sort()).toEqual(['deactivated', 'last_active']);
    const { rows } = await repository.listBranches(owner.tenantId, 1, 50);
    expect(rows.filter((row) => row.isActive)).toHaveLength(1);
  });
});
