export interface RecipeLine {
  variantId: string;
  materialId: string;
  quantityPerUnit: number;
}

export interface PlannedItem {
  variantId: string;
  quantity: number;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Materials needed for the whole order, summed per material (variants without a recipe add nothing). */
export function materialNeeds(
  items: PlannedItem[],
  recipes: RecipeLine[],
): { materialId: string; quantity: number }[] {
  const totals = new Map<string, number>();
  for (const item of items) {
    for (const line of recipes) {
      if (line.variantId !== item.variantId) {
        continue;
      }
      totals.set(
        line.materialId,
        (totals.get(line.materialId) ?? 0) +
          line.quantityPerUnit * item.quantity,
      );
    }
  }

  return [...totals.entries()]
    .map(([materialId, quantity]) => ({
      materialId,
      quantity: round3(quantity),
    }))
    .filter((need) => need.quantity > 0);
}

export type CompletionCheck =
  | { ok: true }
  | { ok: false; error: 'missing_item' | 'unknown_item' | 'exceeds_planned' };

/** Every item must be reported once, and produced + defective cannot exceed what was planned. */
export function checkCompletion(
  planned: { id: string; quantityPlanned: number }[],
  reported: { itemId: string; produced: number; defective: number }[],
): CompletionCheck {
  const byId = new Map(planned.map((item) => [item.id, item.quantityPlanned]));
  const seen = new Set<string>();
  for (const line of reported) {
    const quantity = byId.get(line.itemId);
    if (quantity === undefined) {
      return { ok: false, error: 'unknown_item' };
    }
    if (line.produced + line.defective > quantity) {
      return { ok: false, error: 'exceeds_planned' };
    }
    seen.add(line.itemId);
  }

  return seen.size === planned.length
    ? { ok: true }
    : { ok: false, error: 'missing_item' };
}

/** Short, human-friendly reference used in stock movements. */
export function productionReference(id: string): string {
  return `OP-${id.slice(0, 8).toUpperCase()}`;
}

/** Cost in whole cents of a material quantity (quantities carry 3 decimals). */
export function consumptionCost(
  quantity: number,
  unitCostCents: number,
): number {
  return Math.round(quantity * unitCostCents);
}
