import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/**
 * Applies the versioned SQL migrations with the Drizzle migrator (no drizzle-kit CLI),
 * so it can run inside the production image. Same journal table as `drizzle.config.ts`.
 *
 * A session-level advisory lock serializes concurrent container starts: without it,
 * two replicas read the same "last applied" row and race on the same DDL. The lock
 * is released when the client ends, even if the migration fails.
 */
if (process.env.NODE_ENV !== 'production' && existsSync('.env')) {
  process.loadEnvFile('.env');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

/** Arbitrary but stable: only this app's migrator uses it. */
const MIGRATION_LOCK_KEY = 727_274_001;

const migrationsFolder = resolve(
  process.env.MIGRATIONS_DIR ?? 'drizzle/migrations',
);

const lock = new pg.Client({ connectionString: databaseUrl });
const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
let locked = false;

try {
  await lock.connect();
  await lock.query('select pg_advisory_lock($1::bigint)', [MIGRATION_LOCK_KEY]);
  locked = true;

  await migrate(drizzle(pool), {
    migrationsFolder,
    migrationsSchema: 'drizzle',
    migrationsTable: 'migrations',
  });
  console.info(`Migrations applied from ${migrationsFolder}`);
} catch (error) {
  console.error('Migration failed', error);
  process.exitCode = 1;
} finally {
  if (locked) {
    await lock
      .query('select pg_advisory_unlock($1::bigint)', [MIGRATION_LOCK_KEY])
      .catch(() => undefined);
  }
  await lock.end().catch(() => undefined);
  await pool.end();
}
