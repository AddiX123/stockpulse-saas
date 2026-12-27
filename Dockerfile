# syntax=docker/dockerfile:1

# Root-context image for PaaS platforms (Render/Fly/Railway) that build from the
# repository root. docker-compose.prod.yml uses server/Dockerfile with the
# server directory as its context.
FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY server/package.json server/package-lock.json ./
COPY server/tsconfig.json ./
COPY server/src ./src
COPY server/db ./db
RUN npm ci
RUN npm run build

FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/db ./db
COPY server/package.json ./
USER node
EXPOSE 4000
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/index.js"]