import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { InventoryRepository } from '../inventory.repository.js';
import {
  ListInventoryMovementsQuery,
  ListStockQuery,
} from './inventory.queries.js';

@QueryHandler(ListStockQuery)
export class ListStockHandler implements IQueryHandler<ListStockQuery> {
  constructor(private readonly repository: InventoryRepository) {}

  async execute({ tenantId, pagination, filter }: ListStockQuery) {
    const { rows, total } = await this.repository.stock(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(ListInventoryMovementsQuery)
export class ListInventoryMovementsHandler implements IQueryHandler<ListInventoryMovementsQuery> {
  constructor(private readonly repository: InventoryRepository) {}

  async execute({ tenantId, pagination, filter }: ListInventoryMovementsQuery) {
    const { rows, total } = await this.repository.listMovements(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}
