import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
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
  materialMovements,
  materialStock,
  materials,
  suppliers,
} from '../../shared/database/schema/index.js';
import type {
  CreateMaterialInput,
  ListMovementsFilter,
  RecordMovementInput,
  UpdateMaterialInput,
} from './materials.schemas.js';

export interface MaterialView {
  id: string;
  code: string;
  name: string;
  unit: (typeof materials.$inferSelect)['unit'];
  unitCostCents: number;
  minStock: number;
  supplierId: string | null;
  totalStock: number;
}

export interface MaterialDetail extends MaterialView {
  stock: { branchId: string; branchName: string; quantity: number }[];
}

export interface MovementView {
  id: string;
  materialId: string;
  branchId: string;
  direction: 'in' | 'out';
  quantity: number;
  reason: (typeof materialMovements.$inferSelect)['reason'];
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

// Raw aliases: Drizzle drops table qualifiers in single-table selects, which would make the subquery self-referential.
const totalStock = sql<number>`coalesce((select sum(ms.quantity) from material_stock ms where ms.tenant_id = materials.tenant_id and ms.material_id = materials.id), 0)::float8`;

const materialColumns = {
  id: materials.id,
  code: materials.code,
  name: materials.name,
  unit: materials.unit,
  unitCostCents: materials.unitCostCents,
  minStock: materials.minStock,
  supplierId: materials.supplierId,
  totalStock,
};

const movementColumns = {
  id: materialMovements.id,
  materialId: materialMovements.materialId,
  branchId: materialMovements.branchId,
  direction: materialMovements.direction,
  quantity: materialMovements.quantity,
  reason: materialMovements.reason,
  reference: materialMovements.reference,
  note: materialMovements.note,
  reversesMovementId: materialMovements.reversesMovementId,
  createdBy: materialMovements.createdBy,
  occurredAt: materialMovements.occurredAt,
};

export class InsufficientStock extends Error {}

export function translateMovementError(error: unknown): MovementResult {
  if (
    error instanceof InsufficientStock ||
    isCheckViolation(error, 'material_stock_quantity_check')
  ) {
    return { status: 'insufficient_stock' };
  }
  if (isUniqueViolation(error, 'material_movements_reverses_unique')) {
    return { status: 'already_reversed' };
  }
  throw error;
}

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class MaterialsRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async list(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: { q?: string | undefined; supplierId?: string | undefined },
  ) {
    const where = and(
      eq(materials.tenantId, tenantId),
      isNull(materials.deletedAt),
      filter.supplierId
        ? eq(materials.supplierId, filter.supplierId)
        : undefined,
      filter.q
        ? or(
            ilike(materials.name, likePattern(filter.q)),
            ilike(materials.code, likePattern(filter.q)),
          )
        : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select(materialColumns)
        .from(materials)
        .where(where)
        .orderBy(asc(materials.name), asc(materials.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(materials).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async find(
    tenantId: string,
    id: string,
  ): Promise<MaterialDetail | undefined> {
    const [material] = await this.database
      .select(materialColumns)
      .from(materials)
      .where(this.scope(tenantId, id))
      .limit(1);
    if (!material) {
      return undefined;
    }

    const stock = await this.database
      .select({
        branchId: branches.id,
        branchName: branches.name,
        quantity: sql<number>`coalesce(${materialStock.quantity}, 0)::float8`,
      })
      .from(branches)
      .leftJoin(
        materialStock,
        and(
          eq(materialStock.tenantId, branches.tenantId),
          eq(materialStock.branchId, branches.id),
          eq(materialStock.materialId, id),
        ),
      )
      .where(and(eq(branches.tenantId, tenantId), eq(branches.isActive, true)))
      .orderBy(asc(branches.name));

    return { ...material, stock };
  }

  async supplierExists(tenantId: string, supplierId: string): Promise<boolean> {
    const [row] = await this.database
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(
        and(
          eq(suppliers.tenantId, tenantId),
          eq(suppliers.id, supplierId),
          isNull(suppliers.deletedAt),
        ),
      )
      .limit(1);

    return row !== undefined;
  }

  /** Returns `undefined` when the code already exists in the tenant. */
  async create(
    tenantId: string,
    input: CreateMaterialInput,
  ): Promise<MaterialDetail | undefined> {
    try {
      const [row] = await this.database
        .insert(materials)
        .values({ tenantId, ...input })
        .returning({ id: materials.id });
      return row ? await this.find(tenantId, row.id) : undefined;
    } catch (error) {
      if (isUniqueViolation(error, 'materials_tenant_code_unique')) {
        return undefined;
      }
      throw error;
    }
  }

  async update(
    tenantId: string,
    id: string,
    changes: UpdateMaterialInput,
  ): Promise<MaterialDetail | undefined> {
    const rows = await this.database
      .update(materials)
      .set({ ...changes, updatedAt: new Date() })
      .where(this.scope(tenantId, id))
      .returning({ id: materials.id });

    return rows.length > 0 ? this.find(tenantId, id) : undefined;
  }

  async softDelete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.database
      .update(materials)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(this.scope(tenantId, id))
      .returning({ id: materials.id });

    return rows.length > 0;
  }

  async alerts(tenantId: string, page: number, pageSize: number) {
    const current = sql<number>`coalesce(${materialStock.quantity}, 0)`;
    const where = and(
      eq(materials.tenantId, tenantId),
      isNull(materials.deletedAt),
      sql`${current} <= ${materials.minStock}`,
    );
    const joinCondition = and(
      eq(materialStock.tenantId, materials.tenantId),
      eq(materialStock.branchId, branches.id),
      eq(materialStock.materialId, materials.id),
    );
    const branchJoin = and(
      eq(branches.tenantId, materials.tenantId),
      eq(branches.isActive, true),
    );

    const [rows, [total]] = await Promise.all([
      this.database
        .select({
          materialId: materials.id,
          code: materials.code,
          name: materials.name,
          unit: materials.unit,
          branchId: branches.id,
          branchName: branches.name,
          quantity: sql<number>`${current}::float8`,
          minStock: materials.minStock,
        })
        .from(materials)
        .innerJoin(branches, branchJoin)
        .leftJoin(materialStock, joinCondition)
        .where(where)
        .orderBy(asc(materials.name), asc(branches.name))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database
        .select({ value: count() })
        .from(materials)
        .innerJoin(branches, branchJoin)
        .leftJoin(materialStock, joinCondition)
        .where(where),
    ]);

    return {
      rows: rows.map((row) => ({
        ...row,
        level: row.quantity <= 0 ? ('out' as const) : ('low' as const),
      })),
      total: total?.value ?? 0,
    };
  }

  async listMovements(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: Omit<ListMovementsFilter, 'page' | 'pageSize'>,
  ) {
    const where = and(
      eq(materialMovements.tenantId, tenantId),
      filter.materialId
        ? eq(materialMovements.materialId, filter.materialId)
        : undefined,
      filter.branchId
        ? eq(materialMovements.branchId, filter.branchId)
        : undefined,
      filter.direction
        ? eq(materialMovements.direction, filter.direction)
        : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select(movementColumns)
        .from(materialMovements)
        .where(where)
        .orderBy(desc(materialMovements.occurredAt), desc(materialMovements.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database
        .select({ value: count() })
        .from(materialMovements)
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
    transaction: DatabaseTransaction,
    tenantId: string,
    userId: string,
    input: RecordMovementInput,
    extra: {
      reason?: MovementView['reason'];
      reversesMovementId?: string;
    } = {},
  ): Promise<MovementResult> {
    const [material] = await transaction
      .select({ id: materials.id })
      .from(materials)
      .where(this.scope(tenantId, input.materialId))
      .limit(1);
    const [branch] = await transaction
      .select({ id: branches.id })
      .from(branches)
      .where(
        and(eq(branches.tenantId, tenantId), eq(branches.id, input.branchId)),
      )
      .limit(1);
    if (!material || !branch) {
      return { status: 'not_found' };
    }

    const [movement] = await transaction
      .insert(materialMovements)
      .values({
        tenantId,
        branchId: input.branchId,
        materialId: input.materialId,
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
      .from(materialMovements)
      .where(
        and(
          eq(materialMovements.tenantId, tenantId),
          eq(materialMovements.id, id),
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
        materialId: original.materialId,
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
    transaction: DatabaseTransaction,
    tenantId: string,
    input: { branchId: string; materialId: string },
    delta: number,
  ): Promise<number> {
    const updated = await transaction
      .update(materialStock)
      .set({
        quantity: sql`${materialStock.quantity} + ${delta}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(materialStock.tenantId, tenantId),
          eq(materialStock.branchId, input.branchId),
          eq(materialStock.materialId, input.materialId),
        ),
      )
      .returning({ quantity: sql<number>`${materialStock.quantity}::float8` });
    if (updated[0]) {
      return updated[0].quantity;
    }
    if (delta < 0) {
      throw new InsufficientStock();
    }

    const [created] = await transaction
      .insert(materialStock)
      .values({
        tenantId,
        branchId: input.branchId,
        materialId: input.materialId,
        quantity: delta,
      })
      .onConflictDoUpdate({
        target: [
          materialStock.tenantId,
          materialStock.branchId,
          materialStock.materialId,
        ],
        set: { quantity: sql`${materialStock.quantity} + ${delta}` },
      })
      .returning({ quantity: sql<number>`${materialStock.quantity}::float8` });

    return created?.quantity ?? delta;
  }

  private scope(tenantId: string, id: string): SQL | undefined {
    return and(
      eq(materials.tenantId, tenantId),
      eq(materials.id, id),
      isNull(materials.deletedAt),
    );
  }
}
