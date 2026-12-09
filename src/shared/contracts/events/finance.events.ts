import { IntegrationEvent } from './auth.events.js';

export class ExpenseRecordedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly expenseId: string,
    readonly category: string,
    readonly amountCents: number,
  ) {
    super(tenantId);
  }
}

export class ExpenseVoidedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly expenseId: string,
    readonly amountCents: number,
  ) {
    super(tenantId);
  }
}
