import { InjectDrizzle } from '@nestjs/drizzle';
import {
  AuthenticationStorage,
  type EmailTokenRecord,
  type EmailTokenStore,
  type RefreshTokenRecord,
  type RefreshTokenStore,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { and, asc, eq, inArray, isNull, lte, lt } from 'drizzle-orm';
import type { Database } from '../../shared/database/database.js';
import {
  emailTokens,
  refreshTokens,
  revokedRefreshTokenFamilies,
  sessions,
  users,
} from '../../shared/database/schema/index.js';

const MAX_EMAIL_TOKENS_PER_USER_AND_PURPOSE = 5;
const REVOKED_FAMILY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function mapSessionRecord(row: typeof sessions.$inferSelect): SessionRecord {
  return {
    id: row.id,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    lastActiveAt: row.lastActiveAt,
    ...(row.mfa ? { mfa: row.mfa } : {}),
    ...(row.metadata ? { metadata: row.metadata } : {}),
  };
}

function mapRefreshTokenRecord(
  row: typeof refreshTokens.$inferSelect,
): RefreshTokenRecord {
  return {
    id: row.id,
    familyId: row.familyId,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    familyExpiresAt: row.familyExpiresAt,
    ...(row.usedAt ? { usedAt: row.usedAt } : {}),
    ...(row.claims ? { claims: row.claims } : {}),
  };
}

function mapEmailTokenRecord(
  row: typeof emailTokens.$inferSelect,
): EmailTokenRecord {
  return {
    id: row.id,
    purpose: row.purpose,
    userId: row.userId,
    email: row.email,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    ...(row.fingerprint ? { fingerprint: row.fingerprint } : {}),
  };
}

export class DrizzleAuthenticationStore
  implements SessionStore, EmailTokenStore, RefreshTokenStore
{
  constructor(
    @InjectDrizzle() private readonly database: Database,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({
      sessions: this,
      emailTokens: this,
      refreshTokens: this,
    });
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const [row] = await this.database
      .select()
      .from(sessions)
      .where(eq(sessions.id, id))
      .limit(1);

    return row ? mapSessionRecord(row) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await transaction
        .delete(sessions)
        .where(lte(sessions.expiresAt, record.createdAt));
      await transaction.insert(sessions).values({
        id: record.id,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        lastActiveAt: record.lastActiveAt,
        ...(record.mfa ? { mfa: record.mfa } : {}),
        ...(record.metadata ? { metadata: record.metadata } : {}),
      });
    });
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.database
      .update(sessions)
      .set({ lastActiveAt })
      .where(and(eq(sessions.id, id), lt(sessions.lastActiveAt, lastActiveAt)));
  }

  async deleteSession(id: string): Promise<boolean> {
    const deleted = await this.database
      .delete(sessions)
      .where(eq(sessions.id, id))
      .returning({ id: sessions.id });

    return deleted.length > 0;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.database
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId));

    return rows.map(mapSessionRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.database.delete(sessions).where(eq(sessions.userId, userId));
  }

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await transaction
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, record.userId))
        .for('update');
      await transaction
        .delete(emailTokens)
        .where(lte(emailTokens.expiresAt, record.createdAt));
      await transaction.insert(emailTokens).values({
        id: record.id,
        purpose: record.purpose,
        userId: record.userId,
        email: record.email,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        ...(record.fingerprint ? { fingerprint: record.fingerprint } : {}),
      });

      const tokens = await transaction
        .select({ id: emailTokens.id })
        .from(emailTokens)
        .where(
          and(
            eq(emailTokens.userId, record.userId),
            eq(emailTokens.purpose, record.purpose),
          ),
        )
        .orderBy(asc(emailTokens.expiresAt), asc(emailTokens.createdAt));
      const excess = tokens.length - MAX_EMAIL_TOKENS_PER_USER_AND_PURPOSE;
      if (excess > 0) {
        await transaction.delete(emailTokens).where(
          inArray(
            emailTokens.id,
            tokens.slice(0, excess).map((token) => token.id),
          ),
        );
      }
    });
  }

  async consumeEmailToken(
    id: string,
    purpose: EmailTokenRecord['purpose'],
  ): Promise<EmailTokenRecord | undefined> {
    const [row] = await this.database
      .delete(emailTokens)
      .where(and(eq(emailTokens.id, id), eq(emailTokens.purpose, purpose)))
      .returning();

    return row ? mapEmailTokenRecord(row) : undefined;
  }

  async deleteUserEmailTokens(
    userId: string,
    purpose: EmailTokenRecord['purpose'],
  ): Promise<void> {
    await this.database
      .delete(emailTokens)
      .where(
        and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)),
      );
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const [row] = await this.database
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.id, id))
      .limit(1);

    return row ? mapRefreshTokenRecord(row) : undefined;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await transaction
        .delete(refreshTokens)
        .where(lt(refreshTokens.familyExpiresAt, record.createdAt));
      await transaction
        .delete(revokedRefreshTokenFamilies)
        .where(
          lt(
            revokedRefreshTokenFamilies.revokedAt,
            new Date(record.createdAt.getTime() - REVOKED_FAMILY_RETENTION_MS),
          ),
        );
      await transaction.insert(refreshTokens).values({
        id: record.id,
        familyId: record.familyId,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        familyExpiresAt: record.familyExpiresAt,
        ...(record.usedAt ? { usedAt: record.usedAt } : {}),
        ...(record.claims ? { claims: record.claims } : {}),
      });
    });
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const updated = await this.database
      .update(refreshTokens)
      .set({ usedAt: at })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.usedAt)))
      .returning({ id: refreshTokens.id });

    return updated.length > 0;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.database.transaction(async (transaction) => {
      await transaction
        .insert(revokedRefreshTokenFamilies)
        .values({ familyId })
        .onConflictDoNothing();
      await transaction
        .delete(refreshTokens)
        .where(eq(refreshTokens.familyId, familyId));
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const [row] = await this.database
      .select({ familyId: revokedRefreshTokenFamilies.familyId })
      .from(revokedRefreshTokenFamilies)
      .where(eq(revokedRefreshTokenFamilies.familyId, familyId))
      .limit(1);

    return row !== undefined;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.database.transaction(async (transaction) => {
      const families = await transaction
        .selectDistinct({ familyId: refreshTokens.familyId })
        .from(refreshTokens)
        .where(eq(refreshTokens.userId, userId));

      if (families.length > 0) {
        await transaction
          .insert(revokedRefreshTokenFamilies)
          .values(families)
          .onConflictDoNothing();
      }
      await transaction
        .delete(refreshTokens)
        .where(eq(refreshTokens.userId, userId));
    });
  }
}
