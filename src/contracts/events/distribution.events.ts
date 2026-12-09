import { IntegrationEvent } from './auth.events.js';

export class DeliveryDispatchedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly deliveryId: string,
    readonly orderId: string,
    readonly authorizedWithBalance: boolean,
  ) {
    super(tenantId);
  }
}

export class DeliveryConfirmedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly deliveryId: string,
    readonly orderId: string,
    readonly receivedBy: string,
  ) {
    super(tenantId);
  }
}

export class DeliveryFailedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly deliveryId: string,
    readonly orderId: string,
    readonly reason: string,
  ) {
    super(tenantId);
  }
}
