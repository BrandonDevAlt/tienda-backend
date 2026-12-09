import { randomUUID } from 'node:crypto';

/** Fields every integration event carries (ADR-0004). */
export abstract class IntegrationEvent {
  readonly eventId: string = randomUUID();
  readonly occurredAt: Date = new Date();

  protected constructor(readonly tenantId: string | null) {}
}

export class BusinessRegisteredEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly branchId: string,
  ) {
    super(tenantId);
  }
}

export class UserSignedInEvent extends IntegrationEvent {
  constructor(
    tenantId: string | null,
    readonly userId: string,
    readonly method: 'session' | 'token',
  ) {
    super(tenantId);
  }
}

export class TenantSwitchedEvent extends IntegrationEvent {
  constructor(
    tenantId: string,
    readonly userId: string,
    readonly branchId: string | null,
  ) {
    super(tenantId);
  }
}
