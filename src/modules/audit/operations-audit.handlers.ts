import { EventsHandler, type IEventHandler } from '@nestjs/cqrs';
import {
  DeliveryConfirmedEvent,
  DeliveryDispatchedEvent,
  DeliveryFailedEvent,
} from '../../shared/contracts/events/distribution.events.js';
import {
  ExpenseRecordedEvent,
  ExpenseVoidedEvent,
} from '../../shared/contracts/events/finance.events.js';
import {
  ProductionCancelledEvent,
  ProductionCompletedEvent,
  ProductionStartedEvent,
} from '../../shared/contracts/events/production.events.js';
import { AuditRepository } from './audit.repository.js';
import { safeRecord } from './auth-audit.handlers.js';

@EventsHandler(ProductionStartedEvent)
export class ProductionStartedAuditHandler implements IEventHandler<ProductionStartedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: ProductionStartedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'production.started',
      metadata: {
        productionOrderId: event.productionOrderId,
        consumedMaterials: event.consumedMaterials,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(ProductionCompletedEvent)
export class ProductionCompletedAuditHandler implements IEventHandler<ProductionCompletedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: ProductionCompletedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'production.completed',
      metadata: {
        productionOrderId: event.productionOrderId,
        producedUnits: event.producedUnits,
        defectiveUnits: event.defectiveUnits,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(ProductionCancelledEvent)
export class ProductionCancelledAuditHandler implements IEventHandler<ProductionCancelledEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: ProductionCancelledEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'production.cancelled',
      metadata: {
        productionOrderId: event.productionOrderId,
        materialsReturned: event.materialsReturned,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(DeliveryDispatchedEvent)
export class DeliveryDispatchedAuditHandler implements IEventHandler<DeliveryDispatchedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: DeliveryDispatchedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: event.authorizedWithBalance
        ? 'delivery.dispatched_with_balance'
        : 'delivery.dispatched',
      metadata: { deliveryId: event.deliveryId, orderId: event.orderId },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(DeliveryConfirmedEvent)
export class DeliveryConfirmedAuditHandler implements IEventHandler<DeliveryConfirmedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: DeliveryConfirmedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'delivery.confirmed',
      metadata: {
        deliveryId: event.deliveryId,
        orderId: event.orderId,
        receivedBy: event.receivedBy,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(DeliveryFailedEvent)
export class DeliveryFailedAuditHandler implements IEventHandler<DeliveryFailedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: DeliveryFailedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'delivery.failed',
      metadata: {
        deliveryId: event.deliveryId,
        orderId: event.orderId,
        reason: event.reason,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(ExpenseRecordedEvent)
export class ExpenseRecordedAuditHandler implements IEventHandler<ExpenseRecordedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: ExpenseRecordedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'expense.recorded',
      metadata: {
        expenseId: event.expenseId,
        category: event.category,
        amountCents: event.amountCents,
      },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(ExpenseVoidedEvent)
export class ExpenseVoidedAuditHandler implements IEventHandler<ExpenseVoidedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: ExpenseVoidedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'expense.voided',
      metadata: { expenseId: event.expenseId, amountCents: event.amountCents },
      occurredAt: event.occurredAt,
    });
  }
}
