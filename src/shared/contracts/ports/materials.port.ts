import type { DatabaseTransaction } from '../../database/database.js';

export interface MaterialLine {
  materialId: string;
  quantity: number;
}

export interface ConsumeMaterialsInput {
  tenantId: string;
  userId: string;
  branchId: string;
  /** Free-form origin, e.g. the production order. */
  reference: string;
  lines: MaterialLine[];
}

export type ConsumeMaterialsResult =
  | {
      status: 'ok';
      movements: { materialId: string; quantity: number; movementId: string }[];
    }
  | { status: 'not_found' }
  | { status: 'insufficient_stock'; materialId: string };

export type ReverseMaterialsResult =
  { status: 'ok' } | { status: 'not_found' } | { status: 'already_reversed' };

/**
 * Synchronous, transactional access to raw-material stock for production
 * (ADR-0004: the atomic exception). The caller owns the transaction.
 */
export interface MaterialsPort {
  consume(
    transaction: DatabaseTransaction,
    input: ConsumeMaterialsInput,
  ): Promise<ConsumeMaterialsResult>;

  /** Compensates movements with inverse ones (never edits the originals). */
  reverse(
    transaction: DatabaseTransaction,
    input: { tenantId: string; userId: string; movementIds: string[] },
  ): Promise<ReverseMaterialsResult>;
}

export const MATERIALS_PORT = Symbol('MATERIALS_PORT');
