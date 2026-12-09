import type { CreateExpenseInput } from '../finance.schemas.js';

export class CreateExpenseCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly input: CreateExpenseInput,
  ) {}
}

export class VoidExpenseCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
  ) {}
}
