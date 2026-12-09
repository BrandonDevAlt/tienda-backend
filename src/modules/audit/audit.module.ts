import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AuditRepository } from './audit.repository.js';
import {
  BusinessRegisteredAuditHandler,
  TenantSwitchedAuditHandler,
  UserSignedInAuditHandler,
} from './auth-audit.handlers.js';
import {
  ExpenseRecordedAuditHandler,
  ExpenseVoidedAuditHandler,
  DeliveryConfirmedAuditHandler,
  DeliveryDispatchedAuditHandler,
  DeliveryFailedAuditHandler,
  ProductionCancelledAuditHandler,
  ProductionCompletedAuditHandler,
  ProductionStartedAuditHandler,
} from './operations-audit.handlers.js';
import {
  OrderCancelledAuditHandler,
  OrderConfirmedAuditHandler,
  OrderDeliveredAuditHandler,
  OrderExchangedAuditHandler,
  PaymentRegisteredAuditHandler,
} from './sales-audit.handlers.js';

@Module({
  imports: [CqrsModule],
  providers: [
    AuditRepository,
    BusinessRegisteredAuditHandler,
    UserSignedInAuditHandler,
    TenantSwitchedAuditHandler,
    OrderConfirmedAuditHandler,
    OrderCancelledAuditHandler,
    OrderDeliveredAuditHandler,
    PaymentRegisteredAuditHandler,
    OrderExchangedAuditHandler,
    ProductionStartedAuditHandler,
    ProductionCompletedAuditHandler,
    ProductionCancelledAuditHandler,
    DeliveryDispatchedAuditHandler,
    DeliveryConfirmedAuditHandler,
    DeliveryFailedAuditHandler,
    ExpenseRecordedAuditHandler,
    ExpenseVoidedAuditHandler,
  ],
})
export class AuditModule {}
