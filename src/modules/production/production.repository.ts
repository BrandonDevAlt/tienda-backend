import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import type {
  Database,
  DatabaseTransaction,
} from '../../shared/database/database.js';
import {
  branches,
  materials,
  productVariants,
  products,
  productionConsumptions,
  productionOrderItems,
  productionOrders,
  variantRecipes,
} from '../../shared/database/schema/index.js';
import { consumptionCost, type RecipeLine } from './production.rules.js';
import type {
  ListProductionOrdersFilter,
  ListRecipesFilter,
} from './production.schemas.js';

export type Executor = Database | DatabaseTransaction;
export type ProductionOrderRow = typeof productionOrders.$inferSelect;
export type ProductionItemRow = typeof productionOrderItems.$inferSelect;

export interface ProductionOrderView {
  id: string;
  branchId: string;
  branchName: string;
  status: ProductionOrderRow['status'];
  notes: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
}

export interface ProductionOrderDetail extends ProductionOrderView {
  items: {
    id: string;
    variantId: string;
    description: string;
    quantityPlanned: number;
    quantityProduced: number;
    quantityDefective: number;
  }[];
  consumptions: {
    materialId: string;
    materialName: string;
    unit: string;
    quantity: number;
    unitCostCents: number;
    costCents: number;
  }[];
  /** Raw material consumed, at the cost recorded when the order started. */
  materialCostCents: number;
}

const orderColumns = {
  id: productionOrders.id,
  branchId: productionOrders.branchId,
  branchName: branches.name,
  status: productionOrders.status,
  notes: productionOrders.notes,
  startedAt: productionOrders.startedAt,
  completedAt: productionOrders.completedAt,
  cancelledAt: productionOrders.cancelledAt,
  createdAt: productionOrders.createdAt,
};

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class ProductionRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  transaction<T>(work: (transaction: DatabaseTransaction) => Promise<T>) {
    return this.database.transaction(work);
  }

  get db(): Executor {
    return this.database;
  }

  async branchExists(
    db: Executor,
    tenantId: string,
    branchId: string,
  ): Promise<boolean> {
    const [row] = await db
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.tenantId, tenantId), eq(branches.id, branchId)))
      .limit(1);

    return row !== undefined;
  }

  /** The subset of ids that are live variants of the tenant. */
  async liveVariantIds(
    db: Executor,
    tenantId: string,
    ids: string[],
  ): Promise<Set<string>> {
    if (ids.length === 0) {
      return new Set();
    }
    const rows = await db
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.tenantId, tenantId),
          inArray(productVariants.id, ids),
          isNull(productVariants.deletedAt),
        ),
      );

    return new Set(rows.map((row) => row.id));
  }

  async liveMaterialIds(
    db: Executor,
    tenantId: string,
    ids: string[],
  ): Promise<Set<string>> {
    if (ids.length === 0) {
      return new Set();
    }
    const rows = await db
      .select({ id: materials.id })
      .from(materials)
      .where(
        and(
          eq(materials.tenantId, tenantId),
          inArray(materials.id, ids),
          isNull(materials.deletedAt),
        ),
      );

    return new Set(rows.map((row) => row.id));
  }

  async materialCosts(
    db: Executor,
    tenantId: string,
    ids: string[],
  ): Promise<Map<string, number>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await db
      .select({ id: materials.id, cost: materials.unitCostCents })
      .from(materials)
      .where(and(eq(materials.tenantId, tenantId), inArray(materials.id, ids)));

    return new Map(rows.map((row) => [row.id, row.cost]));
  }

  async materialNames(
    db: Executor,
    tenantId: string,
    ids: string[],
  ): Promise<Map<string, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await db
      .select({ id: materials.id, name: materials.name })
      .from(materials)
      .where(and(eq(materials.tenantId, tenantId), inArray(materials.id, ids)));

    return new Map(rows.map((row) => [row.id, row.name]));
  }

  async getRecipe(db: Executor, tenantId: string, variantId: string) {
    return db
      .select({
        materialId: variantRecipes.materialId,
        materialName: materials.name,
        unit: materials.unit,
        quantityPerUnit: variantRecipes.quantityPerUnit,
      })
      .from(variantRecipes)
      .innerJoin(
        materials,
        and(
          eq(materials.tenantId, variantRecipes.tenantId),
          eq(materials.id, variantRecipes.materialId),
        ),
      )
      .where(
        and(
          eq(variantRecipes.tenantId, tenantId),
          eq(variantRecipes.variantId, variantId),
        ),
      )
      .orderBy(asc(materials.name));
  }

  /** Variants that already have a recipe, with their material lines. */
  async listRecipes(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListRecipesFilter,
  ) {
    const pattern = filter.search
      ? `%${filter.search.replace(/[%_\\]/g, '\\$&')}%`
      : undefined;
    const where = and(
      eq(productVariants.tenantId, tenantId),
      isNull(productVariants.deletedAt),
      sql`exists (select 1 from ${variantRecipes} where ${variantRecipes.tenantId} = ${productVariants.tenantId} and ${variantRecipes.variantId} = ${productVariants.id})`,
      pattern
        ? or(
            ilike(products.name, pattern),
            ilike(productVariants.sku, pattern),
            ilike(productVariants.size, pattern),
            ilike(productVariants.color, pattern),
          )
        : undefined,
    );
    const [totalRow] = await this.db
      .select({ total: count() })
      .from(productVariants)
      .innerJoin(
        products,
        and(
          eq(products.tenantId, productVariants.tenantId),
          eq(products.id, productVariants.productId),
        ),
      )
      .where(where);
    const variants = await this.db
      .select({
        variantId: productVariants.id,
        productName: products.name,
        sku: productVariants.sku,
        size: productVariants.size,
        color: productVariants.color,
      })
      .from(productVariants)
      .innerJoin(
        products,
        and(
          eq(products.tenantId, productVariants.tenantId),
          eq(products.id, productVariants.productId),
        ),
      )
      .where(where)
      .orderBy(asc(products.name), asc(productVariants.sku))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const ids = variants.map((variant) => variant.variantId);
    const lines =
      ids.length === 0
        ? []
        : await this.db
            .select({
              variantId: variantRecipes.variantId,
              materialId: variantRecipes.materialId,
              materialName: materials.name,
              unit: materials.unit,
              quantityPerUnit: variantRecipes.quantityPerUnit,
            })
            .from(variantRecipes)
            .innerJoin(
              materials,
              and(
                eq(materials.tenantId, variantRecipes.tenantId),
                eq(materials.id, variantRecipes.materialId),
              ),
            )
            .where(
              and(
                eq(variantRecipes.tenantId, tenantId),
                inArray(variantRecipes.variantId, ids),
              ),
            )
            .orderBy(asc(materials.name));

    return {
      total: totalRow?.total ?? 0,
      rows: variants.map((variant) => ({
        ...variant,
        lines: lines
          .filter((line) => line.variantId === variant.variantId)
          .map(({ variantId: _variantId, ...line }) => line),
      })),
    };
  }

  async replaceRecipe(
    db: Executor,
    tenantId: string,
    variantId: string,
    lines: { materialId: string; quantityPerUnit: number }[],
  ): Promise<void> {
    await db
      .delete(variantRecipes)
      .where(
        and(
          eq(variantRecipes.tenantId, tenantId),
          eq(variantRecipes.variantId, variantId),
        ),
      );
    if (lines.length > 0) {
      await db
        .insert(variantRecipes)
        .values(lines.map((line) => ({ tenantId, variantId, ...line })));
    }
  }

  async recipesFor(
    db: Executor,
    tenantId: string,
    variantIds: string[],
  ): Promise<RecipeLine[]> {
    if (variantIds.length === 0) {
      return [];
    }

    return db
      .select({
        variantId: variantRecipes.variantId,
        materialId: variantRecipes.materialId,
        quantityPerUnit: variantRecipes.quantityPerUnit,
      })
      .from(variantRecipes)
      .where(
        and(
          eq(variantRecipes.tenantId, tenantId),
          inArray(variantRecipes.variantId, variantIds),
        ),
      );
  }

  async insertOrder(
    db: Executor,
    values: typeof productionOrders.$inferInsert,
  ): Promise<ProductionOrderRow> {
    const [row] = await db.insert(productionOrders).values(values).returning();
    if (!row) {
      throw new Error('Production order insert returned no row');
    }

    return row;
  }

  async updateOrder(
    db: Executor,
    tenantId: string,
    id: string,
    changes: Partial<typeof productionOrders.$inferInsert>,
  ): Promise<void> {
    await db
      .update(productionOrders)
      .set({ ...changes, updatedAt: new Date() })
      .where(
        and(
          eq(productionOrders.tenantId, tenantId),
          eq(productionOrders.id, id),
        ),
      );
  }

  async lockOrder(
    db: Executor,
    tenantId: string,
    id: string,
  ): Promise<ProductionOrderRow | undefined> {
    const [row] = await db
      .select()
      .from(productionOrders)
      .where(
        and(
          eq(productionOrders.tenantId, tenantId),
          eq(productionOrders.id, id),
        ),
      )
      .for('update')
      .limit(1);

    return row;
  }

  async insertItems(
    db: Executor,
    tenantId: string,
    productionOrderId: string,
    items: { variantId: string; quantity: number }[],
  ): Promise<void> {
    // Rows of one statement share `created_at`; a 1 ms step keeps the order they were sent in.
    const base = Date.now();
    await db.insert(productionOrderItems).values(
      items.map((item, index) => ({
        tenantId,
        productionOrderId,
        variantId: item.variantId,
        quantityPlanned: item.quantity,
        createdAt: new Date(base + index),
      })),
    );
  }

  async deleteItems(
    db: Executor,
    tenantId: string,
    productionOrderId: string,
  ): Promise<void> {
    await db
      .delete(productionOrderItems)
      .where(
        and(
          eq(productionOrderItems.tenantId, tenantId),
          eq(productionOrderItems.productionOrderId, productionOrderId),
        ),
      );
  }

  async items(
    db: Executor,
    tenantId: string,
    productionOrderId: string,
  ): Promise<ProductionItemRow[]> {
    return db
      .select()
      .from(productionOrderItems)
      .where(
        and(
          eq(productionOrderItems.tenantId, tenantId),
          eq(productionOrderItems.productionOrderId, productionOrderId),
        ),
      )
      .orderBy(
        asc(productionOrderItems.createdAt),
        asc(productionOrderItems.id),
      );
  }

  async setItemResult(
    db: Executor,
    tenantId: string,
    itemId: string,
    result: {
      produced: number;
      defective: number;
      inventoryMovementId: string | null;
    },
  ): Promise<void> {
    await db
      .update(productionOrderItems)
      .set({
        quantityProduced: result.produced,
        quantityDefective: result.defective,
        inventoryMovementId: result.inventoryMovementId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(productionOrderItems.tenantId, tenantId),
          eq(productionOrderItems.id, itemId),
        ),
      );
  }

  async insertConsumptions(
    db: Executor,
    tenantId: string,
    productionOrderId: string,
    rows: {
      materialId: string;
      quantity: number;
      movementId: string;
      unitCostCents: number;
    }[],
  ): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    await db.insert(productionConsumptions).values(
      rows.map((row) => ({
        tenantId,
        productionOrderId,
        materialId: row.materialId,
        quantity: row.quantity,
        materialMovementId: row.movementId,
        unitCostCents: row.unitCostCents,
      })),
    );
  }

  async consumptionMovementIds(
    db: Executor,
    tenantId: string,
    productionOrderId: string,
  ): Promise<string[]> {
    const rows = await db
      .select({ id: productionConsumptions.materialMovementId })
      .from(productionConsumptions)
      .where(
        and(
          eq(productionConsumptions.tenantId, tenantId),
          eq(productionConsumptions.productionOrderId, productionOrderId),
        ),
      );

    return rows.map((row) => row.id);
  }

  async list(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListProductionOrdersFilter,
  ) {
    const where = and(
      eq(productionOrders.tenantId, tenantId),
      filter.status ? eq(productionOrders.status, filter.status) : undefined,
      filter.branchId
        ? eq(productionOrders.branchId, filter.branchId)
        : undefined,
    );

    const [rows, [total]] = await Promise.all([
      this.database
        .select(orderColumns)
        .from(productionOrders)
        .innerJoin(
          branches,
          and(
            eq(branches.tenantId, productionOrders.tenantId),
            eq(branches.id, productionOrders.branchId),
          ),
        )
        .where(where)
        .orderBy(desc(productionOrders.createdAt), desc(productionOrders.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database
        .select({ value: count() })
        .from(productionOrders)
        .where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async find(
    db: Executor,
    tenantId: string,
    id: string,
  ): Promise<ProductionOrderDetail | null> {
    const [order] = await db
      .select(orderColumns)
      .from(productionOrders)
      .innerJoin(
        branches,
        and(
          eq(branches.tenantId, productionOrders.tenantId),
          eq(branches.id, productionOrders.branchId),
        ),
      )
      .where(
        and(
          eq(productionOrders.tenantId, tenantId),
          eq(productionOrders.id, id),
        ),
      )
      .limit(1);
    if (!order) {
      return null;
    }

    const [items, consumptions] = await Promise.all([
      db
        .select({
          id: productionOrderItems.id,
          variantId: productionOrderItems.variantId,
          sku: productVariants.sku,
          size: productVariants.size,
          color: productVariants.color,
          productName: products.name,
          quantityPlanned: productionOrderItems.quantityPlanned,
          quantityProduced: productionOrderItems.quantityProduced,
          quantityDefective: productionOrderItems.quantityDefective,
        })
        .from(productionOrderItems)
        .innerJoin(
          productVariants,
          and(
            eq(productVariants.tenantId, productionOrderItems.tenantId),
            eq(productVariants.id, productionOrderItems.variantId),
          ),
        )
        .innerJoin(
          products,
          and(
            eq(products.tenantId, productVariants.tenantId),
            eq(products.id, productVariants.productId),
          ),
        )
        .where(
          and(
            eq(productionOrderItems.tenantId, tenantId),
            eq(productionOrderItems.productionOrderId, id),
          ),
        )
        .orderBy(
          asc(productionOrderItems.createdAt),
          asc(productionOrderItems.id),
        ),
      db
        .select({
          materialId: productionConsumptions.materialId,
          materialName: materials.name,
          unit: materials.unit,
          quantity: productionConsumptions.quantity,
          unitCostCents: productionConsumptions.unitCostCents,
        })
        .from(productionConsumptions)
        .innerJoin(
          materials,
          and(
            eq(materials.tenantId, productionConsumptions.tenantId),
            eq(materials.id, productionConsumptions.materialId),
          ),
        )
        .where(
          and(
            eq(productionConsumptions.tenantId, tenantId),
            eq(productionConsumptions.productionOrderId, id),
          ),
        )
        .orderBy(asc(materials.name)),
    ]);

    const costed = consumptions.map((row) => ({
      ...row,
      costCents: consumptionCost(row.quantity, row.unitCostCents),
    }));

    return {
      ...order,
      items: items.map((item) => ({
        id: item.id,
        variantId: item.variantId,
        description: `${item.productName} · ${item.size} · ${item.color} (${item.sku})`,
        quantityPlanned: item.quantityPlanned,
        quantityProduced: item.quantityProduced,
        quantityDefective: item.quantityDefective,
      })),
      consumptions: costed,
      materialCostCents: costed.reduce((sum, row) => sum + row.costCents, 0),
    };
  }
}
