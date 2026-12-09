import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from '../customers.schemas.js';

export class CreateCustomerCommand {
  constructor(
    readonly tenantId: string,
    readonly input: CreateCustomerInput,
  ) {}
}

export class UpdateCustomerCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateCustomerInput,
  ) {}
}

export class DeleteCustomerCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
