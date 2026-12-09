import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import {
  TENANT_CONTEXT_PORT,
  type TenantContextPort,
} from '../contracts/ports/tenant-context.port.js';
import type { Database } from './database.js';
import { branches, sessionContexts, sessions } from './schema/index.js';

export class TenantContextRepository implements TenantContextPort {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async setActiveContext(
    sessionId: string,
    userId: string,
    tenantId: string,
    branchId: string | null,
  ): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      const [session] = await transaction
        .select({ id: sessions.id })
        .from(sessions)
        .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
        .limit(1);

      if (!session) {
        return false;
      }

      if (branchId) {
        const [branch] = await transaction
          .select({ id: branches.id })
          .from(branches)
          .where(
            and(
              eq(branches.id, branchId),
              eq(branches.tenantId, tenantId),
              eq(branches.isActive, true),
            ),
          )
          .limit(1);

        if (!branch) {
          return false;
        }
      }

      await transaction
        .insert(sessionContexts)
        .values({ sessionId, tenantId, branchId })
        .onConflictDoUpdate({
          target: sessionContexts.sessionId,
          set: { tenantId, branchId, updatedAt: new Date() },
        });

      return true;
    });
  }
}

export const tenantContextRepositoryProvider = {
  provide: TENANT_CONTEXT_PORT,
  useClass: TenantContextRepository,
};
