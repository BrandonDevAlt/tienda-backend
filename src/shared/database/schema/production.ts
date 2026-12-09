import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { inventoryMovements, productVariants } from './catalog.js';
import { materialMovements, materials } from './materials.js';
import { branches, tenants } from './tenants.js';
import { users } from './users.js';

export const productionStatus = pgEnum('production_status', [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
]);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
};

/** Simple BOM: materials needed to make one unit of a variant. */
export const variantRecipes = pgTable(
  'variant_recipes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id').notNull(),
    materialId: uuid('material_id').notNull(),
    quantityPerUnit: numeric('quantity_per_unit', {
      precision: 14,
      scale: 3,
      mode: 'number',
    }).notNull(),
    ...timestamps,
  },
  (table) => [
    unique('variant_recipes_variant_material_unique').on(
      table.tenantId,
      table.variantId,
      table.materialId,
    ),
    foreignKey({
      columns: [table.tenantId, table.variantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'variant_recipes_tenant_variant_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.materialId],
      foreignColumns: [materials.tenantId, materials.id],
      name: 'variant_recipes_tenant_material_fk',
    }),
    check('variant_recipes_quantity_check', sql`${table.quantityPerUnit} > 0`),
  ],
);

export const productionOrders = pgTable(
  'production_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    status: productionStatus('status').notNull().default('planned'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique('production_orders_tenant_id_unique').on(table.tenantId, table.id),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'production_orders_tenant_branch_fk',
    }),
    index('production_orders_tenant_status_index').on(
      table.tenantId,
      table.status,
    ),
  ],
);

export const productionOrderItems = pgTable(
  'production_order_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productionOrderId: uuid('production_order_id').notNull(),
    variantId: uuid('variant_id').notNull(),
    quantityPlanned: integer('quantity_planned').notNull(),
    quantityProduced: integer('quantity_produced').notNull().default(0),
    quantityDefective: integer('quantity_defective').notNull().default(0),
    inventoryMovementId: uuid('inventory_movement_id'),
    ...timestamps,
  },
  (table) => [
    unique('production_order_items_order_variant_unique').on(
      table.productionOrderId,
      table.variantId,
    ),
    unique('production_order_items_tenant_id_unique').on(
      table.tenantId,
      table.id,
    ),
    foreignKey({
      columns: [table.tenantId, table.productionOrderId],
      foreignColumns: [productionOrders.tenantId, productionOrders.id],
      name: 'production_order_items_tenant_order_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.variantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'production_order_items_tenant_variant_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.inventoryMovementId],
      foreignColumns: [inventoryMovements.tenantId, inventoryMovements.id],
      name: 'production_order_items_tenant_movement_fk',
    }),
    check(
      'production_order_items_quantities_check',
      sql`${table.quantityPlanned} > 0 and ${table.quantityProduced} >= 0 and ${table.quantityDefective} >= 0 and ${table.quantityProduced} + ${table.quantityDefective} <= ${table.quantityPlanned}`,
    ),
  ],
);

/** Materials consumed when an order starts; reversed if it is cancelled. */
export const productionConsumptions = pgTable(
  'production_consumptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productionOrderId: uuid('production_order_id').notNull(),
    materialId: uuid('material_id').notNull(),
    quantity: numeric('quantity', {
      precision: 14,
      scale: 3,
      mode: 'number',
    }).notNull(),
    materialMovementId: uuid('material_movement_id').notNull(),
    /** Material cost per unit when the order started, so later price changes do not rewrite history. */
    unitCostCents: integer('unit_cost_cents').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    foreignKey({
      columns: [table.tenantId, table.productionOrderId],
      foreignColumns: [productionOrders.tenantId, productionOrders.id],
      name: 'production_consumptions_tenant_order_fk',
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.tenantId, table.materialId],
      foreignColumns: [materials.tenantId, materials.id],
      name: 'production_consumptions_tenant_material_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.materialMovementId],
      foreignColumns: [materialMovements.tenantId, materialMovements.id],
      name: 'production_consumptions_tenant_movement_fk',
    }),
    index('production_consumptions_order_index').on(
      table.tenantId,
      table.productionOrderId,
    ),
  ],
);
