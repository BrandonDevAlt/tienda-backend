import {
  Module,
  MiddlewareConsumer,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CqrsModule } from '@nestjs/cqrs';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { envSchema, type Env } from './shared/config/env.schema.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { HealthModule } from './shared/health/health.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { DeliveriesModule } from './modules/deliveries/deliveries.module.js';
import { ProductionModule } from './modules/production/production.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { MaterialsModule } from './modules/materials/materials.module.js';
import { SuppliersModule } from './modules/suppliers/suppliers.module.js';
import { UserMetadataModule } from './modules/user-metadata/user-metadata.module.js';
import { TenantsModule } from './modules/tenants/tenants.module.js';
import { RequestIdMiddleware } from './shared/common/middleware/request-id.middleware.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
    }),
    DatabaseModule,
    CqrsModule.forRoot(),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        {
          skipIf: () => !config.getOrThrow<boolean>('THROTTLE_ENABLED'),
          ttl: config.getOrThrow<number>('THROTTLE_TTL_SECONDS') * 1000,
          limit: config.getOrThrow<number>('THROTTLE_LIMIT'),
        },
      ],
    }),
    AuthenticationModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const appUrl = config.getOrThrow<string>('APP_URL');
        return {
          session: {
            absoluteTtl: config.getOrThrow<Env['AUTH_SESSION_ABSOLUTE_TTL']>(
              'AUTH_SESSION_ABSOLUTE_TTL',
            ),
            idleTtl: config.getOrThrow<Env['AUTH_SESSION_IDLE_TTL']>(
              'AUTH_SESSION_IDLE_TTL',
            ),
            cookie: {
              secure: config.getOrThrow<boolean>('COOKIE_SECURE'),
              sameSite: config.getOrThrow<Env['AUTH_COOKIE_SAMESITE']>(
                'AUTH_COOKIE_SAMESITE',
              ),
            },
            trustedOrigins: config
              .getOrThrow<string>('CORS_ORIGINS')
              .split(',')
              .map((origin) => origin.trim())
              .filter(Boolean),
          },
          accessToken: {
            key: config.getOrThrow<string>('JWT_SECRET'),
            ttl: config.getOrThrow<Env['JWT_ACCESS_TTL']>('JWT_ACCESS_TTL'),
          },
          refreshToken: {
            ttl: config.getOrThrow<Env['JWT_REFRESH_TTL']>('JWT_REFRESH_TTL'),
          },
          emailVerification: { url: `${appUrl}/verify-email` },
          passwordReset: { url: `${appUrl}/reset-password` },
        };
      },
    }),
    AuthorizationModule.forRoot(),
    HealthModule,
    AuthModule,
    AuditModule,
    TenantsModule,
    SuppliersModule,
    UserMetadataModule,
    MaterialsModule,
    CatalogModule,
    CustomersModule,
    OrdersModule,
    ProductionModule,
    DeliveriesModule,
    FinanceModule,
    ReportsModule,
    InventoryModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestIdMiddleware)
      .forRoutes({ path: '{*path}', method: RequestMethod.ALL });
  }
}
