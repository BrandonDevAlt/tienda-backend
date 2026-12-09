import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  RecordInventoryMovementHandler,
  ReverseInventoryMovementHandler,
} from './commands/inventory.handlers.js';
import { INVENTORY_PORT } from '../../shared/contracts/ports/inventory.port.js';
import { InventoryAdapter } from './inventory.adapter.js';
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
    InventoryAdapter,
    { provide: INVENTORY_PORT, useExisting: InventoryAdapter },
    RecordInventoryMovementHandler,
    ReverseInventoryMovementHandler,
    ListStockHandler,
    ListInventoryMovementsHandler,
  ],
  exports: [INVENTORY_PORT],
})
export class InventoryModule {}
