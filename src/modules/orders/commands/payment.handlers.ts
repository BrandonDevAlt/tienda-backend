import { ConflictException, NotFoundException } from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { PaymentRegisteredEvent } from '../../../shared/contracts/events/sales.events.js';
import { OrdersRepository } from '../orders.repository.js';
import { RegisterPaymentCommand } from './order.commands.js';

@CommandHandler(RegisterPaymentCommand)
export class RegisterPaymentHandler implements ICommandHandler<RegisterPaymentCommand> {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, orderId, input }: RegisterPaymentCommand) {
    const paymentId = await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(
        transaction,
        tenantId,
        orderId,
      );
      if (!order) {
        throw new NotFoundException('Pedido no encontrado');
      }
      if (order.status !== 'confirmed' && order.status !== 'delivered') {
        throw new ConflictException(
          'Solo se registran pagos de pedidos confirmados',
        );
      }

      const paid = await this.repository.paidCents(
        transaction,
        tenantId,
        orderId,
      );
      if (paid + input.amountCents > order.totalCents) {
        throw new ConflictException('El pago supera el saldo pendiente');
      }

      const payment = await this.repository.insertPayment(transaction, {
        tenantId,
        orderId,
        amountCents: input.amountCents,
        method: input.method,
        reference: input.reference ?? null,
        createdBy: userId,
      });

      return payment.id;
    });

    this.events.publish(
      new PaymentRegisteredEvent(
        tenantId,
        userId,
        orderId,
        paymentId,
        input.amountCents,
        input.method,
      ),
    );

    return this.repository.find(this.repository.db, tenantId, orderId);
  }
}
