import { z } from 'zod';
import { doc } from './api-meta.js';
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
  reference: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .meta(
      doc(
        'Origen libre del movimiento (factura, nº de pedido, lote)',
        'FAC-0012',
      ),
    ),
  note: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .meta(doc('Nota u observación', 'Compra mensual a proveedor')),
};

export const movementListSchema = paginationSchema.extend({
  branchId: z
    .uuid()
    .optional()
    .meta(doc('Filtra por sede (id de `GET /branches`)')),
  direction: z
    .enum(stockDirections)
    .optional()
    .meta(doc('`in` = entrada, `out` = salida', 'in')),
});

export const reverseMovementSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .meta(doc('Motivo de la reversa', 'Carga duplicada por error')),
});

export const searchTerm = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .optional()
  .meta(doc('Texto a buscar (sin distinguir mayúsculas)', 'ana'));

/** Escapes `%`, `_` and `\` so user input is matched literally by ILIKE. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export const idParamSchema = z.object({
  id: z
    .uuid()
    .meta(
      doc(
        'Identificador (UUID) del recurso',
        '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
      ),
    ),
});
