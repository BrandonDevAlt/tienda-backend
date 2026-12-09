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
 * (suppliers, materials, customers, products with stock), recipes, expenses and sample sales. Idempotent by slug/email.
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

const isLocalEnv = ['development', 'test', undefined].includes(
  process.env.NODE_ENV,
);
if (!isLocalEnv && !process.env.SEED_PASSWORD) {
  throw new Error('SEED_PASSWORD is required outside development/test');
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

/** Demo activity: recipes, expenses and two sales so the reports are not empty. */
async function seedActivity(slug: string) {
  const [tenant] = await db
    .select({ id: schema.tenants.id })
    .from(schema.tenants)
    .where(eq(schema.tenants.slug, slug))
    .limit(1);
  if (!tenant) {
    return;
  }
  const tenantId = tenant.id;
  const [done] = await db
    .select({ id: schema.expenses.id })
    .from(schema.expenses)
    .where(eq(schema.expenses.tenantId, tenantId))
    .limit(1);
  if (done) {
    console.info(`= ${slug} activity already seeded`);
    return;
  }
  const [branch] = await db
    .select({ id: schema.branches.id })
    .from(schema.branches)
    .where(eq(schema.branches.tenantId, tenantId))
    .orderBy(schema.branches.createdAt)
    .limit(1);
  const variants = await db
    .select({
      id: schema.productVariants.id,
      sku: schema.productVariants.sku,
      size: schema.productVariants.size,
      color: schema.productVariants.color,
      priceCents: schema.productVariants.priceCents,
    })
    .from(schema.productVariants)
    .where(eq(schema.productVariants.tenantId, tenantId))
    .orderBy(schema.productVariants.sku);
  const materials = await db
    .select({ id: schema.materials.id, code: schema.materials.code })
    .from(schema.materials)
    .where(eq(schema.materials.tenantId, tenantId));
  const customers = await db
    .select({ id: schema.customers.id })
    .from(schema.customers)
    .where(eq(schema.customers.tenantId, tenantId))
    .orderBy(schema.customers.name);
  const tela = materials.find((material) => material.code === 'TELA-DRY');
  const hilo = materials.find((material) => material.code === 'HILO-NEG');
  const stocked = variants.filter((variant) => variant.sku.startsWith('CAM'));
  if (!branch || !tela || !hilo || stocked.length < 2) {
    return;
  }

  await db.transaction(async (transaction) => {
    for (const variant of stocked) {
      await transaction.insert(schema.variantRecipes).values([
        {
          tenantId,
          variantId: variant.id,
          materialId: tela.id,
          quantityPerUnit: 1.2,
        },
        {
          tenantId,
          variantId: variant.id,
          materialId: hilo.id,
          quantityPerUnit: 0.05,
        },
      ]);
    }

    await transaction.insert(schema.expenses).values([
      {
        tenantId,
        category: 'rent',
        description: 'Alquiler del taller',
        amountCents: 4000,
      },
      {
        tenantId,
        category: 'services',
        description: 'Electricidad e internet',
        amountCents: 1500,
      },
      {
        tenantId,
        category: 'salaries',
        description: 'Sueldos del mes',
        amountCents: 3000,
      },
    ]);

    // Two sales that really move stock: one delivered and paid, one confirmed with a balance.
    const sales = [
      {
        variant: stocked[0],
        quantity: 3,
        status: 'delivered' as const,
        paidAll: true,
      },
      {
        variant: stocked[1],
        quantity: 2,
        status: 'confirmed' as const,
        paidAll: false,
      },
    ];
    const [last] = await transaction
      .select({
        value: sql<number>`coalesce(max(${schema.salesOrders.number}), 0)::int`,
      })
      .from(schema.salesOrders)
      .where(eq(schema.salesOrders.tenantId, tenantId));
    let number = last?.value ?? 0;
    for (const sale of sales) {
      if (!sale.variant) {
        continue;
      }
      number += 1;
      const total = sale.variant.priceCents * sale.quantity;
      const now = new Date();
      const [order] = await transaction
        .insert(schema.salesOrders)
        .values({
          tenantId,
          branchId: branch.id,
          customerId: customers[sales.indexOf(sale)]?.id ?? null,
          number,
          status: sale.status,
          subtotalCents: total,
          totalCents: total,
          confirmedAt: now,
          deliveredAt: sale.status === 'delivered' ? now : null,
        })
        .returning({ id: schema.salesOrders.id });
      if (!order) {
        continue;
      }
      const [movement] = await transaction
        .insert(schema.inventoryMovements)
        .values({
          tenantId,
          branchId: branch.id,
          variantId: sale.variant.id,
          direction: 'out',
          quantity: sale.quantity,
          reason: 'sale',
          reference: `PEDIDO-${number}`,
        })
        .returning({ id: schema.inventoryMovements.id });
      await transaction
        .update(schema.variantStock)
        .set({
          quantity: sql`${schema.variantStock.quantity} - ${sale.quantity}`,
        })
        .where(
          sql`${schema.variantStock.tenantId} = ${tenantId} and ${schema.variantStock.branchId} = ${branch.id} and ${schema.variantStock.variantId} = ${sale.variant.id}`,
        );
      await transaction.insert(schema.salesOrderItems).values({
        tenantId,
        orderId: order.id,
        variantId: sale.variant.id,
        description: `Camiseta deportiva · ${sale.variant.size} · ${sale.variant.color} (${sale.variant.sku})`,
        quantity: sale.quantity,
        unitPriceCents: sale.variant.priceCents,
        inventoryMovementId: movement?.id ?? null,
      });
      await transaction.insert(schema.payments).values({
        tenantId,
        orderId: order.id,
        amountCents: sale.paidAll ? total : Math.floor(total / 2),
        method: sale.paidAll ? 'cash' : 'transfer',
      });
    }
    await transaction
      .insert(schema.orderCounters)
      .values({ tenantId, lastNumber: number })
      .onConflictDoUpdate({
        target: schema.orderCounters.tenantId,
        set: { lastNumber: number },
      });
  });

  console.info(`+ ${slug} activity seeded`);
}

try {
  const passwordHash = await hasher.hash(demoPassword);
  await ensureUser('superadmin@tienda.demo', passwordHash, true);
  for (const tenant of demoTenants) {
    await seedTenant(tenant, passwordHash);
    await seedCatalog(tenant.slug);
    await seedActivity(tenant.slug);
  }
  console.info(`Demo seed done. Password for every demo user: ${demoPassword}`);
} finally {
  await pool.end();
}
