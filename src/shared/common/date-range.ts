import { z } from 'zod';
import { doc } from './api-meta.js';

const DAY_MS = 86_400_000;
const MAX_DAYS = 366;

export interface DateRange {
  /** Inclusive start, UTC midnight. */
  start: Date;
  /** Exclusive end: UTC midnight after the last requested day. */
  end: Date;
}

/** `from`/`to` are inclusive calendar days (YYYY-MM-DD) in UTC; both optional. */
export const dateRangeFields = {
  from: z.iso
    .date()
    .optional()
    .meta(
      doc(
        'Primer día del período (AAAA-MM-DD, UTC, inclusivo); por defecto hace 30 días',
        '2026-12-01',
      ),
    ),
  to: z.iso
    .date()
    .optional()
    .meta(
      doc(
        'Último día del período (AAAA-MM-DD, UTC, inclusivo); por defecto hoy. Máximo 366 días de rango',
        '2026-12-31',
      ),
    ),
};

export type RangeResult =
  | { ok: true; range: DateRange }
  | { ok: false; error: 'inverted' | 'too_long' };

/** Defaults to the last 30 days, today included. */
export function resolveRange(
  from: string | undefined,
  to: string | undefined,
  now: Date = new Date(),
): RangeResult {
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const last = to ? Date.parse(`${to}T00:00:00.000Z`) : today;
  const first = from ? Date.parse(`${from}T00:00:00.000Z`) : last - 29 * DAY_MS;
  if (first > last) {
    return { ok: false, error: 'inverted' };
  }
  if ((last - first) / DAY_MS + 1 > MAX_DAYS) {
    return { ok: false, error: 'too_long' };
  }

  return {
    ok: true,
    range: { start: new Date(first), end: new Date(last + DAY_MS) },
  };
}
