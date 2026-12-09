import {
  addMember,
  createTestApp,
  registerOwner,
  signInAgent,
  type TestContext,
} from './support/test-app.js';

const json = <T>(response: { body: unknown }) => response.body as T;

describe('Finished-goods inventory (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function setup(label: string, minStock = 3) {
    const owner = await registerOwner(ctx, label);
    const product = json<{ id: string }>(
      await owner.agent
        .post('/api/v1/products')
        .send({ name: 'Camiseta' })
        .expect(201),
    );
    const variant = json<{ id: string }>(
      await owner.agent
        .post(`/api/v1/products/${product.id}/variants`)
        .send({
          sku: `sku-${label}`,
          size: 'M',
          color: 'rojo',
          priceCents: 2500,
          minStock,
        })
        .expect(201),
    );
    const move = (
      direction: 'in' | 'out',
      quantity: number,
      reason = direction === 'in' ? 'production' : 'adjustment',
    ) =>
      owner.agent.post('/api/v1/inventory/movements').send({
        variantId: variant.id,
        branchId: owner.branchId,
        direction,
        quantity,
        reason,
      });

    return { ...owner, product, variant, move };
  }

  it('records entries and exits per branch and never goes negative', async () => {
    const { agent, branchId, variant, move } = await setup('stk');

    await move('out', 1).expect(409);
    const entry = json<{ stockAfter: number }>(
      await move('in', 10).expect(201),
    );
    expect(entry.stockAfter).toBe(10);
    await move('out', 11).expect(409);
    const exit = json<{ stockAfter: number }>(await move('out', 4).expect(201));
    expect(exit.stockAfter).toBe(6);

    await move('in', 0).expect(400);
    await move('in', 1.5).expect(400);

    const stock = json<{
      data: { quantity: number; level: string; branchId: string }[];
    }>(
      await agent
        .get(`/api/v1/inventory/stock?branchId=${branchId}&q=sku`)
        .expect(200),
    );
    expect(stock.data[0]).toMatchObject({ quantity: 6, level: 'ok' });

    const history = json<{ meta: { total: number } }>(
      await agent
        .get(`/api/v1/inventory/movements?variantId=${variant.id}`)
        .expect(200),
    );
    expect(history.meta.total).toBe(2);
  });

  it('raises low-stock and depleted alerts and filters by size and color', async () => {
    const { agent, branchId, move } = await setup('alt', 5);

    const depleted = json<{ data: { level: string; quantity: number }[] }>(
      await agent.get('/api/v1/inventory/alerts').expect(200),
    );
    expect(depleted.data[0]).toMatchObject({ level: 'out', quantity: 0 });

    await move('in', 8).expect(201);
    expect(
      json<{ data: unknown[] }>(
        await agent.get('/api/v1/inventory/alerts').expect(200),
      ).data,
    ).toHaveLength(0);

    await move('out', 4).expect(201);
    const low = json<{
      data: { level: string; quantity: number; branchId: string }[];
    }>(await agent.get('/api/v1/inventory/alerts').expect(200));
    expect(low.data[0]).toMatchObject({ level: 'low', quantity: 4, branchId });

    const bySize = json<{ data: unknown[] }>(
      await agent.get('/api/v1/inventory/stock?size=m&color=rojo').expect(200),
    );
    expect(bySize.data).toHaveLength(1);
    const noMatch = json<{ data: unknown[] }>(
      await agent.get('/api/v1/inventory/stock?size=xl').expect(200),
    );
    expect(noMatch.data).toHaveLength(0);
  });

  it('reverses a movement without editing history', async () => {
    const { agent, move } = await setup('rev');
    const entry = json<{ id: string }>(await move('in', 10).expect(201));
    const exit = json<{ id: string }>(await move('out', 4).expect(201));

    await agent
      .post(`/api/v1/inventory/movements/${entry.id}/reverse`)
      .send({})
      .expect(409);

    const reversal = json<{ id: string; stockAfter: number; reason: string }>(
      await agent
        .post(`/api/v1/inventory/movements/${exit.id}/reverse`)
        .send({ note: 'Error de captura' })
        .expect(201),
    );
    expect(reversal).toMatchObject({ reason: 'reversal', stockAfter: 10 });

    await agent
      .post(`/api/v1/inventory/movements/${exit.id}/reverse`)
      .send({})
      .expect(409);
    await agent
      .post(`/api/v1/inventory/movements/${reversal.id}/reverse`)
      .send({})
      .expect(422);
    await agent.delete(`/api/v1/inventory/movements/${exit.id}`).expect(404);
    await agent
      .patch(`/api/v1/inventory/movements/${exit.id}`)
      .send({})
      .expect(404);
  });

  it('serializes concurrent exits so the stock stays non-negative', async () => {
    const { agent, move } = await setup('race');
    await move('in', 10).expect(201);

    const results = await Promise.all([move('out', 6), move('out', 6)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);

    const stock = json<{ data: { quantity: number }[] }>(
      await agent.get('/api/v1/inventory/stock').expect(200),
    );
    expect(stock.data[0]?.quantity).toBe(4);
  });

  it('isolates stock between businesses and enforces roles', async () => {
    const a = await setup('iso-a');
    const b = await registerOwner(ctx, 'iso-b');
    await a.move('in', 5).expect(201);

    await b.agent
      .post('/api/v1/inventory/movements')
      .send({
        variantId: a.variant.id,
        branchId: b.branchId,
        direction: 'in',
        quantity: 1,
        reason: 'adjustment',
      })
      .expect(404);
    await b.agent
      .post('/api/v1/inventory/movements')
      .send({
        variantId: a.variant.id,
        branchId: a.branchId,
        direction: 'in',
        quantity: 1,
        reason: 'adjustment',
      })
      .expect(404);
    const stockB = json<{ data: unknown[] }>(
      await b.agent.get('/api/v1/inventory/stock').expect(200),
    );
    expect(stockB.data).toHaveLength(0);

    const delivery = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'deliv', ['delivery'])).email,
    );
    await delivery.get('/api/v1/inventory/stock').expect(200);
    await delivery
      .post('/api/v1/inventory/movements')
      .send({
        variantId: a.variant.id,
        branchId: a.branchId,
        direction: 'in',
        quantity: 1,
        reason: 'adjustment',
      })
      .expect(403);
  });
});
