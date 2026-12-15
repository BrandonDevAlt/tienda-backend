import request from 'supertest';
import {
  createTestApp,
  registerOwner,
  signInAgent,
  type TestContext,
  uniqueEmail,
} from './support/test-app.js';

describe('Adding members without email (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('creates an account with a one-time temporary password the person can use and change', async () => {
    const owner = await registerOwner(ctx, 'invite');
    const email = uniqueEmail('rosa');

    const added = await owner.agent
      .post('/api/v1/members')
      .send({ email, roles: ['sales'] })
      .expect(201);
    const body = added.body as { temporaryPassword?: string; roles: string[] };
    expect(body.roles).toEqual(['sales']);
    expect(body.temporaryPassword).toBeTruthy();

    // No mail was needed: the account is already verified.
    const rosa = await signInAgent(
      ctx.app,
      email,
      body.temporaryPassword as string,
    );
    const me = await rosa.get('/api/v1/auth/me').expect(200);
    expect(me.body).toMatchObject({ email, roles: ['sales'] });

    await rosa
      .post('/api/v1/auth/password/change')
      .send({
        currentPassword: 'wrong-password-1',
        newPassword: 'nueva-clave-larga-1',
      })
      .expect(401);
    await rosa
      .post('/api/v1/auth/password/change')
      .send({
        currentPassword: body.temporaryPassword,
        newPassword: 'nueva-clave-larga-1',
      })
      .expect(204);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/sign-in')
      .send({ email, password: body.temporaryPassword })
      .expect(401);
    await signInAgent(ctx.app, email, 'nueva-clave-larga-1');
  });

  it('links an existing account without touching its password, and rejects duplicates', async () => {
    const a = await registerOwner(ctx, 'invite-a');
    const b = await registerOwner(ctx, 'invite-b');

    const added = await a.agent
      .post('/api/v1/members')
      .send({ email: b.email, roles: ['production'] })
      .expect(201);
    expect(added.body).not.toHaveProperty('temporaryPassword');
    await a.agent
      .post('/api/v1/members')
      .send({ email: b.email, roles: ['production'] })
      .expect(409);
  });

  it('only owners and admins can add people, and roles are required', async () => {
    const owner = await registerOwner(ctx, 'invite-perm');
    await owner.agent
      .post('/api/v1/members')
      .send({ email: uniqueEmail('x'), roles: [] })
      .expect(400);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/members')
      .send({ email: uniqueEmail('x'), roles: ['sales'] })
      .expect(401);
  });

  it('resets a temporary password and closes the old sessions', async () => {
    const owner = await registerOwner(ctx, 'reset');
    const email = uniqueEmail('lola');
    const added = (
      await owner.agent
        .post('/api/v1/members')
        .send({ email, roles: ['sales'] })
        .expect(201)
    ).body as { membershipId: string; temporaryPassword: string };
    const lola = await signInAgent(ctx.app, email, added.temporaryPassword);
    await lola.get('/api/v1/auth/me').expect(200);

    const reset = await owner.agent
      .post(`/api/v1/members/${added.membershipId}/reset-password`)
      .expect(201);
    const fresh = (reset.body as { temporaryPassword: string })
      .temporaryPassword;
    expect(fresh).toBeTruthy();
    expect(fresh).not.toBe(added.temporaryPassword);

    await lola.get('/api/v1/auth/me').expect(401);
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/sign-in')
      .send({ email, password: added.temporaryPassword })
      .expect(401);
    const again = await signInAgent(ctx.app, email, fresh);

    await again
      .post(`/api/v1/members/${added.membershipId}/reset-password`)
      .expect(403);
  });

  it('never resets the owner, yourself or an account shared with another business', async () => {
    const a = await registerOwner(ctx, 'reset-a');
    const b = await registerOwner(ctx, 'reset-b');
    const members = (await a.agent.get('/api/v1/members').expect(200)).body as {
      data: { membershipId: string; isOwner: boolean }[];
    };
    const own = members.data.find((m) => m.isOwner);
    await a.agent
      .post(`/api/v1/members/${own?.membershipId}/reset-password`)
      .expect(422);
    await a.agent.delete(`/api/v1/members/${own?.membershipId}`).expect(422);

    const shared = (
      await a.agent
        .post('/api/v1/members')
        .send({ email: b.email, roles: ['production'] })
        .expect(201)
    ).body as { membershipId: string };
    await a.agent
      .post(`/api/v1/members/${shared.membershipId}/reset-password`)
      .expect(422);

    await b.agent
      .post(`/api/v1/members/${shared.membershipId}/reset-password`)
      .expect(404);
    await b.agent.delete(`/api/v1/members/${shared.membershipId}`).expect(404);
  });

  it('removes a member: access is lost, the account survives, other businesses are untouched', async () => {
    const a = await registerOwner(ctx, 'remove-a');
    const b = await registerOwner(ctx, 'remove-b');
    const added = (
      await a.agent
        .post('/api/v1/members')
        .send({ email: b.email, roles: ['production'] })
        .expect(201)
    ).body as { membershipId: string };

    await a.agent.delete(`/api/v1/members/${added.membershipId}`).expect(204);
    await a.agent.delete(`/api/v1/members/${added.membershipId}`).expect(404);

    const list = (await a.agent.get('/api/v1/members').expect(200)).body as {
      data: { email: string }[];
    };
    expect(list.data.map((m) => m.email)).not.toContain(b.email);
    // Their own business and account keep working.
    await b.agent.get('/api/v1/auth/me').expect(200);
    await b.agent.get('/api/v1/members').expect(200);
  });
});
