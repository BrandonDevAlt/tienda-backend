import {
  createTestApp,
  registerOwner,
  type TestContext,
} from './support/test-app.js';

const TENANT = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';

describe('User metadata (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('starts empty, stores a validated key and keeps it across reads', async () => {
    const { agent } = await registerOwner(ctx, 'meta');
    expect((await agent.get('/api/v1/me/metadata').expect(200)).body).toEqual(
      {},
    );

    const value = { [TENANT]: { dismissed: true, manualDone: ['recipes'] } };
    const saved = await agent
      .patch('/api/v1/me/metadata')
      .send({ key: 'onboarding', value })
      .expect(200);
    expect(saved.body).toEqual({ onboarding: value });
    expect((await agent.get('/api/v1/me/metadata').expect(200)).body).toEqual({
      onboarding: value,
    });
  });

  it('rejects unknown keys and invalid values', async () => {
    const { agent } = await registerOwner(ctx, 'meta-bad');
    await agent
      .patch('/api/v1/me/metadata')
      .send({ key: 'isSuperadmin', value: true })
      .expect(400);
    await agent
      .patch('/api/v1/me/metadata')
      .send({ key: 'onboarding', value: { 'not-a-uuid': {} } })
      .expect(400);
  });

  it('never shares metadata between users and requires a session', async () => {
    const a = await registerOwner(ctx, 'meta-a');
    const b = await registerOwner(ctx, 'meta-b');
    await a.agent
      .patch('/api/v1/me/metadata')
      .send({
        key: 'onboarding',
        value: { [TENANT]: { dismissed: true, manualDone: [] } },
      })
      .expect(200);
    expect((await b.agent.get('/api/v1/me/metadata').expect(200)).body).toEqual(
      {},
    );

    const anonymous = await import('supertest').then((m) =>
      m.default(ctx.app.getHttpServer()),
    );
    await anonymous.get('/api/v1/me/metadata').expect(401);
  });
});
