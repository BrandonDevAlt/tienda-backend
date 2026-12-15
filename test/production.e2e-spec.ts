import { and, eq } from 'drizzle-orm';
import { auditLog } from '../src/shared/database/schema/index.js';
import {
  addMember,
  createTestApp,
  registerOwner,
  signInAgent,
  type TestContext,
} from './support/test-app.js';

const json = <T>(response: { body: unknown }) => response.body as T;

type Owner = Awaited<ReturnType<typeof registerOwner>>;

interface ProductionBody {
  id: string;
  status: string;
  items: {
    id: string;
    variantId: string;
    quantityPlanned: number;
    quantityProduced: number;
    quantityDefective: number;
  }[];
  consumptions: { materialId: string; quantity: number }[];
}

describe('Production (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  /** One model in two sizes with a recipe (tela 1.25/u, hilo 0.1/u) and stocked materials. */
  async function setup(label: string, telaStock = 100) {
    const owner = await registerOwner(ctx, label);
    const product = json<{ id: string }>(
      await owner.agent
        .post('/api/v1/products')
        .send({ name: 'Camiseta' })
        .expect(201),
    );
    const variant = async (sku: string, size: string) =>
      json<{ id: string }>(
        await owner.agent
          .post(`/api/v1/products/${product.id}/variants`)
          .send({
            sku: `${label}-${sku}`,
            size,
            color: 'azul',
            priceCents: 2500,
          })
          .expect(201),
      ).id;
    const material = async (code: string, name: string) =>
      json<{ id: string }>(
        await owner.agent
          .post('/api/v1/materials')
          .send({ code: `${label}-${code}`, name, unit: 'meter' })
          .expect(201),
      ).id;
    const s = await variant('s', 'S');
    const m = await variant('m', 'M');
    const tela = await material('tela', 'Tela');
    const hilo = await material('hilo', 'Hilo');
    const addMaterial = (materialId: string, quantity: number) =>
      owner.agent
        .post('/api/v1/material-movements')
        .send({
          materialId,
          branchId: owner.branchId,
          direction: 'in',
          quantity,
          reason: 'purchase',
        })
        .expect(201);
    await addMaterial(tela, telaStock);
    await addMaterial(hilo, 50);
    for (const id of [s, m]) {
      await owner.agent
        .put(`/api/v1/recipes/${id}`)
        .send({
          lines: [
            { materialId: tela, quantityPerUnit: 1.25 },
            { materialId: hilo, quantityPerUnit: 0.1 },
          ],
        })
        .expect(200);
    }

    return { ...owner, variants: { s, m }, materials: { tela, hilo } };
  }

  const materialStock = async (owner: Owner, materialId: string) =>
    json<{ totalStock: number }>(
      await owner.agent.get(`/api/v1/materials/${materialId}`).expect(200),
    ).totalStock;

  const variantStock = async (owner: Owner, variantId: string) =>
    json<{ data: { variantId: string; quantity: number }[] }>(
      await owner.agent.get('/api/v1/inventory/stock?pageSize=100').expect(200),
    ).data.find((row) => row.variantId === variantId)?.quantity;

  const plan = (
    owner: Owner,
    items: { variantId: string; quantity: number }[],
  ) =>
    owner.agent
      .post('/api/v1/production-orders')
      .send({ branchId: owner.branchId, items });

  it('manages recipes per variant', async () => {
    const t = await setup('rcp');
    const recipe = json<{
      lines: { materialName: string; quantityPerUnit: number }[];
    }>(await t.agent.get(`/api/v1/recipes/${t.variants.s}`).expect(200));
    expect(recipe.lines.map((l) => l.materialName)).toEqual(['Hilo', 'Tela']);

    await t.agent
      .put(`/api/v1/recipes/${t.variants.s}`)
      .send({ lines: [{ materialId: t.materials.tela, quantityPerUnit: 0 }] })
      .expect(400);
    await t.agent
      .put(`/api/v1/recipes/${t.variants.s}`)
      .send({
        lines: [
          { materialId: t.materials.tela, quantityPerUnit: 1 },
          { materialId: t.materials.tela, quantityPerUnit: 2 },
        ],
      })
      .expect(400);
    await t.agent
      .put(`/api/v1/recipes/${t.variants.s}`)
      .send({
        lines: [
          {
            materialId: '3f6f4d0e-6f6e-4a64-9a39-0d4f6f0f9c11',
            quantityPerUnit: 1,
          },
        ],
      })
      .expect(404);

    const listed = json<{
      data: { variantId: string; lines: { materialName: string }[] }[];
      meta: { total: number };
    }>(await t.agent.get('/api/v1/recipes').expect(200));
    expect(listed.data.map((row) => row.variantId)).toContain(t.variants.s);
    expect(
      listed.data
        .find((row) => row.variantId === t.variants.s)
        ?.lines.map((l) => l.materialName),
    ).toEqual(['Hilo', 'Tela']);
    await t.agent
      .get('/api/v1/recipes?search=zzz-no-match')
      .expect(200)
      .expect((res) =>
        expect(json<{ data: unknown[] }>(res).data).toHaveLength(0),
      );

    await t.agent
      .put(`/api/v1/recipes/${t.variants.s}`)
      .send({ lines: [] })
      .expect(200);
    expect(
      json<{ data: { variantId: string }[] }>(
        await t.agent.get('/api/v1/recipes').expect(200),
      ).data.map((row) => row.variantId),
    ).not.toContain(t.variants.s);
    expect(
      json<{ lines: unknown[] }>(
        await t.agent.get(`/api/v1/recipes/${t.variants.s}`).expect(200),
      ).lines,
    ).toHaveLength(0);
  });

  it('runs the full cycle: plan, start (consumes materials), complete (stock in, defects)', async () => {
    const t = await setup('cyc');
    const order = json<ProductionBody>(
      await plan(t, [
        { variantId: t.variants.s, quantity: 10 },
        { variantId: t.variants.m, quantity: 4 },
      ]).expect(201),
    );
    expect(order.status).toBe('planned');

    // Planned orders are editable; items are replaced as a whole.
    const edited = json<ProductionBody>(
      await t.agent
        .patch(`/api/v1/production-orders/${order.id}`)
        .send({
          items: [
            { variantId: t.variants.s, quantity: 10 },
            { variantId: t.variants.m, quantity: 5 },
          ],
          notes: 'Lote 1',
        })
        .expect(200),
    );
    expect(edited.items).toHaveLength(2);

    const started = json<ProductionBody>(
      await t.agent
        .post(`/api/v1/production-orders/${order.id}/start`)
        .expect(200),
    );
    expect(started.status).toBe('in_progress');
    // 15 units: tela 18.75, hilo 1.5
    expect(await materialStock(t, t.materials.tela)).toBe(81.25);
    expect(await materialStock(t, t.materials.hilo)).toBe(48.5);
    expect(
      started.consumptions.map((c) => c.quantity).sort((a, b) => a - b),
    ).toEqual([1.5, 18.75]);

    await t.agent
      .post(`/api/v1/production-orders/${order.id}/start`)
      .expect(409);
    await t.agent
      .patch(`/api/v1/production-orders/${order.id}`)
      .send({ notes: 'x' })
      .expect(409);

    const [itemS, itemM] = [
      started.items.find((i) => i.variantId === t.variants.s),
      started.items.find((i) => i.variantId === t.variants.m),
    ];
    const complete = (
      items: { itemId: string; produced: number; defective?: number }[],
    ) =>
      t.agent
        .post(`/api/v1/production-orders/${order.id}/complete`)
        .send({ items });

    await complete([{ itemId: itemS?.id ?? '', produced: 10 }]).expect(422); // missing item
    await complete([
      { itemId: itemS?.id ?? '', produced: 9, defective: 2 },
      { itemId: itemM?.id ?? '', produced: 5 },
    ]).expect(422); // 9 + 2 > 10
    expect(await variantStock(t, t.variants.s)).toBe(0);

    const done = json<ProductionBody>(
      await complete([
        { itemId: itemS?.id ?? '', produced: 8, defective: 2 },
        { itemId: itemM?.id ?? '', produced: 5 },
      ]).expect(200),
    );
    expect(done.status).toBe('completed');
    expect(done.items.find((i) => i.variantId === t.variants.s)).toMatchObject({
      quantityProduced: 8,
      quantityDefective: 2,
    });
    // Only good garments enter stock; defects are recorded but not stocked.
    expect(await variantStock(t, t.variants.s)).toBe(8);
    expect(await variantStock(t, t.variants.m)).toBe(5);

    await complete([]).expect(400);
    await t.agent
      .post(`/api/v1/production-orders/${order.id}/cancel`)
      .expect(409);

    const audited = await ctx.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.tenantId, t.tenantId),
          eq(auditLog.action, 'production.completed'),
        ),
      );
    expect(audited).toHaveLength(1);

    const list = json<{ data: { id: string }[] }>(
      await t.agent
        .get('/api/v1/production-orders?status=completed')
        .expect(200),
    );
    expect(list.data.map((o) => o.id)).toEqual([order.id]);
  });

  it('refuses to start without enough material and changes nothing', async () => {
    const t = await setup('low', 10);
    const order = json<ProductionBody>(
      await plan(t, [{ variantId: t.variants.s, quantity: 20 }]).expect(201),
    );

    const refused = await t.agent
      .post(`/api/v1/production-orders/${order.id}/start`)
      .expect(409);
    expect(JSON.stringify(refused.body)).toContain('Tela');
    expect(await materialStock(t, t.materials.tela)).toBe(10);
    expect(await materialStock(t, t.materials.hilo)).toBe(50);
    const detail = json<ProductionBody>(
      await t.agent.get(`/api/v1/production-orders/${order.id}`).expect(200),
    );
    expect(detail.status).toBe('planned');
    expect(detail.consumptions).toHaveLength(0);
  });

  it('returns the consumed materials when an order in progress is cancelled', async () => {
    const t = await setup('can');
    const order = json<ProductionBody>(
      await plan(t, [{ variantId: t.variants.s, quantity: 8 }]).expect(201),
    );
    await t.agent
      .post(`/api/v1/production-orders/${order.id}/start`)
      .expect(200);
    expect(await materialStock(t, t.materials.tela)).toBe(90);

    const cancelled = json<ProductionBody>(
      await t.agent
        .post(`/api/v1/production-orders/${order.id}/cancel`)
        .expect(200),
    );
    expect(cancelled.status).toBe('cancelled');
    expect(await materialStock(t, t.materials.tela)).toBe(100);
    expect(await materialStock(t, t.materials.hilo)).toBe(50);
    await t.agent
      .post(`/api/v1/production-orders/${order.id}/cancel`)
      .expect(409);

    const planned = json<ProductionBody>(
      await plan(t, [{ variantId: t.variants.m, quantity: 1 }]).expect(201),
    );
    await t.agent
      .post(`/api/v1/production-orders/${planned.id}/cancel`)
      .expect(200);
    expect(await materialStock(t, t.materials.tela)).toBe(100);
  });

  it('serializes concurrent starts so material is never overdrawn', async () => {
    const t = await setup('race', 30);
    const make = async () =>
      json<ProductionBody>(
        await plan(t, [{ variantId: t.variants.s, quantity: 16 }]).expect(201),
      );
    const [one, two] = [await make(), await make()]; // each needs 20 tela

    const results = await Promise.all([
      t.agent.post(`/api/v1/production-orders/${one.id}/start`),
      t.agent.post(`/api/v1/production-orders/${two.id}/start`),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    expect(await materialStock(t, t.materials.tela)).toBe(10);
  });

  it('validates input, isolates tenants and enforces roles', async () => {
    const a = await setup('iso-a');
    const b = await setup('iso-b');
    const order = json<ProductionBody>(
      await plan(a, [{ variantId: a.variants.s, quantity: 2 }]).expect(201),
    );

    await plan(a, []).expect(400);
    await plan(a, [{ variantId: a.variants.s, quantity: 0 }]).expect(400);
    await plan(a, [
      { variantId: a.variants.s, quantity: 1 },
      { variantId: a.variants.s, quantity: 1 },
    ]).expect(400);

    await b.agent.get(`/api/v1/production-orders/${order.id}`).expect(404);
    await b.agent
      .post(`/api/v1/production-orders/${order.id}/start`)
      .expect(404);
    await b.agent
      .post(`/api/v1/production-orders/${order.id}/cancel`)
      .expect(404);
    await b.agent.get(`/api/v1/recipes/${a.variants.s}`).expect(404);
    expect(
      json<{ data: { variantId: string }[] }>(
        await b.agent.get('/api/v1/recipes').expect(200),
      ).data.map((row) => row.variantId),
    ).not.toContain(a.variants.s);
    await plan(b, [{ variantId: a.variants.s, quantity: 1 }]).expect(404);
    await b.agent
      .post('/api/v1/production-orders')
      .send({
        branchId: a.branchId,
        items: [{ variantId: b.variants.s, quantity: 1 }],
      })
      .expect(404);

    const production = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'prod', ['production'])).email,
    );
    await production.get('/api/v1/production-orders').expect(200);
    await production
      .post(`/api/v1/production-orders/${order.id}/start`)
      .expect(200);
    const sales = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'sales', ['sales'])).email,
    );
    await sales.get('/api/v1/production-orders').expect(200);
    await sales
      .post('/api/v1/production-orders')
      .send({
        branchId: a.branchId,
        items: [{ variantId: a.variants.s, quantity: 1 }],
      })
      .expect(403);
    const delivery = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'deliv', ['delivery'])).email,
    );
    await delivery.get('/api/v1/production-orders').expect(403);
  });
});
