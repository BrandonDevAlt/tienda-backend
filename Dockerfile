# syntax=docker/dockerfile:1

# ---- build: install all dependencies and compile with SWC ----
FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json ./
# bun.lock is intentionally not committed (pnpm-lock.yaml is canonical), so resolve here.
RUN bun install
COPY . .
RUN bun run build

# ---- production dependencies only ----
FROM oven/bun:1 AS deps
WORKDIR /app
COPY package.json ./
RUN bun install --production

# ---- runtime ----
FROM oven/bun:1-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=deps --chown=bun:bun /app/node_modules ./node_modules
COPY --from=build --chown=bun:bun /app/dist ./dist
COPY --chown=bun:bun drizzle/migrations ./drizzle/migrations
COPY --chown=bun:bun package.json ./
USER bun
EXPOSE 3000

# Apply pending migrations (one-off): docker run --rm --env-file .env <image> bun run db:migrate:prod
# Start the API:
CMD ["bun", "dist/main.js"]
