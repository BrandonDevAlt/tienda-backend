import helmet from 'helmet';
import { apiReference } from '@scalar/nestjs-api-reference';
import { ConfigService } from '@nestjs/config';
import { RequestMethod, StandardSchemaValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import type { Env } from './config/env.schema.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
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
  app.use(
    '/reference',
    apiReference({
      spec: { url: '/openapi.json' },
    }),
  );

  await app.listen(config.getOrThrow<number>('PORT'));
}

await bootstrap();
