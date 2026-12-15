import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Env } from '../config/env.schema.js';
import * as schema from './schema/index.js';
import { businessRegistrationRepositoryProvider } from './business-registration.repository.js';
import { memberProvisioningRepositoryProvider } from './member-provisioning.repository.js';
import { tenantContextRepositoryProvider } from './tenant-context.repository.js';

@Global()
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        drizzle,
        connection: config.getOrThrow<string>('DATABASE_URL'),
        schema,
      }),
    }),
  ],
  providers: [
    businessRegistrationRepositoryProvider,
    memberProvisioningRepositoryProvider,
    tenantContextRepositoryProvider,
  ],
  exports: [
    DrizzleModule,
    businessRegistrationRepositoryProvider,
    memberProvisioningRepositoryProvider,
    tenantContextRepositoryProvider,
  ],
})
export class DatabaseModule {}
