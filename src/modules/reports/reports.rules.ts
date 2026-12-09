export interface ProfitInput {
  incomeCents: number;
  expensesCents: number;
  materialCostCents: number;
}

/**
 * Estimated profit (PRODUCT.md rule 10): cash collected, minus operating
 * expenses, minus the raw material consumed by production.
 */
export function estimateProfit({
  incomeCents,
  expensesCents,
  materialCostCents,
}: ProfitInput) {
  const costsCents = expensesCents + materialCostCents;

  return {
    incomeCents,
    expensesCents,
    materialCostCents,
    costsCents,
    profitCents: incomeCents - costsCents,
  };
}
