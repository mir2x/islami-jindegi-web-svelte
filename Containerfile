FROM node:22-alpine AS base
RUN corepack enable pnpm

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
# The pnpm store is a cache mount that stays on the build host, so a lockfile change downloads only new packages.
RUN --mount=type=cache,id=ij-pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --store-dir /pnpm/store --package-import-method copy

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Nothing is baked in: the site reads these when it starts. The build args only set defaults, so an
# image built by CI still works when run without environment variables.
ARG PUBLIC_API_URL
ARG PUBLIC_SITE_URL
ARG PUBLIC_NOINDEX
ARG PUBLIC_GOOGLE_CLIENT_ID
RUN pnpm build

# Production dependencies only: the server bundle imports just `adhan` and `sharp` at runtime.
FROM base AS prod-deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=ij-pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --ignore-scripts --store-dir /pnpm/store --package-import-method copy

FROM node:22-alpine AS runner
WORKDIR /app
ARG PUBLIC_API_URL
ARG PUBLIC_SITE_URL
ARG PUBLIC_NOINDEX
ARG PUBLIC_GOOGLE_CLIENT_ID
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    PUBLIC_API_URL=$PUBLIC_API_URL \
    PUBLIC_SITE_URL=$PUBLIC_SITE_URL \
    PUBLIC_NOINDEX=$PUBLIC_NOINDEX \
    PUBLIC_GOOGLE_CLIENT_ID=$PUBLIC_GOOGLE_CLIENT_ID

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 svelte
COPY --from=prod-deps --chown=svelte:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=svelte:nodejs /app/build ./build
COPY --chown=svelte:nodejs package.json ./

USER svelte
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD wget -qO- http://127.0.0.1:3000/robots.txt >/dev/null || exit 1
CMD ["node", "build"]
