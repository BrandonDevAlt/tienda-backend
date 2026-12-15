import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { ProductionRepository } from '../production.repository.js';
import {
  GetProductionOrderQuery,
  GetRecipeQuery,
  ListProductionOrdersQuery,
  ListRecipesQuery,
} from './production.queries.js';

@QueryHandler(ListProductionOrdersQuery)
export class ListProductionOrdersHandler implements IQueryHandler<ListProductionOrdersQuery> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, pagination, filter }: ListProductionOrdersQuery) {
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetProductionOrderQuery)
export class GetProductionOrderHandler implements IQueryHandler<GetProductionOrderQuery> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, id }: GetProductionOrderQuery) {
    const order = await this.repository.find(this.repository.db, tenantId, id);
    if (!order) {
      throw new NotFoundException('Orden de producción no encontrada');
    }

    return order;
  }
}

@QueryHandler(GetRecipeQuery)
export class GetRecipeHandler implements IQueryHandler<GetRecipeQuery> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, variantId }: GetRecipeQuery) {
    const live = await this.repository.liveVariantIds(
      this.repository.db,
      tenantId,
      [variantId],
    );
    if (!live.has(variantId)) {
      throw new NotFoundException('Variante no encontrada');
    }

    return {
      lines: await this.repository.getRecipe(
        this.repository.db,
        tenantId,
        variantId,
      ),
    };
  }
}

@QueryHandler(ListRecipesQuery)
export class ListRecipesHandler implements IQueryHandler<ListRecipesQuery> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, pagination, filter }: ListRecipesQuery) {
    const { rows, total } = await this.repository.listRecipes(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}
