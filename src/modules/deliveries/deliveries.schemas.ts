import { z } from 'zod';
import { paginationSchema } from '../../shared/common/pagination.js';

const route = z.string().trim().min(1).max(120);
const address = z.string().trim().min(1).max(300);
const scheduledFor = z.iso.datetime();

export const createDeliverySchema = z.object({
  orderId: z.uuid(),
  courierId: z.uuid().optional(),
  route: route.optional(),
  address: address.optional(),
  scheduledFor: scheduledFor.optional(),
});

/** `courierId: null` unassigns the courier and returns the delivery to pending. */
export const updateDeliverySchema = z
  .object({
    courierId: z.uuid().nullable(),
    route: route.nullable(),
    address: address.nullable(),
    scheduledFor: scheduledFor.nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo',
  });

export const confirmReceptionSchema = z.object({
  receivedBy: z.string().trim().min(2).max(120),
  note: z.string().trim().min(1).max(500).optional(),
});

export const failDeliverySchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

export const listDeliveriesSchema = paginationSchema.extend({
  status: z
    .enum([
      'pending',
      'assigned',
      'in_transit',
      'delivered',
      'failed',
      'cancelled',
    ])
    .optional(),
  courierId: z.uuid().optional(),
  orderId: z.uuid().optional(),
  branchId: z.uuid().optional(),
});

export type CreateDeliveryInput = z.infer<typeof createDeliverySchema>;
export type UpdateDeliveryInput = z.infer<typeof updateDeliverySchema>;
export type ConfirmReceptionInput = z.infer<typeof confirmReceptionSchema>;
export type FailDeliveryInput = z.infer<typeof failDeliverySchema>;
export type ListDeliveriesFilter = Omit<
  z.infer<typeof listDeliveriesSchema>,
  'page' | 'pageSize'
>;
