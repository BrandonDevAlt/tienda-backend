import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  MaterialsRepository,
  type MovementResult,
} from '../materials.repository.js';
import {
  CreateMaterialCommand,
  DeleteMaterialCommand,
  RecordMaterialMovementCommand,
  ReverseMaterialMovementCommand,
  UpdateMaterialCommand,
} from './material.commands.js';

function unwrap(result: MovementResult) {
  switch (result.status) {
    case 'ok':
      return { ...result.movement, stockAfter: result.stock };
    case 'not_found':
      throw new NotFoundException('Material, sede o movimiento no encontrado');
    case 'insufficient_stock':
      throw new ConflictException('Stock insuficiente para esta salida');
    case 'already_reversed':
      throw new ConflictException('El movimiento ya fue revertido');
    case 'not_reversible':
      throw new UnprocessableEntityException(
        'Un movimiento de reversa no se puede revertir',
      );
  }
}

@CommandHandler(CreateMaterialCommand)
export class CreateMaterialHandler implements ICommandHandler<CreateMaterialCommand> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, input }: CreateMaterialCommand) {
    if (
      input.supplierId &&
      !(await this.repository.supplierExists(tenantId, input.supplierId))
    ) {
      throw new NotFoundException('Proveedor no encontrado');
    }

    const material = await this.repository.create(tenantId, input);
    if (!material) {
      throw new ConflictException('Ya existe un material con ese código');
    }

    return material;
  }
}

@CommandHandler(UpdateMaterialCommand)
export class UpdateMaterialHandler implements ICommandHandler<UpdateMaterialCommand> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, id, changes }: UpdateMaterialCommand) {
    if (
      changes.supplierId &&
      !(await this.repository.supplierExists(tenantId, changes.supplierId))
    ) {
      throw new NotFoundException('Proveedor no encontrado');
    }

    const material = await this.repository.update(tenantId, id, changes);
    if (!material) {
      throw new NotFoundException('Material no encontrado');
    }

    return material;
  }
}

@CommandHandler(DeleteMaterialCommand)
export class DeleteMaterialHandler implements ICommandHandler<DeleteMaterialCommand> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, id }: DeleteMaterialCommand): Promise<void> {
    if (!(await this.repository.softDelete(tenantId, id))) {
      throw new NotFoundException('Material no encontrado');
    }
  }
}

@CommandHandler(RecordMaterialMovementCommand)
export class RecordMaterialMovementHandler implements ICommandHandler<RecordMaterialMovementCommand> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({ tenantId, userId, input }: RecordMaterialMovementCommand) {
    return unwrap(
      await this.repository.recordMovement(tenantId, userId, input),
    );
  }
}

@CommandHandler(ReverseMaterialMovementCommand)
export class ReverseMaterialMovementHandler implements ICommandHandler<ReverseMaterialMovementCommand> {
  constructor(private readonly repository: MaterialsRepository) {}

  async execute({
    tenantId,
    userId,
    id,
    note,
  }: ReverseMaterialMovementCommand) {
    return unwrap(
      await this.repository.reverseMovement(tenantId, userId, id, note),
    );
  }
}
