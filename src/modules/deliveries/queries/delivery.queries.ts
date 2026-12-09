import type { Pagination } from '../../../shared/common/pagination.js';
import type { ListDeliveriesFilter } from '../deliveries.schemas.js';

export class ListDeliveriesQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
    readonly filter: ListDeliveriesFilter,
    readonly courierScope?: string,
  ) {}
}

export class GetDeliveryQuery {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly courierScope?: string,
  ) {}
}

export class ListCouriersQuery {
  constructor(readonly tenantId: string) {}
}
