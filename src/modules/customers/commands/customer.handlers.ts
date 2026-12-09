import { NotFoundException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CustomersRepository } from '../customers.repository.js';
import {
  CreateCustomerCommand,
  DeleteCustomerCommand,
  UpdateCustomerCommand,
} from './customer.commands.js';

@CommandHandler(CreateCustomerCommand)
export class CreateCustomerHandler implements ICommandHandler<CreateCustomerCommand> {
  constructor(private readonly repository: CustomersRepository) {}

  execute({ tenantId, input }: CreateCustomerCommand) {
    return this.repository.create(tenantId, input);
  }
}

@CommandHandler(UpdateCustomerCommand)
export class UpdateCustomerHandler implements ICommandHandler<UpdateCustomerCommand> {
  constructor(private readonly repository: CustomersRepository) {}

  async execute({ tenantId, id, changes }: UpdateCustomerCommand) {
    const customer = await this.repository.update(tenantId, id, changes);
    if (!customer) {
      throw new NotFoundException('Cliente no encontrado');
    }

    return customer;
  }
}

@CommandHandler(DeleteCustomerCommand)
export class DeleteCustomerHandler implements ICommandHandler<DeleteCustomerCommand> {
  constructor(private readonly repository: CustomersRepository) {}

  async execute({ tenantId, id }: DeleteCustomerCommand): Promise<void> {
    if (!(await this.repository.softDelete(tenantId, id))) {
      throw new NotFoundException('Cliente no encontrado');
    }
  }
}
