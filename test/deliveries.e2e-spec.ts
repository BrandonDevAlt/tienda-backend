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

interface DeliveryBody {
  id: string;
  status: string;
  courierId: string | null;
  address: string | null;
  receivedBy: string | null;
}

interface OrderBody {
  id: string;
  status: string;
  totalCents: number;
}

describe('Deliveries (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function setup(label: string) {
    const owner = await registerOwner(ctx, label);
    const product = json<{ id: string }>(
      await owner.agent
        .post('/api/v1/products')
        .send({ name: 'Camiseta' })
        .expect(201),
    );
    const variantId = json<{ id: string }>(
      await owner.agent
        .post(`/api/v1/products/${product.id}/variants`)
        .send({ sku: `${label}-s`, size: 'S', color: 'azul', priceCents: 2500 })
        .expect(201),
    ).id;
    await owner.agent
      .post('/api/v1/inventory/movements')
      .send({
        variantId,
        branchId: owner.branchId,
        direction: 'in',
        quantity: 50,
        reason: 'production',
      })
      .expect(201);
    const customer = json<{ id: string }>(
      await owner.agent
        .post('/api/v1/customers')
        .send({ name: 'Ana Pérez', address: 'Av. Central 100' })
        .expect(201),
    );
    const courierUser = await addMember(ctx, owner.tenantId, 'courier', [
      'delivery',
    ]);
    const courier = await signInAgent(ctx.app, courierUser.email);
    const otherCourier = await signInAgent(
      ctx.app,
      (await addMember(ctx, owner.tenantId, 'courier2', ['delivery'])).email,
    );
    const couriers = json<{ data: { userId: string; email: string }[] }>(
      await owner.agent.get('/api/v1/deliveries/couriers').expect(200),
    ).data;
    const courierId =
      couriers.find((c) => c.email === courierUser.email)?.userId ?? '';

    return {
      ...owner,
      variantId,
      customerId: customer.id,
      courier,
      otherCourier,
      courierId,
    };
  }

  type Setup = Awaited<ReturnType<typeof setup>>;

  /** A confirmed order of 2 × 2500; `payCents` is paid up front. */
  async function confirmedOrder(t: Setup, payCents = 5000) {
    const order = json<OrderBody>(
      await t.agent
        .post('/api/v1/orders')
        .send({
          branchId: t.branchId,
          customerId: t.customerId,
          items: [{ variantId: t.variantId, quantity: 2 }],
        })
        .expect(201),
    );
    await t.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(200);
    if (payCents > 0) {
      await t.agent
        .post(`/api/v1/orders/${order.id}/payments`)
        .send({ amountCents: payCents, method: 'cash' })
        .expect(201);
    }

    return order;
  }

  const create = (t: Owner, body: Record<string, unknown>) =>
    t.agent.post('/api/v1/deliveries').send(body);

  it('delivers an order only after reception is confirmed', async () => {
    const t = await setup('flow');
    const order = await confirmedOrder(t);

    // A draft order cannot be dispatched.
    const draft = json<OrderBody>(
      await t.agent
        .post('/api/v1/orders')
        .send({
          branchId: t.branchId,
          items: [{ variantId: t.variantId, quantity: 1 }],
        })
        .expect(201),
    );
    await create(t, { orderId: draft.id }).expect(409);

    const delivery = json<DeliveryBody>(
      await create(t, { orderId: order.id, route: 'Ruta Norte' }).expect(201),
    );
    expect(delivery).toMatchObject({
      status: 'pending',
      address: 'Av. Central 100',
    });
    await create(t, { orderId: order.id }).expect(409); // one live delivery per order

    // Nothing moves without a courier, and the courier of another delivery cannot act.
    await t.agent
      .post(`/api/v1/deliveries/${delivery.id}/dispatch`)
      .expect(409);
    const assigned = json<DeliveryBody>(
      await t.agent
        .patch(`/api/v1/deliveries/${delivery.id}`)
        .send({ courierId: t.courierId })
        .expect(200),
    );
    expect(assigned.status).toBe('assigned');
    await t.otherCourier
      .post(`/api/v1/deliveries/${delivery.id}/dispatch`)
      .expect(404);
    await t.otherCourier.get(`/api/v1/deliveries/${delivery.id}`).expect(404);

    // Rule 5: reception cannot be confirmed before the order is on its way.
    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/confirm`)
      .send({ receivedBy: 'Ana Pérez' })
      .expect(409);

    const dispatched = json<DeliveryBody>(
      await t.courier
        .post(`/api/v1/deliveries/${delivery.id}/dispatch`)
        .expect(200),
    );
    expect(dispatched.status).toBe('in_transit');
    await t.agent
      .patch(`/api/v1/deliveries/${delivery.id}`)
      .send({ route: 'x' })
      .expect(409);

    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/confirm`)
      .send({})
      .expect(400);
    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/confirm`)
      .send({ receivedBy: '' })
      .expect(400);
    expect(
      json<OrderBody>(
        await t.agent.get(`/api/v1/orders/${order.id}`).expect(200),
      ).status,
    ).toBe('confirmed');

    const confirmed = json<DeliveryBody>(
      await t.courier
        .post(`/api/v1/deliveries/${delivery.id}/confirm`)
        .send({ receivedBy: 'Ana Pérez', note: 'Entregado en portería' })
        .expect(200),
    );
    expect(confirmed).toMatchObject({
      status: 'delivered',
      receivedBy: 'Ana Pérez',
    });
    expect(
      json<OrderBody>(
        await t.agent.get(`/api/v1/orders/${order.id}`).expect(200),
      ).status,
    ).toBe('delivered');
    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/confirm`)
      .send({ receivedBy: 'Otra persona' })
      .expect(409);

    const actions = await ctx.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(eq(auditLog.tenantId, t.tenantId));
    const names = actions.map((a) => a.action);
    expect(names).toEqual(
      expect.arrayContaining([
        'delivery.dispatched',
        'delivery.confirmed',
        'order.delivered',
      ]),
    );
  });

  it('scopes couriers to their own deliveries', async () => {
    const t = await setup('scope');
    const [first, second] = [await confirmedOrder(t), await confirmedOrder(t)];
    const mine = json<DeliveryBody>(
      await create(t, { orderId: first.id, courierId: t.courierId }).expect(
        201,
      ),
    );
    await create(t, { orderId: second.id }).expect(201);

    const own = json<{ data: { id: string }[] }>(
      await t.courier.get('/api/v1/deliveries').expect(200),
    );
    expect(own.data.map((d) => d.id)).toEqual([mine.id]);
    const all = json<{ data: unknown[] }>(
      await t.agent.get('/api/v1/deliveries').expect(200),
    );
    expect(all.data).toHaveLength(2);

    // Couriers neither create nor assign.
    await t.courier
      .post('/api/v1/deliveries')
      .send({ orderId: second.id })
      .expect(403);
    await t.courier
      .patch(`/api/v1/deliveries/${mine.id}`)
      .send({ route: 'x' })
      .expect(403);
    await t.courier.get('/api/v1/deliveries/couriers').expect(403);
    // Assignment only accepts active delivery-role members.
    const salesUser = await addMember(ctx, t.tenantId, 'office', ['sales']);
    const third = await confirmedOrder(t);
    await create(t, { orderId: third.id, courierId: salesUser.userId }).expect(
      404,
    );
    await create(t, { orderId: third.id, courierId: t.courierId }).expect(201);
  });

  it('requires payment or an administrator to dispatch an order with balance', async () => {
    const t = await setup('bal');
    const order = await confirmedOrder(t, 1000);
    const delivery = json<DeliveryBody>(
      await create(t, { orderId: order.id, courierId: t.courierId }).expect(
        201,
      ),
    );

    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/dispatch`)
      .expect(409);
    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/dispatch-authorized`)
      .expect(403);
    const sales = await signInAgent(
      ctx.app,
      (await addMember(ctx, t.tenantId, 'sales', ['sales'])).email,
    );
    await sales
      .post(`/api/v1/deliveries/${delivery.id}/dispatch-authorized`)
      .expect(403);

    const admin = await signInAgent(
      ctx.app,
      (await addMember(ctx, t.tenantId, 'admin', ['admin'])).email,
    );
    await admin
      .post(`/api/v1/deliveries/${delivery.id}/dispatch-authorized`)
      .expect(200);
    await t.courier
      .post(`/api/v1/deliveries/${delivery.id}/confirm`)
      .send({ receivedBy: 'Ana Pérez' })
      .expect(200);

    const withBalance = await ctx.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.tenantId, t.tenantId),
          eq(auditLog.action, 'delivery.dispatched_with_balance'),
        ),
      );
    expect(withBalance).toHaveLength(1);
    const final = json<{ status: string; balanceCents: number }>(
      await t.agent.get(`/api/v1/orders/${order.id}`).expect(200),
    );
    expect(final).toMatchObject({ status: 'delivered', balanceCents: 4000 });
  });

  it('handles failed and cancelled deliveries and lets the order be rescheduled', async () => {
    const t = await setup('fail');
    const order = await confirmedOrder(t);
    const first = json<DeliveryBody>(
      await create(t, { orderId: order.id, courierId: t.courierId }).expect(
        201,
      ),
    );

    await t.courier
      .post(`/api/v1/deliveries/${first.id}/fail`)
      .send({ reason: 'x' })
      .expect(409); // not in transit
    await t.courier.post(`/api/v1/deliveries/${first.id}/dispatch`).expect(200);
    await t.courier
      .post(`/api/v1/deliveries/${first.id}/fail`)
      .send({})
      .expect(400);
    const failed = json<DeliveryBody>(
      await t.courier
        .post(`/api/v1/deliveries/${first.id}/fail`)
        .send({ reason: 'Cliente ausente' })
        .expect(200),
    );
    expect(failed.status).toBe('failed');
    expect(
      json<OrderBody>(
        await t.agent.get(`/api/v1/orders/${order.id}`).expect(200),
      ).status,
    ).toBe('confirmed');

    const second = json<DeliveryBody>(
      await create(t, { orderId: order.id }).expect(201),
    );
    await t.agent.post(`/api/v1/deliveries/${second.id}/cancel`).expect(200);
    await t.agent.post(`/api/v1/deliveries/${second.id}/cancel`).expect(409);
    await create(t, {
      orderId: order.id,
      scheduledFor: '2026-12-20T15:00:00.000Z',
    }).expect(201);
  });

  it('keeps deliveries isolated between businesses', async () => {
    const a = await setup('iso-a');
    const b = await setup('iso-b');
    const order = await confirmedOrder(a);
    const delivery = json<DeliveryBody>(
      await create(a, { orderId: order.id }).expect(201),
    );

    await create(b, { orderId: order.id }).expect(404);
    await b.agent.get(`/api/v1/deliveries/${delivery.id}`).expect(404);
    await b.agent
      .patch(`/api/v1/deliveries/${delivery.id}`)
      .send({ route: 'x' })
      .expect(404);
    await b.agent.post(`/api/v1/deliveries/${delivery.id}/cancel`).expect(404);
    await b.agent
      .post(`/api/v1/deliveries/${delivery.id}/dispatch`)
      .expect(404);
    await create(b, { orderId: order.id, courierId: a.courierId }).expect(404);
    const listB = json<{ data: unknown[] }>(
      await b.agent.get('/api/v1/deliveries').expect(200),
    );
    expect(listB.data).toHaveLength(0);

    const production = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'prod', ['production'])).email,
    );
    await production.get('/api/v1/deliveries').expect(403);
  });
});
