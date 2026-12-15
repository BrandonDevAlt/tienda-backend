import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, sql } from 'drizzle-orm';
import type { Database } from '../../shared/database/database.js';
import { users } from '../../shared/database/schema/index.js';

/** Scoped by user id; the user comes from the session, never from the body. */
export class UserMetadataRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async get(userId: string): Promise<Record<string, unknown> | undefined> {
    const [row] = await this.database
      .select({ metadata: users.metadata })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return row?.metadata;
  }

  /** Replaces one top-level key atomically (`jsonb_set`), leaving the rest. */
  async setKey(
    userId: string,
    key: string,
    value: unknown,
  ): Promise<Record<string, unknown> | undefined> {
    const [row] = await this.database
      .update(users)
      .set({
        metadata: sql`jsonb_set(${users.metadata}, ARRAY[${key}]::text[], ${JSON.stringify(value)}::jsonb, true)`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({ metadata: users.metadata });

    return row?.metadata;
  }
}
