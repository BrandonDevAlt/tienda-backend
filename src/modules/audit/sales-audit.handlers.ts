import { EventsHandler, type IEventHandler } from '@nestjs/cqrs';
import {
  OrderCancelledEvent,
  OrderConfirmedEvent,
  OrderDeliveredEvent,
  OrderExchangedEvent,
  PaymentRegisteredEvent,
} from '../../shared/contracts/events/sales.events.js';
import { AuditRepository } from './audit.repository.js';
import { safeRecord } from './auth-audit.handlers.js';

@EventsHandler(OrderConfirmedEvent)
export class OrderConfirmedAuditHandler implements IEventHandler<OrderConfirmedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: OrderConfirmedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'order.confirmed',
      metadata: {
        orderId: event.orderId,
        number: event.number,
        totalCents: event.totalCents,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(OrderCancelledEvent)
export class OrderCancelledAuditHandler implements IEventHandler<OrderCancelledEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: OrderCancelledEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'order.cancelled',
      metadata: { orderId: event.orderId, wasConfirmed: event.wasConfirmed },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(OrderDeliveredEvent)
export class OrderDeliveredAuditHandler implements IEventHandler<OrderDeliveredEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: OrderDeliveredEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: event.authorizedWithBalance
        ? 'order.delivered_with_balance'
        : 'order.delivered',
      metadata: { orderId: event.orderId },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(PaymentRegisteredEvent)
export class PaymentRegisteredAuditHandler implements IEventHandler<PaymentRegisteredEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: PaymentRegisteredEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'payment.registered',
      metadata: {
        orderId: event.orderId,
        paymentId: event.paymentId,
        amountCents: event.amountCents,
        method: event.method,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(OrderExchangedEvent)
export class OrderExchangedAuditHandler implements IEventHandler<OrderExchangedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: OrderExchangedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'order.exchanged',
      metadata: {
        orderId: event.orderId,
        exchangeId: event.exchangeId,
        fromVariantId: event.fromVariantId,
        toVariantId: event.toVariantId,
        quantity: event.quantity,
      },
      occurredAt: event.occurredAt,
    });
  }
}
