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

describe('Finance and reports (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  /**
   * One sale of 2 × 2500 fully paid, one rent expense of 1000 and one
   * production order of 10 units consuming 1 unit of material at 200 each:
   * income 5000 − expenses 1000 − materials 2000 = 2000.
   */
  async function scenario(label: string) {
    const owner = await registerOwner(ctx, label);
    const { agent, branchId } = owner;
    const product = json<{ id: string }>(
      await agent
        .post('/api/v1/products')
        .send({ name: 'Camiseta' })
        .expect(201),
    );
    const variantId = json<{ id: string }>(
      await agent
        .post(`/api/v1/products/${product.id}/variants`)
        .send({
          sku: `${label}-s`,
          size: 'S',
          color: 'azul',
          priceCents: 2500,
          minStock: 5,
        })
        .expect(201),
    ).id;
    const materialId = json<{ id: string }>(
      await agent
        .post('/api/v1/materials')
        .send({
          code: `${label}-tela`,
          name: 'Tela',
          unit: 'meter',
          unitCostCents: 200,
          minStock: 50,
        })
        .expect(201),
    ).id;
    await agent
      .post('/api/v1/material-movements')
      .send({
        materialId,
        branchId,
        direction: 'in',
        quantity: 100,
        reason: 'purchase',
      })
      .expect(201);
    await agent
      .post('/api/v1/inventory/movements')
      .send({
        variantId,
        branchId,
        direction: 'in',
        quantity: 20,
        reason: 'production',
      })
      .expect(201);

    // Sale, fully paid.
    const order = json<{ id: string }>(
      await agent
        .post('/api/v1/orders')
        .send({ branchId, items: [{ variantId, quantity: 2 }] })
        .expect(201),
    );
    await agent.post(`/api/v1/orders/${order.id}/confirm`).expect(200);
    await agent
      .post(`/api/v1/orders/${order.id}/payments`)
      .send({ amountCents: 5000, method: 'cash' })
      .expect(201);

    // Expense.
    await agent
      .post('/api/v1/expenses')
      .send({
        category: 'rent',
        description: 'Alquiler del local',
        amountCents: 1000,
      })
      .expect(201);

    // Production consuming material.
    await agent
      .put(`/api/v1/recipes/${variantId}`)
      .send({ lines: [{ materialId, quantityPerUnit: 1 }] })
      .expect(200);
    const production = json<{ id: string }>(
      await agent
        .post('/api/v1/production-orders')
        .send({ branchId, items: [{ variantId, quantity: 10 }] })
        .expect(201),
    );
    const started = json<{ materialCostCents: number }>(
      await agent
        .post(`/api/v1/production-orders/${production.id}/start`)
        .expect(200),
    );
    expect(started.materialCostCents).toBe(2000);

    return { ...owner, variantId, materialId };
  }

  it('records expenses, voids them and never edits or deletes', async () => {
    const t = await registerOwner(ctx, 'exp');
    const created = json<{ id: string; voidedAt: string | null }>(
      await t.agent
        .post('/api/v1/expenses')
        .send({
          category: 'services',
          description: 'Luz',
          amountCents: 4500,
          branchId: t.branchId,
          occurredAt: '2026-12-01T10:00:00.000Z',
        })
        .expect(201),
    );
    expect(created.voidedAt).toBeNull();

    await t.agent
      .post('/api/v1/expenses')
      .send({ category: 'rent', description: 'x', amountCents: 100 })
      .expect(400);
    await t.agent
      .post('/api/v1/expenses')
      .send({ category: 'rent', description: 'Alquiler', amountCents: 0 })
      .expect(400);
    await t.agent
      .post('/api/v1/expenses')
      .send({ category: 'food', description: 'Almuerzo', amountCents: 10 })
      .expect(400);
    await t.agent
      .post('/api/v1/expenses')
      .send({
        category: 'rent',
        description: 'Alquiler',
        amountCents: 100,
        branchId: '3f6f4d0e-6f6e-4a64-9a39-0d4f6f0f9c11',
      })
      .expect(404);

    const filtered = json<{ data: { id: string }[] }>(
      await t.agent
        .get('/api/v1/expenses?from=2026-12-01&to=2026-12-01&category=services')
        .expect(200),
    );
    expect(filtered.data.map((e) => e.id)).toEqual([created.id]);
    await t.agent
      .get('/api/v1/expenses?from=2026-12-02&to=2026-12-01')
      .expect(422);

    await t.agent
      .patch(`/api/v1/expenses/${created.id}`)
      .send({ amountCents: 1 })
      .expect(404);
    await t.agent.delete(`/api/v1/expenses/${created.id}`).expect(404);

    const voided = json<{ voidedAt: string | null }>(
      await t.agent.post(`/api/v1/expenses/${created.id}/void`).expect(200),
    );
    expect(voided.voidedAt).not.toBeNull();
    await t.agent.post(`/api/v1/expenses/${created.id}/void`).expect(409);
    expect(
      json<{ data: unknown[] }>(
        await t.agent.get('/api/v1/expenses').expect(200),
      ).data,
    ).toHaveLength(0);
    expect(
      json<{ data: unknown[] }>(
        await t.agent.get('/api/v1/expenses?includeVoided=true').expect(200),
      ).data,
    ).toHaveLength(1);

    const actions = (
      await ctx.db
        .select({ action: auditLog.action })
        .from(auditLog)
        .where(and(eq(auditLog.tenantId, t.tenantId)))
    ).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining(['expense.recorded', 'expense.voided']),
    );
  });

  it('computes sales, profit, inventory and operations from the recorded data', async () => {
    const t = await scenario('rep');

    const sales = json<{
      orders: number;
      totalCents: number;
      collectedCents: number;
      series: { period: string; orders: number; totalCents: number }[];
      topProducts: { units: number; totalCents: number }[];
    }>(await t.agent.get('/api/v1/reports/sales').expect(200));
    expect(sales).toMatchObject({
      orders: 1,
      totalCents: 5000,
      collectedCents: 5000,
    });
    expect(sales.series).toHaveLength(1);
    expect(sales.series[0]).toMatchObject({ orders: 1, totalCents: 5000 });
    expect(sales.topProducts[0]).toMatchObject({ units: 2, totalCents: 5000 });
    const monthly = json<{ series: { period: string }[] }>(
      await t.agent.get('/api/v1/reports/sales?groupBy=month').expect(200),
    );
    expect(monthly.series[0]?.period).toMatch(/^\d{4}-\d{2}$/);

    const profit = json<{
      incomeCents: number;
      expensesCents: number;
      materialCostCents: number;
      profitCents: number;
      expensesByCategory: { category: string; amountCents: number }[];
    }>(await t.agent.get('/api/v1/reports/profit').expect(200));
    expect(profit).toMatchObject({
      incomeCents: 5000,
      expensesCents: 1000,
      materialCostCents: 2000,
      profitCents: 2000,
    });
    expect(profit.expensesByCategory).toEqual([
      { category: 'rent', amountCents: 1000 },
    ]);

    // A voided expense leaves the profit calculation.
    const rent = json<{ data: { id: string }[] }>(
      await t.agent.get('/api/v1/expenses').expect(200),
    ).data[0];
    await t.agent.post(`/api/v1/expenses/${rent?.id}/void`).expect(200);
    expect(
      json<{ profitCents: number }>(
        await t.agent.get('/api/v1/reports/profit').expect(200),
      ).profitCents,
    ).toBe(3000);

    // Cancelling the production order returns the material and its cost.
    const inProgress = json<{ data: { id: string }[] }>(
      await t.agent
        .get('/api/v1/production-orders?status=in_progress')
        .expect(200),
    ).data[0];
    await t.agent
      .post(`/api/v1/production-orders/${inProgress?.id}/cancel`)
      .expect(200);
    expect(
      json<{ materialCostCents: number; profitCents: number }>(
        await t.agent.get('/api/v1/reports/profit').expect(200),
      ),
    ).toMatchObject({ materialCostCents: 0, profitCents: 5000 });

    // Outside the period everything is zero.
    expect(
      json<{ orders: number; totalCents: number }>(
        await t.agent
          .get('/api/v1/reports/sales?from=2020-01-01&to=2020-01-31')
          .expect(200),
      ),
    ).toMatchObject({ orders: 0, totalCents: 0 });

    const inventory = json<{
      variants: { variants: number; units: number; belowMin: number };
      materials: { materials: number; belowMin: number };
    }>(await t.agent.get('/api/v1/reports/inventory').expect(200));
    expect(inventory.variants).toMatchObject({
      variants: 1,
      units: 18,
      belowMin: 0,
    });
    // 100 on hand, 100 back after the cancellation, minimum 50: not below.
    expect(inventory.materials).toMatchObject({ materials: 1, belowMin: 0 });

    const operations = json<{
      orders: Record<string, number>;
      pendingPayments: {
        confirmedOrders: number;
        balanceCents: number;
        confirmedWithoutDelivery: number;
      };
      deliveries: Record<string, number>;
      production: Record<string, number>;
    }>(await t.agent.get('/api/v1/reports/operations').expect(200));
    expect(operations.orders).toMatchObject({
      draft: 0,
      confirmed: 1,
      delivered: 0,
    });
    expect(operations.pendingPayments).toMatchObject({
      confirmedOrders: 1,
      balanceCents: 0,
      confirmedWithoutDelivery: 1,
    });
    expect(operations.production).toMatchObject({
      planned: 0,
      in_progress: 0,
      cancelled: 1,
    });
    expect(operations.deliveries).toMatchObject({ pending: 0, delivered: 0 });
  });

  it('reports pending balances and low stock', async () => {
    const t = await registerOwner(ctx, 'bal');
    const product = json<{ id: string }>(
      await t.agent
        .post('/api/v1/products')
        .send({ name: 'Short' })
        .expect(201),
    );
    const variantId = json<{ id: string }>(
      await t.agent
        .post(`/api/v1/products/${product.id}/variants`)
        .send({
          sku: 'bal-s',
          size: 'M',
          color: 'negro',
          priceCents: 3000,
          minStock: 5,
        })
        .expect(201),
    ).id;
    await t.agent
      .post('/api/v1/inventory/movements')
      .send({
        variantId,
        branchId: t.branchId,
        direction: 'in',
        quantity: 4,
        reason: 'production',
      })
      .expect(201);
    const order = json<{ id: string }>(
      await t.agent
        .post('/api/v1/orders')
        .send({ branchId: t.branchId, items: [{ variantId, quantity: 1 }] })
        .expect(201),
    );
    await t.agent.post(`/api/v1/orders/${order.id}/confirm`).expect(200);
    await t.agent
      .post(`/api/v1/orders/${order.id}/payments`)
      .send({ amountCents: 1000, method: 'card' })
      .expect(201);

    const operations = json<{
      pendingPayments: { partial: number; balanceCents: number };
    }>(await t.agent.get('/api/v1/reports/operations').expect(200));
    expect(operations.pendingPayments).toMatchObject({
      partial: 1,
      balanceCents: 2000,
    });
    const inventory = json<{ variants: { belowMin: number; units: number } }>(
      await t.agent.get('/api/v1/reports/inventory').expect(200),
    );
    expect(inventory.variants).toMatchObject({ belowMin: 1, units: 3 });
  });

  it('validates the period, isolates tenants and enforces roles', async () => {
    const a = await scenario('iso-a');
    const b = await registerOwner(ctx, 'iso-b');

    await a.agent
      .get('/api/v1/reports/sales?from=2026-12-02&to=2026-12-01')
      .expect(422);
    await a.agent
      .get('/api/v1/reports/profit?from=2024-01-01&to=2026-12-01')
      .expect(422);
    await a.agent.get('/api/v1/reports/sales?from=nope').expect(400);
    await a.agent.get('/api/v1/reports/sales?groupBy=year').expect(400);

    expect(
      json<{ orders: number; totalCents: number }>(
        await b.agent.get('/api/v1/reports/sales').expect(200),
      ),
    ).toMatchObject({ orders: 0, totalCents: 0 });
    expect(
      json<{ incomeCents: number; profitCents: number }>(
        await b.agent.get('/api/v1/reports/profit').expect(200),
      ),
    ).toMatchObject({ incomeCents: 0, profitCents: 0 });
    expect(
      json<{ data: unknown[] }>(
        await b.agent.get('/api/v1/expenses').expect(200),
      ).data,
    ).toHaveLength(0);
    const expense = json<{ data: { id: string }[] }>(
      await a.agent.get('/api/v1/expenses').expect(200),
    ).data[0];
    await b.agent.get(`/api/v1/expenses/${expense?.id}`).expect(404);
    await b.agent.post(`/api/v1/expenses/${expense?.id}/void`).expect(404);

    const sales = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'sales', ['sales'])).email,
    );
    await sales.get('/api/v1/reports/sales').expect(200);
    await sales.get('/api/v1/reports/operations').expect(200);
    await sales.get('/api/v1/reports/profit').expect(403);
    await sales.get('/api/v1/expenses').expect(403);

    const production = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'prod', ['production'])).email,
    );
    await production.get('/api/v1/reports/inventory').expect(200);
    await production.get('/api/v1/reports/sales').expect(403);
    await production.get('/api/v1/reports/profit').expect(403);

    const delivery = await signInAgent(
      ctx.app,
      (await addMember(ctx, a.tenantId, 'deliv', ['delivery'])).email,
    );
    await delivery.get('/api/v1/reports/operations').expect(403);
    await delivery.get('/api/v1/reports/inventory').expect(403);
  });
});
