import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type {
  Database,
  DatabaseTransaction,
} from '../../shared/database/database.js';
import {
  branches,
  customers,
  deliveries,
  membershipRoles,
  memberships,
  salesOrders,
  users,
} from '../../shared/database/schema/index.js';
import type { ListDeliveriesFilter } from './deliveries.schemas.js';

export type Executor = Database | DatabaseTransaction;
export type DeliveryRow = typeof deliveries.$inferSelect;

const deliveryColumns = {
  id: deliveries.id,
  status: deliveries.status,
  orderId: deliveries.orderId,
  orderNumber: salesOrders.number,
  customerName: customers.name,
  branchId: deliveries.branchId,
  branchName: branches.name,
  courierId: deliveries.courierId,
  courierEmail: users.email,
  route: deliveries.route,
  address: deliveries.address,
  scheduledFor: deliveries.scheduledFor,
  authorizedBy: deliveries.authorizedBy,
  dispatchedAt: deliveries.dispatchedAt,
  receivedAt: deliveries.receivedAt,
  receivedBy: deliveries.receivedBy,
  receptionNote: deliveries.receptionNote,
  failureReason: deliveries.failureReason,
  createdAt: deliveries.createdAt,
};

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class DeliveriesRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  transaction<T>(work: (transaction: DatabaseTransaction) => Promise<T>) {
    return this.database.transaction(work);
  }

  get db(): Executor {
    return this.database;
  }

  /** An active member of the tenant holding the delivery role. */
  async isCourier(
    db: Executor,
    tenantId: string,
    userId: string,
  ): Promise<boolean> {
    const [row] = await db
      .select({ id: memberships.id })
      .from(memberships)
      .innerJoin(
        membershipRoles,
        and(
          eq(membershipRoles.tenantId, memberships.tenantId),
          eq(membershipRoles.membershipId, memberships.id),
        ),
      )
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, userId),
          eq(memberships.isActive, true),
          eq(membershipRoles.role, 'delivery'),
        ),
      )
      .limit(1);

    return row !== undefined;
  }

  async couriers(tenantId: string) {
    return this.database
      .select({ userId: users.id, email: users.email })
      .from(memberships)
      .innerJoin(
        membershipRoles,
        and(
          eq(membershipRoles.tenantId, memberships.tenantId),
          eq(membershipRoles.membershipId, memberships.id),
        ),
      )
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.isActive, true),
          eq(membershipRoles.role, 'delivery'),
        ),
      )
      .orderBy(asc(users.email));
  }

  async insert(
    db: Executor,
    values: typeof deliveries.$inferInsert,
  ): Promise<DeliveryRow> {
    const [row] = await db.insert(deliveries).values(values).returning();
    if (!row) {
      throw new Error('Delivery insert returned no row');
    }

    return row;
  }

  async update(
    db: Executor,
    tenantId: string,
    id: string,
    changes: Partial<typeof deliveries.$inferInsert>,
  ): Promise<void> {
    await db
      .update(deliveries)
      .set({ ...changes, updatedAt: new Date() })
      .where(and(eq(deliveries.tenantId, tenantId), eq(deliveries.id, id)));
  }

  /** Locks the row; a courier-only caller only sees their own deliveries. */
  async lock(
    db: Executor,
    tenantId: string,
    id: string,
    courierId?: string,
  ): Promise<DeliveryRow | undefined> {
    const [row] = await db
      .select()
      .from(deliveries)
      .where(
        and(
          eq(deliveries.tenantId, tenantId),
          eq(deliveries.id, id),
          courierId ? eq(deliveries.courierId, courierId) : undefined,
        ),
      )
      .for('update')
      .limit(1);

    return row;
  }

  private base() {
    return this.database
      .select(deliveryColumns)
      .from(deliveries)
      .innerJoin(
        salesOrders,
        and(
          eq(salesOrders.tenantId, deliveries.tenantId),
          eq(salesOrders.id, deliveries.orderId),
        ),
      )
      .innerJoin(
        branches,
        and(
          eq(branches.tenantId, deliveries.tenantId),
          eq(branches.id, deliveries.branchId),
        ),
      )
      .leftJoin(
        customers,
        and(
          eq(customers.tenantId, salesOrders.tenantId),
          eq(customers.id, salesOrders.customerId),
        ),
      )
      .leftJoin(users, eq(users.id, deliveries.courierId));
  }

  async list(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListDeliveriesFilter,
    courierOnly?: string,
  ) {
    const where = and(
      eq(deliveries.tenantId, tenantId),
      courierOnly ? eq(deliveries.courierId, courierOnly) : undefined,
      filter.status ? eq(deliveries.status, filter.status) : undefined,
      filter.courierId ? eq(deliveries.courierId, filter.courierId) : undefined,
      filter.orderId ? eq(deliveries.orderId, filter.orderId) : undefined,
      filter.branchId ? eq(deliveries.branchId, filter.branchId) : undefined,
    );

    const [rows, [total]] = await Promise.all([
      this.base()
        .where(where)
        .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(deliveries).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async find(tenantId: string, id: string, courierOnly?: string) {
    const [row] = await this.base()
      .where(
        and(
          eq(deliveries.tenantId, tenantId),
          eq(deliveries.id, id),
          courierOnly ? eq(deliveries.courierId, courierOnly) : undefined,
        ),
      )
      .limit(1);

    return row ?? null;
  }
}
