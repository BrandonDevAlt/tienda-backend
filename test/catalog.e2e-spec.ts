import {
  addMember,
  createTestApp,
  registerOwner,
  signInAgent,
  type TestContext,
} from './support/test-app.js';

const json = <T>(response: { body: unknown }) => response.body as T;

type Agent = Awaited<ReturnType<typeof registerOwner>>['agent'];

async function createProduct(agent: Agent, name = 'Camiseta Pro') {
  return json<{ id: string }>(
    await agent
      .post('/api/v1/products')
      .send({ name, category: 'Camisetas' })
      .expect(201),
  );
}

function createVariant(
  agent: Agent,
  productId: string,
  overrides: Record<string, unknown> = {},
) {
  return agent.post(`/api/v1/products/${productId}/variants`).send({
    sku: 'cam-m-rojo',
    size: 'm',
    color: 'Rojo',
    priceCents: 2500,
    minStock: 3,
    ...overrides,
  });
}

describe('Catalog (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('creates models with variants and normalizes size, color and SKU', async () => {
    const { agent } = await registerOwner(ctx, 'cat');
    const product = await createProduct(agent);

    const variant = json<{ sku: string; size: string; color: string }>(
      await createVariant(agent, product.id).expect(201),
    );
    expect(variant).toMatchObject({
      sku: 'CAM-M-ROJO',
      size: 'M',
      color: 'rojo',
    });

    const detail = json<{ variants: { sku: string }[] }>(
      await agent.get(`/api/v1/products/${product.id}`).expect(200),
    );
    expect(detail.variants.map((v) => v.sku)).toEqual(['CAM-M-ROJO']);

    const list = json<{ data: { variantCount: number }[] }>(
      await agent.get('/api/v1/products?q=camiseta').expect(200),
    );
    expect(list.data[0]?.variantCount).toBe(1);
  });

  it('enforces unique SKU per tenant and unique size/color per model', async () => {
    const a = await registerOwner(ctx, 'sku-a');
    const b = await registerOwner(ctx, 'sku-b');
    const productA = await createProduct(a.agent);

    await createVariant(a.agent, productA.id).expect(201);
    await createVariant(a.agent, productA.id, { size: 'L' }).expect(409);
    await createVariant(a.agent, productA.id, { sku: 'otro-sku' }).expect(409);

    // The same SKU is free in another business.
    const productB = await createProduct(b.agent);
    await createVariant(b.agent, productB.id).expect(201);
  });

  it('rejects invalid variants', async () => {
    const { agent } = await registerOwner(ctx, 'bad');
    const product = await createProduct(agent);

    await createVariant(agent, product.id, { priceCents: -1 }).expect(400);
    await createVariant(agent, product.id, { priceCents: 10.5 }).expect(400);
    await createVariant(agent, product.id, { minStock: -2 }).expect(400);
    await createVariant(agent, product.id, { sku: 'a' }).expect(400);
    await createVariant(agent, '3f6f4d0e-6f6e-4a64-9a39-0d4f6f0f9c11').expect(
      404,
    );
  });

  it('filters the catalog by model, size and color', async () => {
    const { agent } = await registerOwner(ctx, 'fil');
    const shirt = await createProduct(agent, 'Camiseta');
    const short = await createProduct(agent, 'Short');
    await createVariant(agent, shirt.id, {
      sku: 'c-m-r',
      size: 'M',
      color: 'rojo',
    });
    await createVariant(agent, shirt.id, {
      sku: 'c-l-r',
      size: 'L',
      color: 'rojo',
    });
    await createVariant(agent, shirt.id, {
      sku: 'c-m-a',
      size: 'M',
      color: 'azul',
    });
    await createVariant(agent, short.id, {
      sku: 's-m-r',
      size: 'M',
      color: 'rojo',
    });

    const skus = async (query: string) =>
      json<{ data: { sku: string }[] }>(
        await agent.get(`/api/v1/variants?${query}`).expect(200),
      )
        .data.map((v) => v.sku)
        .sort();

    expect(await skus(`productId=${shirt.id}`)).toEqual([
      'C-L-R',
      'C-M-A',
      'C-M-R',
    ]);
    expect(await skus('size=m&color=rojo')).toEqual(['C-M-R', 'S-M-R']);
    expect(await skus(`productId=${shirt.id}&color=azul`)).toEqual(['C-M-A']);
    expect(await skus('q=short')).toEqual(['S-M-R']);
  });

  it('updates prices, keeps the SKU immutable and soft-deletes with the model', async () => {
    const { agent } = await registerOwner(ctx, 'upd');
    const product = await createProduct(agent);
    const variant = json<{ id: string }>(
      await createVariant(agent, product.id).expect(201),
    );

    const updated = json<{ priceCents: number; sku: string }>(
      await agent
        .patch(`/api/v1/variants/${variant.id}`)
        .send({ priceCents: 3000, sku: 'NUEVO' })
        .expect(200),
    );
    expect(updated).toMatchObject({ priceCents: 3000, sku: 'CAM-M-ROJO' });
    await agent.patch(`/api/v1/variants/${variant.id}`).send({}).expect(400);

    await agent.delete(`/api/v1/products/${product.id}`).expect(204);
    await agent.get(`/api/v1/products/${product.id}`).expect(404);
    await agent.get(`/api/v1/variants/${variant.id}`).expect(404);
  });

  it('isolates the catalog between businesses and enforces roles', async () => {
    const a = await registerOwner(ctx, 'iso-a');
    const b = await registerOwner(ctx, 'iso-b');
    const product = await createProduct(a.agent);
    const variant = json<{ id: string }>(
      await createVariant(a.agent, product.id).expect(201),
    );

    await b.agent.get(`/api/v1/products/${product.id}`).expect(404);
    await b.agent
      .patch(`/api/v1/products/${product.id}`)
      .send({ name: 'Hack' })
      .expect(404);
    await b.agent.delete(`/api/v1/products/${product.id}`).expect(404);
    await createVariant(b.agent, product.id, { sku: 'hack-1' }).expect(404);
    await b.agent.get(`/api/v1/variants/${variant.id}`).expect(404);
    await b.agent
      .patch(`/api/v1/variants/${variant.id}`)
      .send({ priceCents: 1 })
      .expect(404);
    const listB = json<{ data: unknown[] }>(
      await b.agent.get('/api/v1/variants').expect(200),
    );
    expect(listB.data).toHaveLength(0);

    const sales = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'sales', ['sales'])).email,
    );
    await sales.get('/api/v1/variants').expect(200);
    await sales
      .post('/api/v1/products')
      .send({ name: 'No permitido' })
      .expect(403);
    await sales
      .patch(`/api/v1/variants/${variant.id}`)
      .send({ priceCents: 1 })
      .expect(403);
  });
});
