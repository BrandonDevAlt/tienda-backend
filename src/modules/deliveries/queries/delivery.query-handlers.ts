import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { DeliveriesRepository } from '../deliveries.repository.js';
import {
  GetDeliveryQuery,
  ListCouriersQuery,
  ListDeliveriesQuery,
} from './delivery.queries.js';

@QueryHandler(ListDeliveriesQuery)
export class ListDeliveriesHandler implements IQueryHandler<ListDeliveriesQuery> {
  constructor(private readonly repository: DeliveriesRepository) {}

  async execute({
    tenantId,
    pagination,
    filter,
    courierScope,
  }: ListDeliveriesQuery) {
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
      courierScope,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetDeliveryQuery)
export class GetDeliveryHandler implements IQueryHandler<GetDeliveryQuery> {
  constructor(private readonly repository: DeliveriesRepository) {}

  async execute({ tenantId, id, courierScope }: GetDeliveryQuery) {
    const delivery = await this.repository.find(tenantId, id, courierScope);
    if (!delivery) {
      throw new NotFoundException('Entrega no encontrada');
    }

    return delivery;
  }
}

@QueryHandler(ListCouriersQuery)
export class ListCouriersHandler implements IQueryHandler<ListCouriersQuery> {
  constructor(private readonly repository: DeliveriesRepository) {}

  async execute({ tenantId }: ListCouriersQuery) {
    return { data: await this.repository.couriers(tenantId) };
  }
}
