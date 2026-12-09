import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, gte, isNull, lt } from 'drizzle-orm';
import type { Database } from '../../shared/database/database.js';
import { branches, expenses } from '../../shared/database/schema/index.js';
import type { ListExpensesFilter } from './finance.schemas.js';

export type ExpenseRow = typeof expenses.$inferSelect;

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class FinanceRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async branchExists(tenantId: string, branchId: string): Promise<boolean> {
    const [row] = await this.database
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.tenantId, tenantId), eq(branches.id, branchId)))
      .limit(1);

    return row !== undefined;
  }

  async insert(values: typeof expenses.$inferInsert): Promise<ExpenseRow> {
    const [row] = await this.database
      .insert(expenses)
      .values(values)
      .returning();
    if (!row) {
      throw new Error('Expense insert returned no row');
    }

    return row;
  }

  async find(tenantId: string, id: string): Promise<ExpenseRow | undefined> {
    const [row] = await this.database
      .select()
      .from(expenses)
      .where(and(eq(expenses.tenantId, tenantId), eq(expenses.id, id)))
      .limit(1);

    return row;
  }

  /** Voids once; returns the row only if this call did it. */
  async void(
    tenantId: string,
    id: string,
    userId: string,
  ): Promise<ExpenseRow | undefined> {
    const [row] = await this.database
      .update(expenses)
      .set({ voidedAt: new Date(), voidedBy: userId, updatedAt: new Date() })
      .where(
        and(
          eq(expenses.tenantId, tenantId),
          eq(expenses.id, id),
          isNull(expenses.voidedAt),
        ),
      )
      .returning();

    return row;
  }

  async list(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListExpensesFilter,
    range: { start: Date; end: Date } | undefined,
  ) {
    const where = and(
      eq(expenses.tenantId, tenantId),
      filter.includeVoided ? undefined : isNull(expenses.voidedAt),
      filter.category ? eq(expenses.category, filter.category) : undefined,
      filter.branchId ? eq(expenses.branchId, filter.branchId) : undefined,
      range ? gte(expenses.occurredAt, range.start) : undefined,
      range ? lt(expenses.occurredAt, range.end) : undefined,
    );

    const [rows, [total]] = await Promise.all([
      this.database
        .select()
        .from(expenses)
        .where(where)
        .orderBy(desc(expenses.occurredAt), desc(expenses.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(expenses).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }
}
