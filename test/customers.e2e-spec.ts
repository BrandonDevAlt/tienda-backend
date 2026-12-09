import {
  addMember,
  createTestApp,
  registerOwner,
  signInAgent,
  type TestContext,
} from './support/test-app.js';

const json = <T>(response: { body: unknown }) => response.body as T;

describe('Customers (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('manages customers, searches by name, document or email and soft-deletes', async () => {
    const { agent } = await registerOwner(ctx, 'cus');
    const created = json<{ id: string; email: string }>(
      await agent
        .post('/api/v1/customers')
        .send({ name: 'Ana Pérez', email: 'ANA@Mail.test', document: 'DOC-77' })
        .expect(201),
    );
    expect(created.email).toBe('ana@mail.test');
    await agent
      .post('/api/v1/customers')
      .send({ name: 'Luis Gómez' })
      .expect(201);

    const search = async (q: string) =>
      json<{ data: { id: string }[] }>(
        await agent.get(`/api/v1/customers?q=${q}`).expect(200),
      ).data.map((c) => c.id);
    expect(await search('ana')).toEqual([created.id]);
    expect(await search('DOC-77')).toEqual([created.id]);
    expect(await search('mail.test')).toEqual([created.id]);

    await agent
      .patch(`/api/v1/customers/${created.id}`)
      .send({ phone: '555' })
      .expect(200);
    await agent.patch(`/api/v1/customers/${created.id}`).send({}).expect(400);
    await agent.delete(`/api/v1/customers/${created.id}`).expect(204);
    await agent.get(`/api/v1/customers/${created.id}`).expect(404);
  });

  it('isolates customers between businesses and enforces roles', async () => {
    const a = await registerOwner(ctx, 'iso-a');
    const b = await registerOwner(ctx, 'iso-b');
    const customer = json<{ id: string }>(
      await a.agent
        .post('/api/v1/customers')
        .send({ name: 'Cliente A' })
        .expect(201),
    );

    await b.agent.get(`/api/v1/customers/${customer.id}`).expect(404);
    await b.agent
      .patch(`/api/v1/customers/${customer.id}`)
      .send({ name: 'Hack' })
      .expect(404);
    await b.agent.delete(`/api/v1/customers/${customer.id}`).expect(404);

    const sales = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'sales', ['sales'])).email,
    );
    await sales.get('/api/v1/customers').expect(200);
    await sales.post('/api/v1/customers').send({ name: 'Otro' }).expect(201);
    const delivery = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'deliv', ['delivery'])).email,
    );
    await delivery.get('/api/v1/customers').expect(200);
    await delivery.post('/api/v1/customers').send({ name: 'No' }).expect(403);
  });
});
