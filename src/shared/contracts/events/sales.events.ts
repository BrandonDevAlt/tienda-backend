import { IntegrationEvent } from './auth.events.js';

export class OrderConfirmedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly number: number,
    readonly totalCents: number,
  ) {
    super(tenantId);
  }
}

export class OrderCancelledEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly wasConfirmed: boolean,
  ) {
    super(tenantId);
  }
}

export class OrderDeliveredEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly authorizedWithBalance: boolean,
  ) {
    super(tenantId);
  }
}

export class PaymentRegisteredEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly paymentId: string,
    readonly amountCents: number,
    readonly method: string,
  ) {
    super(tenantId);
  }
}

export class OrderExchangedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly orderId: string,
    readonly exchangeId: string,
    readonly fromVariantId: string,
    readonly toVariantId: string,
    readonly quantity: number,
  ) {
    super(tenantId);
  }
}
