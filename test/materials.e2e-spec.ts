import {
  addMember,
  createTestApp,
  registerOwner,
  signInAgent,
  type TestContext,
} from './support/test-app.js';

interface Body<T> {
  body: T;
}
const json = <T>(response: Body<unknown>) => response.body as T;

describe('Suppliers and raw materials (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('manages suppliers, paginates, filters and soft-deletes', async () => {
    const { agent } = await registerOwner(ctx, 'sup');

    const created = json<{ id: string; name: string }>(
      await agent
        .post('/api/v1/suppliers')
        .send({ name: 'Telas del Sur', email: 'VENTAS@Telas.test' })
        .expect(201),
    );
    await agent
      .post('/api/v1/suppliers')
      .send({ name: 'Hilos SA' })
      .expect(201);

    const filtered = json<{ data: { id: string }[]; meta: { total: number } }>(
      await agent.get('/api/v1/suppliers?q=telas').expect(200),
    );
    expect(filtered.data.map((s) => s.id)).toEqual([created.id]);
    expect(filtered.meta.total).toBe(1);

    const updated = json<{ phone: string }>(
      await agent
        .patch(`/api/v1/suppliers/${created.id}`)
        .send({ phone: '555-0101' })
        .expect(200),
    );
    expect(updated.phone).toBe('555-0101');
    await agent.patch(`/api/v1/suppliers/${created.id}`).send({}).expect(400);

    await agent.delete(`/api/v1/suppliers/${created.id}`).expect(204);
    await agent.get(`/api/v1/suppliers/${created.id}`).expect(404);
  });

  it('isolates suppliers and materials between businesses and enforces roles', async () => {
    const a = await registerOwner(ctx, 'iso-a');
    const b = await registerOwner(ctx, 'iso-b');

    const supplier = json<{ id: string }>(
      await a.agent
        .post('/api/v1/suppliers')
        .send({ name: 'Proveedor A' })
        .expect(201),
    );
    const material = json<{ id: string }>(
      await a.agent
        .post('/api/v1/materials')
        .send({ code: 'tela-1', name: 'Tela', unit: 'meter' })
        .expect(201),
    );

    await b.agent.get(`/api/v1/suppliers/${supplier.id}`).expect(404);
    await b.agent.delete(`/api/v1/suppliers/${supplier.id}`).expect(404);
    await b.agent.get(`/api/v1/materials/${material.id}`).expect(404);
    await b.agent
      .post('/api/v1/materials')
      .send({ code: 'x1', name: 'Xx', unit: 'unit', supplierId: supplier.id })
      .expect(404);
    await b.agent
      .post('/api/v1/material-movements')
      .send({
        materialId: material.id,
        branchId: b.branchId,
        direction: 'in',
        quantity: 1,
        reason: 'purchase',
      })
      .expect(404);
    // The same code is free in another business.
    await b.agent
      .post('/api/v1/materials')
      .send({ code: 'tela-1', name: 'Tela B', unit: 'meter' })
      .expect(201);

    const sales = await addMember(ctx, a.tenantId, 'sales', ['sales']);
    const salesAgent = await signInAgent(ctx.app, sales.email);
    await salesAgent.get('/api/v1/materials').expect(403);
    await salesAgent.get('/api/v1/suppliers').expect(403);
    await salesAgent
      .post('/api/v1/material-movements')
      .send({
        materialId: material.id,
        branchId: a.branchId,
        direction: 'in',
        quantity: 1,
        reason: 'purchase',
      })
      .expect(403);

    const production = await addMember(ctx, a.tenantId, 'prod', ['production']);
    const productionAgent = await signInAgent(ctx.app, production.email);
    await productionAgent.get('/api/v1/materials').expect(200);
  });

  it('rejects duplicate codes and invalid input', async () => {
    const { agent } = await registerOwner(ctx, 'mat');
    const input = { code: 'hilo-1', name: 'Hilo negro', unit: 'unit' };

    const created = json<{ code: string; minStock: number }>(
      await agent.post('/api/v1/materials').send(input).expect(201),
    );
    expect(created.code).toBe('HILO-1');
    expect(created.minStock).toBe(0);

    await agent.post('/api/v1/materials').send(input).expect(409);
    await agent
      .post('/api/v1/materials')
      .send({ ...input, code: 'otro', unit: 'yard' })
      .expect(400);
    await agent
      .post('/api/v1/materials')
      .send({ ...input, code: 'neg', unitCostCents: -5 })
      .expect(400);
    await agent
      .post('/api/v1/materials')
      .send({ ...input, code: 'flt', unitCostCents: 10.5 })
      .expect(400);
  });

  it('tracks stock per branch, blocks negatives and reports low-stock alerts', async () => {
    const { agent, branchId } = await registerOwner(ctx, 'stk');
    const second = json<{ id: string }>(
      await agent
        .post('/api/v1/branches')
        .send({ name: 'Sede 2', code: 'dos' })
        .expect(201),
    );
    const material = json<{ id: string }>(
      await agent
        .post('/api/v1/materials')
        .send({ code: 'tela', name: 'Tela', unit: 'meter', minStock: 5 })
        .expect(201),
    );
    const move = (
      direction: 'in' | 'out',
      quantity: number,
      branch = branchId,
    ) =>
      agent.post('/api/v1/material-movements').send({
        materialId: material.id,
        branchId: branch,
        direction,
        quantity,
        reason: direction === 'in' ? 'purchase' : 'consumption',
      });

    // Never stocked: it already counts as depleted in both branches.
    const initial = json<{ data: { level: string; branchId: string }[] }>(
      await agent.get('/api/v1/materials/alerts').expect(200),
    );
    expect(initial.data.map((a) => a.level)).toEqual(['out', 'out']);

    await move('out', 1).expect(409);

    const entry = json<{ stockAfter: number }>(
      await move('in', 10.5).expect(201),
    );
    expect(entry.stockAfter).toBe(10.5);
    await move('out', 10.6).expect(409);
    const exit = json<{ stockAfter: number }>(await move('out', 6).expect(201));
    expect(exit.stockAfter).toBe(4.5);

    const detail = json<{
      totalStock: number;
      stock: { branchId: string; quantity: number }[];
    }>(await agent.get(`/api/v1/materials/${material.id}`).expect(200));
    expect(detail.totalStock).toBe(4.5);
    expect(detail.stock.find((s) => s.branchId === branchId)?.quantity).toBe(
      4.5,
    );
    expect(detail.stock.find((s) => s.branchId === second.id)?.quantity).toBe(
      0,
    );

    const alerts = json<{
      data: { branchId: string; level: string; quantity: number }[];
    }>(await agent.get('/api/v1/materials/alerts').expect(200));
    expect(alerts.data.find((a) => a.branchId === branchId)).toMatchObject({
      level: 'low',
      quantity: 4.5,
    });

    await agent
      .post('/api/v1/material-movements')
      .send({
        materialId: material.id,
        branchId,
        direction: 'in',
        quantity: 0.0001,
        reason: 'purchase',
      })
      .expect(400);
    await move('in', 0).expect(400);

    const history = json<{ meta: { total: number } }>(
      await agent
        .get(
          `/api/v1/material-movements?materialId=${material.id}&direction=out`,
        )
        .expect(200),
    );
    expect(history.meta.total).toBe(1);
  });

  it('compensates movements with a reversal instead of editing them', async () => {
    const { agent, branchId } = await registerOwner(ctx, 'rev');
    const material = json<{ id: string }>(
      await agent
        .post('/api/v1/materials')
        .send({ code: 'cierre', name: 'Cierre', unit: 'unit' })
        .expect(201),
    );
    const record = (direction: 'in' | 'out', quantity: number) =>
      agent.post('/api/v1/material-movements').send({
        materialId: material.id,
        branchId,
        direction,
        quantity,
        reason: direction === 'in' ? 'purchase' : 'consumption',
      });

    const entry = json<{ id: string }>(await record('in', 10).expect(201));
    const exit = json<{ id: string }>(await record('out', 4).expect(201));

    // Reversing the entry would leave -4: refused, and nothing is recorded.
    await agent
      .post(`/api/v1/material-movements/${entry.id}/reverse`)
      .send({})
      .expect(409);

    const reversal = json<{
      id: string;
      direction: string;
      reason: string;
      reversesMovementId: string;
      stockAfter: number;
    }>(
      await agent
        .post(`/api/v1/material-movements/${exit.id}/reverse`)
        .send({ note: 'Error de captura' })
        .expect(201),
    );
    expect(reversal).toMatchObject({
      direction: 'in',
      reason: 'reversal',
      reversesMovementId: exit.id,
      stockAfter: 10,
    });

    await agent
      .post(`/api/v1/material-movements/${exit.id}/reverse`)
      .send({})
      .expect(409);
    await agent
      .post(`/api/v1/material-movements/${reversal.id}/reverse`)
      .send({})
      .expect(422);
    await agent
      .post(
        '/api/v1/material-movements/3f6f4d0e-6f6e-4a64-9a39-0d4f6f0f9c11/reverse',
      )
      .send({})
      .expect(404);

    // There is no endpoint to edit or delete a movement.
    await agent
      .patch(`/api/v1/material-movements/${exit.id}`)
      .send({})
      .expect(404);
    await agent.delete(`/api/v1/material-movements/${exit.id}`).expect(404);
  });

  it('never lets concurrent exits push the stock below zero', async () => {
    const { agent, branchId } = await registerOwner(ctx, 'race');
    const material = json<{ id: string }>(
      await agent
        .post('/api/v1/materials')
        .send({ code: 'race', name: 'Race', unit: 'unit' })
        .expect(201),
    );
    const record = (direction: 'in' | 'out', quantity: number) =>
      agent.post('/api/v1/material-movements').send({
        materialId: material.id,
        branchId,
        direction,
        quantity,
        reason: direction === 'in' ? 'purchase' : 'consumption',
      });
    await record('in', 10).expect(201);

    const results = await Promise.all([record('out', 6), record('out', 6)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409,
    ]);

    const detail = json<{ totalStock: number }>(
      await agent.get(`/api/v1/materials/${material.id}`).expect(200),
    );
    expect(detail.totalStock).toBe(4);
  });
});
