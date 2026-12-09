import { resolveRange } from './date-range.js';

describe('resolveRange', () => {
  const now = new Date('2026-12-09T15:30:00.000Z');

  it('defaults to the last 30 days including today', () => {
    const result = resolveRange(undefined, undefined, now);

    expect(result).toEqual({
      ok: true,
      range: {
        start: new Date('2026-11-10T00:00:00.000Z'),
        end: new Date('2026-12-10T00:00:00.000Z'),
      },
    });
  });

  it('treats both bounds as inclusive days', () => {
    const result = resolveRange('2026-12-01', '2026-12-01', now);

    expect(result).toEqual({
      ok: true,
      range: {
        start: new Date('2026-12-01T00:00:00.000Z'),
        end: new Date('2026-12-02T00:00:00.000Z'),
      },
    });
  });

  it('rejects inverted and overly long ranges', () => {
    expect(resolveRange('2026-12-02', '2026-12-01', now)).toEqual({
      ok: false,
      error: 'inverted',
    });
    expect(resolveRange('2025-01-01', '2026-12-01', now)).toEqual({
      ok: false,
      error: 'too_long',
    });
    expect(resolveRange('2026-01-01', '2026-12-31', now).ok).toBe(true);
  });
});
