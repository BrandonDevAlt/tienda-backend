import {
  checkCompletion,
  materialNeeds,
  productionReference,
} from './production.rules.js';

describe('production rules', () => {
  const recipes = [
    { variantId: 'a', materialId: 'tela', quantityPerUnit: 1.25 },
    { variantId: 'a', materialId: 'hilo', quantityPerUnit: 0.1 },
    { variantId: 'b', materialId: 'tela', quantityPerUnit: 1.5 },
  ];

  it('sums needs per material across variants', () => {
    const needs = materialNeeds(
      [
        { variantId: 'a', quantity: 10 },
        { variantId: 'b', quantity: 2 },
        { variantId: 'sin-receta', quantity: 5 },
      ],
      recipes,
    );

    expect(needs).toEqual([
      { materialId: 'tela', quantity: 15.5 },
      { materialId: 'hilo', quantity: 1 },
    ]);
  });

  it('returns nothing when no variant has a recipe', () => {
    expect(materialNeeds([{ variantId: 'x', quantity: 3 }], recipes)).toEqual(
      [],
    );
  });

  it('avoids floating point noise', () => {
    const [need] = materialNeeds(
      [{ variantId: 'a', quantity: 3 }],
      [{ variantId: 'a', materialId: 'm', quantityPerUnit: 0.1 }],
    );

    expect(need?.quantity).toBe(0.3);
  });

  it('validates completion reports', () => {
    const planned = [
      { id: 'i1', quantityPlanned: 10 },
      { id: 'i2', quantityPlanned: 5 },
    ];

    expect(
      checkCompletion(planned, [
        { itemId: 'i1', produced: 8, defective: 2 },
        { itemId: 'i2', produced: 0, defective: 0 },
      ]),
    ).toEqual({ ok: true });
    expect(
      checkCompletion(planned, [{ itemId: 'i1', produced: 10, defective: 0 }]),
    ).toEqual({ ok: false, error: 'missing_item' });
    expect(
      checkCompletion(planned, [
        { itemId: 'i1', produced: 9, defective: 2 },
        { itemId: 'i2', produced: 1, defective: 0 },
      ]),
    ).toEqual({ ok: false, error: 'exceeds_planned' });
    expect(
      checkCompletion(planned, [
        { itemId: 'zz', produced: 1, defective: 0 },
        { itemId: 'i1', produced: 1, defective: 0 },
        { itemId: 'i2', produced: 1, defective: 0 },
      ]),
    ).toEqual({ ok: false, error: 'unknown_item' });
  });

  it('builds a short reference', () => {
    expect(productionReference('0f1e2d3c-aaaa-bbbb-cccc-000000000000')).toBe(
      'OP-0F1E2D3C',
    );
  });
});
