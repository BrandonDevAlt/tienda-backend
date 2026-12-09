import { z } from 'zod';
import { paginationSchema } from './pagination.js';

export const stockDirections = ['in', 'out'] as const;

/** `reversal` is produced only by the reverse endpoint, never sent directly. */
export const manualMovementReasons = [
  'purchase',
  'consumption',
  'production',
  'sale',
  'return',
  'adjustment',
] as const;

export const movementTextFields = {
  reference: z.string().trim().min(1).max(120).optional(),
  note: z.string().trim().min(1).max(500).optional(),
};

export const movementListSchema = paginationSchema.extend({
  branchId: z.uuid().optional(),
  direction: z.enum(stockDirections).optional(),
});

export const reverseMovementSchema = z.object({
  note: z.string().trim().min(1).max(500).optional(),
});

export const searchTerm = z.string().trim().min(1).max(100).optional();

/** Escapes `%`, `_` and `\` so user input is matched literally by ILIKE. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export const idParamSchema = z.object({ id: z.uuid() });
