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
import { branches, tenants } from './tenants.js';
import { users } from './users.js';

export const materialUnit = pgEnum('material_unit', [
  'unit',
  'meter',
  'kilogram',
  'gram',
  'liter',
]);

export const stockDirection = pgEnum('stock_direction', ['in', 'out']);

export const stockMovementReason = pgEnum('stock_movement_reason', [
  'purchase',
  'consumption',
  'production',
  'sale',
  'return',
  'adjustment',
  'reversal',
]);

const quantity = (name: string) =>
  numeric(name, { precision: 14, scale: 3, mode: 'number' });

export const suppliers = pgTable(
  'suppliers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    contactName: text('contact_name'),
    email: text('email'),
    phone: text('phone'),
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
    unique('suppliers_tenant_id_unique').on(table.tenantId, table.id),
    index('suppliers_tenant_name_index').on(table.tenantId, table.name),
  ],
);

export const materials = pgTable(
  'materials',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    supplierId: uuid('supplier_id'),
    code: text('code').notNull(),
    name: text('name').notNull(),
    unit: materialUnit('unit').notNull(),
    unitCostCents: integer('unit_cost_cents').notNull().default(0),
    minStock: quantity('min_stock').notNull().default(0),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('materials_tenant_id_unique').on(table.tenantId, table.id),
    unique('materials_tenant_code_unique').on(table.tenantId, table.code),
    foreignKey({
      columns: [table.tenantId, table.supplierId],
      foreignColumns: [suppliers.tenantId, suppliers.id],
      name: 'materials_tenant_supplier_fk',
    }),
    index('materials_tenant_name_index').on(table.tenantId, table.name),
    index('materials_tenant_supplier_index').on(
      table.tenantId,
      table.supplierId,
    ),
    check('materials_unit_cost_check', sql`${table.unitCostCents} >= 0`),
    check('materials_min_stock_check', sql`${table.minStock} >= 0`),
  ],
);

/** Consolidated stock per branch; the CHECK is the last line of defence against negatives. */
export const materialStock = pgTable(
  'material_stock',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    materialId: uuid('material_id').notNull(),
    quantity: quantity('quantity').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique('material_stock_branch_material_unique').on(
      table.tenantId,
      table.branchId,
      table.materialId,
    ),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'material_stock_tenant_branch_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.materialId],
      foreignColumns: [materials.tenantId, materials.id],
      name: 'material_stock_tenant_material_fk',
    }),
    check('material_stock_quantity_check', sql`${table.quantity} >= 0`),
  ],
);

/** Append-only: movements are never edited or deleted, only compensated. */
export const materialMovements = pgTable(
  'material_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').notNull(),
    materialId: uuid('material_id').notNull(),
    direction: stockDirection('direction').notNull(),
    quantity: quantity('quantity').notNull(),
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
    unique('material_movements_tenant_id_unique').on(table.tenantId, table.id),
    unique('material_movements_reverses_unique').on(table.reversesMovementId),
    foreignKey({
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'material_movements_tenant_branch_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.materialId],
      foreignColumns: [materials.tenantId, materials.id],
      name: 'material_movements_tenant_material_fk',
    }),
    foreignKey({
      columns: [table.tenantId, table.reversesMovementId],
      foreignColumns: [table.tenantId, table.id],
      name: 'material_movements_tenant_reverses_fk',
    }),
    index('material_movements_tenant_branch_material_index').on(
      table.tenantId,
      table.branchId,
      table.materialId,
      table.occurredAt,
    ),
    check('material_movements_quantity_check', sql`${table.quantity} > 0`),
  ],
);
