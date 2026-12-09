import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { SuppliersRepository } from '../suppliers.repository.js';
import { GetSupplierQuery, ListSuppliersQuery } from './supplier.queries.js';

@QueryHandler(ListSuppliersQuery)
export class ListSuppliersHandler implements IQueryHandler<ListSuppliersQuery> {
  constructor(private readonly repository: SuppliersRepository) {}

  async execute({ tenantId, pagination, q }: ListSuppliersQuery) {
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      q,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetSupplierQuery)
export class GetSupplierHandler implements IQueryHandler<GetSupplierQuery> {
  constructor(private readonly repository: SuppliersRepository) {}

  async execute({ tenantId, id }: GetSupplierQuery) {
    const supplier = await this.repository.find(tenantId, id);
    if (!supplier) {
      throw new NotFoundException('Proveedor no encontrado');
    }

    return supplier;
  }
}
