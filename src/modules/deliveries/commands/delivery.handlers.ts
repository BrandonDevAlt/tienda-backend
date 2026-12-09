import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { isUniqueViolation } from '../../../shared/common/db-errors.js';
import {
  DeliveryConfirmedEvent,
  DeliveryDispatchedEvent,
  DeliveryFailedEvent,
} from '../../../shared/contracts/events/distribution.events.js';
import { OrderDeliveredEvent } from '../../../shared/contracts/events/sales.events.js';
import {
  ORDER_FULFILLMENT_PORT,
  type OrderFulfillmentPort,
} from '../../../shared/contracts/ports/order-fulfillment.port.js';
import { DeliveriesRepository } from '../deliveries.repository.js';
import {
  CancelDeliveryCommand,
  ConfirmReceptionCommand,
  CreateDeliveryCommand,
  DispatchDeliveryCommand,
  FailDeliveryCommand,
  UpdateDeliveryCommand,
} from './delivery.commands.js';

const NOT_FOUND = 'Entrega no encontrada';

@CommandHandler(CreateDeliveryCommand)
export class CreateDeliveryHandler implements ICommandHandler<CreateDeliveryCommand> {
  constructor(
    private readonly repository: DeliveriesRepository,
    @Inject(ORDER_FULFILLMENT_PORT)
    private readonly orders: OrderFulfillmentPort,
  ) {}

  async execute({ tenantId, userId, input }: CreateDeliveryCommand) {
    const order = await this.orders.find(tenantId, input.orderId);
    if (!order) {
      throw new NotFoundException('Pedido no encontrado');
    }
    if (order.status !== 'confirmed') {
      throw new ConflictException('Solo se despachan pedidos confirmados');
    }
    if (
      input.courierId &&
      !(await this.repository.isCourier(
        this.repository.db,
        tenantId,
        input.courierId,
      ))
    ) {
      throw new NotFoundException('Repartidor no encontrado');
    }

    try {
      const row = await this.repository.insert(this.repository.db, {
        tenantId,
        branchId: order.branchId,
        orderId: order.id,
        courierId: input.courierId ?? null,
        status: input.courierId ? 'assigned' : 'pending',
        route: input.route ?? null,
        address: input.address ?? order.customerAddress,
        scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null,
        createdBy: userId,
      });

      return await this.repository.find(tenantId, row.id);
    } catch (error) {
      if (isUniqueViolation(error, 'deliveries_active_order_unique')) {
        throw new ConflictException('El pedido ya tiene una entrega activa');
      }
      throw error;
    }
  }
}

@CommandHandler(UpdateDeliveryCommand)
export class UpdateDeliveryHandler implements ICommandHandler<UpdateDeliveryCommand> {
  constructor(private readonly repository: DeliveriesRepository) {}

  async execute({ tenantId, id, changes }: UpdateDeliveryCommand) {
    if (
      changes.courierId &&
      !(await this.repository.isCourier(
        this.repository.db,
        tenantId,
        changes.courierId,
      ))
    ) {
      throw new NotFoundException('Repartidor no encontrado');
    }

    await this.repository.transaction(async (transaction) => {
      const delivery = await this.repository.lock(transaction, tenantId, id);
      if (!delivery) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (delivery.status !== 'pending' && delivery.status !== 'assigned') {
        throw new ConflictException(
          'Solo se edita una entrega pendiente o asignada',
        );
      }

      const courierId =
        changes.courierId === undefined
          ? delivery.courierId
          : changes.courierId;
      await this.repository.update(transaction, tenantId, id, {
        courierId,
        status: courierId ? 'assigned' : 'pending',
        ...(changes.route !== undefined ? { route: changes.route } : {}),
        ...(changes.address !== undefined ? { address: changes.address } : {}),
        ...(changes.scheduledFor !== undefined
          ? {
              scheduledFor: changes.scheduledFor
                ? new Date(changes.scheduledFor)
                : null,
            }
          : {}),
      });
    });

    return this.repository.find(tenantId, id);
  }
}

@CommandHandler(DispatchDeliveryCommand)
export class DispatchDeliveryHandler implements ICommandHandler<DispatchDeliveryCommand> {
  constructor(
    private readonly repository: DeliveriesRepository,
    @Inject(ORDER_FULFILLMENT_PORT)
    private readonly orders: OrderFulfillmentPort,
    private readonly events: EventBus,
  ) {}

  async execute({
    tenantId,
    userId,
    id,
    authorizedWithBalance,
    courierScope,
  }: DispatchDeliveryCommand) {
    const withBalance = await this.repository.transaction(
      async (transaction) => {
        const delivery = await this.repository.lock(
          transaction,
          tenantId,
          id,
          courierScope,
        );
        if (!delivery) {
          throw new NotFoundException(NOT_FOUND);
        }
        if (delivery.status !== 'assigned') {
          throw new ConflictException(
            'Asigna un repartidor antes de despachar la entrega',
          );
        }

        const order = await this.orders.find(tenantId, delivery.orderId);
        if (order?.status !== 'confirmed') {
          throw new ConflictException(
            'El pedido ya no está listo para entregar',
          );
        }
        const hasBalance = order.paidCents < order.totalCents;
        if (hasBalance && !authorizedWithBalance) {
          throw new ConflictException(
            'El pedido tiene saldo pendiente: requiere pago completo o autorización de un administrador',
          );
        }

        await this.repository.update(transaction, tenantId, id, {
          status: 'in_transit',
          dispatchedAt: new Date(),
          authorizedBy: hasBalance ? userId : null,
        });

        return { hasBalance, orderId: delivery.orderId };
      },
    );

    this.events.publish(
      new DeliveryDispatchedEvent(
        tenantId,
        userId,
        id,
        withBalance.orderId,
        withBalance.hasBalance,
      ),
    );

    return this.repository.find(tenantId, id);
  }
}

/** Rule 5: a delivery is only completed when the reception is recorded. */
@CommandHandler(ConfirmReceptionCommand)
export class ConfirmReceptionHandler implements ICommandHandler<ConfirmReceptionCommand> {
  constructor(
    private readonly repository: DeliveriesRepository,
    @Inject(ORDER_FULFILLMENT_PORT)
    private readonly orders: OrderFulfillmentPort,
    private readonly events: EventBus,
  ) {}

  async execute({
    tenantId,
    userId,
    id,
    input,
    courierScope,
  }: ConfirmReceptionCommand) {
    const outcome = await this.repository.transaction(async (transaction) => {
      const delivery = await this.repository.lock(
        transaction,
        tenantId,
        id,
        courierScope,
      );
      if (!delivery) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (delivery.status !== 'in_transit') {
        throw new ConflictException(
          'Solo se confirma la recepción de una entrega en camino',
        );
      }

      const result = await this.orders.markDelivered(transaction, {
        tenantId,
        orderId: delivery.orderId,
        ...(delivery.authorizedBy
          ? { authorizedBy: delivery.authorizedBy }
          : {}),
      });
      if (result.status === 'not_found' || result.status === 'invalid_state') {
        throw new ConflictException('El pedido ya no está listo para entregar');
      }
      if (result.status === 'balance_pending') {
        throw new UnprocessableEntityException(
          'El pedido tiene saldo pendiente y no fue autorizado',
        );
      }

      await this.repository.update(transaction, tenantId, id, {
        status: 'delivered',
        receivedAt: new Date(),
        receivedBy: input.receivedBy,
        receptionNote: input.note ?? null,
      });

      return { orderId: delivery.orderId, withBalance: result.withBalance };
    });

    this.events.publish(
      new DeliveryConfirmedEvent(
        tenantId,
        userId,
        id,
        outcome.orderId,
        input.receivedBy,
      ),
      // Same hand-over seen from the sales side (audit, future reports).
    );
    this.events.publish(
      new OrderDeliveredEvent(
        tenantId,
        userId,
        outcome.orderId,
        outcome.withBalance,
      ),
    );

    return this.repository.find(tenantId, id);
  }
}

@CommandHandler(FailDeliveryCommand)
export class FailDeliveryHandler implements ICommandHandler<FailDeliveryCommand> {
  constructor(
    private readonly repository: DeliveriesRepository,
    private readonly events: EventBus,
  ) {}

  async execute({
    tenantId,
    userId,
    id,
    input,
    courierScope,
  }: FailDeliveryCommand) {
    const orderId = await this.repository.transaction(async (transaction) => {
      const delivery = await this.repository.lock(
        transaction,
        tenantId,
        id,
        courierScope,
      );
      if (!delivery) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (delivery.status !== 'in_transit') {
        throw new ConflictException('Solo falla una entrega en camino');
      }

      await this.repository.update(transaction, tenantId, id, {
        status: 'failed',
        failureReason: input.reason,
      });

      return delivery.orderId;
    });

    this.events.publish(
      new DeliveryFailedEvent(tenantId, userId, id, orderId, input.reason),
    );

    return this.repository.find(tenantId, id);
  }
}

@CommandHandler(CancelDeliveryCommand)
export class CancelDeliveryHandler implements ICommandHandler<CancelDeliveryCommand> {
  constructor(private readonly repository: DeliveriesRepository) {}

  async execute({ tenantId, id }: CancelDeliveryCommand) {
    await this.repository.transaction(async (transaction) => {
      const delivery = await this.repository.lock(transaction, tenantId, id);
      if (!delivery) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (delivery.status !== 'pending' && delivery.status !== 'assigned') {
        throw new ConflictException(
          'Solo se cancela una entrega pendiente o asignada',
        );
      }

      await this.repository.update(transaction, tenantId, id, {
        status: 'cancelled',
        cancelledAt: new Date(),
      });
    });

    return this.repository.find(tenantId, id);
  }
}
