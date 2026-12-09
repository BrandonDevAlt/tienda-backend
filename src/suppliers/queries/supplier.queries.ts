import type { Pagination } from '../../common/pagination.js';

export class ListSuppliersQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly q?: string,
  ) {}
}

export class GetSupplierQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
