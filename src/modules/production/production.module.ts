import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MaterialsModule } from '../materials/materials.module.js';
import {
  CancelProductionHandler,
  CompleteProductionHandler,
  CreateProductionOrderHandler,
  SetRecipeHandler,
  StartProductionHandler,
  UpdateProductionOrderHandler,
} from './commands/production.handlers.js';
import {
  ProductionController,
  RecipesController,
} from './production.controller.js';
import { ProductionPolicy } from './production.policy.js';
import { ProductionRepository } from './production.repository.js';
import {
  GetProductionOrderHandler,
  GetRecipeHandler,
  ListRecipesHandler,
  ListProductionOrdersHandler,
} from './queries/production.query-handlers.js';

@Module({
  // Stock moves atomically with the order, so both go through ports.
  imports: [CqrsModule, InventoryModule, MaterialsModule],
  controllers: [ProductionController, RecipesController],
  providers: [
    ProductionPolicy,
    ProductionRepository,
    CreateProductionOrderHandler,
    UpdateProductionOrderHandler,
    StartProductionHandler,
    CompleteProductionHandler,
    CancelProductionHandler,
    SetRecipeHandler,
    ListProductionOrdersHandler,
    GetProductionOrderHandler,
    GetRecipeHandler,
    ListRecipesHandler,
  ],
})
export class ProductionModule {}
