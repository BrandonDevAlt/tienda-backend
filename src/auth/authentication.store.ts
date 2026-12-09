import { InjectDrizzle } from '@nestjs/drizzle';
import {
  AuthenticationStorage,
  type EmailTokenRecord,
  type EmailTokenStore,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { and, asc, eq, inArray, lte, lt } from 'drizzle-orm';
import type { Database } from '../database/database.js';
import { emailTokens, sessions, users } from '../database/schema/index.js';

const MAX_EMAIL_TOKENS_PER_USER_AND_PURPOSE = 5;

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
  implements SessionStore, EmailTokenStore
{
  constructor(
    @InjectDrizzle() private readonly database: Database,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this, emailTokens: this });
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
        await transaction
          .delete(emailTokens)
          .where(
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
}
