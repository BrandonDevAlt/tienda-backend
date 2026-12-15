import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { branches, tenants } from './tenants.js';

export const membershipRole = pgEnum('membership_role', [
  'owner',
  'admin',
  'sales',
  'production',
  'delivery',
]);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    isSuperadmin: boolean('is_superadmin').notNull().default(false),
    /** Per-user UI state (onboarding progress...). Only keys declared in `user-metadata.schemas.ts`. */
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex('users_email_unique').on(sql`lower(${table.email})`)],
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    defaultBranchId: uuid('default_branch_id'),
    isOwner: boolean('is_owner').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('memberships_tenant_user_unique').on(
      table.tenantId,
      table.userId,
    ),
    unique('memberships_tenant_id_unique').on(table.tenantId, table.id),
    index('memberships_user_id_index').on(table.userId),
    index('memberships_tenant_id_index').on(table.tenantId),
    foreignKey({
      columns: [table.tenantId, table.defaultBranchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: 'memberships_tenant_default_branch_fk',
    }),
  ],
);

export const membershipRoles = pgTable(
  'membership_roles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').notNull(),
    membershipId: uuid('membership_id').notNull(),
    role: membershipRole('role').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('membership_roles_membership_role_unique').on(
      table.membershipId,
      table.role,
    ),
    index('membership_roles_tenant_membership_index').on(
      table.tenantId,
      table.membershipId,
    ),
    foreignKey({
      columns: [table.tenantId, table.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
      name: 'membership_roles_tenant_membership_fk',
    }).onDelete('cascade'),
  ],
);
