import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { InventoryModule } from '../inventory/inventory.module.js';
import { CreateExchangeHandler } from './commands/exchange.handlers.js';
import {
  CancelOrderHandler,
  ConfirmOrderHandler,
  CreateOrderHandler,
  DeliverOrderHandler,
  UpdateOrderHandler,
} from './commands/order.handlers.js';
import { RegisterPaymentHandler } from './commands/payment.handlers.js';
import { ORDER_FULFILLMENT_PORT } from '../../shared/contracts/ports/order-fulfillment.port.js';
import { OrdersAdapter } from './orders.adapter.js';
import { OrdersController } from './orders.controller.js';
import { OrdersPolicy } from './orders.policy.js';
import { OrdersRepository } from './orders.repository.js';
import {
  GetOrderHandler,
  GetReceiptHandler,
  ListOrdersHandler,
} from './queries/order.query-handlers.js';

@Module({
  // Stock changes atomically with the order, so it goes through the inventory port.
  imports: [CqrsModule, InventoryModule],
  controllers: [OrdersController],
  providers: [
    OrdersPolicy,
    OrdersRepository,
    OrdersAdapter,
    { provide: ORDER_FULFILLMENT_PORT, useExisting: OrdersAdapter },
    CreateOrderHandler,
    UpdateOrderHandler,
    ConfirmOrderHandler,
    CancelOrderHandler,
    DeliverOrderHandler,
    RegisterPaymentHandler,
    CreateExchangeHandler,
    ListOrdersHandler,
    GetOrderHandler,
    GetReceiptHandler,
  ],
  exports: [ORDER_FULFILLMENT_PORT],
})
export class OrdersModule {}
