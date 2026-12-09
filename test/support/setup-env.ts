import { existsSync } from 'node:fs';
import process from 'node:process';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

// The e2e suite only ever talks to the test database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.NODE_ENV = 'test';
process.env.MAIL_PROVIDER = 'log';
process.env.THROTTLE_ENABLED = 'false';
