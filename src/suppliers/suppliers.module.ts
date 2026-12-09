import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  CreateSupplierHandler,
  DeleteSupplierHandler,
  UpdateSupplierHandler,
} from './commands/supplier.handlers.js';
import {
  GetSupplierHandler,
  ListSuppliersHandler,
} from './queries/supplier.query-handlers.js';
import { SuppliersController } from './suppliers.controller.js';
import { SuppliersPolicy } from './suppliers.policy.js';
import { SuppliersRepository } from './suppliers.repository.js';

@Module({
  imports: [CqrsModule],
  controllers: [SuppliersController],
  providers: [
    SuppliersPolicy,
    SuppliersRepository,
    CreateSupplierHandler,
    UpdateSupplierHandler,
    DeleteSupplierHandler,
    ListSuppliersHandler,
    GetSupplierHandler,
  ],
})
export class SuppliersModule {}
