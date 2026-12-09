import { Injectable } from '@nestjs/common';
import type {
  DeliverableOrder,
  MarkDeliveredResult,
  OrderFulfillmentPort,
} from '../../shared/contracts/ports/order-fulfillment.port.js';
import type { DatabaseTransaction } from '../../shared/database/database.js';
import { OrdersRepository } from './orders.repository.js';

@Injectable()
export class OrdersAdapter implements OrderFulfillmentPort {
  constructor(private readonly repository: OrdersRepository) {}

  async find(
    tenantId: string,
    orderId: string,
  ): Promise<DeliverableOrder | null> {
    return this.repository.deliveryInfo(this.repository.db, tenantId, orderId);
  }

  async markDelivered(
    transaction: DatabaseTransaction,
    input: { tenantId: string; orderId: string; authorizedBy?: string },
  ): Promise<MarkDeliveredResult> {
    const order = await this.repository.lockOrder(
      transaction,
      input.tenantId,
      input.orderId,
    );
    if (!order) {
      return { status: 'not_found' };
    }
    if (order.status !== 'confirmed') {
      return { status: 'invalid_state' };
    }

    const paid = await this.repository.paidCents(
      transaction,
      input.tenantId,
      input.orderId,
    );
    const withBalance = paid < order.totalCents;
    if (withBalance && input.authorizedBy === undefined) {
      return { status: 'balance_pending' };
    }

    await this.repository.updateOrder(
      transaction,
      input.tenantId,
      input.orderId,
      {
        status: 'delivered',
        deliveredAt: new Date(),
        deliveryAuthorizedBy: withBalance ? (input.authorizedBy ?? null) : null,
      },
    );

    return { status: 'ok', withBalance };
  }
}
