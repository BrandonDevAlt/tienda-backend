import { estimateProfit } from './reports.rules.js';

describe('estimateProfit', () => {
  it('subtracts expenses and material cost from income', () => {
    expect(
      estimateProfit({
        incomeCents: 100_000,
        expensesCents: 30_000,
        materialCostCents: 20_000,
      }),
    ).toEqual({
      incomeCents: 100_000,
      expensesCents: 30_000,
      materialCostCents: 20_000,
      costsCents: 50_000,
      profitCents: 50_000,
    });
  });

  it('can be negative', () => {
    expect(
      estimateProfit({
        incomeCents: 1000,
        expensesCents: 4000,
        materialCostCents: 0,
      }).profitCents,
    ).toBe(-3000);
  });
});
