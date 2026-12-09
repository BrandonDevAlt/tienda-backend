import type {
  CreateExchangeInput,
  CreateOrderInput,
  RegisterPaymentInput,
  UpdateOrderInput,
} from '../orders.schemas.js';

export class CreateOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly input: CreateOrderInput,
    readonly idempotencyKey?: string,
  ) {}
}

export class UpdateOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateOrderInput,
  ) {}
}

export class ConfirmOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
  ) {}
}

export class CancelOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
  ) {}
}

export class DeliverOrderCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    /** True when an admin hands over an order that still has a balance. */
    readonly authorizedWithBalance: boolean,
  ) {}
}

export class RegisterPaymentCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly input: RegisterPaymentInput,
  ) {}
}

export class CreateExchangeCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly input: CreateExchangeInput,
  ) {}
}
