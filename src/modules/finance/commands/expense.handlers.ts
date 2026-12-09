import { ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import {
  ExpenseRecordedEvent,
  ExpenseVoidedEvent,
} from '../../../shared/contracts/events/finance.events.js';
import { FinanceRepository } from '../finance.repository.js';
import {
  CreateExpenseCommand,
  VoidExpenseCommand,
} from './expense.commands.js';

@CommandHandler(CreateExpenseCommand)
export class CreateExpenseHandler implements ICommandHandler<CreateExpenseCommand> {
  constructor(
    private readonly repository: FinanceRepository,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, input }: CreateExpenseCommand) {
    if (
      input.branchId &&
      !(await this.repository.branchExists(tenantId, input.branchId))
    ) {
      throw new NotFoundException('Sede no encontrada');
    }

    const expense = await this.repository.insert({
      tenantId,
      branchId: input.branchId ?? null,
      category: input.category,
      description: input.description,
      amountCents: input.amountCents,
      ...(input.occurredAt ? { occurredAt: new Date(input.occurredAt) } : {}),
      createdBy: userId,
    });

    this.events.publish(
      new ExpenseRecordedEvent(
        tenantId,
        userId,
        expense.id,
        expense.category,
        expense.amountCents,
      ),
    );

    return expense;
  }
}

/** Expenses are never edited or deleted: a mistake is voided and excluded from reports. */
@CommandHandler(VoidExpenseCommand)
export class VoidExpenseHandler implements ICommandHandler<VoidExpenseCommand> {
  constructor(
    private readonly repository: FinanceRepository,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, id }: VoidExpenseCommand) {
    const voided = await this.repository.void(tenantId, id, userId);
    if (!voided) {
      if (!(await this.repository.find(tenantId, id))) {
        throw new NotFoundException('Gasto no encontrado');
      }
      throw new ConflictException('El gasto ya está anulado');
    }

    this.events.publish(
      new ExpenseVoidedEvent(tenantId, userId, id, voided.amountCents),
    );

    return voided;
  }
}
