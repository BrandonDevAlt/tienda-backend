import { existsSync } from 'node:fs';
import process from 'node:process';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { sql } from 'drizzle-orm';
import pg from 'pg';

/** Applies the migrations to the test database and empties it before the suite. */
export default async function setup(): Promise<void> {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }

  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is required to run the e2e tests');
  }
  if (url === process.env.DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL must not point to the development database',
    );
  }

  const pool = new pg.Pool({ connectionString: url });
  try {
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: 'drizzle/migrations',
      migrationsSchema: 'drizzle',
      migrationsTable: 'migrations',
    });
    await db.execute(sql`
      TRUNCATE TABLE audit_log, email_tokens, refresh_tokens,
        revoked_refresh_token_families, session_contexts, sessions,
        membership_roles, memberships, branches, tenants, users CASCADE
    `);
  } finally {
    await pool.end();
  }
}
