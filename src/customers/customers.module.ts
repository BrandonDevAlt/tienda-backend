import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import {
  CreateCustomerHandler,
  DeleteCustomerHandler,
  UpdateCustomerHandler,
} from './commands/customer.handlers.js';
import {
  GetCustomerHandler,
  ListCustomersHandler,
} from './queries/customer.query-handlers.js';
import { CustomersController } from './customers.controller.js';
import { CustomersPolicy } from './customers.policy.js';
import { CustomersRepository } from './customers.repository.js';

@Module({
  imports: [CqrsModule],
  controllers: [CustomersController],
  providers: [
    CustomersPolicy,
    CustomersRepository,
    CreateCustomerHandler,
    UpdateCustomerHandler,
    DeleteCustomerHandler,
    ListCustomersHandler,
    GetCustomerHandler,
  ],
})
export class CustomersModule {}
