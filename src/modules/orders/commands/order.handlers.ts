import { ConflictException, Inject, NotFoundException } from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import {
  OrderCancelledEvent,
  OrderConfirmedEvent,
  OrderDeliveredEvent,
} from '../../../shared/contracts/events/sales.events.js';
import {
  INVENTORY_PORT,
  type InventoryPort,
} from '../../../shared/contracts/ports/inventory.port.js';
import { isUniqueViolation } from '../../../shared/common/db-errors.js';
import { buildLines, unwrapTotals } from '../orders.helpers.js';
import { OrdersRepository } from '../orders.repository.js';
import { computeTotals } from '../orders.rules.js';
import {
  CancelOrderCommand,
  ConfirmOrderCommand,
  CreateOrderCommand,
  DeliverOrderCommand,
  UpdateOrderCommand,
} from './order.commands.js';

const ORDER_NOT_FOUND = 'Pedido no encontrado';

@CommandHandler(CreateOrderCommand)
export class CreateOrderHandler implements ICommandHandler<CreateOrderCommand> {
  constructor(private readonly repository: OrdersRepository) {}

  async execute({
    tenantId,
    userId,
    input,
    idempotencyKey,
  }: CreateOrderCommand) {
    // A replay of the same key returns the order created the first time.
    if (idempotencyKey) {
      const existing = await this.repository.findIdByIdempotencyKey(
        tenantId,
        idempotencyKey,
      );
      if (existing) {
        return this.load(tenantId, existing);
      }
    }

    const db = this.repository.db;
    if (!(await this.repository.branchExists(db, tenantId, input.branchId))) {
      throw new NotFoundException('Sede no encontrada');
    }
    if (
      input.customerId &&
      !(await this.repository.customerExists(db, tenantId, input.customerId))
    ) {
      throw new NotFoundException('Cliente no encontrado');
    }

    const lines = await buildLines(this.repository, db, tenantId, input.items);
    const totals = unwrapTotals(computeTotals(lines, input.discountCents));

    try {
      const id = await this.repository.transaction(async (transaction) => {
        const orderId = await this.repository.insertOrder(transaction, {
          tenantId,
          branchId: input.branchId,
          customerId: input.customerId ?? null,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          totalCents: totals.totalCents,
          notes: input.notes ?? null,
          idempotencyKey: idempotencyKey ?? null,
          createdBy: userId,
        });
        await this.repository.insertItems(
          transaction,
          tenantId,
          orderId,
          lines,
        );

        return orderId;
      });

      return this.load(tenantId, id);
    } catch (error) {
      if (
        idempotencyKey &&
        isUniqueViolation(error, 'sales_orders_tenant_idempotency_unique')
      ) {
        const existing = await this.repository.findIdByIdempotencyKey(
          tenantId,
          idempotencyKey,
        );
        if (existing) {
          return this.load(tenantId, existing);
        }
      }
      throw error;
    }
  }

  private load(tenantId: string, id: string) {
    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(UpdateOrderCommand)
export class UpdateOrderHandler implements ICommandHandler<UpdateOrderCommand> {
  constructor(private readonly repository: OrdersRepository) {}

  async execute({ tenantId, id, changes }: UpdateOrderCommand) {
    await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(transaction, tenantId, id);
      if (!order) {
        throw new NotFoundException(ORDER_NOT_FOUND);
      }
      if (order.status !== 'draft') {
        throw new ConflictException('Solo se editan pedidos en borrador');
      }
      if (
        changes.branchId &&
        !(await this.repository.branchExists(
          transaction,
          tenantId,
          changes.branchId,
        ))
      ) {
        throw new NotFoundException('Sede no encontrada');
      }
      if (
        changes.customerId &&
        !(await this.repository.customerExists(
          transaction,
          tenantId,
          changes.customerId,
        ))
      ) {
        throw new NotFoundException('Cliente no encontrado');
      }

      const lines = changes.items
        ? await buildLines(
            this.repository,
            transaction,
            tenantId,
            changes.items,
          )
        : (await this.repository.orderItems(transaction, tenantId, id)).map(
            (item) => ({
              variantId: item.variantId,
              description: item.description,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
            }),
          );
      const totals = unwrapTotals(
        computeTotals(lines, changes.discountCents ?? order.discountCents),
      );

      if (changes.items) {
        await this.repository.deleteItems(transaction, tenantId, id);
        await this.repository.insertItems(transaction, tenantId, id, lines);
      }
      await this.repository.updateOrder(transaction, tenantId, id, {
        ...(changes.branchId ? { branchId: changes.branchId } : {}),
        ...(changes.customerId !== undefined
          ? { customerId: changes.customerId }
          : {}),
        ...(changes.notes !== undefined ? { notes: changes.notes } : {}),
        subtotalCents: totals.subtotalCents,
        discountCents: totals.discountCents,
        totalCents: totals.totalCents,
      });
    });

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(ConfirmOrderCommand)
export class ConfirmOrderHandler implements ICommandHandler<ConfirmOrderCommand> {
  constructor(
    private readonly repository: OrdersRepository,
    @Inject(INVENTORY_PORT) private readonly inventory: InventoryPort,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, id }: ConfirmOrderCommand) {
    const number = await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(transaction, tenantId, id);
      if (!order) {
        throw new NotFoundException(ORDER_NOT_FOUND);
      }
      if (order.status !== 'draft') {
        throw new ConflictException('Solo se confirman pedidos en borrador');
      }

      const items = await this.repository.orderItems(transaction, tenantId, id);
      const receiptNumber = await this.repository.nextNumber(
        transaction,
        tenantId,
      );
      const moved = await this.inventory.move(transaction, {
        tenantId,
        userId,
        branchId: order.branchId,
        direction: 'out',
        reason: 'sale',
        reference: `PEDIDO-${receiptNumber}`,
        lines: items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      });

      if (moved.status === 'insufficient_stock') {
        const item = items.find(
          (candidate) => candidate.variantId === moved.variantId,
        );
        throw new ConflictException(
          `Stock insuficiente para ${item?.description ?? 'un producto del pedido'}`,
        );
      }
      if (moved.status === 'not_found') {
        throw new ConflictException(
          'Una variante del pedido o la sede ya no está disponible',
        );
      }

      for (const movement of moved.movements) {
        const item = items.find(
          (candidate) => candidate.variantId === movement.variantId,
        );
        if (item) {
          await this.repository.setItemMovement(
            transaction,
            tenantId,
            item.id,
            movement.movementId,
          );
        }
      }
      await this.repository.updateOrder(transaction, tenantId, id, {
        status: 'confirmed',
        number: receiptNumber,
        confirmedAt: new Date(),
      });

      return { receiptNumber, totalCents: order.totalCents };
    });

    this.events.publish(
      new OrderConfirmedEvent(
        tenantId,
        userId,
        id,
        number.receiptNumber,
        number.totalCents,
      ),
    );

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(CancelOrderCommand)
export class CancelOrderHandler implements ICommandHandler<CancelOrderCommand> {
  constructor(
    private readonly repository: OrdersRepository,
    @Inject(INVENTORY_PORT) private readonly inventory: InventoryPort,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, id }: CancelOrderCommand) {
    const wasConfirmed = await this.repository.transaction(
      async (transaction) => {
        const order = await this.repository.lockOrder(
          transaction,
          tenantId,
          id,
        );
        if (!order) {
          throw new NotFoundException(ORDER_NOT_FOUND);
        }
        if (order.status !== 'draft' && order.status !== 'confirmed') {
          throw new ConflictException('El pedido ya no se puede cancelar');
        }

        const confirmed = order.status === 'confirmed';
        if (confirmed) {
          // There is no refund flow, so a charged order cannot be cancelled.
          if (
            (await this.repository.paidCents(transaction, tenantId, id)) > 0
          ) {
            throw new ConflictException(
              'El pedido tiene pagos registrados y no se puede cancelar',
            );
          }

          const items = await this.repository.orderItems(
            transaction,
            tenantId,
            id,
          );
          const reversed = await this.inventory.reverse(transaction, {
            tenantId,
            userId,
            movementIds: items.flatMap((item) =>
              item.inventoryMovementId ? [item.inventoryMovementId] : [],
            ),
            note: `Cancelación del pedido ${String(order.number)}`,
          });
          if (reversed.status !== 'ok') {
            throw new ConflictException(
              'No se pudo devolver el stock del pedido',
            );
          }
        }

        await this.repository.updateOrder(transaction, tenantId, id, {
          status: 'cancelled',
          cancelledAt: new Date(),
        });

        return confirmed;
      },
    );

    this.events.publish(
      new OrderCancelledEvent(tenantId, userId, id, wasConfirmed),
    );

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(DeliverOrderCommand)
export class DeliverOrderHandler implements ICommandHandler<DeliverOrderCommand> {
  constructor(
    private readonly repository: OrdersRepository,
    private readonly events: EventBus,
  ) {}

  async execute({
    tenantId,
    userId,
    id,
    authorizedWithBalance,
  }: DeliverOrderCommand) {
    const withBalance = await this.repository.transaction(
      async (transaction) => {
        const order = await this.repository.lockOrder(
          transaction,
          tenantId,
          id,
        );
        if (!order) {
          throw new NotFoundException(ORDER_NOT_FOUND);
        }
        if (order.status !== 'confirmed') {
          throw new ConflictException('Solo se entregan pedidos confirmados');
        }

        const paid = await this.repository.paidCents(transaction, tenantId, id);
        const hasBalance = paid < order.totalCents;
        if (hasBalance && !authorizedWithBalance) {
          throw new ConflictException(
            'El pedido tiene saldo pendiente: requiere pago completo o autorización de un administrador',
          );
        }

        await this.repository.updateOrder(transaction, tenantId, id, {
          status: 'delivered',
          deliveredAt: new Date(),
          deliveryAuthorizedBy: hasBalance ? userId : null,
        });

        return hasBalance;
      },
    );

    this.events.publish(
      new OrderDeliveredEvent(tenantId, userId, id, withBalance),
    );

    return this.repository.find(this.repository.db, tenantId, id);
  }
}
