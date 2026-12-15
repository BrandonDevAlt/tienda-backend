import type { Pagination } from '../../../shared/common/pagination.js';
import type {
  ListProductionOrdersFilter,
  ListRecipesFilter,
} from '../production.schemas.js';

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

export class ListRecipesQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListRecipesFilter,
  ) {}
}
