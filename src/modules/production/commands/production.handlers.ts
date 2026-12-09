import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import {
  ProductionCancelledEvent,
  ProductionCompletedEvent,
  ProductionStartedEvent,
} from '../../../shared/contracts/events/production.events.js';
import {
  INVENTORY_PORT,
  type InventoryPort,
} from '../../../shared/contracts/ports/inventory.port.js';
import {
  MATERIALS_PORT,
  type MaterialsPort,
} from '../../../shared/contracts/ports/materials.port.js';
import { ProductionRepository } from '../production.repository.js';
import {
  checkCompletion,
  materialNeeds,
  productionReference,
} from '../production.rules.js';
import {
  CancelProductionCommand,
  CompleteProductionCommand,
  CreateProductionOrderCommand,
  SetRecipeCommand,
  StartProductionCommand,
  UpdateProductionOrderCommand,
} from './production.commands.js';

const NOT_FOUND = 'Orden de producción no encontrada';

async function assertVariants(
  repository: ProductionRepository,
  tenantId: string,
  items: { variantId: string }[],
) {
  const ids = items.map((item) => item.variantId);
  const live = await repository.liveVariantIds(repository.db, tenantId, ids);
  if (ids.some((id) => !live.has(id))) {
    throw new NotFoundException('Variante no encontrada');
  }
}

@CommandHandler(CreateProductionOrderCommand)
export class CreateProductionOrderHandler implements ICommandHandler<CreateProductionOrderCommand> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, userId, input }: CreateProductionOrderCommand) {
    if (
      !(await this.repository.branchExists(
        this.repository.db,
        tenantId,
        input.branchId,
      ))
    ) {
      throw new NotFoundException('Sede no encontrada');
    }
    await assertVariants(this.repository, tenantId, input.items);

    const id = await this.repository.transaction(async (transaction) => {
      const order = await this.repository.insertOrder(transaction, {
        tenantId,
        branchId: input.branchId,
        notes: input.notes ?? null,
        createdBy: userId,
      });
      await this.repository.insertItems(
        transaction,
        tenantId,
        order.id,
        input.items,
      );

      return order.id;
    });

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(UpdateProductionOrderCommand)
export class UpdateProductionOrderHandler implements ICommandHandler<UpdateProductionOrderCommand> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, id, changes }: UpdateProductionOrderCommand) {
    if (changes.items) {
      await assertVariants(this.repository, tenantId, changes.items);
    }

    await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(transaction, tenantId, id);
      if (!order) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (order.status !== 'planned') {
        throw new ConflictException('Solo se editan órdenes planificadas');
      }

      if (changes.notes !== undefined) {
        await this.repository.updateOrder(transaction, tenantId, id, {
          notes: changes.notes,
        });
      }
      if (changes.items) {
        await this.repository.deleteItems(transaction, tenantId, id);
        await this.repository.insertItems(
          transaction,
          tenantId,
          id,
          changes.items,
        );
      }
    });

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(StartProductionCommand)
export class StartProductionHandler implements ICommandHandler<StartProductionCommand> {
  constructor(
    private readonly repository: ProductionRepository,
    @Inject(MATERIALS_PORT) private readonly materials: MaterialsPort,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, id }: StartProductionCommand) {
    const consumed = await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(transaction, tenantId, id);
      if (!order) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (order.status !== 'planned') {
        throw new ConflictException('Solo se inicia una orden planificada');
      }

      const items = await this.repository.items(transaction, tenantId, id);
      const recipes = await this.repository.recipesFor(
        transaction,
        tenantId,
        items.map((item) => item.variantId),
      );
      const needs = materialNeeds(
        items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantityPlanned,
        })),
        recipes,
      );

      if (needs.length > 0) {
        const result = await this.materials.consume(transaction, {
          tenantId,
          userId,
          branchId: order.branchId,
          reference: productionReference(id),
          lines: needs,
        });
        if (result.status === 'not_found') {
          throw new ConflictException(
            'Un material de la receta ya no existe en el negocio',
          );
        }
        if (result.status === 'insufficient_stock') {
          const names = await this.repository.materialNames(
            transaction,
            tenantId,
            [result.materialId],
          );
          throw new ConflictException(
            `No hay stock suficiente de ${names.get(result.materialId) ?? 'un material'} en la sede`,
          );
        }
        const costs = await this.repository.materialCosts(
          transaction,
          tenantId,
          result.movements.map((movement) => movement.materialId),
        );
        await this.repository.insertConsumptions(
          transaction,
          tenantId,
          id,
          result.movements.map((movement) => ({
            ...movement,
            unitCostCents: costs.get(movement.materialId) ?? 0,
          })),
        );
      }

      await this.repository.updateOrder(transaction, tenantId, id, {
        status: 'in_progress',
        startedAt: new Date(),
      });

      return needs.length;
    });

    this.events.publish(
      new ProductionStartedEvent(tenantId, userId, id, consumed),
    );

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(CompleteProductionCommand)
export class CompleteProductionHandler implements ICommandHandler<CompleteProductionCommand> {
  constructor(
    private readonly repository: ProductionRepository,
    @Inject(INVENTORY_PORT) private readonly inventory: InventoryPort,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, id, input }: CompleteProductionCommand) {
    const totals = await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(transaction, tenantId, id);
      if (!order) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (order.status !== 'in_progress') {
        throw new ConflictException('Solo se completa una orden en curso');
      }

      const items = await this.repository.items(transaction, tenantId, id);
      const check = checkCompletion(
        items.map((item) => ({
          id: item.id,
          quantityPlanned: item.quantityPlanned,
        })),
        input.items,
      );
      if (!check.ok) {
        const messages = {
          missing_item: 'Informa el resultado de todos los ítems de la orden',
          unknown_item: 'Un ítem no pertenece a la orden',
          exceeds_planned:
            'Lo producido más lo defectuoso no puede superar lo planificado',
        } as const;
        throw new UnprocessableEntityException(messages[check.error]);
      }

      const reported = new Map(input.items.map((line) => [line.itemId, line]));
      const lines = items
        .map((item) => ({
          variantId: item.variantId,
          quantity: reported.get(item.id)?.produced ?? 0,
        }))
        .filter((line) => line.quantity > 0);

      const movementByVariant = new Map<string, string>();
      if (lines.length > 0) {
        const result = await this.inventory.move(transaction, {
          tenantId,
          userId,
          branchId: order.branchId,
          direction: 'in',
          reason: 'production',
          reference: productionReference(id),
          lines,
        });
        if (result.status !== 'ok') {
          throw new ConflictException(
            'No se pudo ingresar el producto terminado: una variante ya no existe',
          );
        }
        for (const movement of result.movements) {
          movementByVariant.set(movement.variantId, movement.movementId);
        }
      }

      let produced = 0;
      let defective = 0;
      for (const item of items) {
        const line = reported.get(item.id);
        const itemProduced = line?.produced ?? 0;
        const itemDefective = line?.defective ?? 0;
        produced += itemProduced;
        defective += itemDefective;
        await this.repository.setItemResult(transaction, tenantId, item.id, {
          produced: itemProduced,
          defective: itemDefective,
          inventoryMovementId: movementByVariant.get(item.variantId) ?? null,
        });
      }

      await this.repository.updateOrder(transaction, tenantId, id, {
        status: 'completed',
        completedAt: new Date(),
      });

      return { produced, defective };
    });

    this.events.publish(
      new ProductionCompletedEvent(
        tenantId,
        userId,
        id,
        totals.produced,
        totals.defective,
      ),
    );

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(CancelProductionCommand)
export class CancelProductionHandler implements ICommandHandler<CancelProductionCommand> {
  constructor(
    private readonly repository: ProductionRepository,
    @Inject(MATERIALS_PORT) private readonly materials: MaterialsPort,
    private readonly events: EventBus,
  ) {}

  async execute({ tenantId, userId, id }: CancelProductionCommand) {
    const returned = await this.repository.transaction(async (transaction) => {
      const order = await this.repository.lockOrder(transaction, tenantId, id);
      if (!order) {
        throw new NotFoundException(NOT_FOUND);
      }
      if (order.status !== 'planned' && order.status !== 'in_progress') {
        throw new ConflictException(
          'Solo se cancela una orden planificada o en curso',
        );
      }

      let materialsReturned = false;
      if (order.status === 'in_progress') {
        const movementIds = await this.repository.consumptionMovementIds(
          transaction,
          tenantId,
          id,
        );
        if (movementIds.length > 0) {
          const result = await this.materials.reverse(transaction, {
            tenantId,
            userId,
            movementIds,
          });
          if (result.status !== 'ok') {
            throw new ConflictException(
              'No se pudo devolver el material consumido',
            );
          }
          materialsReturned = true;
        }
      }

      await this.repository.updateOrder(transaction, tenantId, id, {
        status: 'cancelled',
        cancelledAt: new Date(),
      });

      return materialsReturned;
    });

    this.events.publish(
      new ProductionCancelledEvent(tenantId, userId, id, returned),
    );

    return this.repository.find(this.repository.db, tenantId, id);
  }
}

@CommandHandler(SetRecipeCommand)
export class SetRecipeHandler implements ICommandHandler<SetRecipeCommand> {
  constructor(private readonly repository: ProductionRepository) {}

  async execute({ tenantId, variantId, input }: SetRecipeCommand) {
    const variants = await this.repository.liveVariantIds(
      this.repository.db,
      tenantId,
      [variantId],
    );
    if (!variants.has(variantId)) {
      throw new NotFoundException('Variante no encontrada');
    }
    const live = await this.repository.liveMaterialIds(
      this.repository.db,
      tenantId,
      input.lines.map((line) => line.materialId),
    );
    if (input.lines.some((line) => !live.has(line.materialId))) {
      throw new NotFoundException('Material no encontrado');
    }

    await this.repository.transaction((transaction) =>
      this.repository.replaceRecipe(
        transaction,
        tenantId,
        variantId,
        input.lines,
      ),
    );

    return {
      lines: await this.repository.getRecipe(
        this.repository.db,
        tenantId,
        variantId,
      ),
    };
  }
}
