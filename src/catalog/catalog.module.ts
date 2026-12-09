import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { CatalogPolicy } from './catalog.policy.js';
import { CatalogRepository } from './catalog.repository.js';
import {
  ProductsController,
  VariantsController,
} from './catalog.controller.js';
import {
  CreateProductHandler,
  CreateVariantHandler,
  DeleteProductHandler,
  DeleteVariantHandler,
  UpdateProductHandler,
  UpdateVariantHandler,
} from './commands/catalog.handlers.js';
import {
  GetProductHandler,
  GetVariantHandler,
  ListProductsHandler,
  ListVariantsHandler,
} from './queries/catalog.query-handlers.js';

@Module({
  imports: [CqrsModule],
  controllers: [ProductsController, VariantsController],
  providers: [
    CatalogPolicy,
    CatalogRepository,
    CreateProductHandler,
    UpdateProductHandler,
    DeleteProductHandler,
    CreateVariantHandler,
    UpdateVariantHandler,
    DeleteVariantHandler,
    ListProductsHandler,
    GetProductHandler,
    ListVariantsHandler,
    GetVariantHandler,
  ],
})
export class CatalogModule {}
