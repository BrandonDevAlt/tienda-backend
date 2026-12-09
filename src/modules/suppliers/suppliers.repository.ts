import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, ilike, isNull, or } from 'drizzle-orm';
import { likePattern } from '../../shared/common/stock.schemas.js';
import type { Database } from '../../shared/database/database.js';
import { suppliers } from '../../shared/database/schema/index.js';
import type {
  CreateSupplierInput,
  UpdateSupplierInput,
} from './suppliers.schemas.js';

export interface SupplierView {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  createdAt: Date;
}

const columns = {
  id: suppliers.id,
  name: suppliers.name,
  contactName: suppliers.contactName,
  email: suppliers.email,
  phone: suppliers.phone,
  notes: suppliers.notes,
  createdAt: suppliers.createdAt,
};

/** Every query is scoped by `tenant_id` and hides soft-deleted rows. */
export class SuppliersRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async list(tenantId: string, page: number, pageSize: number, q?: string) {
    const where = and(
      eq(suppliers.tenantId, tenantId),
      isNull(suppliers.deletedAt),
      q
        ? or(
            ilike(suppliers.name, likePattern(q)),
            ilike(suppliers.contactName, likePattern(q)),
          )
        : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select(columns)
        .from(suppliers)
        .where(where)
        .orderBy(asc(suppliers.name), asc(suppliers.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(suppliers).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async find(tenantId: string, id: string): Promise<SupplierView | undefined> {
    const [row] = await this.database
      .select(columns)
      .from(suppliers)
      .where(this.scope(tenantId, id))
      .limit(1);

    return row;
  }

  async create(
    tenantId: string,
    input: CreateSupplierInput,
  ): Promise<SupplierView> {
    const [row] = await this.database
      .insert(suppliers)
      .values({ tenantId, ...input })
      .returning(columns);
    if (!row) {
      throw new Error('Supplier insert returned no row');
    }

    return row;
  }

  async update(
    tenantId: string,
    id: string,
    changes: UpdateSupplierInput,
  ): Promise<SupplierView | undefined> {
    const [row] = await this.database
      .update(suppliers)
      .set({ ...changes, updatedAt: new Date() })
      .where(this.scope(tenantId, id))
      .returning(columns);

    return row;
  }

  async softDelete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.database
      .update(suppliers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(this.scope(tenantId, id))
      .returning({ id: suppliers.id });

    return rows.length > 0;
  }

  private scope(tenantId: string, id: string) {
    return and(
      eq(suppliers.tenantId, tenantId),
      eq(suppliers.id, id),
      isNull(suppliers.deletedAt),
    );
  }
}
