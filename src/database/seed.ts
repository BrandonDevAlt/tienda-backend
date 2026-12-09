import { existsSync } from 'node:fs';
import process from 'node:process';
import { PasswordHasher } from '@nestjs/authentication';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq, sql } from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema/index.js';

/**
 * Demo seed (never for production): two businesses with two branches each,
 * a platform superadmin and one user per role. Idempotent by slug/email.
 */
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

if (process.env.NODE_ENV === 'production') {
  throw new Error('The demo seed must not run with NODE_ENV=production');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const demoPassword = process.env.SEED_PASSWORD ?? 'demo-password-123';
const pool = new pg.Pool({ connectionString: databaseUrl });
const db = drizzle(pool, { schema });
const hasher = new PasswordHasher();

type Role = 'owner' | 'admin' | 'sales' | 'production' | 'delivery';

interface DemoTenant {
  slug: string;
  name: string;
  branches: { code: string; name: string }[];
  members: { email: string; role: Role }[];
}

const demoTenants: DemoTenant[] = [
  {
    slug: 'demo-norte',
    name: 'Deportes Norte',
    branches: [
      { code: 'main', name: 'Sede Central' },
      { code: 'sur', name: 'Sede Sur' },
    ],
    members: [
      { email: 'owner@norte.demo', role: 'owner' },
      { email: 'admin@norte.demo', role: 'admin' },
      { email: 'ventas@norte.demo', role: 'sales' },
      { email: 'produccion@norte.demo', role: 'production' },
      { email: 'reparto@norte.demo', role: 'delivery' },
    ],
  },
  {
    slug: 'demo-sur',
    name: 'Deportes Sur',
    branches: [
      { code: 'main', name: 'Taller Principal' },
      { code: 'tienda', name: 'Tienda Centro' },
    ],
    members: [
      { email: 'owner@sur.demo', role: 'owner' },
      { email: 'ventas@sur.demo', role: 'sales' },
    ],
  },
];

async function ensureUser(
  email: string,
  passwordHash: string,
  isSuperadmin = false,
): Promise<string> {
  const [existing] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(sql`lower(${schema.users.email}) = ${email}`)
    .limit(1);
  if (existing) {
    return existing.id;
  }

  const [created] = await db
    .insert(schema.users)
    .values({ email, passwordHash, emailVerified: true, isSuperadmin })
    .returning({ id: schema.users.id });
  if (!created) {
    throw new Error(`Could not create user ${email}`);
  }

  return created.id;
}

async function seedTenant(tenant: DemoTenant, passwordHash: string) {
  const [existing] = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(eq(schema.tenants.slug, tenant.slug))
    .limit(1);
  if (existing) {
    console.info(`= ${tenant.slug} already seeded`);
    return;
  }

  await db.transaction(async (transaction) => {
    const [created] = await transaction
      .insert(schema.tenants)
      .values({ slug: tenant.slug, name: tenant.name })
      .returning({ id: schema.tenants.id });
    if (!created) {
      throw new Error(`Could not create tenant ${tenant.slug}`);
    }

    const branchIds: string[] = [];
    for (const branch of tenant.branches) {
      const [row] = await transaction
        .insert(schema.branches)
        .values({ tenantId: created.id, ...branch })
        .returning({ id: schema.branches.id });
      if (!row) {
        throw new Error(`Could not create branch ${branch.code}`);
      }
      branchIds.push(row.id);
    }

    for (const member of tenant.members) {
      const [user] = await transaction
        .insert(schema.users)
        .values({ email: member.email, passwordHash, emailVerified: true })
        .onConflictDoNothing()
        .returning({ id: schema.users.id });
      const userId = user?.id ?? (await ensureUser(member.email, passwordHash));

      const [membership] = await transaction
        .insert(schema.memberships)
        .values({
          userId,
          tenantId: created.id,
          defaultBranchId: branchIds[0] ?? null,
          isOwner: member.role === 'owner',
        })
        .returning({ id: schema.memberships.id });
      if (!membership) {
        throw new Error(`Could not create membership for ${member.email}`);
      }

      await transaction.insert(schema.membershipRoles).values({
        tenantId: created.id,
        membershipId: membership.id,
        role: member.role,
      });
    }
  });

  console.info(`+ ${tenant.slug} seeded`);
}

try {
  const passwordHash = await hasher.hash(demoPassword);
  await ensureUser('superadmin@tienda.demo', passwordHash, true);
  for (const tenant of demoTenants) {
    await seedTenant(tenant, passwordHash);
  }
  console.info(`Demo seed done. Password for every demo user: ${demoPassword}`);
} finally {
  await pool.end();
}
