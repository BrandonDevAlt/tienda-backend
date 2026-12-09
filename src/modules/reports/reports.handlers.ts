import { UnprocessableEntityException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { resolveRange } from '../../shared/common/date-range.js';
import { ReportsRepository } from './reports.repository.js';
import { estimateProfit } from './reports.rules.js';
import {
  InventoryReportQuery,
  OperationsReportQuery,
  ProfitReportQuery,
  SalesReportQuery,
} from './reports.queries.js';

function period(from: string | undefined, to: string | undefined) {
  const resolved = resolveRange(from, to);
  if (!resolved.ok) {
    throw new UnprocessableEntityException(
      resolved.error === 'inverted'
        ? 'La fecha inicial no puede ser posterior a la final'
        : 'El rango no puede superar 366 días',
    );
  }

  return resolved.range;
}

/** Counts per status with every status present, so charts do not have to guess zeros. */
function byStatus(
  rows: { status: string; count: number }[],
  statuses: readonly string[],
) {
  return Object.fromEntries(
    statuses.map((status) => [
      status,
      rows.find((row) => row.status === status)?.count ?? 0,
    ]),
  );
}

@QueryHandler(SalesReportQuery)
export class SalesReportHandler implements IQueryHandler<SalesReportQuery> {
  constructor(private readonly repository: ReportsRepository) {}

  async execute({ tenantId, filter }: SalesReportQuery) {
    const range = period(filter.from, filter.to);
    const [sales, collectedCents] = await Promise.all([
      this.repository.sales(tenantId, range, filter.groupBy, filter.branchId),
      this.repository.income(tenantId, range, filter.branchId),
    ]);

    return {
      from: range.start,
      to: new Date(range.end.getTime() - 1),
      currency: 'USD',
      ...sales,
      collectedCents,
    };
  }
}

@QueryHandler(ProfitReportQuery)
export class ProfitReportHandler implements IQueryHandler<ProfitReportQuery> {
  constructor(private readonly repository: ReportsRepository) {}

  async execute({ tenantId, filter }: ProfitReportQuery) {
    const range = period(filter.from, filter.to);
    const [incomeCents, expenses, materialCostCents] = await Promise.all([
      this.repository.income(tenantId, range, filter.branchId),
      this.repository.expensesByCategory(tenantId, range, filter.branchId),
      this.repository.materialCost(tenantId, range, filter.branchId),
    ]);
    const expensesCents = expenses.reduce(
      (sum, row) => sum + row.amountCents,
      0,
    );

    return {
      from: range.start,
      to: new Date(range.end.getTime() - 1),
      currency: 'USD',
      ...estimateProfit({ incomeCents, expensesCents, materialCostCents }),
      expensesByCategory: expenses,
    };
  }
}

@QueryHandler(InventoryReportQuery)
export class InventoryReportHandler implements IQueryHandler<InventoryReportQuery> {
  constructor(private readonly repository: ReportsRepository) {}

  async execute({ tenantId }: InventoryReportQuery) {
    return this.repository.inventory(tenantId);
  }
}

@QueryHandler(OperationsReportQuery)
export class OperationsReportHandler implements IQueryHandler<OperationsReportQuery> {
  constructor(private readonly repository: ReportsRepository) {}

  async execute({ tenantId, filter }: OperationsReportQuery) {
    const data = await this.repository.operations(tenantId, filter.branchId);

    return {
      orders: byStatus(data.orders, [
        'draft',
        'confirmed',
        'delivered',
        'cancelled',
      ]),
      pendingPayments: {
        confirmedOrders: data.pending?.orders ?? 0,
        unpaid: data.pending?.unpaid ?? 0,
        partial: data.pending?.partial ?? 0,
        balanceCents: data.pending?.balanceCents ?? 0,
        confirmedWithoutDelivery: data.pending?.withoutDelivery ?? 0,
      },
      deliveries: byStatus(data.deliveries, [
        'pending',
        'assigned',
        'in_transit',
        'delivered',
        'failed',
        'cancelled',
      ]),
      production: byStatus(data.production, [
        'planned',
        'in_progress',
        'completed',
        'cancelled',
      ]),
    };
  }
}
