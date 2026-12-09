import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  count,
  desc,
  eq,
  isNull,
  inArray,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { NodePgQueryResultHKT } from 'drizzle-orm/node-postgres';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import type {
  Database,
  DatabaseTransaction,
} from '../../shared/database/database.js';
import * as schema from '../../shared/database/schema/index.js';
import {
  branches,
  customers,
  orderCounters,
  orderExchanges,
  payments,
  productVariants,
  products,
  salesOrderItems,
  salesOrders,
  tenants,
} from '../../shared/database/schema/index.js';
import type { DeliverableOrder } from '../../shared/contracts/ports/order-fulfillment.port.js';
import type { ListOrdersFilter } from './orders.schemas.js';
import { paymentStatus } from './orders.rules.js';

/** Works for both the pool-backed database and an open transaction. */
export type Executor = PgDatabase<NodePgQueryResultHKT, typeof schema>;

export type OrderRow = typeof salesOrders.$inferSelect;
export type ItemRow = typeof salesOrderItems.$inferSelect;

export interface VariantInfo {
  id: string;
  productId: string;
  priceCents: number;
  description: string;
}

export interface NewItem {
  variantId: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
}

const paidSql = sql<number>`(select coalesce(sum(p.amount_cents), 0)::int from payments p where p.tenant_id = sales_orders.tenant_id and p.order_id = sales_orders.id)`;

const orderColumns = {
  id: salesOrders.id,
  number: salesOrders.number,
  status: salesOrders.status,
  branchId: salesOrders.branchId,
  branchName: branches.name,
  customerId: salesOrders.customerId,
  customerName: customers.name,
  subtotalCents: salesOrders.subtotalCents,
  discountCents: salesOrders.discountCents,
  totalCents: salesOrders.totalCents,
  paidCents: paidSql,
  notes: salesOrders.notes,
  confirmedAt: salesOrders.confirmedAt,
  deliveredAt: salesOrders.deliveredAt,
  deliveryAuthorizedBy: salesOrders.deliveryAuthorizedBy,
  cancelledAt: salesOrders.cancelledAt,
  createdAt: salesOrders.createdAt,
};

const itemColumns = {
  id: salesOrderItems.id,
  variantId: salesOrderItems.variantId,
  description: salesOrderItems.description,
  quantity: salesOrderItems.quantity,
  unitPriceCents: salesOrderItems.unitPriceCents,
};

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class OrdersRepository {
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

  async customerExists(
    db: Executor,
    tenantId: string,
    customerId: string,
  ): Promise<boolean> {
    const [row] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.tenantId, tenantId),
          eq(customers.id, customerId),
          isNull(customers.deletedAt),
        ),
      )
      .limit(1);

    return row !== undefined;
  }

  /** Live variants of live products only. */
  async variantsByIds(
    db: Executor,
    tenantId: string,
    ids: string[],
  ): Promise<Map<string, VariantInfo>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await db
      .select({
        id: productVariants.id,
        productId: productVariants.productId,
        priceCents: productVariants.priceCents,
        sku: productVariants.sku,
        size: productVariants.size,
        color: productVariants.color,
        productName: products.name,
      })
      .from(productVariants)
      .innerJoin(
        products,
        and(
          eq(products.tenantId, productVariants.tenantId),
          eq(products.id, productVariants.productId),
        ),
      )
      .where(
        and(
          eq(productVariants.tenantId, tenantId),
          inArray(productVariants.id, ids),
          isNull(productVariants.deletedAt),
          isNull(products.deletedAt),
        ),
      );

    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          productId: row.productId,
          priceCents: row.priceCents,
          description: `${row.productName} · ${row.size} · ${row.color} (${row.sku})`,
        },
      ]),
    );
  }

  async findIdByIdempotencyKey(
    tenantId: string,
    key: string,
  ): Promise<string | undefined> {
    const [row] = await this.database
      .select({ id: salesOrders.id })
      .from(salesOrders)
      .where(
        and(
          eq(salesOrders.tenantId, tenantId),
          eq(salesOrders.idempotencyKey, key),
        ),
      )
      .limit(1);

    return row?.id;
  }

  async insertOrder(
    db: Executor,
    values: typeof salesOrders.$inferInsert,
  ): Promise<string> {
    const [row] = await db
      .insert(salesOrders)
      .values(values)
      .returning({ id: salesOrders.id });
    if (!row) {
      throw new Error('Order insert returned no row');
    }

    return row.id;
  }

  async insertItems(
    db: Executor,
    tenantId: string,
    orderId: string,
    items: NewItem[],
  ): Promise<void> {
    // Rows of one statement share `created_at`; a 1 ms step keeps the order they were sent in.
    const base = Date.now();
    await db.insert(salesOrderItems).values(
      items.map((item, index) => ({
        tenantId,
        orderId,
        ...item,
        createdAt: new Date(base + index),
      })),
    );
  }

  async deleteItems(
    db: Executor,
    tenantId: string,
    orderId: string,
  ): Promise<void> {
    await db
      .delete(salesOrderItems)
      .where(
        and(
          eq(salesOrderItems.tenantId, tenantId),
          eq(salesOrderItems.orderId, orderId),
        ),
      );
  }

  async updateOrder(
    db: Executor,
    tenantId: string,
    id: string,
    changes: Partial<typeof salesOrders.$inferInsert>,
  ): Promise<void> {
    await db
      .update(salesOrders)
      .set({ ...changes, updatedAt: new Date() })
      .where(and(eq(salesOrders.tenantId, tenantId), eq(salesOrders.id, id)));
  }

  async setItemMovement(
    db: Executor,
    tenantId: string,
    itemId: string,
    movementId: string,
  ): Promise<void> {
    await db
      .update(salesOrderItems)
      .set({ inventoryMovementId: movementId, updatedAt: new Date() })
      .where(
        and(
          eq(salesOrderItems.tenantId, tenantId),
          eq(salesOrderItems.id, itemId),
        ),
      );
  }

  /** Row lock: serializes every state change of one order. */
  async lockOrder(
    db: Executor,
    tenantId: string,
    id: string,
  ): Promise<OrderRow | undefined> {
    const [row] = await db
      .select()
      .from(salesOrders)
      .where(and(eq(salesOrders.tenantId, tenantId), eq(salesOrders.id, id)))
      .for('update')
      .limit(1);

    return row;
  }

  async orderItems(
    db: Executor,
    tenantId: string,
    orderId: string,
  ): Promise<ItemRow[]> {
    return db
      .select()
      .from(salesOrderItems)
      .where(
        and(
          eq(salesOrderItems.tenantId, tenantId),
          eq(salesOrderItems.orderId, orderId),
        ),
      )
      .orderBy(asc(salesOrderItems.createdAt), asc(salesOrderItems.id));
  }

  async lockItem(
    db: Executor,
    tenantId: string,
    orderId: string,
    itemId: string,
  ): Promise<ItemRow | undefined> {
    const [row] = await db
      .select()
      .from(salesOrderItems)
      .where(
        and(
          eq(salesOrderItems.tenantId, tenantId),
          eq(salesOrderItems.orderId, orderId),
          eq(salesOrderItems.id, itemId),
        ),
      )
      .for('update')
      .limit(1);

    return row;
  }

  /** Next gap-free receipt number; the counter row lock holds until commit. */
  async nextNumber(db: Executor, tenantId: string): Promise<number> {
    const [row] = await db
      .insert(orderCounters)
      .values({ tenantId, lastNumber: 1 })
      .onConflictDoUpdate({
        target: orderCounters.tenantId,
        set: { lastNumber: sql`${orderCounters.lastNumber} + 1` },
      })
      .returning({ value: orderCounters.lastNumber });
    if (!row) {
      throw new Error('Counter upsert returned no row');
    }

    return row.value;
  }

  /** Order summary for distribution: balance and where to deliver. */
  async deliveryInfo(
    db: Executor,
    tenantId: string,
    orderId: string,
  ): Promise<DeliverableOrder | null> {
    const [row] = await db
      .select({
        id: salesOrders.id,
        branchId: salesOrders.branchId,
        number: salesOrders.number,
        status: salesOrders.status,
        totalCents: salesOrders.totalCents,
        customerName: customers.name,
        customerAddress: customers.address,
      })
      .from(salesOrders)
      .leftJoin(
        customers,
        and(
          eq(customers.tenantId, salesOrders.tenantId),
          eq(customers.id, salesOrders.customerId),
        ),
      )
      .where(
        and(eq(salesOrders.tenantId, tenantId), eq(salesOrders.id, orderId)),
      )
      .limit(1);
    if (!row) {
      return null;
    }

    return { ...row, paidCents: await this.paidCents(db, tenantId, orderId) };
  }

  async paidCents(
    db: Executor,
    tenantId: string,
    orderId: string,
  ): Promise<number> {
    const [row] = await db
      .select({
        value: sql<number>`coalesce(sum(${payments.amountCents}), 0)::int`,
      })
      .from(payments)
      .where(
        and(eq(payments.tenantId, tenantId), eq(payments.orderId, orderId)),
      );

    return row?.value ?? 0;
  }

  async insertPayment(
    db: Executor,
    values: typeof payments.$inferInsert,
  ): Promise<{ id: string; paidAt: Date }> {
    const [row] = await db
      .insert(payments)
      .values(values)
      .returning({ id: payments.id, paidAt: payments.paidAt });
    if (!row) {
      throw new Error('Payment insert returned no row');
    }

    return row;
  }

  async exchangedQuantity(
    db: Executor,
    tenantId: string,
    itemId: string,
  ): Promise<number> {
    const [row] = await db
      .select({
        value: sql<number>`coalesce(sum(${orderExchanges.quantity}), 0)::int`,
      })
      .from(orderExchanges)
      .where(
        and(
          eq(orderExchanges.tenantId, tenantId),
          eq(orderExchanges.orderItemId, itemId),
        ),
      );

    return row?.value ?? 0;
  }

  async insertExchange(
    db: Executor,
    values: typeof orderExchanges.$inferInsert,
  ): Promise<string> {
    const [row] = await db
      .insert(orderExchanges)
      .values(values)
      .returning({ id: orderExchanges.id });
    if (!row) {
      throw new Error('Exchange insert returned no row');
    }

    return row.id;
  }

  async list(
    tenantId: string,
    page: number,
    pageSize: number,
    filter: ListOrdersFilter,
  ) {
    const paymentFilter: SQL | undefined =
      filter.paymentStatus === 'paid'
        ? sql`${paidSql} >= ${salesOrders.totalCents}`
        : filter.paymentStatus === 'partial'
          ? sql`${paidSql} > 0 and ${paidSql} < ${salesOrders.totalCents}`
          : filter.paymentStatus === 'unpaid'
            ? sql`${paidSql} = 0 and ${salesOrders.totalCents} > 0`
            : undefined;
    const where = and(
      eq(salesOrders.tenantId, tenantId),
      filter.status ? eq(salesOrders.status, filter.status) : undefined,
      filter.customerId
        ? eq(salesOrders.customerId, filter.customerId)
        : undefined,
      filter.branchId ? eq(salesOrders.branchId, filter.branchId) : undefined,
      paymentFilter,
    );

    const [rows, [total]] = await Promise.all([
      this.database
        .select(orderColumns)
        .from(salesOrders)
        .innerJoin(
          branches,
          and(
            eq(branches.tenantId, salesOrders.tenantId),
            eq(branches.id, salesOrders.branchId),
          ),
        )
        .leftJoin(
          customers,
          and(
            eq(customers.tenantId, salesOrders.tenantId),
            eq(customers.id, salesOrders.customerId),
          ),
        )
        .where(where)
        .orderBy(desc(salesOrders.createdAt), desc(salesOrders.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(salesOrders).where(where),
    ]);

    return {
      rows: rows.map((row) => withBalance(row)),
      total: total?.value ?? 0,
    };
  }

  async find(db: Executor, tenantId: string, id: string) {
    const [order] = await db
      .select(orderColumns)
      .from(salesOrders)
      .innerJoin(
        branches,
        and(
          eq(branches.tenantId, salesOrders.tenantId),
          eq(branches.id, salesOrders.branchId),
        ),
      )
      .leftJoin(
        customers,
        and(
          eq(customers.tenantId, salesOrders.tenantId),
          eq(customers.id, salesOrders.customerId),
        ),
      )
      .where(and(eq(salesOrders.tenantId, tenantId), eq(salesOrders.id, id)))
      .limit(1);
    if (!order) {
      return undefined;
    }

    const [items, orderPayments, exchanges] = await Promise.all([
      db
        .select({
          ...itemColumns,
          exchangedQuantity: sql<number>`(select coalesce(sum(x.quantity), 0)::int from order_exchanges x where x.tenant_id = sales_order_items.tenant_id and x.order_item_id = sales_order_items.id)`,
        })
        .from(salesOrderItems)
        .where(
          and(
            eq(salesOrderItems.tenantId, tenantId),
            eq(salesOrderItems.orderId, id),
          ),
        )
        .orderBy(asc(salesOrderItems.createdAt), asc(salesOrderItems.id)),
      db
        .select({
          id: payments.id,
          amountCents: payments.amountCents,
          method: payments.method,
          reference: payments.reference,
          paidAt: payments.paidAt,
        })
        .from(payments)
        .where(and(eq(payments.tenantId, tenantId), eq(payments.orderId, id)))
        .orderBy(asc(payments.paidAt), asc(payments.id)),
      db
        .select({
          id: orderExchanges.id,
          orderItemId: orderExchanges.orderItemId,
          fromVariantId: orderExchanges.fromVariantId,
          toVariantId: orderExchanges.toVariantId,
          quantity: orderExchanges.quantity,
          note: orderExchanges.note,
          createdAt: orderExchanges.createdAt,
        })
        .from(orderExchanges)
        .where(
          and(
            eq(orderExchanges.tenantId, tenantId),
            eq(orderExchanges.orderId, id),
          ),
        )
        .orderBy(asc(orderExchanges.createdAt), asc(orderExchanges.id)),
    ]);

    return {
      ...withBalance(order),
      items: items.map((item) => ({
        ...item,
        lineTotalCents: item.quantity * item.unitPriceCents,
      })),
      payments: orderPayments,
      exchanges,
    };
  }

  async tenantName(tenantId: string): Promise<string> {
    const [row] = await this.database
      .select({ name: tenants.name })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    return row?.name ?? '';
  }
}

function withBalance<T extends { totalCents: number; paidCents: number }>(
  row: T,
) {
  return {
    ...row,
    balanceCents: Math.max(row.totalCents - row.paidCents, 0),
    paymentStatus: paymentStatus(row.totalCents, row.paidCents),
  };
}

export type OrderDetail = NonNullable<
  Awaited<ReturnType<OrdersRepository['find']>>
>;
