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
  uuid,
} from 'drizzle-orm/pg-core';
import { branches, tenants } from './tenants.js';
import { users } from './users.js';

export const expenseCategory = pgEnum('expense_category', [
  'salaries',
  'rent',
  'services',
  'transport',
  'marketing',
  'other',
]);

/**
 * Operating expenses. Append-only like money elsewhere: a mistake is voided,
 * never edited or deleted. Income comes from `payments`; raw-material cost
 * comes from production consumptions, so neither is recorded here.
 */
export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id'),
    category: expenseCategory('category').notNull(),
    description: text('description').notNull(),
    amountCents: integer('amount_cents').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: uuid('created_by').references(() => users.id, {
      onDelete: 'set null',
    }),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidedBy: uuid('voided_by').references(() => users.id, {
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
      columns: [table.tenantId, table.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'expenses_tenant_branch_fk',
    }),
    index('expenses_tenant_occurred_index').on(
      table.tenantId,
      table.occurredAt,
    ),
    index('expenses_tenant_category_index').on(table.tenantId, table.category),
    check('expenses_amount_check', sql`${table.amountCents} > 0`),
  ],
);
