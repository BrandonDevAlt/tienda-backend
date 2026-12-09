import type { Pagination } from '../../common/pagination.js';

export class ListCustomersQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly q?: string,
  ) {}
}

export class GetCustomerQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
