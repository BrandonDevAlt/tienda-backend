import helmet from 'helmet';
import { apiReference } from '@scalar/nestjs-api-reference';
import { ConfigService } from '@nestjs/config';
import {
  RequestMethod,
  StandardSchemaValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpExceptionFilter } from './shared/common/filters/http-exception.filter.js';
import type { Env } from './shared/config/env.schema.js';

/** Shared by `main.ts` and the e2e tests so both exercise the same HTTP setup. */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService<Env, true>);
  const apiPrefix = config.getOrThrow<string>('API_PREFIX');

  app.enableShutdownHooks();
  app.use(helmet());
  const trustedOrigins = config
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: trustedOrigins, credentials: true });
  app.enableCsrfProtection({ trustedOrigins });
  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      { path: 'openapi.json', method: RequestMethod.ALL },
      { path: 'reference', method: RequestMethod.ALL },
    ],
  });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Tienda API')
      .setDescription(
        'API para la gestión de elaboración y distribución de ropa deportiva.',
      )
      .setVersion('1.0')
      .build(),
  );
  SwaggerModule.setup('docs', app, document, {
    ui: false,
    raw: ['json'],
    jsonDocumentUrl: 'openapi.json',
  });
  // Scalar loads its bundle from jsDelivr and boots with an inline module
  // script, which the strict default CSP blocks. Relax it for this page only.
  app.use(
    '/reference',
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
          fontSrc: ["'self'", 'https:', 'data:'],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'", 'https:'],
          workerSrc: ["'self'", 'blob:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'self'"],
        },
      },
    }),
    apiReference({ spec: { url: '/openapi.json' } }),
  );
}
