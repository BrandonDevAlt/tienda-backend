import { existsSync } from 'node:fs';
import process from 'node:process';
import { PasswordHasher } from '@nestjs/authentication';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq, sql } from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema/index.js';

/**
 * Demo seed (never for production): two businesses with two branches each,
 * a platform superadmin and one user per role, plus a small demo catalog
 * (suppliers, materials, customers, products with stock). Idempotent by slug/email.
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

async function seedCustomersIfMissing(tenantId: string) {
  const [existing] = await db
    .select({ id: schema.customers.id })
    .from(schema.customers)
    .where(eq(schema.customers.tenantId, tenantId))
    .limit(1);
  if (existing) {
    return;
  }

  await db.insert(schema.customers).values([
    {
      tenantId,
      name: 'Ana Pérez',
      email: 'ana.perez@cliente.demo',
      phone: '+1 555 0201',
    },
    {
      tenantId,
      name: 'Club Deportivo Norte',
      document: 'RUC-0001',
      address: 'Av. Central 100',
    },
  ]);
  console.info('+ customers seeded');
}

/** Demo catalog: skipped when the business already has suppliers. */
async function seedCatalog(slug: string) {
  const [tenant] = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(eq(schema.tenants.slug, slug))
    .limit(1);
  if (!tenant) {
    return;
  }
  const [hasData] = await db
    .select({ id: schema.suppliers.id })
    .from(schema.suppliers)
    .where(eq(schema.suppliers.tenantId, tenant.id))
    .limit(1);
  if (hasData) {
    console.info(`= ${slug} catalog already seeded`);
    await seedCustomersIfMissing(tenant.id);
    return;
  }
  const [branch] = await db
    .select({ id: schema.branches.id })
    .from(schema.branches)
    .where(eq(schema.branches.tenantId, tenant.id))
    .orderBy(schema.branches.createdAt)
    .limit(1);
  if (!branch) {
    return;
  }
  const tenantId = tenant.id;
  const branchId = branch.id;

  await db.transaction(async (transaction) => {
    const [telas, hilos] = await transaction
      .insert(schema.suppliers)
      .values([
        {
          tenantId,
          name: 'Textiles del Valle',
          contactName: 'Marta Ríos',
          email: 'ventas@textilesvalle.demo',
          phone: '+1 555 0101',
        },
        {
          tenantId,
          name: 'Mercería Central',
          contactName: 'Luis Peña',
          phone: '+1 555 0102',
        },
      ])
      .returning({ id: schema.suppliers.id });

    // Stock below the minimum on purpose, so the alerts have something to show.
    const demoMaterials = [
      {
        code: 'TELA-DRY',
        name: 'Tela dry-fit',
        unit: 'meter',
        unitCostCents: 450,
        minStock: 50,
        stock: 120,
        supplierId: telas?.id,
      },
      {
        code: 'HILO-NEG',
        name: 'Hilo negro',
        unit: 'unit',
        unitCostCents: 120,
        minStock: 20,
        stock: 8,
        supplierId: hilos?.id,
      },
      {
        code: 'CIERRE-20',
        name: 'Cierre 20 cm',
        unit: 'unit',
        unitCostCents: 60,
        minStock: 100,
        stock: 0,
        supplierId: hilos?.id,
      },
    ] as const;
    for (const { stock, ...material } of demoMaterials) {
      const [row] = await transaction
        .insert(schema.materials)
        .values({ tenantId, ...material })
        .returning({ id: schema.materials.id });
      if (row && stock > 0) {
        await transaction.insert(schema.materialMovements).values({
          tenantId,
          branchId,
          materialId: row.id,
          direction: 'in',
          quantity: stock,
          reason: 'purchase',
          reference: 'seed',
        });
        await transaction.insert(schema.materialStock).values({
          tenantId,
          branchId,
          materialId: row.id,
          quantity: stock,
        });
      }
    }

    await transaction.insert(schema.customers).values([
      {
        tenantId,
        name: 'Ana Pérez',
        email: 'ana.perez@cliente.demo',
        phone: '+1 555 0201',
      },
      {
        tenantId,
        name: 'Club Deportivo Norte',
        document: 'RUC-0001',
        address: 'Av. Central 100',
      },
    ]);

    const demoProducts = [
      {
        name: 'Camiseta deportiva',
        category: 'Camisetas',
        prefix: 'CAM',
        price: 2500,
        cost: 900,
      },
      {
        name: 'Short running',
        category: 'Shorts',
        prefix: 'SHO',
        price: 2200,
        cost: 800,
      },
    ];
    for (const [index, product] of demoProducts.entries()) {
      const [row] = await transaction
        .insert(schema.products)
        .values({ tenantId, name: product.name, category: product.category })
        .returning({ id: schema.products.id });
      if (!row) {
        continue;
      }
      for (const size of ['S', 'M', 'L']) {
        for (const color of ['negro', 'azul']) {
          const [variant] = await transaction
            .insert(schema.productVariants)
            .values({
              tenantId,
              productId: row.id,
              sku: `${product.prefix}-${size}-${color.slice(0, 3).toUpperCase()}`,
              size,
              color,
              priceCents: product.price,
              costCents: product.cost,
              minStock: 5,
            })
            .returning({ id: schema.productVariants.id });
          // The first model is stocked, the second only partially (alerts).
          const quantity = index === 0 ? 12 : size === 'M' ? 3 : 0;
          if (variant && quantity > 0) {
            await transaction.insert(schema.inventoryMovements).values({
              tenantId,
              branchId,
              variantId: variant.id,
              direction: 'in',
              quantity,
              reason: 'production',
              reference: 'seed',
            });
            await transaction.insert(schema.variantStock).values({
              tenantId,
              branchId,
              variantId: variant.id,
              quantity,
            });
          }
        }
      }
    }
  });

  console.info(`+ ${slug} catalog seeded`);
}

try {
  const passwordHash = await hasher.hash(demoPassword);
  await ensureUser('superadmin@tienda.demo', passwordHash, true);
  for (const tenant of demoTenants) {
    await seedTenant(tenant, passwordHash);
    await seedCatalog(tenant.slug);
  }
  console.info(`Demo seed done. Password for every demo user: ${demoPassword}`);
} finally {
  await pool.end();
}
