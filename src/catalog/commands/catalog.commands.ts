import type {
  CreateProductInput,
  CreateVariantInput,
  UpdateProductInput,
  UpdateVariantInput,
} from '../catalog.schemas.js';

export class CreateProductCommand {
  constructor(
    readonly tenantId: string,
    readonly input: CreateProductInput,
  ) {}
}

export class UpdateProductCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateProductInput,
  ) {}
}

export class DeleteProductCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}

export class CreateVariantCommand {
  constructor(
    readonly tenantId: string,
    readonly productId: string,
    readonly input: CreateVariantInput,
  ) {}
}

export class UpdateVariantCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateVariantInput,
  ) {}
}

export class DeleteVariantCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
