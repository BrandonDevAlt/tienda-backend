import { InjectDrizzle } from '@nestjs/drizzle';
import type { Database } from '../../shared/database/database.js';
import { auditLog } from '../../shared/database/schema/index.js';

export interface AuditEntry {
  eventId: string;
  tenantId: string | null;
  actorUserId: string | null;
  action: string;
  metadata?: Record<string, unknown>;
  occurredAt: Date;
}

export class AuditRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  /** Idempotent: replaying the same event id writes nothing. */
  async record(entry: AuditEntry): Promise<void> {
    await this.database
      .insert(auditLog)
      .values({
        eventId: entry.eventId,
        tenantId: entry.tenantId,
        actorUserId: entry.actorUserId,
        action: entry.action,
        metadata: entry.metadata ?? null,
        occurredAt: entry.occurredAt,
      })
      .onConflictDoNothing({ target: auditLog.eventId });
  }
}
