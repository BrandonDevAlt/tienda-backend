import type {
  CreateMaterialInput,
  RecordMovementInput,
  UpdateMaterialInput,
} from '../materials.schemas.js';

export class CreateMaterialCommand {
  constructor(
    readonly tenantId: string,
    readonly input: CreateMaterialInput,
  ) {}
}

export class UpdateMaterialCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateMaterialInput,
  ) {}
}

export class DeleteMaterialCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}

export class RecordMaterialMovementCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly input: RecordMovementInput,
  ) {}
}

export class ReverseMaterialMovementCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    readonly note?: string,
  ) {}
}
