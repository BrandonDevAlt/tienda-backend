import type {
  CompleteProductionInput,
  CreateProductionOrderInput,
  RecipeInput,
  UpdateProductionOrderInput,
} from '../production.schemas.js';

export class CreateProductionOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly input: CreateProductionOrderInput,
  ) {}
}

export class UpdateProductionOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateProductionOrderInput,
  ) {}
}

export class StartProductionCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
  ) {}
}

export class CompleteProductionCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    readonly input: CompleteProductionInput,
  ) {}
}

export class CancelProductionCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
  ) {}
}

export class SetRecipeCommand {
  constructor(
    readonly tenantId: string,
    readonly variantId: string,
    readonly input: RecipeInput,
  ) {}
}
