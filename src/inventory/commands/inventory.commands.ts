import type { RecordMovementInput } from '../inventory.schemas.js';

export class RecordInventoryMovementCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly input: RecordMovementInput,
  ) {}
}

export class ReverseInventoryMovementCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    readonly note?: string,
  ) {}
}
