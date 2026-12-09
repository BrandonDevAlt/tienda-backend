import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { OrdersModule } from '../orders/orders.module.js';
import {
  CancelDeliveryHandler,
  ConfirmReceptionHandler,
  CreateDeliveryHandler,
  DispatchDeliveryHandler,
  FailDeliveryHandler,
  UpdateDeliveryHandler,
} from './commands/delivery.handlers.js';
import { DeliveriesController } from './deliveries.controller.js';
import { DeliveriesPolicy } from './deliveries.policy.js';
import { DeliveriesRepository } from './deliveries.repository.js';
import {
  GetDeliveryHandler,
  ListCouriersHandler,
  ListDeliveriesHandler,
} from './queries/delivery.query-handlers.js';

@Module({
  // The order closes atomically with the delivery, through the fulfillment port.
  imports: [CqrsModule, OrdersModule],
  controllers: [DeliveriesController],
  providers: [
    DeliveriesPolicy,
    DeliveriesRepository,
    CreateDeliveryHandler,
    UpdateDeliveryHandler,
    DispatchDeliveryHandler,
    ConfirmReceptionHandler,
    FailDeliveryHandler,
    CancelDeliveryHandler,
    ListDeliveriesHandler,
    GetDeliveryHandler,
    ListCouriersHandler,
  ],
})
export class DeliveriesModule {}
