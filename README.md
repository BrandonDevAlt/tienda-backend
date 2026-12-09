# Texflare Backend

API REST de Texflare (nombre provisional), construida con NestJS 12, TypeScript ESM, PostgreSQL, Drizzle y CQRS.

## Requisitos

- Node.js 24 o superior
- Bun 1.4 o superior
- Docker con Docker Compose

## Desarrollo local

```bash
cp .env.example .env
bun install
docker compose up -d
docker compose exec postgres createdb -U tienda tienda_test
bun run start:dev
```

La API queda disponible en `http://localhost:3000/api/v1`; el health check es `/api/v1/health`, el contrato OpenAPI está en `/openapi.json` y Scalar en `/reference`.

Los comandos de base de datos son `bun run db:generate`, `bun run db:migrate` y `bun run db:studio`. Las migraciones se generan y versionan; no usar `drizzle-kit push`.

## Validación

```bash
bun run lint
bun run test
bun run test:e2e
bun run build
```

`test:e2e` requiere PostgreSQL ejecutándose. El lockfile canónico del repositorio es `pnpm-lock.yaml`; `bun.lock` se usa solo para desarrollo local y no se versiona.

## Docker

Imagen basada en `oven/bun` (multi-stage: compila con SWC y deja solo dependencias de producción).

```bash
docker build -t texflare-backend .

# Aplica las migraciones pendientes y arranca la API
docker run -d -p 3000:3000 --env-file .env texflare-backend

# Solo migraciones (sin arrancar la API)
docker run --rm --env-file .env texflare-backend bun run db:migrate:prod
```

- El `CMD` de la imagen ejecuta `dist/shared/database/migrate.js` antes de `dist/main.js`: si una migración falla, el contenedor no arranca.
- `src/shared/database/migrate.ts` aplica `drizzle/migrations` con el mismo journal que `drizzle.config.ts` (`drizzle.migrations`); es idempotente y toma un `pg_advisory_lock` para serializar arranques concurrentes. Localmente: `bun run build && bun run db:migrate:run`.
- Con `NODE_ENV=production` (la imagen lo fija) la app exige `COOKIE_SECURE=true`, `THROTTLE_ENABLED=true`, `MAIL_PROVIDER` distinto de `log` y `JWT_SECRET` de 32+ caracteres.
- `bun.lock` no se versiona, así que la imagen resuelve dependencias con `bun install` al construir.
- Los probes son `GET /api/v1/health` (liveness, sin dependencias) y `GET /api/v1/health/ready` (readiness, consulta la base; `503` si falla).

## Documentación de la API protegida

`/openapi.json` y `/reference` (Scalar) piden **Basic auth** cuando están definidas `DOCS_USER` y `DOCS_PASSWORD`. En producción son obligatorias mientras `DOCS_ENABLED=true`. La contraseña debe tener 16+ caracteres con mayúscula, minúscula, dígito y símbolo. Con `DOCS_ENABLED=false` la documentación no se publica.
