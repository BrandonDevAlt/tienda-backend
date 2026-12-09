import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListMovementsFilter, StockFilter } from '../inventory.schemas.js';

export class ListStockQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: StockFilter,
  ) {}
}

export class ListInventoryMovementsQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListMovementsFilter,
  ) {}
}
