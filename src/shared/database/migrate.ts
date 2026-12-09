import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/**
 * Applies the versioned SQL migrations with the Drizzle migrator (no drizzle-kit CLI),
 * so it can run inside the production image. Same journal table as `drizzle.config.ts`.
 */
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const migrationsFolder = resolve(
  process.env.MIGRATIONS_DIR ?? 'drizzle/migrations',
);
const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });

try {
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
  await pool.end();
}
