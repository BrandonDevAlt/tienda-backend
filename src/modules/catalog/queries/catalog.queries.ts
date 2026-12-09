import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListVariantsFilter } from '../catalog.schemas.js';

export class ListProductsQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: { q?: string | undefined; category?: string | undefined },
  ) {}
}

export class GetProductQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}

export class ListVariantsQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListVariantsFilter,
  ) {}
}

export class GetVariantQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
