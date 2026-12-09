import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { CatalogRepository } from '../catalog.repository.js';
import {
  GetProductQuery,
  GetVariantQuery,
  ListProductsQuery,
  ListVariantsQuery,
} from './catalog.queries.js';

@QueryHandler(ListProductsQuery)
export class ListProductsHandler implements IQueryHandler<ListProductsQuery> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, pagination, filter }: ListProductsQuery) {
    const { rows, total } = await this.repository.listProducts(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetProductQuery)
export class GetProductHandler implements IQueryHandler<GetProductQuery> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, id }: GetProductQuery) {
    const product = await this.repository.findProduct(tenantId, id);
    if (!product) {
      throw new NotFoundException('Producto no encontrado');
    }

    return product;
  }
}

@QueryHandler(ListVariantsQuery)
export class ListVariantsHandler implements IQueryHandler<ListVariantsQuery> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, pagination, filter }: ListVariantsQuery) {
    const { rows, total } = await this.repository.listVariants(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetVariantQuery)
export class GetVariantHandler implements IQueryHandler<GetVariantQuery> {
  constructor(private readonly repository: CatalogRepository) {}

  async execute({ tenantId, id }: GetVariantQuery) {
    const variant = await this.repository.findVariant(tenantId, id);
    if (!variant) {
      throw new NotFoundException('Variante no encontrada');
    }

    return variant;
  }
}
