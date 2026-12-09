import { NotFoundException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { SuppliersRepository } from '../suppliers.repository.js';
import {
  CreateSupplierCommand,
  DeleteSupplierCommand,
  UpdateSupplierCommand,
} from './supplier.commands.js';

@CommandHandler(CreateSupplierCommand)
export class CreateSupplierHandler implements ICommandHandler<CreateSupplierCommand> {
  constructor(private readonly repository: SuppliersRepository) {}

  execute({ tenantId, input }: CreateSupplierCommand) {
    return this.repository.create(tenantId, input);
  }
}

@CommandHandler(UpdateSupplierCommand)
export class UpdateSupplierHandler implements ICommandHandler<UpdateSupplierCommand> {
  constructor(private readonly repository: SuppliersRepository) {}

  async execute({ tenantId, id, changes }: UpdateSupplierCommand) {
    const supplier = await this.repository.update(tenantId, id, changes);
    if (!supplier) {
      throw new NotFoundException('Proveedor no encontrado');
    }

    return supplier;
  }
}

@CommandHandler(DeleteSupplierCommand)
export class DeleteSupplierHandler implements ICommandHandler<DeleteSupplierCommand> {
  constructor(private readonly repository: SuppliersRepository) {}

  async execute({ tenantId, id }: DeleteSupplierCommand): Promise<void> {
    if (!(await this.repository.softDelete(tenantId, id))) {
      throw new NotFoundException('Proveedor no encontrado');
    }
  }
}
