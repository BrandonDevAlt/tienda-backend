import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';
import {
  manualMovementReasons,
  movementListSchema,
  movementTextFields,
  searchTerm,
  stockDirections,
} from '../../shared/common/stock.schemas.js';

const booleanQuery = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

export const stockFilterSchema = paginationSchema.extend({
  q: searchTerm,
  branchId: z.uuid().optional().meta(doc('Filtra por sede')),
  productId: z.uuid().optional().meta(doc('Filtra por modelo')),
  size: z
    .string()
    .trim()
    .toUpperCase()
    .min(1)
    .max(16)
    .optional()
    .meta(doc('Filtra por talla', 'M')),
  color: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(40)
    .optional()
    .meta(doc('Filtra por color', 'azul')),
  lowStock: booleanQuery
    .optional()
    .meta(
      doc(
        '`true` solo lo que está en o bajo el mínimo; `false` solo lo que está por encima',
        'true',
      ),
    ),
});

export const alertsSchema = stockFilterSchema.omit({ lowStock: true });

export const recordMovementSchema = z
  .object({
    variantId: z.uuid().meta(doc('Variante (id de `GET /variants`)')),
    branchId: z
      .uuid()
      .meta(doc('Sede donde se mueve el stock (id de `GET /branches`)')),
    direction: z
      .enum(stockDirections)
      .meta(
        doc('`in` suma stock, `out` lo resta (no puede quedar negativo)', 'in'),
      ),
    quantity: z
      .number()
      .int()
      .positive()
      .max(1_000_000)
      .meta(doc('Unidades (entero mayor que 0)', 10)),
    reason: z
      .enum(manualMovementReasons)
      .meta(
        doc(
          'Motivo: `production` producto terminado, `purchase` compra de reventa, `sale` venta, `return` devolución, `adjustment` ajuste de inventario',
          'production',
        ),
      ),
    ...movementTextFields,
  })
  .meta(
    model(
      'RecordInventoryMovement',
      'Entrada o salida de producto terminado en una sede. Los movimientos no se editan: se revierten',
      {
        variantId: '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f',
        branchId: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        direction: 'in',
        quantity: 10,
        reason: 'production',
        reference: 'LOTE-001',
      },
    ),
  );

export const listMovementsSchema = movementListSchema.extend({
  variantId: z.uuid().optional().meta(doc('Filtra por variante')),
});

export type StockFilter = Omit<
  z.infer<typeof stockFilterSchema>,
  'page' | 'pageSize'
>;
export type RecordMovementInput = z.infer<typeof recordMovementSchema>;
export type ListMovementsFilter = Omit<
  z.infer<typeof listMovementsSchema>,
  'page' | 'pageSize'
>;
