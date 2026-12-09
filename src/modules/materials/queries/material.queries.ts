import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListMovementsFilter } from '../materials.schemas.js';

export class ListMaterialsQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: {
      q?: string | undefined;
      supplierId?: string | undefined;
    },
  ) {}
}

export class GetMaterialQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}

export class ListMaterialAlertsQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
  ) {}
}

export class ListMaterialMovementsQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: Omit<ListMovementsFilter, 'page' | 'pageSize'>,
  ) {}
}
