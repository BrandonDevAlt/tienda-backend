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

interface OrderBody {
  id: string;
  number: number | null;
  status: string;
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  paymentStatus: string;
  items: {
    id: string;
    variantId: string;
    quantity: number;
    description: string;
  }[];
}

describe('Sales orders (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  /** A business with one model in sizes S and M (price 2500), L (price 3000) and stock. */
  async function setup(label: string, stock = { S: 10, M: 10, L: 10 }) {
    const owner = await registerOwner(ctx, label);
    const product = json<{ id: string }>(
      await owner.agent
        .post('/api/v1/products')
        .send({ name: 'Camiseta' })
        .expect(201),
    );
    const other = json<{ id: string }>(
      await owner.agent
        .post('/api/v1/products')
        .send({ name: 'Short' })
        .expect(201),
    );
    const makeVariant = async (
      productId: string,
      sku: string,
      size: string,
      price: number,
    ) =>
      json<{ id: string }>(
        await owner.agent
          .post(`/api/v1/products/${productId}/variants`)
          .send({ sku, size, color: 'rojo', priceCents: price })
          .expect(201),
      ).id;
    const variants = {
      S: await makeVariant(product.id, `${label}-s`, 'S', 2500),
      M: await makeVariant(product.id, `${label}-m`, 'M', 2500),
      L: await makeVariant(product.id, `${label}-l`, 'L', 3000),
      short: await makeVariant(other.id, `${label}-sh`, 'M', 2500),
    };
    for (const [size, quantity] of Object.entries(stock)) {
      if (quantity > 0) {
        await owner.agent
          .post('/api/v1/inventory/movements')
          .send({
            variantId: variants[size as 'S' | 'M' | 'L'],
            branchId: owner.branchId,
            direction: 'in',
            quantity,
            reason: 'production',
          })
          .expect(201);
      }
    }
    await owner.agent
      .post('/api/v1/inventory/movements')
      .send({
        variantId: variants.short,
        branchId: owner.branchId,
        direction: 'in',
        quantity: 5,
        reason: 'production',
      })
      .expect(201);

    return { ...owner, variants };
  }

  const stockOf = async (owner: Owner, variantId: string) => {
    const stock = json<{ data: { variantId: string; quantity: number }[] }>(
      await owner.agent.get('/api/v1/inventory/stock?pageSize=100').expect(200),
    );
    return stock.data.find((row) => row.variantId === variantId)?.quantity;
  };

  const createOrder = (
    owner: Owner,
    items: { variantId: string; quantity: number }[],
    extra: Record<string, unknown> = {},
  ) =>
    owner.agent
      .post('/api/v1/orders')
      .send({ branchId: owner.branchId, items, ...extra });

  it('creates a draft with totals and rejects a discount above the subtotal', async () => {
    const t = await setup('tot');
    const customer = json<{ id: string }>(
      await t.agent
        .post('/api/v1/customers')
        .send({ name: 'Ana Pérez' })
        .expect(201),
    );

    const order = json<OrderBody>(
      await createOrder(
        t,
        [
          { variantId: t.variants.S, quantity: 2 },
          { variantId: t.variants.L, quantity: 1 },
        ],
        { customerId: customer.id, discountCents: 500 },
      ).expect(201),
    );
    expect(order).toMatchObject({
      status: 'draft',
      number: null,
      subtotalCents: 8000,
      discountCents: 500,
      totalCents: 7500,
      paymentStatus: 'unpaid',
    });
    expect(order.items.map((i) => i.description)[0]).toContain(
      'Camiseta · S · rojo',
    );

    await createOrder(t, [{ variantId: t.variants.S, quantity: 1 }], {
      discountCents: 2501,
    }).expect(422);
    await createOrder(t, [{ variantId: t.variants.S, quantity: 0 }]).expect(
      400,
    );
    await createOrder(t, []).expect(400);
    await createOrder(t, [
      { variantId: t.variants.S, quantity: 1 },
      { variantId: t.variants.S, quantity: 2 },
    ]).expect(400);

    // Editing a draft recalculates; the discount can never exceed the new subtotal.
    const edited = json<OrderBody>(
      await t.agent
        .patch(`/api/v1/orders/${order.id}`)
        .send({
          items: [{ variantId: t.variants.M, quantity: 1 }],
          discountCents: 100,
        })
        .expect(200),
    );
    expect(edited).toMatchObject({ subtotalCents: 2500, totalCents: 2400 });
    await t.agent
      .patch(`/api/v1/orders/${order.id}`)
      .send({ discountCents: 9999 })
      .expect(422);
    await t.agent.patch(`/api/v1/orders/${order.id}`).send({}).expect(400);
  });

  it('confirms: sequential receipt number, stock discount and an internal receipt', async () => {
    const t = await setup('cnf');
    const first = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.S, quantity: 3 }]).expect(
        201,
      ),
    );
    await t.agent.get(`/api/v1/orders/${first.id}/receipt`).expect(409);

    const confirmed = json<OrderBody>(
      await t.agent.post(`/api/v1/orders/${first.id}/confirm`).expect(200),
    );
    expect(confirmed).toMatchObject({ status: 'confirmed', number: 1 });
    expect(await stockOf(t, t.variants.S)).toBe(7);

    const receipt = json<{
      receiptNumber: string;
      legend: string;
      totalCents: number;
      items: unknown[];
      business: string;
    }>(await t.agent.get(`/api/v1/orders/${first.id}/receipt`).expect(200));
    expect(receipt).toMatchObject({
      receiptNumber: 'N.º 000001',
      totalCents: 7500,
      legend: 'Comprobante interno sin validez tributaria',
    });
    expect(receipt.items).toHaveLength(1);

    // A confirmed order is frozen and cannot be confirmed twice.
    await t.agent.post(`/api/v1/orders/${first.id}/confirm`).expect(409);
    await t.agent
      .patch(`/api/v1/orders/${first.id}`)
      .send({ discountCents: 1 })
      .expect(409);

    // A refused confirmation (no stock) consumes no number and moves no stock.
    const tooBig = json<OrderBody>(
      await createOrder(t, [
        { variantId: t.variants.M, quantity: 4 },
        { variantId: t.variants.S, quantity: 8 },
      ]).expect(201),
    );
    await t.agent.post(`/api/v1/orders/${tooBig.id}/confirm`).expect(409);
    expect(await stockOf(t, t.variants.M)).toBe(10);
    expect(await stockOf(t, t.variants.S)).toBe(7);

    const second = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.M, quantity: 1 }]).expect(
        201,
      ),
    );
    const secondConfirmed = json<OrderBody>(
      await t.agent.post(`/api/v1/orders/${second.id}/confirm`).expect(200),
    );
    expect(secondConfirmed.number).toBe(2);

    const audited = await ctx.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.tenantId, t.tenantId),
          eq(auditLog.action, 'order.confirmed'),
        ),
      );
    expect(audited).toHaveLength(2);
  });

  it('registers payments up to the balance and gates delivery on payment or authorization', async () => {
    const t = await setup('pay');
    const order = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.S, quantity: 2 }]).expect(
        201,
      ),
    );
    const pay = (amountCents: number) =>
      t.agent
        .post(`/api/v1/orders/${order.id}/payments`)
        .send({ amountCents, method: 'cash' });

    await pay(1000).expect(409); // a draft cannot be charged
    await t.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(200);
    await t.agent.post(`/api/v1/orders/${order.id}/deliver`).expect(409); // unpaid

    const partial = json<OrderBody>(await pay(2000).expect(201));
    expect(partial).toMatchObject({
      paidCents: 2000,
      balanceCents: 3000,
      paymentStatus: 'partial',
    });
    await pay(3001).expect(409); // above the balance
    await pay(0).expect(400);
    await t.agent.post(`/api/v1/orders/${order.id}/deliver`).expect(409);

    const sales = await signInAgent(
      ctx.app,
      (await addMember(ctx, t.tenantId, 'sales', ['sales'])).email,
    );
    await sales
      .post(`/api/v1/orders/${order.id}/deliver-authorized`)
      .expect(403);

    const admin = await signInAgent(
      ctx.app,
      (await addMember(ctx, t.tenantId, 'admin', ['admin'])).email,
    );
    const delivered = json<OrderBody>(
      await admin
        .post(`/api/v1/orders/${order.id}/deliver-authorized`)
        .expect(200),
    );
    expect(delivered.status).toBe('delivered');
    const withBalance = await ctx.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.tenantId, t.tenantId),
          eq(auditLog.action, 'order.delivered_with_balance'),
        ),
      );
    expect(withBalance).toHaveLength(1);

    // A fully paid order is delivered by the regular endpoint (delivery role).
    const paid = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.M, quantity: 1 }]).expect(
        201,
      ),
    );
    await t.agent.post(`/api/v1/orders/${paid.id}/confirm`).expect(200);
    await t.agent
      .post(`/api/v1/orders/${paid.id}/payments`)
      .send({ amountCents: 2500, method: 'card', reference: 'AUTH-1' })
      .expect(201);
    const delivery = await signInAgent(
      ctx.app,
      (await addMember(ctx, t.tenantId, 'deliv', ['delivery'])).email,
    );
    await delivery.post(`/api/v1/orders/${paid.id}/deliver`).expect(200);
    await delivery.post(`/api/v1/orders/${paid.id}/deliver`).expect(409);
    await delivery
      .post('/api/v1/orders')
      .send({ branchId: t.branchId, items: [] })
      .expect(403);

    const byPayment = json<{ data: { id: string }[] }>(
      await t.agent.get('/api/v1/orders?paymentStatus=partial').expect(200),
    );
    expect(byPayment.data.map((o) => o.id)).toEqual([order.id]);
  });

  it('cancels a confirmed order returning the stock, unless it has payments', async () => {
    const t = await setup('can');
    const order = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.S, quantity: 4 }]).expect(
        201,
      ),
    );
    await t.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(200);
    expect(await stockOf(t, t.variants.S)).toBe(6);

    const cancelled = json<OrderBody>(
      await t.agent.post(`/api/v1/orders/${order.id}/cancel`).expect(200),
    );
    expect(cancelled.status).toBe('cancelled');
    expect(await stockOf(t, t.variants.S)).toBe(10);
    await t.agent.post(`/api/v1/orders/${order.id}/cancel`).expect(409);
    await t.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(409);

    const charged = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.S, quantity: 1 }]).expect(
        201,
      ),
    );
    await t.agent.post(`/api/v1/orders/${charged.id}/confirm`).expect(200);
    await t.agent
      .post(`/api/v1/orders/${charged.id}/payments`)
      .send({ amountCents: 500, method: 'cash' })
      .expect(201);
    await t.agent.post(`/api/v1/orders/${charged.id}/cancel`).expect(409);
    expect(await stockOf(t, t.variants.S)).toBe(9);

    const draft = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.S, quantity: 1 }]).expect(
        201,
      ),
    );
    await t.agent.post(`/api/v1/orders/${draft.id}/cancel`).expect(200);
    expect(await stockOf(t, t.variants.S)).toBe(9);
  });

  it('exchanges size or color without letting stock go negative', async () => {
    const t = await setup('exc', { S: 10, M: 1, L: 10 });
    const order = json<OrderBody>(
      await createOrder(t, [{ variantId: t.variants.S, quantity: 3 }]).expect(
        201,
      ),
    );
    const item = order.items[0]?.id ?? '';
    const exchange = (body: Record<string, unknown>) =>
      t.agent
        .post(`/api/v1/orders/${order.id}/exchanges`)
        .send({ orderItemId: item, ...body });

    await exchange({ newVariantId: t.variants.M, quantity: 1 }).expect(409); // draft
    await t.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(200);
    expect(await stockOf(t, t.variants.S)).toBe(7);

    await exchange({ newVariantId: t.variants.M, quantity: 2 }).expect(409); // M has 1
    expect(await stockOf(t, t.variants.S)).toBe(7);
    expect(await stockOf(t, t.variants.M)).toBe(1);

    await exchange({ newVariantId: t.variants.L, quantity: 1 }).expect(422); // other price
    await exchange({ newVariantId: t.variants.short, quantity: 1 }).expect(422); // other model
    await exchange({ newVariantId: t.variants.S, quantity: 1 }).expect(422); // same variant

    const done = json<{ exchanges: { quantity: number }[] }>(
      await exchange({
        newVariantId: t.variants.M,
        quantity: 1,
        note: 'Talla chica',
      }).expect(201),
    );
    expect(done.exchanges).toHaveLength(1);
    expect(await stockOf(t, t.variants.S)).toBe(8);
    expect(await stockOf(t, t.variants.M)).toBe(0);

    // Only the 3 sold units can be swapped, in total.
    await exchange({ newVariantId: t.variants.M, quantity: 3 }).expect(409);
    await t.agent
      .post(`/api/v1/orders/${order.id}/exchanges`)
      .send({
        orderItemId: '3f6f4d0e-6f6e-4a64-9a39-0d4f6f0f9c11',
        newVariantId: t.variants.M,
        quantity: 1,
      })
      .expect(404);

    const history = json<{ data: { reason: string }[] }>(
      await t.agent
        .get(`/api/v1/inventory/movements?variantId=${t.variants.M}`)
        .expect(200),
    );
    expect(history.data.map((m) => m.reason)).toContain('sale');
  });

  it('replays POST /orders with the same Idempotency-Key without duplicating', async () => {
    const t = await setup('idem');
    const send = (key: string) =>
      t.agent
        .post('/api/v1/orders')
        .set('Idempotency-Key', key)
        .send({
          branchId: t.branchId,
          items: [{ variantId: t.variants.S, quantity: 1 }],
        });

    const first = json<OrderBody>(await send('key-12345678').expect(201));
    const replay = json<OrderBody>(await send('key-12345678').expect(201));
    expect(replay.id).toBe(first.id);

    const both = await Promise.all([
      send('key-concurrent-1'),
      send('key-concurrent-1'),
    ]);
    expect(new Set(both.map((r) => json<OrderBody>(r).id)).size).toBe(1);

    const list = json<{ meta: { total: number } }>(
      await t.agent.get('/api/v1/orders').expect(200),
    );
    expect(list.meta.total).toBe(2);

    await send('short').expect(400);
  });

  it('isolates orders between businesses and rejects foreign references', async () => {
    const a = await setup('iso-a');
    const b = await setup('iso-b');
    const customer = json<{ id: string }>(
      await a.agent
        .post('/api/v1/customers')
        .send({ name: 'Cliente A' })
        .expect(201),
    );
    const order = json<OrderBody>(
      await createOrder(a, [{ variantId: a.variants.S, quantity: 1 }]).expect(
        201,
      ),
    );

    await b.agent.get(`/api/v1/orders/${order.id}`).expect(404);
    await b.agent
      .patch(`/api/v1/orders/${order.id}`)
      .send({ notes: 'x' })
      .expect(404);
    await b.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(404);
    await b.agent.post(`/api/v1/orders/${order.id}/cancel`).expect(404);
    await b.agent
      .post(`/api/v1/orders/${order.id}/payments`)
      .send({ amountCents: 1, method: 'cash' })
      .expect(404);
    await b.agent.get(`/api/v1/orders/${order.id}/receipt`).expect(404);
    await b.agent.get(`/api/v1/customers/${customer.id}`).expect(404);

    await createOrder(b, [{ variantId: a.variants.S, quantity: 1 }]).expect(
      404,
    );
    await createOrder(b, [{ variantId: b.variants.S, quantity: 1 }], {
      customerId: customer.id,
    }).expect(404);
    await b.agent
      .post('/api/v1/orders')
      .send({
        branchId: a.branchId,
        items: [{ variantId: b.variants.S, quantity: 1 }],
      })
      .expect(404);

    const listB = json<{ data: unknown[] }>(
      await b.agent.get('/api/v1/orders').expect(200),
    );
    expect(listB.data).toHaveLength(0);

    const production = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'prod', ['production'])).email,
    );
    await production.get('/api/v1/orders').expect(403);
    await production.get('/api/v1/customers').expect(403);
  });

  it('never oversells under concurrent confirmations', async () => {
    const t = await setup('race', { S: 10, M: 0, L: 0 });
    const make = async () =>
      json<OrderBody>(
        await createOrder(t, [{ variantId: t.variants.S, quantity: 6 }]).expect(
          201,
        ),
      );
    const [one, two] = [await make(), await make()];

    const results = await Promise.all([
      t.agent.post(`/api/v1/orders/${one.id}/confirm`),
      t.agent.post(`/api/v1/orders/${two.id}/confirm`),
    ]);
    expect(results.map((r) => r.status).sort((x, y) => x - y)).toEqual([
      200, 409,
    ]);
    expect(await stockOf(t, t.variants.S)).toBe(4);

    // Confirming the same order twice at once deducts the stock once.
    const solo = await make();
    const twice = await Promise.all([
      t.agent.post(`/api/v1/orders/${solo.id}/confirm`),
      t.agent.post(`/api/v1/orders/${solo.id}/confirm`),
    ]);
    expect(twice.map((r) => r.status).sort((x, y) => x - y)).toContain(409);
  });
});
