import { z } from 'zod';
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
  branchId: z.uuid().optional(),
  productId: z.uuid().optional(),
  size: z.string().trim().toUpperCase().min(1).max(16).optional(),
  color: z.string().trim().toLowerCase().min(1).max(40).optional(),
  lowStock: booleanQuery.optional(),
});

export const alertsSchema = stockFilterSchema.omit({ lowStock: true });

export const recordMovementSchema = z.object({
  variantId: z.uuid(),
  branchId: z.uuid(),
  direction: z.enum(stockDirections),
  quantity: z.number().int().positive().max(1_000_000),
  reason: z.enum(manualMovementReasons),
  ...movementTextFields,
});

export const listMovementsSchema = movementListSchema.extend({
  variantId: z.uuid().optional(),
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
