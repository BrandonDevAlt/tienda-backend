import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { CustomersRepository } from '../customers.repository.js';
import { GetCustomerQuery, ListCustomersQuery } from './customer.queries.js';

@QueryHandler(ListCustomersQuery)
export class ListCustomersHandler implements IQueryHandler<ListCustomersQuery> {
  constructor(private readonly repository: CustomersRepository) {}

  async execute({ tenantId, pagination, q }: ListCustomersQuery) {
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      q,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetCustomerQuery)
export class GetCustomerHandler implements IQueryHandler<GetCustomerQuery> {
  constructor(private readonly repository: CustomersRepository) {}

  async execute({ tenantId, id }: GetCustomerQuery) {
    const customer = await this.repository.find(tenantId, id);
    if (!customer) {
      throw new NotFoundException('Cliente no encontrado');
    }

    return customer;
  }
}
