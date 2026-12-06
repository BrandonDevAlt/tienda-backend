# Tienda Backend

API REST de Tienda, construida con NestJS 12, TypeScript ESM, PostgreSQL, Drizzle y CQRS.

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
