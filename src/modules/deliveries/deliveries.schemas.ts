import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';

const route = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .meta(doc('Ruta o zona de reparto, texto libre', 'Ruta Norte'));
const address = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .meta(
    doc('Dirección de entrega; por defecto la del cliente', 'Av. Central 100'),
  );
const scheduledFor = z.iso
  .datetime()
  .meta(
    doc('Fecha y hora programadas (ISO 8601, UTC)', '2026-12-20T15:00:00.000Z'),
  );
const courierId = z
  .uuid()
  .meta(
    doc(
      'Repartidor: miembro con rol `delivery` (id de `GET /deliveries/couriers`)',
    ),
  );

export const createDeliverySchema = z
  .object({
    orderId: z
      .uuid()
      .meta(doc('Pedido **confirmado** a entregar (id de `GET /orders`)')),
    courierId: courierId.optional(),
    route: route.optional(),
    address: address.optional(),
    scheduledFor: scheduledFor.optional(),
  })
  .meta(
    model(
      'CreateDelivery',
      'Entrega de un pedido confirmado. Con `courierId` queda asignada; sin él, pendiente',
      {
        orderId: '6f7a8b9c-0d1e-4f2a-9b3c-4d5e6f7a8b9c',
        courierId: '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d',
        route: 'Ruta Norte',
        scheduledFor: '2026-12-20T15:00:00.000Z',
      },
    ),
  );

/** `courierId: null` unassigns the courier and returns the delivery to pending. */
export const updateDeliverySchema = z
  .object({
    courierId: courierId
      .nullable()
      .meta(
        doc('Repartidor; `null` lo desasigna y la entrega vuelve a pendiente'),
      ),
    route: route.nullable(),
    address: address.nullable(),
    scheduledFor: scheduledFor.nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Envía al menos un campo',
  })
  .meta(
    model(
      'UpdateDelivery',
      'Asigna o cambia repartidor, ruta, dirección o fecha (entrega pendiente o asignada)',
      {
        courierId: '7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d',
      },
    ),
  );

export const confirmReceptionSchema = z
  .object({
    receivedBy: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .meta(
        doc(
          'Nombre de quien recibió el pedido (obligatorio: sin recepción no se cierra la entrega)',
          'Ana Pérez',
        ),
      ),
    note: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .optional()
      .meta(doc('Observación de la entrega', 'Entregado en portería')),
  })
  .meta(
    model(
      'ConfirmReception',
      'Recepción del pedido: marca la entrega y el pedido como entregados',
      {
        receivedBy: 'Ana Pérez',
        note: 'Entregado en portería',
      },
    ),
  );

export const failDeliverySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .meta(doc('Motivo por el que no se pudo entregar', 'Cliente ausente')),
  })
  .meta(
    model(
      'FailDelivery',
      'Entrega fallida: el pedido sigue confirmado y se puede reprogramar',
      { reason: 'Cliente ausente' },
    ),
  );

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
    .optional()
    .meta(
      doc(
        'Estado: `pending`, `assigned` asignada, `in_transit` en camino, `delivered` entregada, `failed` fallida, `cancelled`',
        'in_transit',
      ),
    ),
  courierId: z.uuid().optional().meta(doc('Filtra por repartidor')),
  orderId: z.uuid().optional().meta(doc('Filtra por pedido')),
  branchId: z.uuid().optional().meta(doc('Filtra por sede')),
});

export type CreateDeliveryInput = z.infer<typeof createDeliverySchema>;
export type UpdateDeliveryInput = z.infer<typeof updateDeliverySchema>;
export type ConfirmReceptionInput = z.infer<typeof confirmReceptionSchema>;
export type FailDeliveryInput = z.infer<typeof failDeliverySchema>;
export type ListDeliveriesFilter = Omit<
  z.infer<typeof listDeliveriesSchema>,
  'page' | 'pageSize'
>;
