# syntax=docker/dockerfile:1
# Builds the Next.js site and runs its standalone server (port 3000). nginx (infrastructure/nginx/)
# sits in front of it and sends /api and /uploads to the backend. Multi-arch: node:alpine has
# amd64 and arm64 images.

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY public public
COPY src src
COPY next.config.mjs postcss.config.js tailwind.config.js jsconfig.json components.json ./
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
