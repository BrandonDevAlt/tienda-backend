export const MAX_AMOUNT_CENTS = 2_000_000_000;

export interface PricedLine {
  quantity: number;
  unitPriceCents: number;
}

export type TotalsError = 'discount_exceeds_subtotal' | 'amount_too_large';

export type TotalsResult =
  | {
      ok: true;
      subtotalCents: number;
      discountCents: number;
      totalCents: number;
    }
  | { ok: false; error: TotalsError };

/** Total = sum of lines - discount; the discount can never exceed the subtotal (rules 8 and 13). */
export function computeTotals(
  lines: readonly PricedLine[],
  discountCents: number,
): TotalsResult {
  const subtotalCents = lines.reduce(
    (sum, line) => sum + line.quantity * line.unitPriceCents,
    0,
  );
  if (subtotalCents > MAX_AMOUNT_CENTS) {
    return { ok: false, error: 'amount_too_large' };
  }
  if (discountCents > subtotalCents) {
    return { ok: false, error: 'discount_exceeds_subtotal' };
  }

  return {
    ok: true,
    subtotalCents,
    discountCents,
    totalCents: subtotalCents - discountCents,
  };
}

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export function paymentStatus(
  totalCents: number,
  paidCents: number,
): PaymentStatus {
  if (paidCents >= totalCents) {
    return 'paid';
  }

  return paidCents > 0 ? 'partial' : 'unpaid';
}

export function receiptLabel(number: number): string {
  return `N.º ${String(number).padStart(6, '0')}`;
}
