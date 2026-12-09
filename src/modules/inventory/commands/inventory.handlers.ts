import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  InventoryRepository,
  type MovementResult,
} from '../inventory.repository.js';
import {
  RecordInventoryMovementCommand,
  ReverseInventoryMovementCommand,
} from './inventory.commands.js';

function unwrap(result: MovementResult) {
  switch (result.status) {
    case 'ok':
      return { ...result.movement, stockAfter: result.stock };
    case 'not_found':
      throw new NotFoundException('Variante, sede o movimiento no encontrado');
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

@CommandHandler(RecordInventoryMovementCommand)
export class RecordInventoryMovementHandler implements ICommandHandler<RecordInventoryMovementCommand> {
  constructor(private readonly repository: InventoryRepository) {}

  async execute({ tenantId, userId, input }: RecordInventoryMovementCommand) {
    return unwrap(
      await this.repository.recordMovement(tenantId, userId, input),
    );
  }
}

@CommandHandler(ReverseInventoryMovementCommand)
export class ReverseInventoryMovementHandler implements ICommandHandler<ReverseInventoryMovementCommand> {
  constructor(private readonly repository: InventoryRepository) {}

  async execute({
    tenantId,
    userId,
    id,
    note,
  }: ReverseInventoryMovementCommand) {
    return unwrap(
      await this.repository.reverseMovement(tenantId, userId, id, note),
    );
  }
}
