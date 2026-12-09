import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { OrderExchangedEvent } from '../../../shared/contracts/events/sales.events.js';
import {
  INVENTORY_PORT,
  type InventoryPort,
} from '../../../shared/contracts/ports/inventory.port.js';
import { OrdersRepository } from '../orders.repository.js';
import { CreateExchangeCommand } from './order.commands.js';

/**
 * Size/color swap (rule 15): the new variant leaves stock and the returned one
 * comes back, in one transaction. No money moves, so only same-model,
 * same-price swaps are accepted.
 */
@CommandHandler(CreateExchangeCommand)
export class CreateExchangeHandler implements ICommandHandler<CreateExchangeCommand> {
  constructor(
    private readonly repository: OrdersRepository,
    @Inject(INVENTORY_PORT) private readonly inventory: InventoryPort,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, orderId, input }: CreateExchangeCommand) {
    const exchange = await this.repository.transaction(async (transaction) => {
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
          'Solo se cambian productos de pedidos confirmados o entregados',
        );
      }

      const item = await this.repository.lockItem(
        transaction,
        tenantId,
        orderId,
        input.orderItemId,
      );
      if (!item) {
        throw new NotFoundException('Ítem del pedido no encontrado');
      }
      if (item.variantId === input.newVariantId) {
        throw new UnprocessableEntityException(
          'La variante nueva debe ser distinta de la original',
        );
      }

      const exchanged = await this.repository.exchangedQuantity(
        transaction,
        tenantId,
        item.id,
      );
      if (input.quantity > item.quantity - exchanged) {
        throw new ConflictException(
          'La cantidad supera las unidades del ítem que aún se pueden cambiar',
        );
      }

      const variants = await this.repository.variantsByIds(
        transaction,
        tenantId,
        [item.variantId, input.newVariantId],
      );
      const original = variants.get(item.variantId);
      const replacement = variants.get(input.newVariantId);
      if (!replacement) {
        throw new NotFoundException('Variante no encontrada');
      }
      if (!original) {
        throw new ConflictException(
          'La variante original ya no está disponible',
        );
      }
      if (
        replacement.productId !== original.productId ||
        replacement.priceCents !== item.unitPriceCents
      ) {
        throw new UnprocessableEntityException(
          'El cambio solo aplica entre variantes del mismo modelo y precio',
        );
      }

      const reference = `CAMBIO-PEDIDO-${String(order.number)}`;
      const issued = await this.inventory.move(transaction, {
        tenantId,
        userId,
        branchId: order.branchId,
        direction: 'out',
        reason: 'sale',
        reference,
        lines: [{ variantId: replacement.id, quantity: input.quantity }],
      });
      if (issued.status === 'insufficient_stock') {
        throw new ConflictException(
          `Stock insuficiente para ${replacement.description}`,
        );
      }
      if (issued.status !== 'ok') {
        throw new ConflictException(
          'La variante nueva o la sede no está disponible',
        );
      }

      const returned = await this.inventory.move(transaction, {
        tenantId,
        userId,
        branchId: order.branchId,
        direction: 'in',
        reason: 'return',
        reference,
        lines: [{ variantId: original.id, quantity: input.quantity }],
      });
      if (returned.status !== 'ok') {
        throw new ConflictException(
          'No se pudo reingresar la variante devuelta',
        );
      }

      const issueMovementId = issued.movements[0]?.movementId;
      const returnMovementId = returned.movements[0]?.movementId;
      if (!issueMovementId || !returnMovementId) {
        throw new Error('Exchange movements missing');
      }

      const id = await this.repository.insertExchange(transaction, {
        tenantId,
        orderId,
        orderItemId: item.id,
        fromVariantId: original.id,
        toVariantId: replacement.id,
        quantity: input.quantity,
        returnMovementId,
        issueMovementId,
        note: input.note ?? null,
        createdBy: userId,
      });

      return { id, fromVariantId: original.id, toVariantId: replacement.id };
    });

    this.events.publish(
      new OrderExchangedEvent(
        tenantId,
        userId,
        orderId,
        exchange.id,
        exchange.fromVariantId,
        exchange.toVariantId,
        input.quantity,
      ),
    );

    return this.repository.find(this.repository.db, tenantId, orderId);
  }
}
