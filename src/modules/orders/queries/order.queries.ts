import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListOrdersFilter } from '../orders.schemas.js';

export class ListOrdersQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListOrdersFilter,
  ) {}
}

export class GetOrderQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}

export class GetReceiptQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
