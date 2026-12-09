import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  RecordInventoryMovementHandler,
  ReverseInventoryMovementHandler,
} from './commands/inventory.handlers.js';
import { InventoryController } from './inventory.controller.js';
import { InventoryPolicy } from './inventory.policy.js';
import { InventoryRepository } from './inventory.repository.js';
import {
  ListInventoryMovementsHandler,
  ListStockHandler,
} from './queries/inventory.query-handlers.js';

@Module({
  imports: [CqrsModule],
  controllers: [InventoryController],
  providers: [
    InventoryPolicy,
    InventoryRepository,
    RecordInventoryMovementHandler,
    ReverseInventoryMovementHandler,
    ListStockHandler,
    ListInventoryMovementsHandler,
  ],
})
export class InventoryModule {}
