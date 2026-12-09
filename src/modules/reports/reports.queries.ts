import type {
  OperationsReportQuery as OperationsFilter,
  PeriodReportQuery,
  SalesReportQuery as SalesFilter,
} from './reports.schemas.js';

export class SalesReportQuery {
  constructor(
    readonly tenantId: string,
    readonly filter: SalesFilter,
  ) {}
}

export class ProfitReportQuery {
  constructor(
    readonly tenantId: string,
    readonly filter: PeriodReportQuery,
  ) {}
}

export class InventoryReportQuery {
  constructor(readonly tenantId: string) {}
}

export class OperationsReportQuery {
  constructor(
    readonly tenantId: string,
    readonly filter: OperationsFilter,
  ) {}
}
