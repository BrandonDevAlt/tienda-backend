import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { stockDirection, stockMovementReason } from './materials.js';
import { branches, tenants } from './tenants.js';
import { users } from './users.js';

/** A product is a model; sellable units are its variants (size + color + SKU). */
export const products = pgTable(
  'products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('products_tenant_id_unique').on(table.tenantId, table.id),
    index('products_tenant_name_index').on(table.tenantId, table.name),
  ],
);

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    productId: uuid('product_id').notNull(),
    sku: text('sku').notNull(),
    size: text('size').notNull(),
    color: text('color').notNull(),
    priceCents: integer('price_cents').notNull(),
    costCents: integer('cost_cents'),
    minStock: integer('min_stock').notNull().default(0),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('product_variants_tenant_id_unique').on(table.tenantId, table.id),
    unique('product_variants_tenant_sku_unique').on(table.tenantId, table.sku),
    unique('product_variants_product_size_color_unique').on(
      table.tenantId,
      table.productId,
      table.size,
      table.color,
    ),
    foreignKey({
      columns: [table.tenantId, table.productId],
      foreignColumns: [products.tenantId, products.id],
      name: 'product_variants_tenant_product_fk',
    }),
    index('product_variants_tenant_product_index').on(
      table.tenantId,
      table.productId,
    ),
    check('product_variants_price_check', sql`${table.priceCents} >= 0`),
    check(
      'product_variants_cost_check',
      sql`${table.costCents} is null or ${table.costCents} >= 0`,
    ),
    check('product_variants_min_stock_check', sql`${table.minStock} >= 0`),
  ],
);

export const variantStock = pgTable(
  'variant_stock',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    variantId: uuid('variant_id').notNull(),
    quantity: integer('quantity').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('variant_stock_branch_variant_unique').on(
      table.tenantId,
      table.branchId,
      table.variantId,
    ),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'variant_stock_tenant_branch_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.variantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'variant_stock_tenant_variant_fk',
    }),
    check('variant_stock_quantity_check', sql`${table.quantity} >= 0`),
  ],
);

/** Append-only: movements are never edited or deleted, only compensated. */
export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    variantId: uuid('variant_id').notNull(),
    direction: stockDirection('direction').notNull(),
    quantity: integer('quantity').notNull(),
    reason: stockMovementReason('reason').notNull(),
    reference: text('reference'),
    note: text('note'),
    reversesMovementId: uuid('reverses_movement_id'),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('inventory_movements_tenant_id_unique').on(table.tenantId, table.id),
    unique('inventory_movements_reverses_unique').on(table.reversesMovementId),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'inventory_movements_tenant_branch_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.variantId],
      foreignColumns: [productVariants.tenantId, productVariants.id],
      name: 'inventory_movements_tenant_variant_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.reversesMovementId],
      foreignColumns: [table.tenantId, table.id],
      name: 'inventory_movements_tenant_reverses_fk',
    }),
    index('inventory_movements_tenant_branch_variant_index').on(
      table.tenantId,
      table.branchId,
      table.variantId,
      table.occurredAt,
    ),
    check('inventory_movements_quantity_check', sql`${table.quantity} > 0`),
  ],
);
