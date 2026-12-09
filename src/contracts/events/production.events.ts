import { IntegrationEvent } from './auth.events.js';

export class ProductionStartedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly productionOrderId: string,
    readonly consumedMaterials: number,
  ) {
    super(tenantId);
  }
}

export class ProductionCompletedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly productionOrderId: string,
    readonly producedUnits: number,
    readonly defectiveUnits: number,
  ) {
    super(tenantId);
  }
}

export class ProductionCancelledEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly productionOrderId: string,
    readonly materialsReturned: boolean,
  ) {
    super(tenantId);
  }
}
