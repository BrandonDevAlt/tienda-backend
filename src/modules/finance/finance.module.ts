import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  CreateExpenseHandler,
  VoidExpenseHandler,
} from './commands/expense.handlers.js';
import { ExpensesController } from './finance.controller.js';
import { FinancePolicy } from './finance.policy.js';
import { FinanceRepository } from './finance.repository.js';
import {
  GetExpenseHandler,
  ListExpensesHandler,
} from './queries/expense.query-handlers.js';

@Module({
  imports: [CqrsModule],
  controllers: [ExpensesController],
  providers: [
    FinancePolicy,
    FinanceRepository,
    CreateExpenseHandler,
    VoidExpenseHandler,
    ListExpensesHandler,
    GetExpenseHandler,
  ],
})
export class FinanceModule {}
