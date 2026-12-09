import { Logger } from '@nestjs/common';
import { EventsHandler, type IEventHandler } from '@nestjs/cqrs';
import {
  BusinessRegisteredEvent,
  TenantSwitchedEvent,
  UserSignedInEvent,
} from '../../shared/contracts/events/auth.events.js';
import { AuditRepository, type AuditEntry } from './audit.repository.js';

const logger = new Logger('Audit');

// Event handlers are not covered by the HTTP exception filter: they own their errors.
export async function safeRecord(
  repository: AuditRepository,
  entry: AuditEntry,
): Promise<void> {
  try {
    await repository.record(entry);
  } catch (error) {
    logger.error(
      `Could not record audit entry ${entry.action} (${entry.eventId})`,
      error instanceof Error ? error.stack : undefined,
    );
  }
}

@EventsHandler(BusinessRegisteredEvent)
export class BusinessRegisteredAuditHandler implements IEventHandler<BusinessRegisteredEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: BusinessRegisteredEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'business.registered',
      metadata: { branchId: event.branchId },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(UserSignedInEvent)
export class UserSignedInAuditHandler implements IEventHandler<UserSignedInEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: UserSignedInEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'user.signed_in',
      metadata: { method: event.method },
      occurredAt: event.occurredAt,
    });
  }
}

@EventsHandler(TenantSwitchedEvent)
export class TenantSwitchedAuditHandler implements IEventHandler<TenantSwitchedEvent> {
  constructor(private readonly audit: AuditRepository) {}

  handle(event: TenantSwitchedEvent): Promise<void> {
    return safeRecord(this.audit, {
      eventId: event.eventId,
      tenantId: event.tenantId,
      actorUserId: event.userId,
      action: 'tenant.switched',
      metadata: { branchId: event.branchId },
      occurredAt: event.occurredAt,
    });
  }
}
