import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import {
  isCheckViolation,
  isUniqueViolation,
} from '../../shared/common/db-errors.js';
import { likePattern } from '../../shared/common/stock.schemas.js';
import type {
  Database,
  DatabaseTransaction,
} from '../../shared/database/database.js';
import {
  branches,
  inventoryMovements,
  productVariants,
  products,
  variantStock,
} from '../../shared/database/schema/index.js';
import type {
  ListMovementsFilter,
  RecordMovementInput,
  StockFilter,
} from './inventory.schemas.js';

export interface MovementView {
  id: string;
  variantId: string;
  branchId: string;
  direction: 'in' | 'out';
  quantity: number;
  reason: (typeof inventoryMovements.$inferSelect)['reason'];
  reference: string | null;
  note: string | null;
  reversesMovementId: string | null;
  createdBy: string | null;
  occurredAt: Date;
}

export type MovementResult =
  | { status: 'ok'; movement: MovementView; stock: number }
  | { status: 'not_found' }
  | { status: 'insufficient_stock' }
  | { status: 'already_reversed' }
  | { status: 'not_reversible' };

const movementColumns = {
  id: inventoryMovements.id,
  variantId: inventoryMovements.variantId,
  branchId: inventoryMovements.branchId,
  direction: inventoryMovements.direction,
  quantity: inventoryMovements.quantity,
  reason: inventoryMovements.reason,
  reference: inventoryMovements.reference,
  note: inventoryMovements.note,
  reversesMovementId: inventoryMovements.reversesMovementId,
  createdBy: inventoryMovements.createdBy,
  occurredAt: inventoryMovements.occurredAt,
};

export class InsufficientStock extends Error {}

type Transaction = DatabaseTransaction;

export function translateMovementError(error: unknown): MovementResult {
  if (
    error instanceof InsufficientStock ||
    isCheckViolation(error, 'variant_stock_quantity_check')
  ) {
    return { status: 'insufficient_stock' };
  }
  if (isUniqueViolation(error, 'inventory_movements_reverses_unique')) {
    return { status: 'already_reversed' };
  }
  throw error;
}

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class InventoryRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  /**
   * Stock per variant and active branch. A variant that was never stocked still
   * appears with quantity 0 so a depleted item is never invisible.
   */
  async stock(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: StockFilter,
  ) {
    const current = sql<number>`coalesce(${variantStock.quantity}, 0)`;
    const where = and(
      eq(productVariants.tenantId, tenantId),
      isNull(productVariants.deletedAt),
      isNull(products.deletedAt),
      filter.branchId ? eq(branches.id, filter.branchId) : undefined,
      filter.productId
        ? eq(productVariants.productId, filter.productId)
        : undefined,
      filter.size ? eq(productVariants.size, filter.size) : undefined,
      filter.color ? eq(productVariants.color, filter.color) : undefined,
      filter.q
        ? or(
            ilike(productVariants.sku, likePattern(filter.q)),
            ilike(products.name, likePattern(filter.q)),
          )
        : undefined,
      filter.lowStock === true
        ? sql`${current} <= ${productVariants.minStock}`
        : filter.lowStock === false
          ? sql`${current} > ${productVariants.minStock}`
          : undefined,
    );
    const productJoin = and(
      eq(products.tenantId, productVariants.tenantId),
      eq(products.id, productVariants.productId),
    );
    const branchJoin = and(
      eq(branches.tenantId, productVariants.tenantId),
      eq(branches.isActive, true),
    );
    const stockJoin = and(
      eq(variantStock.tenantId, productVariants.tenantId),
      eq(variantStock.branchId, branches.id),
      eq(variantStock.variantId, productVariants.id),
    );

    const [rows, [total]] = await Promise.all([
      this.database
        .select({
          variantId: productVariants.id,
          sku: productVariants.sku,
          productId: products.id,
          productName: products.name,
          size: productVariants.size,
          color: productVariants.color,
          branchId: branches.id,
          branchName: branches.name,
          quantity: sql<number>`${current}::int`,
          minStock: productVariants.minStock,
        })
        .from(productVariants)
        .innerJoin(products, productJoin)
        .innerJoin(branches, branchJoin)
        .leftJoin(variantStock, stockJoin)
        .where(where)
        .orderBy(
          asc(products.name),
          asc(productVariants.size),
          asc(productVariants.color),
          asc(branches.name),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database
        .select({ value: count() })
        .from(productVariants)
        .innerJoin(products, productJoin)
        .innerJoin(branches, branchJoin)
        .leftJoin(variantStock, stockJoin)
        .where(where),
    ]);

    return {
      rows: rows.map((row) => ({
        ...row,
        level:
          row.quantity <= 0
            ? ('out' as const)
            : row.quantity <= row.minStock
              ? ('low' as const)
              : ('ok' as const),
      })),
      total: total?.value ?? 0,
    };
  }

  async listMovements(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListMovementsFilter,
  ) {
    const where = and(
      eq(inventoryMovements.tenantId, tenantId),
      filter.variantId
        ? eq(inventoryMovements.variantId, filter.variantId)
        : undefined,
      filter.branchId
        ? eq(inventoryMovements.branchId, filter.branchId)
        : undefined,
      filter.direction
        ? eq(inventoryMovements.direction, filter.direction)
        : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select(movementColumns)
        .from(inventoryMovements)
        .where(where)
        .orderBy(
          desc(inventoryMovements.occurredAt),
          desc(inventoryMovements.id),
        )
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database
        .select({ value: count() })
        .from(inventoryMovements)
        .where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  /** Inserts the movement and moves the consolidated stock in one transaction. */
  async recordMovement(
    tenantId: string,
    userId: string,
    input: RecordMovementInput,
    extra: {
      reason?: MovementView['reason'];
      reversesMovementId?: string;
    } = {},
  ): Promise<MovementResult> {
    try {
      return await this.database.transaction((transaction) =>
        this.recordWithin(transaction, tenantId, userId, input, extra),
      );
    } catch (error) {
      return translateMovementError(error);
    }
  }

  /**
   * The movement + stock change on an existing transaction. Throws on
   * insufficient stock or a double reversal; the caller decides how to roll back.
   */
  async recordWithin(
    transaction: Transaction,
    tenantId: string,
    userId: string,
    input: RecordMovementInput,
    extra: {
      reason?: MovementView['reason'];
      reversesMovementId?: string;
    } = {},
  ): Promise<MovementResult> {
    const [variant] = await transaction
      .select({ id: productVariants.id })
      .from(productVariants)
      .where(
        and(
          eq(productVariants.tenantId, tenantId),
          eq(productVariants.id, input.variantId),
          isNull(productVariants.deletedAt),
        ),
      )
      .limit(1);
    const [branch] = await transaction
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(eq(branches.tenantId, tenantId), eq(branches.id, input.branchId)),
      )
      .limit(1);
    if (!variant || !branch) {
      return { status: 'not_found' };
    }

    const [movement] = await transaction
      .insert(inventoryMovements)
      .values({
        tenantId,
        branchId: input.branchId,
        variantId: input.variantId,
        direction: input.direction,
        quantity: input.quantity,
        reason: extra.reason ?? input.reason,
        reference: input.reference ?? null,
        note: input.note ?? null,
        reversesMovementId: extra.reversesMovementId ?? null,
        createdBy: userId,
      })
      .returning(movementColumns);
    if (!movement) {
      throw new Error('Movement insert returned no row');
    }

    const delta = input.direction === 'in' ? input.quantity : -input.quantity;
    const stock = await this.applyDelta(transaction, tenantId, input, delta);

    return { status: 'ok', movement, stock };
  }

  /** Compensates a movement with an inverse one; originals are never touched. */
  async reverseMovement(
    tenantId: string,
    userId: string,
    id: string,
    note?: string,
  ): Promise<MovementResult> {
    const [original] = await this.database
      .select(movementColumns)
      .from(inventoryMovements)
      .where(
        and(
          eq(inventoryMovements.tenantId, tenantId),
          eq(inventoryMovements.id, id),
        ),
      )
      .limit(1);
    if (!original) {
      return { status: 'not_found' };
    }
    if (original.reason === 'reversal') {
      return { status: 'not_reversible' };
    }

    return this.recordMovement(
      tenantId,
      userId,
      {
        variantId: original.variantId,
        branchId: original.branchId,
        direction: original.direction === 'in' ? 'out' : 'in',
        quantity: original.quantity,
        reason: 'adjustment',
        reference: id,
        ...(note ? { note } : {}),
      },
      { reason: 'reversal', reversesMovementId: id },
    );
  }

  private async applyDelta(
    transaction: Transaction,
    tenantId: string,
    input: { branchId: string; variantId: string },
    delta: number,
  ): Promise<number> {
    const updated = await transaction
      .update(variantStock)
      .set({
        quantity: sql`${variantStock.quantity} + ${delta}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(variantStock.tenantId, tenantId),
          eq(variantStock.branchId, input.branchId),
          eq(variantStock.variantId, input.variantId),
        ),
      )
      .returning({ quantity: variantStock.quantity });
    if (updated[0]) {
      return updated[0].quantity;
    }
    if (delta < 0) {
      throw new InsufficientStock();
    }

    const [created] = await transaction
      .insert(variantStock)
      .values({
        tenantId,
        branchId: input.branchId,
        variantId: input.variantId,
        quantity: delta,
      })
      .onConflictDoUpdate({
        target: [
          variantStock.tenantId,
          variantStock.branchId,
          variantStock.variantId,
        ],
        set: { quantity: sql`${variantStock.quantity} + ${delta}` },
      })
      .returning({ quantity: variantStock.quantity });

    return created?.quantity ?? delta;
  }
}
