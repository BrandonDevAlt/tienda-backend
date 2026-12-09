import { computeTotals, paymentStatus, receiptLabel } from './orders.rules.js';

describe('computeTotals', () => {
  const lines = [
    { quantity: 2, unitPriceCents: 2500 },
    { quantity: 1, unitPriceCents: 1000 },
  ];

  it('sums the lines and subtracts the discount', () => {
    expect(computeTotals(lines, 500)).toEqual({
      ok: true,
      subtotalCents: 6000,
      discountCents: 500,
      totalCents: 5500,
    });
  });

  it('allows a discount equal to the subtotal (total 0) but never a negative total', () => {
    expect(computeTotals(lines, 6000)).toMatchObject({
      ok: true,
      totalCents: 0,
    });
    expect(computeTotals(lines, 6001)).toEqual({
      ok: false,
      error: 'discount_exceeds_subtotal',
    });
  });

  it('rejects amounts that overflow the integer column', () => {
    expect(
      computeTotals([{ quantity: 100_000, unitPriceCents: 2_000_000_000 }], 0),
    ).toEqual({ ok: false, error: 'amount_too_large' });
  });
});

describe('paymentStatus', () => {
  it('derives unpaid, partial and paid', () => {
    expect(paymentStatus(1000, 0)).toBe('unpaid');
    expect(paymentStatus(1000, 400)).toBe('partial');
    expect(paymentStatus(1000, 1000)).toBe('paid');
    expect(paymentStatus(0, 0)).toBe('paid');
  });
});

describe('receiptLabel', () => {
  it('zero-pads the sequential number', () => {
    expect(receiptLabel(7)).toBe('N.º 000007');
  });
});
