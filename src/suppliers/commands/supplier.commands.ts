import type {
  CreateSupplierInput,
  UpdateSupplierInput,
} from '../suppliers.schemas.js';

export class CreateSupplierCommand {
  constructor(
    readonly tenantId: string,
    readonly input: CreateSupplierInput,
  ) {}
}

export class UpdateSupplierCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateSupplierInput,
  ) {}
}

export class DeleteSupplierCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
