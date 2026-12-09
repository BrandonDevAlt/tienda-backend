import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { MaterialsRepository } from '../materials.repository.js';
import {
  GetMaterialQuery,
  ListMaterialAlertsQuery,
  ListMaterialMovementsQuery,
  ListMaterialsQuery,
} from './material.queries.js';

@QueryHandler(ListMaterialsQuery)
export class ListMaterialsHandler implements IQueryHandler<ListMaterialsQuery> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, pagination, filter }: ListMaterialsQuery) {
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetMaterialQuery)
export class GetMaterialHandler implements IQueryHandler<GetMaterialQuery> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, id }: GetMaterialQuery) {
    const material = await this.repository.find(tenantId, id);
    if (!material) {
      throw new NotFoundException('Material no encontrado');
    }

    return material;
  }
}

@QueryHandler(ListMaterialAlertsQuery)
export class ListMaterialAlertsHandler implements IQueryHandler<ListMaterialAlertsQuery> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, pagination }: ListMaterialAlertsQuery) {
    const { rows, total } = await this.repository.alerts(
      tenantId,
      pagination.page,
      pagination.pageSize,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(ListMaterialMovementsQuery)
export class ListMaterialMovementsHandler implements IQueryHandler<ListMaterialMovementsQuery> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, pagination, filter }: ListMaterialMovementsQuery) {
    const { rows, total } = await this.repository.listMovements(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}
