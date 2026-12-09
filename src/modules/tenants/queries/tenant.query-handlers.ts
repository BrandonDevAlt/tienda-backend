import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { TenantsRepository } from '../tenants.repository.js';
import { ListBranchesQuery, ListMembersQuery } from './tenant.queries.js';

@QueryHandler(ListBranchesQuery)
export class ListBranchesHandler implements IQueryHandler<ListBranchesQuery> {
  constructor(private readonly repository: TenantsRepository) {}

  async execute({ tenantId, pagination }: ListBranchesQuery) {
    const { rows, total } = await this.repository.listBranches(
      tenantId,
      pagination.page,
      pagination.pageSize,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(ListMembersQuery)
export class ListMembersHandler implements IQueryHandler<ListMembersQuery> {
  constructor(private readonly repository: TenantsRepository) {}

  async execute({ tenantId, pagination }: ListMembersQuery) {
    const { rows, total } = await this.repository.listMembers(
      tenantId,
      pagination.page,
      pagination.pageSize,
    );

    return paginated(rows, total, pagination);
  }
}
