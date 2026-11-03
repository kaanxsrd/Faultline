# One image for both services: the web app and the worker share the workspace.
#   docker build -t faultline .
#   web:    the default command (runs migrations, then Next.js on :3000)
#   worker: bun services/worker/src/main.ts

FROM oven/bun:1.4 AS deps
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY services/worker/package.json services/worker/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/sdk/package.json packages/sdk/
COPY cli/package.json cli/
RUN bun install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run --cwd apps/web build

FROM oven/bun:1.4-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=bun:bun /app /app
USER bun
EXPOSE 3000 8081
CMD ["sh", "-c", "bun packages/db/src/migrate.ts && cd apps/web && bun --bun next start --port ${PORT}"]
