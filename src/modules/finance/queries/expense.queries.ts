import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListExpensesFilter } from '../finance.schemas.js';

export class ListExpensesQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListExpensesFilter,
  ) {}
}

export class GetExpenseQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
