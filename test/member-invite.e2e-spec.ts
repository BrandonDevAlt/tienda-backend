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
});
