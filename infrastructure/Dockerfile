# Exact application runtime is shared by builds and all production targets.
FROM node:24.21.0-bookworm-slim@sha256:2fe369e969550cde8e867afc3fe370b260140cab4a23d467074295b42163d553 AS tools
RUN npm install --global pnpm@12.3.4 \
  && pnpm config set --global fetchRetries 5 \
  && pnpm config set --global fetchRetryFactor 2 \
  && pnpm config set --global fetchRetryMintimeout 20000 \
  && pnpm config set --global fetchRetryMaxtimeout 120000 \
  && pnpm config set --global fetchTimeout 600000 \
  && pnpm config set --global networkConcurrency 4
WORKDIR /workspace
ENV NEXT_TELEMETRY_DISABLED=1

FROM tools AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/tooling/package.json packages/tooling/package.json
COPY packages/api-contracts/package.json packages/api-contracts/package.json
COPY packages/api-client/package.json packages/api-client/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/storefront/package.json apps/storefront/package.json
COPY apps/admin/package.json apps/admin/package.json
RUN --mount=type=cache,id=daromarket-pnpm-store,target=/root/.local/share/pnpm/store \
  set -eux; \
  for attempt in 1 2 3 4 5; do \
    if pnpm fetch; then \
      break; \
    fi; \
    if [ "$attempt" -eq 5 ]; then \
      exit 1; \
    fi; \
    sleep $((attempt * 10)); \
  done
RUN --mount=type=cache,id=daromarket-pnpm-store,target=/root/.local/share/pnpm/store \
  pnpm install --frozen-lockfile --offline

FROM dependencies AS build
COPY . .
RUN pnpm build

FROM build AS backend-artifact
RUN pnpm --filter @daromarket/api --prod deploy /artifact

FROM node:24.21.0-bookworm-slim@sha256:2fe369e969550cde8e867afc3fe370b260140cab4a23d467074295b42163d553 AS backend
WORKDIR /app
ENV NODE_ENV=production
COPY --from=backend-artifact --chown=node:node /artifact ./
USER node
EXPOSE 3100 3101
# Override only the argument with "worker"; it is the identical backend artifact.
ENTRYPOINT ["node", "dist/main.js"]
CMD ["api"]

FROM node:24.21.0-bookworm-slim@sha256:2fe369e969550cde8e867afc3fe370b260140cab4a23d467074295b42163d553 AS storefront
WORKDIR /workspace
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /workspace/apps/storefront/.next/standalone ./apps/storefront/.next/standalone
COPY --from=build --chown=node:node /workspace/apps/storefront/.next/static ./apps/storefront/.next/standalone/apps/storefront/.next/static
COPY --from=build --chown=node:node /workspace/apps/storefront/public ./apps/storefront/.next/standalone/apps/storefront/public
COPY --from=build --chown=node:node /workspace/scripts/foundation/process.mjs /workspace/scripts/foundation/serve-storefront.mjs /workspace/scripts/foundation/proxy-network.mjs /workspace/scripts/foundation/single-flight.mjs ./scripts/foundation/
USER node
EXPOSE 3000
CMD ["node", "scripts/foundation/serve-storefront.mjs"]

FROM node:24.21.0-bookworm-slim@sha256:2fe369e969550cde8e867afc3fe370b260140cab4a23d467074295b42163d553 AS admin
WORKDIR /workspace
ENV NODE_ENV=production DARO_ADMIN_HOST=0.0.0.0 DARO_ADMIN_PORT=4173
COPY --from=build --chown=node:node /workspace/apps/admin/dist ./apps/admin/dist
COPY --from=build --chown=node:node /workspace/scripts/foundation/process.mjs /workspace/scripts/foundation/serve-admin.mjs ./scripts/foundation/
USER node
EXPOSE 4173
CMD ["node", "scripts/foundation/serve-admin.mjs"]

FROM mcr.microsoft.com/playwright:v1.64.1-noble@sha256:7852dc5a7d72f5fe458a597d690f6c42fbc8e9e26ddfa95f8e6ef552558d9bbf AS validation
# Browser image defaults to a different Node patch; never inherit that runtime.
COPY --from=tools /usr/local/bin/node /usr/local/bin/node
COPY --from=tools /usr/local/lib/node_modules/pnpm /usr/local/lib/node_modules/pnpm
RUN ln -sf /usr/local/lib/node_modules/pnpm/pnpm /usr/local/bin/pnpm
WORKDIR /workspace
COPY --from=build /workspace ./
ENV NEXT_TELEMETRY_DISABLED=1 DARO_DOCKER_LOCAL=true
CMD ["pnpm", "check"]
