# syntax=docker/dockerfile:1
# Builds the React app and serves it with nginx.
# The site config is mounted from infrastructure/nginx/ (see infrastructure/compose.yaml).

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY public public
COPY src src
COPY tailwind.config.js jsconfig.json components.json ./
RUN npm run build

FROM nginx:1.28-alpine
# The app is served from the site root (package.json "homepage": "/"); nginx redirects the old
# /oooogames/ address there.
COPY --from=build /app/build /usr/share/nginx/html
