import helmet from 'helmet';
import { apiReference } from '@scalar/nestjs-api-reference';
import { ConfigService } from '@nestjs/config';
import {
  RequestMethod,
  StandardSchemaValidationPipe,
  type INestApplication,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_TAG_DESCRIPTIONS } from './shared/docs/api-tags.js';
import {
  TEXFLARE_FAVICON,
  TEXFLARE_SCALAR_CSS,
} from './shared/docs/scalar-theme.js';
import { enrichDocument } from './shared/docs/openapi-enrich.js';
import { docsBasicAuth } from './shared/common/middleware/docs-basic-auth.middleware.js';
import { HttpExceptionFilter } from './shared/common/filters/http-exception.filter.js';
import type { Env } from './shared/config/env.schema.js';

/** Shared by `main.ts` and the e2e tests so both exercise the same HTTP setup. */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService<Env, true>);
  const apiPrefix = config.getOrThrow<string>('API_PREFIX');

  app.enableShutdownHooks();
  // Behind a reverse proxy, `req.ip` (used by the throttler) must be the client's.
  const proxyHops = config.getOrThrow<number>('TRUST_PROXY');
  if (proxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', proxyHops);
  }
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

  if (!config.getOrThrow<boolean>('DOCS_ENABLED')) {
    return;
  }

  const docsUser = config.get<string | undefined>('DOCS_USER');
  const docsPassword = config.get<string | undefined>('DOCS_PASSWORD');
  if (docsUser && docsPassword) {
    app.use(
      ['/openapi.json', '/reference'],
      docsBasicAuth({ user: docsUser, password: docsPassword }),
    );
  }

  const builder = new DocumentBuilder()
    .setTitle('Texflare API')
    .setDescription(
      [
        'API para la gestión de elaboración y distribución de ropa deportiva (multi-negocio, con sedes).',
        '',
        '**Flujo de negocio:** materia prima → producción → inventario → ventas/pedidos → distribución → finanzas.',
        '',
        '**Cómo empezar:** regístrate (`POST /auth/sign-up`), verifica el correo, inicia sesión (`POST /auth/sign-in`) y sigue los grupos en este orden. Cada endpoint indica sus **Necesarios** (lo que debe existir antes) y un **Ejemplo**.',
        '',
        '**Convenciones:** dinero en **centavos de USD** (`2500` = 25,00 USD); fechas ISO 8601 en UTC; listados paginados `{ data, meta }`; errores con un único formato y `requestId`. Un dato de otro negocio responde `404`.',
      ].join('\n'),
    )
    .setVersion('1.0')
    .addCookieAuth(
      '__Host-sid',
      { type: 'apiKey', in: 'cookie', name: '__Host-sid' },
      'cookie',
    )
    .addBearerAuth({ type: 'http', scheme: 'bearer' }, 'bearer');
  for (const tag of API_TAG_DESCRIPTIONS) {
    builder.addTag(tag.name, tag.description);
  }
  const document = SwaggerModule.createDocument(app, builder.build());
  enrichDocument(document);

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
    apiReference({
      spec: { url: '/openapi.json' },
      theme: 'none',
      customCss: TEXFLARE_SCALAR_CSS,
      favicon: TEXFLARE_FAVICON,
      metaData: { title: 'Texflare API Reference' },
      defaultOpenAllTags: false,
      hideClientButton: true,
    }),
  );
}
