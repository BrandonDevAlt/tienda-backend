import { InjectDrizzle } from '@nestjs/drizzle';
import { sql, type SQL } from 'drizzle-orm';
import type { DateRange } from '../../shared/common/date-range.js';
import type { Database } from '../../shared/database/database.js';

/**
 * Read-only aggregates over other modules' tables (a read model: it never
 * writes and never imports their services). Every query filters by tenant.
 * Sums are cast to float8: cents stay well below 2^53.
 */
export class ReportsRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  private async rows<T>(query: SQL): Promise<T[]> {
    const result = await this.database.execute(query);

    return result.rows as T[];
  }

  private branch(column: SQL, branchId: string | undefined): SQL {
    return branchId ? sql`and ${column} = ${branchId}` : sql``;
  }

  async sales(
    tenantId: string,
    range: DateRange,
    groupBy: 'day' | 'month',
    branchId: string | undefined,
  ) {
    const orderBranch = this.branch(sql`o.branch_id`, branchId);
    const unit = groupBy === 'month' ? sql`'month'` : sql`'day'`;
    const inRange = sql`o.tenant_id = ${tenantId} and o.status in ('confirmed', 'delivered')
      and o.confirmed_at >= ${range.start} and o.confirmed_at < ${range.end} ${orderBranch}`;

    const [totals] = await this.rows<{
      orders: number;
      subtotalCents: number;
      discountCents: number;
      totalCents: number;
    }>(sql`select count(*)::int as "orders",
        coalesce(sum(o.subtotal_cents), 0)::float8 as "subtotalCents",
        coalesce(sum(o.discount_cents), 0)::float8 as "discountCents",
        coalesce(sum(o.total_cents), 0)::float8 as "totalCents"
      from sales_orders o where ${inRange}`);

    const series = await this.rows<{
      period: string;
      orders: number;
      totalCents: number;
    }>(
      sql`select to_char(date_trunc(${unit}, o.confirmed_at at time zone 'UTC'),
          ${groupBy === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM'}) as "period",
        count(*)::int as "orders", coalesce(sum(o.total_cents), 0)::float8 as "totalCents"
      from sales_orders o where ${inRange} group by 1 order by 1`,
    );

    const topProducts = await this.rows<{
      description: string;
      units: number;
      totalCents: number;
    }>(sql`select i.description as "description", sum(i.quantity)::int as "units",
        sum(i.quantity::float8 * i.unit_price_cents)::float8 as "totalCents"
      from sales_order_items i
      join sales_orders o on o.tenant_id = i.tenant_id and o.id = i.order_id
      where ${inRange} group by i.description order by "units" desc, i.description limit 5`);

    return {
      ...(totals ?? {
        orders: 0,
        subtotalCents: 0,
        discountCents: 0,
        totalCents: 0,
      }),
      series,
      topProducts,
    };
  }

  async income(
    tenantId: string,
    range: DateRange,
    branchId: string | undefined,
  ) {
    const [row] = await this.rows<{ incomeCents: number }>(
      sql`select coalesce(sum(p.amount_cents), 0)::float8 as "incomeCents"
        from payments p
        join sales_orders o on o.tenant_id = p.tenant_id and o.id = p.order_id
        where p.tenant_id = ${tenantId} and p.paid_at >= ${range.start} and p.paid_at < ${range.end}
          ${this.branch(sql`o.branch_id`, branchId)}`,
    );

    return row?.incomeCents ?? 0;
  }

  async expensesByCategory(
    tenantId: string,
    range: DateRange,
    branchId: string | undefined,
  ) {
    return this.rows<{ category: string; amountCents: number }>(
      sql`select e.category::text as "category", sum(e.amount_cents)::float8 as "amountCents"
        from expenses e
        where e.tenant_id = ${tenantId} and e.voided_at is null
          and e.occurred_at >= ${range.start} and e.occurred_at < ${range.end}
          ${this.branch(sql`e.branch_id`, branchId)}
        group by e.category order by e.category`,
    );
  }

  /** Raw material consumed by orders started in the period, at the cost recorded then. */
  async materialCost(
    tenantId: string,
    range: DateRange,
    branchId: string | undefined,
  ) {
    const [row] = await this.rows<{ materialCostCents: number }>(
      sql`select coalesce(sum(round(c.quantity * c.unit_cost_cents)), 0)::float8 as "materialCostCents"
        from production_consumptions c
        join production_orders po on po.tenant_id = c.tenant_id and po.id = c.production_order_id
        where c.tenant_id = ${tenantId} and po.status in ('in_progress', 'completed')
          and po.started_at >= ${range.start} and po.started_at < ${range.end}
          ${this.branch(sql`po.branch_id`, branchId)}`,
    );

    return row?.materialCostCents ?? 0;
  }

  async inventory(tenantId: string) {
    const [variants] = await this.rows<{
      variants: number;
      units: number;
      belowMin: number;
      outOfStock: number;
    }>(sql`with v as (
        select pv.min_stock,
          coalesce((select sum(vs.quantity) from variant_stock vs
            where vs.tenant_id = pv.tenant_id and vs.variant_id = pv.id), 0) as qty
        from product_variants pv where pv.tenant_id = ${tenantId} and pv.deleted_at is null)
      select count(*)::int as "variants", coalesce(sum(qty), 0)::float8 as "units",
        count(*) filter (where qty <= min_stock)::int as "belowMin",
        count(*) filter (where qty <= 0)::int as "outOfStock" from v`);

    const [materialRow] = await this.rows<{
      materials: number;
      belowMin: number;
      outOfStock: number;
    }>(
      sql`with m as (
        select ma.min_stock,
          coalesce((select sum(ms.quantity) from material_stock ms
            where ms.tenant_id = ma.tenant_id and ms.material_id = ma.id), 0) as qty
        from materials ma where ma.tenant_id = ${tenantId} and ma.deleted_at is null)
      select count(*)::int as "materials",
        count(*) filter (where qty <= min_stock)::int as "belowMin",
        count(*) filter (where qty <= 0)::int as "outOfStock" from m`,
    );

    return {
      variants: variants ?? {
        variants: 0,
        units: 0,
        belowMin: 0,
        outOfStock: 0,
      },
      materials: materialRow ?? { materials: 0, belowMin: 0, outOfStock: 0 },
    };
  }

  async operations(tenantId: string, branchId: string | undefined) {
    const orders = await this.rows<{ status: string; count: number }>(
      sql`select o.status::text as "status", count(*)::int as "count" from sales_orders o
        where o.tenant_id = ${tenantId} ${this.branch(sql`o.branch_id`, branchId)}
        group by o.status`,
    );

    const [pending] = await this.rows<{
      orders: number;
      unpaid: number;
      partial: number;
      balanceCents: number;
      withoutDelivery: number;
    }>(sql`with o as (
        select so.id, so.total_cents, so.status,
          coalesce((select sum(p.amount_cents) from payments p
            where p.tenant_id = so.tenant_id and p.order_id = so.id), 0) as paid
        from sales_orders so
        where so.tenant_id = ${tenantId} and so.status in ('confirmed', 'delivered')
          ${this.branch(sql`so.branch_id`, branchId)})
      select count(*) filter (where status = 'confirmed')::int as "orders",
        count(*) filter (where paid = 0 and total_cents > 0)::int as "unpaid",
        count(*) filter (where paid > 0 and paid < total_cents)::int as "partial",
        coalesce(sum(total_cents - paid) filter (where paid < total_cents), 0)::float8 as "balanceCents",
        count(*) filter (where status = 'confirmed' and not exists (
          select 1 from deliveries d where d.tenant_id = ${tenantId} and d.order_id = o.id
            and d.status not in ('failed', 'cancelled')))::int as "withoutDelivery"
      from o`);

    const deliveries = await this.rows<{ status: string; count: number }>(
      sql`select d.status::text as "status", count(*)::int as "count" from deliveries d
        where d.tenant_id = ${tenantId} ${this.branch(sql`d.branch_id`, branchId)}
        group by d.status`,
    );
    const production = await this.rows<{ status: string; count: number }>(
      sql`select po.status::text as "status", count(*)::int as "count" from production_orders po
        where po.tenant_id = ${tenantId} ${this.branch(sql`po.branch_id`, branchId)}
        group by po.status`,
    );

    return { orders, pending, deliveries, production };
  }
}
