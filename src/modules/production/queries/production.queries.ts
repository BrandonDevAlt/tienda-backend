import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListProductionOrdersFilter } from '../production.schemas.js';

export class ListProductionOrdersQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListProductionOrdersFilter,
  ) {}
}

export class GetProductionOrderQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}

export class GetRecipeQuery {
  constructor(
    readonly tenantId: string,
    readonly variantId: string,
  ) {}
}
