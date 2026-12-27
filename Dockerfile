# syntax=docker/dockerfile:1.4

# Stage 1: Base
FROM node:26.15.1-alpine AS base
RUN set -eux; \
  for i in 1 2 3 4 5; do \
  if apk add --no-cache libc6-compat openssl; then \
  break; \
  fi; \
  if [ "$i" -eq 5 ]; then \
  apk add --no-cache libc6-compat openssl3; \
  break; \
  fi; \
  sleep "$((i * 2))"; \
  done
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@11.17.0 --ignore-scripts
WORKDIR /app

# Stage 2: Dependencies
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm fetch
COPY package.json ./
# Dockerfile shell heredocs inside backslash-continued RUN are parsed as instructions;
# use a BuildKit RUN heredoc (syntax 1.4+) instead.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store <<'EOT'
set -eux
pnpm install --offline --frozen-lockfile --ignore-scripts
# One package per line → xargs so each name is its own argv (quoted "$list" breaks pnpm).
node <<'EOF' | xargs pnpm rebuild
const fs = require("fs");
const yaml = fs.readFileSync("pnpm-workspace.yaml", "utf8");
const m = yaml.match(/^allowBuilds:\n((?:  .+\n)*)/m);
if (!m) process.exit(1);
console.log(
  [...m[1].matchAll(/^  "?([^":]+)"?:/gm)].map((x) => x[1]).join("\n"),
);
EOF
EOT

# Stage 3: Builder (vinext / Vite)
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma

# Explicit source copy for Vite/vinext build (avoids COPY . . — S6470; see .dockerignore)
COPY app ./app
COPY components ./components
COPY hooks ./hooks
COPY lib ./lib
COPY packages/sdk/src ./packages/sdk/src
COPY types ./types
COPY messages ./messages
COPY public ./public
COPY auth.ts proxy.ts next.config.mjs vite.config.ts tsconfig.json next-env.d.ts ./
COPY postcss.config.mjs tailwind.config.ts components.json prisma.config.ts ./
ENV NODE_ENV=production
ENV SKIP_ENV_VALIDATION=1

ARG NEXT_PUBLIC_ROOT_FOLDER_ID
ARG NEXT_PUBLIC_ROOT_FOLDER_NAME
ARG NEXT_PUBLIC_ENABLE_LOCAL_STORAGE
ARG NEXT_PUBLIC_LOCAL_STORAGE_NAME
ENV NEXT_PUBLIC_ROOT_FOLDER_ID=$NEXT_PUBLIC_ROOT_FOLDER_ID
ENV NEXT_PUBLIC_ROOT_FOLDER_NAME=$NEXT_PUBLIC_ROOT_FOLDER_NAME
ENV NEXT_PUBLIC_ENABLE_LOCAL_STORAGE=$NEXT_PUBLIC_ENABLE_LOCAL_STORAGE
ENV NEXT_PUBLIC_LOCAL_STORAGE_NAME=$NEXT_PUBLIC_LOCAL_STORAGE_NAME

RUN --mount=type=cache,target=/app/node_modules/.vite pnpm run build

# Stage 4: Migration CLI. Own npm lockfile, kept out of the pnpm workspace so
# only prisma, @prisma/orm-postgres and dotenv are installed (exact versions).
FROM base AS migrate-deps
WORKDIR /migrate
COPY deploy/migrations/package.json deploy/migrations/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts

# Stage 5: Runner
FROM node:26.15.1-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs && \
  adduser --system --uid 1001 vinext && \
  set -eux; \
  for i in 1 2 3 4 5; do \
  if apk add --no-cache curl dumb-init openssl postgresql-client; then \
  break; \
  fi; \
  if [ "$i" -eq 5 ]; then \
  apk add --no-cache curl dumb-init openssl3 postgresql-client; \
  break; \
  fi; \
  sleep "$((i * 2))"; \
  done && \
  mkdir -p /app/hash-tool && cd /app/hash-tool && \
  npm install bcryptjs@3.0.2 --omit=dev --no-package-lock --ignore-scripts && \
  chmod -R a-w /app/hash-tool && \
  mkdir -p /app/.private-data/scheduled-uploads && \
  chown vinext:nodejs /app/.private-data/scheduled-uploads && \
  chmod 700 /app/.private-data/scheduled-uploads

# vinext standalone: server.js + dist/{client,server} + runtime node_modules
COPY --from=builder --chown=root:root --chmod=555 /app/dist/standalone ./
COPY --from=builder --chown=root:root --chmod=555 /app/public ./public
# Migration tool: Prisma CLI and its config, self-contained under /app/migrate.
# The app itself bundles the contract, so the runtime needs no prisma/ files.
COPY --from=migrate-deps --chown=root:root --chmod=555 /migrate ./migrate
COPY --from=builder --chown=root:root --chmod=555 /app/prisma ./migrate/prisma
COPY --from=builder --chown=root:root --chmod=444 /app/prisma.config.ts ./migrate/prisma.config.ts
COPY --from=builder --chown=root:root --chmod=444 /app/lib/env-url.ts ./migrate/lib/env-url.ts
COPY --chown=root:root --chmod=555 scripts ./scripts
COPY --chown=root:root --chmod=755 scripts/entrypoint.sh /app/entrypoint.sh

USER vinext

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3000/api/health || exit 1

ENTRYPOINT ["dumb-init", "--", "/app/entrypoint.sh"]
CMD ["node", "server.js"]
