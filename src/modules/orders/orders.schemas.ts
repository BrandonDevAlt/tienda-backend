import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';
import { MAX_AMOUNT_CENTS } from './orders.rules.js';

const cents = z.number().int().min(0).max(MAX_AMOUNT_CENTS);
const note = z.string().trim().min(1).max(500);

const itemSchema = z.object({
  variantId: z.uuid(),
  quantity: z.number().int().min(1).max(100_000),
});

const itemsSchema = z
  .array(itemSchema)
  .min(1)
  .max(100)
  .refine(
    (items) =>
      new Set(items.map((item) => item.variantId)).size === items.length,
    { message: 'Cada variante debe aparecer una sola vez' },
  );

export const createOrderSchema = z.object({
  branchId: z.uuid(),
  customerId: z.uuid().optional(),
  discountCents: cents.default(0),
  notes: note.optional(),
  items: itemsSchema,
});

export const updateOrderSchema = z
  .object({
    branchId: z.uuid(),
    customerId: z.uuid().nullable(),
    discountCents: cents,
    notes: note.nullable(),
    items: itemsSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  });

export const orderStatuses = [
  'draft',
  'confirmed',
  'delivered',
  'cancelled',
] as const;

export const listOrdersSchema = paginationSchema.extend({
  status: z.enum(orderStatuses).optional(),
  customerId: z.uuid().optional(),
  branchId: z.uuid().optional(),
  paymentStatus: z.enum(['unpaid', 'partial', 'paid']).optional(),
});

export const paymentMethods = ['cash', 'card', 'transfer', 'other'] as const;

export const registerPaymentSchema = z.object({
  amountCents: z.number().int().min(1).max(MAX_AMOUNT_CENTS),
  method: z.enum(paymentMethods),
  reference: z.string().trim().min(1).max(120).optional(),
});

export const createExchangeSchema = z.object({
  orderItemId: z.uuid(),
  newVariantId: z.uuid(),
  quantity: z.number().int().min(1).max(100_000),
  note: note.optional(),
});

/** Optional replay protection for `POST /orders`. */
export const idempotencyKeySchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9._:-]{8,80}$/);

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;
export type ListOrdersFilter = Omit<
  z.infer<typeof listOrdersSchema>,
  'page' | 'pageSize'
>;
export type RegisterPaymentInput = z.infer<typeof registerPaymentSchema>;
export type CreateExchangeInput = z.infer<typeof createExchangeSchema>;
