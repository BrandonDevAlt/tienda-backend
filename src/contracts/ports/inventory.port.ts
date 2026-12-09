import type { DatabaseTransaction } from '../../database/database.js';

export interface StockLine {
  variantId: string;
  quantity: number;
}

export interface MoveStockInput {
  tenantId: string;
  userId: string;
  branchId: string;
  direction: 'in' | 'out';
  reason: 'sale' | 'return' | 'production';
  /** Free-form origin, e.g. the receipt number. */
  reference: string;
  lines: StockLine[];
}

export type MoveStockResult =
  | { status: 'ok'; movements: { variantId: string; movementId: string }[] }
  | { status: 'not_found' }
  | { status: 'insufficient_stock'; variantId: string };

export type ReverseStockResult =
  { status: 'ok' } | { status: 'not_found' } | { status: 'already_reversed' };

/**
 * Synchronous, transactional access to finished-goods stock for modules that
 * must change stock atomically with their own data (ADR-0004: the exception
 * to event-only communication). The caller owns the transaction and rolls it
 * back on any non-ok result.
 */
export interface InventoryPort {
  move(
    transaction: DatabaseTransaction,
    input: MoveStockInput,
  ): Promise<MoveStockResult>;

  /** Compensates movements with inverse ones (never edits the originals). */
  reverse(
    transaction: DatabaseTransaction,
    input: {
      tenantId: string;
      userId: string;
      movementIds: string[];
      note?: string;
    },
  ): Promise<ReverseStockResult>;
}

export const INVENTORY_PORT = Symbol('INVENTORY_PORT');
