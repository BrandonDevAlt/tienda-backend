# syntax=docker/dockerfile:1

# ---- build: compile with SWC, then keep only production dependencies ----
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json ./
# bun.lock is intentionally not committed (pnpm-lock.yaml is canonical), so resolve here.
RUN bun install
COPY . .
RUN bun run build \
 && rm -rf node_modules \
 && bun install --production

# ---- runtime ----
FROM oven/bun:1-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=bun:bun /app/node_modules ./node_modules
COPY --from=build --chown=bun:bun /app/dist ./dist
COPY --chown=bun:bun drizzle/migrations ./drizzle/migrations
COPY --chown=bun:bun package.json ./
USER bun
EXPOSE 3000

# Apply pending migrations with the Drizzle migrator (idempotent), then start the API.
# To run only the migrations: docker run --rm --env-file .env <image> bun run db:migrate:prod
CMD ["sh", "-c", "bun dist/shared/database/migrate.js && exec bun dist/main.js"]
