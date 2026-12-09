import request from 'supertest';
import {
  addMember,
  createTestApp,
  makeSuperadmin,
  registerOwner,
  signInAgent,
  uniqueEmail,
  type TestContext,
} from './support/test-app.js';

describe('Tenancy and authorization (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('isolates branches between two businesses and answers 404, not 403', async () => {
    const a = await registerOwner(ctx, 'iso-a');
    const b = await registerOwner(ctx, 'iso-b');

    const created = await a.agent
      .post('/api/v1/branches')
      .send({ name: 'Sede Extra A', code: 'extra' })
      .expect(201);
    const branchId = (created.body as { id: string }).id;

    const listA = await a.agent.get('/api/v1/branches').expect(200);
    const listB = await b.agent.get('/api/v1/branches').expect(200);
    const idsA = (listA.body as { data: { id: string }[] }).data.map(
      (x) => x.id,
    );
    const idsB = (listB.body as { data: { id: string }[] }).data.map(
      (x) => x.id,
    );
    expect(idsA).toContain(branchId);
    expect(idsB).not.toContain(branchId);
    expect(idsB).toContain(b.branchId);

    await b.agent
      .patch(`/api/v1/branches/${branchId}`)
      .send({ name: 'Hack' })
      .expect(404);
    await b.agent.delete(`/api/v1/branches/${branchId}`).expect(404);
    await b.agent
      .post('/api/v1/auth/switch-tenant')
      .send({ tenantId: a.tenantId })
      .expect(404);

    // The tenant is never read from the body: an injected tenantId is ignored/rejected.
    const afterInject = await b.agent
      .post('/api/v1/branches')
      .send({ name: 'Inyectada', code: 'inj', tenantId: a.tenantId })
      .expect(201);
    expect(afterInject.body).not.toHaveProperty('tenantId');
    const listAAfter = await a.agent.get('/api/v1/branches').expect(200);
    expect(
      (listAAfter.body as { data: { code: string }[] }).data.map((x) => x.code),
    ).not.toContain('inj');
  });

  it('paginates listings with the standard envelope', async () => {
    const owner = await registerOwner(ctx, 'page');
    await owner.agent
      .post('/api/v1/branches')
      .send({ name: 'Dos', code: 'dos' })
      .expect(201);
    await owner.agent
      .post('/api/v1/branches')
      .send({ name: 'Tres', code: 'tres' })
      .expect(201);

    const page = await owner.agent
      .get('/api/v1/branches?page=2&pageSize=2')
      .expect(200);

    expect(page.body).toMatchObject({
      data: [expect.objectContaining({ code: 'tres' })],
      meta: { page: 2, pageSize: 2, total: 3, totalPages: 2 },
    });
    await owner.agent.get('/api/v1/branches?pageSize=1000').expect(400);
  });

  it('rejects duplicate codes with 409 and keeps at least one active branch', async () => {
    const owner = await registerOwner(ctx, 'rules');

    await owner.agent
      .post('/api/v1/branches')
      .send({ name: 'Otra', code: 'main' })
      .expect(409);
    await owner.agent.delete(`/api/v1/branches/${owner.branchId}`).expect(409);

    const second = await owner.agent
      .post('/api/v1/branches')
      .send({ name: 'Segunda', code: 'segunda' })
      .expect(201);
    await owner.agent
      .delete(`/api/v1/branches/${(second.body as { id: string }).id}`)
      .expect(204);
  });

  it('lets roles view but not manage, and keeps non-managers out of members', async () => {
    const owner = await registerOwner(ctx, 'roles');
    const sales = await addMember(ctx, owner.tenantId, 'sales', ['sales']);
    const admin = await addMember(ctx, owner.tenantId, 'admin', ['admin']);
    const salesAgent = await signInAgent(ctx.app, sales.email);
    const adminAgent = await signInAgent(ctx.app, admin.email);

    await salesAgent.get('/api/v1/branches').expect(200);
    await salesAgent
      .post('/api/v1/branches')
      .send({ name: 'No', code: 'no' })
      .expect(403);
    await salesAgent.get('/api/v1/members').expect(403);

    await adminAgent
      .post('/api/v1/branches')
      .send({ name: 'Si', code: 'si' })
      .expect(201);
    await adminAgent.get('/api/v1/members').expect(200);
  });

  it('sets member roles but never the owner roles, and not across tenants', async () => {
    const owner = await registerOwner(ctx, 'setroles');
    const other = await registerOwner(ctx, 'setroles-other');
    const member = await addMember(ctx, owner.tenantId, 'target', ['sales']);

    const list = await owner.agent.get('/api/v1/members').expect(200);
    const ownerMembership = (
      list.body as { data: { userId: string; membershipId: string }[] }
    ).data.find((row) => row.userId === owner.userId);

    await owner.agent
      .put(`/api/v1/members/${member.membershipId}/roles`)
      .send({ roles: ['production', 'delivery'] })
      .expect(204);
    await owner.agent
      .put(`/api/v1/members/${ownerMembership?.membershipId}/roles`)
      .send({ roles: ['sales'] })
      .expect(422);
    await owner.agent
      .put(`/api/v1/members/${member.membershipId}/roles`)
      .send({ roles: ['owner'] })
      .expect(400);
    await other.agent
      .put(`/api/v1/members/${member.membershipId}/roles`)
      .send({ roles: ['admin'] })
      .expect(404);

    const after = await owner.agent.get('/api/v1/members').expect(200);
    const updated = (
      after.body as { data: { membershipId: string; roles: string[] }[] }
    ).data.find((row) => row.membershipId === member.membershipId);
    expect(updated?.roles.sort()).toEqual(['delivery', 'production']);
  });

  it('lets a user with two memberships switch tenant and see only that tenant', async () => {
    const a = await registerOwner(ctx, 'switch-a');
    const b = await registerOwner(ctx, 'switch-b');
    const shared = await addMember(ctx, a.tenantId, 'shared', ['admin']);
    // Same user also belongs to business B.
    const { memberships } =
      await import('../src/shared/database/schema/index.js');
    await ctx.db
      .insert(memberships)
      .values({ userId: shared.userId, tenantId: b.tenantId });

    const agent = await signInAgent(ctx.app, shared.email);
    const before = await agent.get('/api/v1/auth/me').expect(200);
    expect(
      (before.body as { memberships: unknown[] }).memberships,
    ).toHaveLength(2);

    await agent
      .post('/api/v1/auth/switch-tenant')
      .send({ tenantId: b.tenantId })
      .expect(200);
    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body).toMatchObject({ activeTenantId: b.tenantId, roles: [] });

    // Active tenant B: no role there, so no management of B.
    await agent
      .post('/api/v1/branches')
      .send({ name: 'X', code: 'xx' })
      .expect(403);
    const list = await agent.get('/api/v1/branches').expect(200);
    expect(
      (list.body as { data: { id: string }[] }).data.map((row) => row.id),
    ).toEqual([b.branchId]);
  });

  it('lets only the superadmin create a business and sends the owner a reset link', async () => {
    const regular = await registerOwner(ctx, 'notsuper');
    const root = await registerOwner(ctx, 'root');
    await makeSuperadmin(ctx, root.userId);
    const rootAgent = await signInAgent(ctx.app, root.email);
    const ownerEmail = uniqueEmail('created-owner');

    await regular.agent
      .post('/api/v1/admin/tenants')
      .send({ businessName: 'No', branchName: 'No', ownerEmail })
      .expect(403);

    const created = await rootAgent
      .post('/api/v1/admin/tenants')
      .send({ businessName: 'Creado', branchName: 'Principal', ownerEmail })
      .expect(201);
    expect(created.body).toMatchObject({ tenantId: expect.any(String) });

    await request(ctx.app.getHttpServer())
      .post('/api/v1/admin/tenants')
      .send({ businessName: 'Dup', branchName: 'Dup', ownerEmail })
      .expect(401);
    await rootAgent
      .post('/api/v1/admin/tenants')
      .send({ businessName: 'Dup', branchName: 'Dup', ownerEmail })
      .expect(409);

    await vi.waitFor(() => ctx.mailbox.tokenFor(ownerEmail, 'password-reset'));
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .send({
        token: ctx.mailbox.tokenFor(ownerEmail, 'password-reset'),
        password: 'owner-chosen-password-1',
      })
      .expect(204);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/sign-in')
      .send({ email: ownerEmail, password: 'owner-chosen-password-1' })
      .expect(200);
  });
});
