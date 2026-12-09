import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { resolveRange } from '../../../shared/common/date-range.js';
import { paginated } from '../../../shared/common/pagination.js';
import { FinanceRepository } from '../finance.repository.js';
import { GetExpenseQuery, ListExpensesQuery } from './expense.queries.js';

@QueryHandler(ListExpensesQuery)
export class ListExpensesHandler implements IQueryHandler<ListExpensesQuery> {
  constructor(private readonly repository: FinanceRepository) {}

  async execute({ tenantId, pagination, filter }: ListExpensesQuery) {
    let range;
    if (filter.from || filter.to) {
      const resolved = resolveRange(filter.from, filter.to);
      if (!resolved.ok) {
        throw new UnprocessableEntityException(
          resolved.error === 'inverted'
            ? 'La fecha inicial no puede ser posterior a la final'
            : 'El rango no puede superar 366 días',
        );
      }
      range = resolved.range;
    }
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
      range,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetExpenseQuery)
export class GetExpenseHandler implements IQueryHandler<GetExpenseQuery> {
  constructor(private readonly repository: FinanceRepository) {}

  async execute({ tenantId, id }: GetExpenseQuery) {
    const expense = await this.repository.find(tenantId, id);
    if (!expense) {
      throw new NotFoundException('Gasto no encontrado');
    }

    return expense;
  }
}
