import type { Pagination } from '../../common/pagination.js';

export class ListBranchesQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
  ) {}
}

export class ListMembersQuery {
  constructor(
    readonly tenantId: string,
    readonly pagination: Pagination,
  ) {}
}
