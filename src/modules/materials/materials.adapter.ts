import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type {
  ConsumeMaterialsInput,
  ConsumeMaterialsResult,
  MaterialsPort,
  ReverseMaterialsResult,
} from '../../shared/contracts/ports/materials.port.js';
import type { DatabaseTransaction } from '../../shared/database/database.js';
import { materialMovements } from '../../shared/database/schema/index.js';
import {
  MaterialsRepository,
  translateMovementError,
} from './materials.repository.js';

/** Implements the materials port; each line runs in a savepoint. */
@Injectable()
export class MaterialsAdapter implements MaterialsPort {
  constructor(private readonly repository: MaterialsRepository) {}

  async consume(
    transaction: DatabaseTransaction,
    input: ConsumeMaterialsInput,
  ): Promise<ConsumeMaterialsResult> {
    const movements: {
      materialId: string;
      quantity: number;
      movementId: string;
    }[] = [];
    // A stable order avoids deadlocks between concurrent orders.
    const lines = [...input.lines].sort((a, b) =>
      a.materialId.localeCompare(b.materialId),
    );

    for (const line of lines) {
      let result;
      try {
        result = await transaction.transaction((savepoint) =>
          this.repository.recordWithin(
            savepoint,
            input.tenantId,
            input.userId,
            {
              materialId: line.materialId,
              branchId: input.branchId,
              direction: 'out',
              quantity: line.quantity,
              reason: 'consumption',
              reference: input.reference,
            },
          ),
        );
      } catch (error) {
        if (translateMovementError(error).status === 'insufficient_stock') {
          return { status: 'insufficient_stock', materialId: line.materialId };
        }
        throw error;
      }

      if (result.status === 'not_found') {
        return { status: 'not_found' };
      }
      if (result.status !== 'ok') {
        throw new Error(`Unexpected stock result: ${result.status}`);
      }
      movements.push({
        materialId: line.materialId,
        quantity: line.quantity,
        movementId: result.movement.id,
      });
    }

    return { status: 'ok', movements };
  }

  async reverse(
    transaction: DatabaseTransaction,
    input: { tenantId: string; userId: string; movementIds: string[] },
  ): Promise<ReverseMaterialsResult> {
    for (const movementId of [...input.movementIds].sort()) {
      const [original] = await transaction
        .select()
        .from(materialMovements)
        .where(
          and(
            eq(materialMovements.tenantId, input.tenantId),
            eq(materialMovements.id, movementId),
          ),
        )
        .limit(1);
      if (!original) {
        return { status: 'not_found' };
      }

      let result;
      try {
        result = await transaction.transaction((savepoint) =>
          this.repository.recordWithin(
            savepoint,
            input.tenantId,
            input.userId,
            {
              materialId: original.materialId,
              branchId: original.branchId,
              direction: original.direction === 'in' ? 'out' : 'in',
              quantity: original.quantity,
              reason: 'adjustment',
              reference: movementId,
            },
            { reason: 'reversal', reversesMovementId: movementId },
          ),
        );
      } catch (error) {
        if (translateMovementError(error).status === 'already_reversed') {
          return { status: 'already_reversed' };
        }
        throw error;
      }
      if (result.status !== 'ok') {
        return { status: 'not_found' };
      }
    }

    return { status: 'ok' };
  }
}
