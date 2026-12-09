import { sql } from 'drizzle-orm';
import {
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { salesOrders } from './sales.js';
import { branches, tenants } from './tenants.js';
import { users } from './users.js';

export const deliveryStatus = pgEnum('delivery_status', [
  'pending',
  'assigned',
  'in_transit',
  'delivered',
  'failed',
  'cancelled',
]);

/** Dispatch of one sales order. Reception is recorded when it is handed over. */
export const deliveries = pgTable(
  'deliveries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    orderId: uuid('order_id').notNull(),
    courierId: uuid('courier_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    status: deliveryStatus('status').notNull().default('pending'),
    /** Free-text route label; a catalog is out of scope (PRODUCT.md question 3). */
    route: text('route'),
    address: text('address'),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    /** Set when an administrator dispatches an order that still has a balance. */
    authorizedBy: uuid('authorized_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    dispatchedAt: timestamp('dispatched_at', { withTimezone: true }),
    receivedAt: timestamp('received_at', { withTimezone: true }),
    receivedBy: text('received_by'),
    receptionNote: text('reception_note'),
    failureReason: text('failure_reason'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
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
    unique('deliveries_tenant_id_unique').on(table.tenantId, table.id),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'deliveries_tenant_branch_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.orderId],
      foreignColumns: [salesOrders.tenantId, salesOrders.id],
      name: 'deliveries_tenant_order_fk',
    }),
    // One live delivery per order; failed or cancelled ones can be redone.
    uniqueIndex('deliveries_active_order_unique')
      .on(table.tenantId, table.orderId)
      .where(sql`${table.status} not in ('failed', 'cancelled')`),
    index('deliveries_tenant_status_index').on(table.tenantId, table.status),
    index('deliveries_tenant_courier_index').on(
      table.tenantId,
      table.courierId,
    ),
  ],
);
