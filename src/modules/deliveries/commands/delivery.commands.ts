import type {
  ConfirmReceptionInput,
  CreateDeliveryInput,
  FailDeliveryInput,
  UpdateDeliveryInput,
} from '../deliveries.schemas.js';

export class CreateDeliveryCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly input: CreateDeliveryInput,
  ) {}
}

export class UpdateDeliveryCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: UpdateDeliveryInput,
  ) {}
}

export class DispatchDeliveryCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    /** Dispatch even if the order has a balance; administrators only. */
    readonly authorizedWithBalance: boolean,
    /** Set for courier-only callers: they can only act on their own deliveries. */
    readonly courierScope?: string,
  ) {}
}

export class ConfirmReceptionCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    readonly input: ConfirmReceptionInput,
    readonly courierScope?: string,
  ) {}
}

export class FailDeliveryCommand {
  constructor(
    readonly tenantId: string,
    readonly userId: string,
    readonly id: string,
    readonly input: FailDeliveryInput,
    readonly courierScope?: string,
  ) {}
}

export class CancelDeliveryCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
