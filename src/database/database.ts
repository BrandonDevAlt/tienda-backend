import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema/index.js';

export type Database = NodePgDatabase<typeof schema>;

/** A transaction handle, passed through ports when a cross-module change must be atomic. */
export type DatabaseTransaction = Parameters<
  Parameters<Database['transaction']>[0]
>[0];
