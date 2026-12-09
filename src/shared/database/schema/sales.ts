import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { inventoryMovements, productVariants } from './catalog.js';
import { branches, tenants } from './tenants.js';
import { users } from './users.js';

export const orderStatus = pgEnum('order_status', [
  'draft',
  'confirmed',
  'delivered',
  'cancelled',
]);

export const paymentMethod = pgEnum('payment_method', [
  'cash',
  'card',
  'transfer',
  'other',
]);

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    email: text('email'),
    phone: text('phone'),
    document: text('document'),
    address: text('address'),
    notes: text('notes'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('customers_tenant_id_unique').on(table.tenantId, table.id),
    index('customers_tenant_name_index').on(table.tenantId, table.name),
  ],
);

/** Per-tenant receipt counter: the row lock serializes numbering and keeps it gap-free. */
export const orderCounters = pgTable('order_counters', {
  tenantId: uuid('tenant_id')
    .primaryKey()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  lastNumber: integer('last_number').notNull().default(0),
});

/**
 * Totals are stored (not recomputed on read) so a confirmed receipt never
 * changes. They are recalculated on every draft write and frozen on confirm.
 */
export const salesOrders = pgTable(
  'sales_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    customerId: uuid('customer_id'),
    /** Receipt number, assigned on confirmation. */
    number: integer('number'),
    status: orderStatus('status').notNull().default('draft'),
    subtotalCents: integer('subtotal_cents').notNull().default(0),
    discountCents: integer('discount_cents').notNull().default(0),
    totalCents: integer('total_cents').notNull().default(0),
    notes: text('notes'),
    idempotencyKey: text('idempotency_key'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    deliveryAuthorizedBy: uuid('delivery_authorized_by').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('sales_orders_tenant_id_unique').on(table.tenantId, table.id),
    unique('sales_orders_tenant_number_unique').on(
      table.tenantId,
      table.number,
    ),
    uniqueIndex('sales_orders_tenant_idempotency_unique').on(
      table.tenantId,
      table.idempotencyKey,
    ),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'sales_orders_tenant_branch_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.customerId],
      foreignColumns: [customers.tenantId, customers.id],
      name: 'sales_orders_tenant_customer_fk',
    }),
    index('sales_orders_tenant_status_index').on(table.tenantId, table.status),
    index('sales_orders_tenant_customer_index').on(
      table.tenantId,
      table.customerId,
    ),
    check('sales_orders_subtotal_check', sql`${table.subtotalCents} >= 0`),
    check(
      'sales_orders_discount_check',
      sql`${table.discountCents} >= 0 and ${table.discountCents} <= ${table.subtotalCents}`,
    ),
    check(
      'sales_orders_total_check',
      sql`${table.totalCents} = ${table.subtotalCents} - ${table.discountCents}`,
    ),
  ],
);

export const salesOrderItems = pgTable(
  'sales_order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').notNull(),
    variantId: uuid('variant_id').notNull(),
    /** Snapshot so the receipt never changes if the catalog does. */
    description: text('description').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceCents: integer('unit_price_cents').notNull(),
    /** The stock exit recorded when the order was confirmed. */
    inventoryMovementId: uuid('inventory_movement_id'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('sales_order_items_tenant_id_unique').on(table.tenantId, table.id),
    foreignKey({
      columns: [table.tenantId, table.orderId],
      foreignColumns: [salesOrders.tenantId, salesOrders.id],
      name: 'sales_order_items_tenant_order_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.variantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'sales_order_items_tenant_variant_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.inventoryMovementId],
      foreignColumns: [inventoryMovements.tenantId, inventoryMovements.id],
      name: 'sales_order_items_tenant_movement_fk',
    }),
    index('sales_order_items_tenant_order_index').on(
      table.tenantId,
      table.orderId,
    ),
    check('sales_order_items_quantity_check', sql`${table.quantity} > 0`),
    check('sales_order_items_price_check', sql`${table.unitPriceCents} >= 0`),
  ],
);

/** Append-only. There is no refund: a mistaken payment needs an explicit decision (open question). */
export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').notNull(),
    amountCents: integer('amount_cents').notNull(),
    method: paymentMethod('method').notNull(),
    reference: text('reference'),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.orderId],
      foreignColumns: [salesOrders.tenantId, salesOrders.id],
      name: 'payments_tenant_order_fk',
    }),
    index('payments_tenant_order_index').on(table.tenantId, table.orderId),
    check('payments_amount_check', sql`${table.amountCents} > 0`),
  ],
);

/** Size/color swap: returned units go back to stock and the new variant leaves it. */
export const orderExchanges = pgTable(
  'order_exchanges',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').notNull(),
    orderItemId: uuid('order_item_id').notNull(),
    fromVariantId: uuid('from_variant_id').notNull(),
    toVariantId: uuid('to_variant_id').notNull(),
    quantity: integer('quantity').notNull(),
    returnMovementId: uuid('return_movement_id').notNull(),
    issueMovementId: uuid('issue_movement_id').notNull(),
    note: text('note'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.orderId],
      foreignColumns: [salesOrders.tenantId, salesOrders.id],
      name: 'order_exchanges_tenant_order_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.orderItemId],
      foreignColumns: [salesOrderItems.tenantId, salesOrderItems.id],
      name: 'order_exchanges_tenant_item_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.fromVariantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'order_exchanges_tenant_from_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.toVariantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'order_exchanges_tenant_to_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.returnMovementId],
      foreignColumns: [inventoryMovements.tenantId, inventoryMovements.id],
      name: 'order_exchanges_tenant_return_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.issueMovementId],
      foreignColumns: [inventoryMovements.tenantId, inventoryMovements.id],
      name: 'order_exchanges_tenant_issue_fk',
    }),
    index('order_exchanges_tenant_order_index').on(
      table.tenantId,
      table.orderId,
    ),
    check('order_exchanges_quantity_check', sql`${table.quantity} > 0`),
  ],
);
