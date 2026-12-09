import type { DatabaseTransaction } from '../../database/database.js';

export interface DeliverableOrder {
  id: string;
  branchId: string;
  number: number | null;
  status: 'draft' | 'confirmed' | 'delivered' | 'cancelled';
  totalCents: number;
  paidCents: number;
  customerName: string | null;
  customerAddress: string | null;
}

export type MarkDeliveredResult =
  | { status: 'ok'; withBalance: boolean }
  | { status: 'not_found' }
  | { status: 'invalid_state' }
  | { status: 'balance_pending' };

/**
 * Lets distribution read and close sales orders without importing the orders
 * module (ADR-0004). `markDelivered` runs inside the caller's transaction so
 * the delivery and the order change state together.
 */
export interface OrderFulfillmentPort {
  find(tenantId: string, orderId: string): Promise<DeliverableOrder | null>;

  /** Locks the order; hands it over only if it is confirmed and paid (or `authorizedBy` is given). */
  markDelivered(
    transaction: DatabaseTransaction,
    input: { tenantId: string; orderId: string; authorizedBy?: string },
  ): Promise<MarkDeliveredResult>;
}

export const ORDER_FULFILLMENT_PORT = Symbol('ORDER_FULFILLMENT_PORT');
