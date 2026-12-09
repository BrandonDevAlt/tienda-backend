import { z } from 'zod';
import { doc, model } from '../../shared/common/api-meta.js';
import { paginationSchema } from '../../shared/common/pagination.js';
import { MAX_AMOUNT_CENTS } from './orders.rules.js';

const cents = (description: string, example: number) =>
  z.number().int().min(0).max(MAX_AMOUNT_CENTS).meta(doc(description, example));
const note = (description: string, example: string) =>
  z.string().trim().min(1).max(500).meta(doc(description, example));

const variantId = z
  .uuid()
  .meta(doc('Variante a vender (id de `GET /variants`)'));
const quantity = z
  .number()
  .int()
  .min(1)
  .max(100_000)
  .meta(doc('Unidades (entero mayor que 0)', 2));

const itemSchema = z.object({ variantId, quantity }).meta(
  model(
    'OrderItemInput',
    'Una línea del pedido: variante y cantidad. El precio se toma de la variante',
    {
      quantity: 2,
    },
  ),
);

const itemsSchema = z
  .array(itemSchema)
  .min(1)
  .max(100)
  .refine(
    (items) =>
      new Set(items.map((item) => item.variantId)).size === items.length,
    { message: 'Cada variante debe aparecer una sola vez' },
  )
  .meta(doc('Líneas del pedido (1 a 100); cada variante aparece una sola vez'));

const branchId = z
  .uuid()
  .meta(
    doc('Sede que despacha y de la que sale el stock (id de `GET /branches`)'),
  );
const customerId = z
  .uuid()
  .meta(
    doc('Cliente (id de `GET /customers`); se omite en una venta de mostrador'),
  );
const discount = cents(
  'Descuento en centavos de USD; no puede superar el subtotal',
  200,
);

export const createOrderSchema = z
  .object({
    branchId,
    customerId: customerId.optional(),
    discountCents: discount.default(0),
    notes: note('Notas del pedido', 'Entregar antes del viernes').optional(),
    items: itemsSchema,
  })
  .meta(
    model(
      'CreateOrder',
      'Pedido en borrador. Se confirma después con `POST /orders/{id}/confirm`',
      {
        branchId: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        customerId: '2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e',
        discountCents: 200,
        notes: 'Entregar antes del viernes',
        items: [
          { variantId: '0f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f', quantity: 2 },
        ],
      },
    ),
  );

export const updateOrderSchema = z
  .object({
    branchId,
    customerId: customerId.nullable(),
    discountCents: discount,
    notes: note(
      'Notas; `null` las borra',
      'Entregar antes del viernes',
    ).nullable(),
    items: itemsSchema,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Debes enviar al menos un campo',
  })
  .meta(
    model(
      'UpdateOrder',
      'Cambios en un borrador; si envías `items` reemplazan a todos los anteriores',
      { discountCents: 300 },
    ),
  );

export const orderStatuses = [
  'draft',
  'confirmed',
  'delivered',
  'cancelled',
] as const;

export const listOrdersSchema = paginationSchema.extend({
  status: z
    .enum(orderStatuses)
    .optional()
    .meta(
      doc(
        'Estado: `draft` borrador, `confirmed` confirmado, `delivered` entregado, `cancelled` cancelado',
        'confirmed',
      ),
    ),
  customerId: z.uuid().optional().meta(doc('Filtra por cliente')),
  branchId: z.uuid().optional().meta(doc('Filtra por sede')),
  paymentStatus: z
    .enum(['unpaid', 'partial', 'paid'])
    .optional()
    .meta(
      doc(
        'Estado de pago: `unpaid` sin pagos, `partial` pago parcial, `paid` pagado',
        'partial',
      ),
    ),
});

export const paymentMethods = ['cash', 'card', 'transfer', 'other'] as const;

export const registerPaymentSchema = z
  .object({
    amountCents: z
      .number()
      .int()
      .min(1)
      .max(MAX_AMOUNT_CENTS)
      .meta(
        doc(
          'Monto cobrado en centavos de USD; no puede superar el saldo pendiente',
          2500,
        ),
      ),
    method: z
      .enum(paymentMethods)
      .meta(
        doc(
          'Medio de pago: `cash` efectivo, `card` tarjeta, `transfer` transferencia, `other` otro',
          'cash',
        ),
      ),
    reference: z
      .string()
      .trim()
      .min(1)
      .max(120)
      .optional()
      .meta(doc('Referencia del cobro (nº de operación, voucher)', 'CAJA-001')),
  })
  .meta(
    model(
      'RegisterPayment',
      'Pago de un pedido confirmado o entregado. Los pagos no se editan ni se borran',
      {
        amountCents: 2500,
        method: 'cash',
        reference: 'CAJA-001',
      },
    ),
  );

export const createExchangeSchema = z
  .object({
    orderItemId: z
      .uuid()
      .meta(
        doc(
          'Línea del pedido que se cambia (id en `items` de `GET /orders/{id}`)',
        ),
      ),
    newVariantId: z
      .uuid()
      .meta(
        doc(
          'Variante que se entrega: mismo modelo y mismo precio que la original (otra talla o color)',
        ),
      ),
    quantity: z
      .number()
      .int()
      .min(1)
      .max(100_000)
      .meta(
        doc(
          'Unidades a cambiar; entre todos los cambios no supera lo vendido',
          1,
        ),
      ),
    note: note('Motivo del cambio', 'Talla chica').optional(),
  })
  .meta(
    model(
      'CreateExchange',
      'Cambio por talla o color: repone la variante devuelta y descuenta la nueva',
      {
        orderItemId: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f',
        newVariantId: '4d5e6f7a-8b9c-4d0e-9f1a-2b3c4d5e6f7a',
        quantity: 1,
        note: 'Talla chica',
      },
    ),
  );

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
