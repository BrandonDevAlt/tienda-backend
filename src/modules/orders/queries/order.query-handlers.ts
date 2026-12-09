import { ConflictException, NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { paginated } from '../../../shared/common/pagination.js';
import { OrdersRepository } from '../orders.repository.js';
import { receiptLabel } from '../orders.rules.js';
import {
  GetOrderQuery,
  GetReceiptQuery,
  ListOrdersQuery,
} from './order.queries.js';

@QueryHandler(ListOrdersQuery)
export class ListOrdersHandler implements IQueryHandler<ListOrdersQuery> {
  constructor(private readonly repository: OrdersRepository) {}

  async execute({ tenantId, pagination, filter }: ListOrdersQuery) {
    const { rows, total } = await this.repository.list(
      tenantId,
      pagination.page,
      pagination.pageSize,
      filter,
    );

    return paginated(rows, total, pagination);
  }
}

@QueryHandler(GetOrderQuery)
export class GetOrderHandler implements IQueryHandler<GetOrderQuery> {
  constructor(private readonly repository: OrdersRepository) {}

  async execute({ tenantId, id }: GetOrderQuery) {
    const order = await this.repository.find(this.repository.db, tenantId, id);
    if (!order) {
      throw new NotFoundException('Pedido no encontrado');
    }

    return order;
  }
}

/** Internal receipt: it has no tax validity (PRODUCT.md rule 1). */
@QueryHandler(GetReceiptQuery)
export class GetReceiptHandler implements IQueryHandler<GetReceiptQuery> {
  constructor(private readonly repository: OrdersRepository) {}

  async execute({ tenantId, id }: GetReceiptQuery) {
    const order = await this.repository.find(this.repository.db, tenantId, id);
    if (!order) {
      throw new NotFoundException('Pedido no encontrado');
    }
    if (
      order.number === null ||
      (order.status !== 'confirmed' && order.status !== 'delivered')
    ) {
      throw new ConflictException(
        'Solo los pedidos confirmados o entregados tienen comprobante',
      );
    }

    return {
      receiptNumber: receiptLabel(order.number),
      number: order.number,
      issuedAt: order.confirmedAt,
      business: await this.repository.tenantName(tenantId),
      branch: order.branchName,
      customer: order.customerName,
      currency: 'USD',
      items: order.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        lineTotalCents: item.lineTotalCents,
      })),
      subtotalCents: order.subtotalCents,
      discountCents: order.discountCents,
      totalCents: order.totalCents,
      payments: order.payments,
      paidCents: order.paidCents,
      balanceCents: order.balanceCents,
      paymentStatus: order.paymentStatus,
      legend: 'Comprobante interno sin validez tributaria',
    };
  }
}
