# Production image for Railway (or any Docker host).
# Persistent data lives on a volume mounted at /data (see railway.json and DEPLOY-RAILWAY.md).

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Public values are baked into the build; Railway passes service variables as build args.
ARG NEXT_PUBLIC_SITE_URL
ARG RAILWAY_PUBLIC_DOMAIN
ARG NEXT_PUBLIC_MARKET_WIDGETS
ARG NEXT_PUBLIC_ADSENSE_CLIENT
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    APP_DB_DIR=/data/pglite \
    RECEIPTS_DIR=/data/receipts \
    LOGO_DIR=/data/logos
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/db ./db
COPY --from=build /app/messages ./messages
COPY --from=build /app/next.config.ts ./next.config.ts
EXPOSE 3000
# next start reads PORT, which Railway sets.
CMD ["node_modules/.bin/next", "start"]
