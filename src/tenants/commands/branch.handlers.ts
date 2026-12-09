import { ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { TenantsRepository } from '../tenants.repository.js';
import {
  CreateBranchCommand,
  DeactivateBranchCommand,
  UpdateBranchCommand,
} from './branch.commands.js';

@CommandHandler(CreateBranchCommand)
export class CreateBranchHandler implements ICommandHandler<CreateBranchCommand> {
  constructor(private readonly repository: TenantsRepository) {}

  async execute({ tenantId, input }: CreateBranchCommand) {
    if (await this.repository.branchCodeExists(tenantId, input.code)) {
      throw new ConflictException('Ya existe una sede con ese código');
    }

    return this.repository.createBranch(tenantId, input);
  }
}

@CommandHandler(UpdateBranchCommand)
export class UpdateBranchHandler implements ICommandHandler<UpdateBranchCommand> {
  constructor(private readonly repository: TenantsRepository) {}

  async execute({ tenantId, id, changes }: UpdateBranchCommand) {
    const branch = await this.repository.updateBranch(tenantId, id, changes);
    if (!branch) {
      throw new NotFoundException('Sede no encontrada');
    }

    return branch;
  }
}

@CommandHandler(DeactivateBranchCommand)
export class DeactivateBranchHandler implements ICommandHandler<DeactivateBranchCommand> {
  constructor(private readonly repository: TenantsRepository) {}

  async execute({ tenantId, id }: DeactivateBranchCommand): Promise<void> {
    const result = await this.repository.deactivateBranch(tenantId, id);

    if (result === 'not_found') {
      throw new NotFoundException('Sede no encontrada');
    }
    if (result === 'last_active') {
      throw new ConflictException(
        'El negocio debe conservar al menos una sede activa',
      );
    }
  }
}
