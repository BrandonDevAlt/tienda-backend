import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type {
  InventoryPort,
  MoveStockInput,
  MoveStockResult,
  ReverseStockResult,
} from '../../shared/contracts/ports/inventory.port.js';
import type {
  Database,
  DatabaseTransaction,
} from '../../shared/database/database.js';
import { inventoryMovements } from '../../shared/database/schema/index.js';
import {
  InventoryRepository,
  translateMovementError,
} from './inventory.repository.js';

/**
 * Implements the inventory port on top of the module's own repository. Each
 * line runs in a savepoint, so a refused line can be reported by variant
 * without poisoning the caller's transaction.
 */
@Injectable()
export class InventoryAdapter implements InventoryPort {
  constructor(
    private readonly repository: InventoryRepository,
    @InjectDrizzle() private readonly database: Database,
  ) {}

  async move(
    transaction: DatabaseTransaction,
    input: MoveStockInput,
  ): Promise<MoveStockResult> {
    const movements: { variantId: string; movementId: string }[] = [];
    // A stable order avoids deadlocks between concurrent orders.
    const lines = [...input.lines].sort((a, b) =>
      a.variantId.localeCompare(b.variantId),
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
              variantId: line.variantId,
              branchId: input.branchId,
              direction: input.direction,
              quantity: line.quantity,
              reason: input.reason,
              reference: input.reference,
            },
          ),
        );
      } catch (error) {
        const translated = translateMovementError(error);
        if (translated.status === 'insufficient_stock') {
          return { status: 'insufficient_stock', variantId: line.variantId };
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
        variantId: line.variantId,
        movementId: result.movement.id,
      });
    }

    return { status: 'ok', movements };
  }

  async reverse(
    transaction: DatabaseTransaction,
    input: {
      tenantId: string;
      userId: string;
      movementIds: string[];
      note?: string;
    },
  ): Promise<ReverseStockResult> {
    for (const movementId of [...input.movementIds].sort()) {
      const [original] = await transaction
        .select()
        .from(inventoryMovements)
        .where(
          and(
            eq(inventoryMovements.tenantId, input.tenantId),
            eq(inventoryMovements.id, movementId),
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
              variantId: original.variantId,
              branchId: original.branchId,
              direction: original.direction === 'in' ? 'out' : 'in',
              quantity: original.quantity,
              reason: 'adjustment',
              reference: movementId,
              ...(input.note ? { note: input.note } : {}),
            },
            { reason: 'reversal', reversesMovementId: movementId },
          ),
        );
      } catch (error) {
        const translated = translateMovementError(error);
        if (translated.status === 'already_reversed') {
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
