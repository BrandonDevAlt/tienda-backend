import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, ilike, isNull, or } from 'drizzle-orm';
import { likePattern } from '../../shared/common/stock.schemas.js';
import type { Database } from '../../shared/database/database.js';
import { customers } from '../../shared/database/schema/index.js';
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from './customers.schemas.js';

export interface CustomerView {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  document: string | null;
  address: string | null;
  notes: string | null;
  createdAt: Date;
}

const columns = {
  id: customers.id,
  name: customers.name,
  email: customers.email,
  phone: customers.phone,
  document: customers.document,
  address: customers.address,
  notes: customers.notes,
  createdAt: customers.createdAt,
};

/** Every query is scoped by `tenant_id` and hides soft-deleted rows. */
export class CustomersRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async list(tenantId: string, page: number, pageSize: number, q?: string) {
    const where = and(
      eq(customers.tenantId, tenantId),
      isNull(customers.deletedAt),
      q
        ? or(
            ilike(customers.name, likePattern(q)),
            ilike(customers.email, likePattern(q)),
            ilike(customers.document, likePattern(q)),
          )
        : undefined,
    );
    const [rows, [total]] = await Promise.all([
      this.database
        .select(columns)
        .from(customers)
        .where(where)
        .orderBy(asc(customers.name), asc(customers.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(customers).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async find(tenantId: string, id: string): Promise<CustomerView | undefined> {
    const [row] = await this.database
      .select(columns)
      .from(customers)
      .where(this.scope(tenantId, id))
      .limit(1);

    return row;
  }

  async create(
    tenantId: string,
    input: CreateCustomerInput,
  ): Promise<CustomerView> {
    const [row] = await this.database
      .insert(customers)
      .values({ tenantId, ...input })
      .returning(columns);
    if (!row) {
      throw new Error('Customer insert returned no row');
    }

    return row;
  }

  async update(
    tenantId: string,
    id: string,
    changes: UpdateCustomerInput,
  ): Promise<CustomerView | undefined> {
    const [row] = await this.database
      .update(customers)
      .set({ ...changes, updatedAt: new Date() })
      .where(this.scope(tenantId, id))
      .returning(columns);

    return row;
  }

  async softDelete(tenantId: string, id: string): Promise<boolean> {
    const rows = await this.database
      .update(customers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(this.scope(tenantId, id))
      .returning({ id: customers.id });

    return rows.length > 0;
  }

  private scope(tenantId: string, id: string) {
    return and(
      eq(customers.tenantId, tenantId),
      eq(customers.id, id),
      isNull(customers.deletedAt),
    );
  }
}
