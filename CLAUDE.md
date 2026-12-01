# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The ooOo Games studio website, split into three top-level folders:

- **`frontend/`**: the React app. It's Create React App (react-scripts 5, React 19) with Tailwind, shadcn/ui (Radix, in `src/components/ui/`) and lucide-react, written in plain JS/JSX, with `jsconfig.json` setting `baseUrl: src`. Its `Dockerfile` builds the app into an nginx image.
- **`backend/`**: a Spring Boot 4.2 API on Java 25 (package `games.oooo.studio`). It uses JdbcClient with no JPA, Flyway for migrations, and BouncyCastle scrypt for passwords. Its `Dockerfile` has `backend/` as its build context.
- **`infrastructure/`**:
  - `compose.yaml`, the deployment stack, which runs `web` (nginx), `backend` and `db` (PostgreSQL 18).
  - `compose.dev.yaml`, which exposes only the database.
  - `nginx/`, the site config, bind-mounted into the `web` container.
  - `.env`, which holds the secrets and is git-ignored.
  - `scripts/setup.mjs`.

## Commands

```sh
node infrastructure/scripts/setup.mjs     # create/complete infrastructure/.env: ADMIN_PASSWORD_HASH (prints password once) + POSTGRES_PASSWORD
cd infrastructure && docker compose up -d --build     # full stack on http://localhost:${HTTP_PORT:-8080}/oooogames/

# Local dev: DB in Docker, backend and frontend on the host
cd infrastructure && docker compose -f compose.yaml -f compose.dev.yaml up -d db   # Postgres on 127.0.0.1:5432
cd backend && mvn spring-boot:run        # API on :3001; reads ../infrastructure/.env via spring.config.import
cd frontend && npm start                 # CRA on :3000; src/setupProxy.js proxies /api and /uploads to :3001

cd backend && mvn test                   # integration tests; needs Docker (Testcontainers postgres:18-alpine)
cd backend && mvn test -Dtest=StudioApiTest#verifiesHashesCreatedByNodeSetup   # a single test
cd frontend && npm test -- --watchAll=false   # frontend Jest tests (-t "name" for a single test)
cd frontend && npm run build             # production React build
```

## Architecture

**API contract.** The React app talks to the backend only through `frontend/src/lib/api.js`. Every request uses `credentials: "include"` and JSON. Every error response has the shape `{"error": "<message shown to the user>"}`, and the UI displays those messages word for word, so changing one changes what visitors see. JSON field names come from the Java record component names (`Post`, and the `StudioStore.Comment`, `PublicComment` and `Inquiry` records). Admin content returns posts newest first and comments and inquiries oldest first; the admin UI reverses the last two.

**Request pipeline.** The checks happen in a specific order and are split across two classes:
1. `ApiGuardFilter` runs on every request:
   - It applies the CSRF rule: any method other than GET or HEAD needs an `Origin` header listed in `PUBLIC_ORIGIN`, a comma-separated list. When `PUBLIC_ORIGIN` is empty, it accepts the localhost:3000 and localhost:3001 origins instead.
   - It requires `Content-Type: application/json`, except on logout and comment moderation.
   - It buffers the request body with a size limit: 100 KB normally, 8 MB on `/api/admin/uploads`.
   - It sets `Cache-Control: no-store` and `nosniff` on responses.
2. The interceptor in `WebConfig` requires an admin session on `/api/admin/**`. This check deliberately sits in Spring MVC's path matching rather than the filter, so that encoded-path tricks can't get past it.
3. Controllers throw `ApiException(status, message)`, and `ApiExceptionHandler` maps every exception to the `{error}` shape. Unknown routes and wrong methods return 404 `"Not found."`.

**Auth.** `ADMIN_PASSWORD_HASH` has the form `salt:hex`, using scrypt with N=16384, r=8, p=1 and a 64-byte key, where the salt is the hex string's UTF-8 bytes. That's byte-for-byte what Node's `scryptSync` produces, so `infrastructure/scripts/setup.mjs` and `PasswordHasher` must stay in sync. A test checks a Node-generated hash. The session cookie `oooo_session` holds a random token, and the `admin_sessions` table stores only that token's SHA-256. Rate limits (`RateLimiter`) live in memory per client IP. The real client IP comes from nginx's `X-Forwarded-For`, which nginx overwrites rather than appends, and Spring reads it via `server.forward-headers-strategy=native`.

**Data.**
- Schema changes go in new Flyway files under `backend/src/main/resources/db/migration/`. Never edit `V1__init.sql` after a deployment.
- A post's `date` field maps to the `publish_date` column, as text that is either `YYYY-MM-DD` or `''`.
- Post IDs are text, because the seed IDs such as `sample-timesplit` aren't UUIDs.
- `SeedRunner` imports `SEED_FILE` exactly once, guarded by an `app_meta` row. It defaults to `../frontend/src/data/posts.json` when run locally, and in Compose that file is bind-mounted at `/app/seed/posts.json`. It also accepts a legacy Node `.data/content.json`.
- The React app also shows `posts.json` as a fallback when the API is unreachable.

**Uploads.** The backend writes `<uuid>.png|jpg|webp` files into `UPLOADS_DIR`, detecting the type from the file's magic bytes. The default is `backend/.data/uploads` locally and the `uploads` volume in Compose. It returns the root-relative URL `/uploads/<name>`, without the `/oooogames` prefix. In Docker, nginx serves those files from the shared volume. In local dev, `WebConfig` registers a resource handler that serves them instead.

**Frontend routing.** The app uses `HashRouter` under `frontend/package.json` `homepage` `/oooogames`, so every asset reference to `public/` must go through `asset()` from `src/data/site.js`. The shell, navigation, footer and Home page live in `src/App.js`. The other public pages are in `src/pages/PublicPages.jsx`. The admin UI is `src/pages/Admin.jsx` at `#/admin`, which is deliberately left out of the navigation. The CSS is layered: `index.css`, then `App.css`, then `pages/pages.css`, then `brand.css` last, which overrides the others.

## Constraints

- No secrets in `REACT_APP_*` variables: they're compiled into the bundle. Secrets live only in the git-ignored `infrastructure/.env`, and each app's `.dockerignore` keeps `.env` files out of its image.
- Compose project name `oooogames` fixes the volume names (`oooogames_db-data`, `oooogames_uploads`), so don't rename it.
- `POSTGRES_PASSWORD` only takes effect when the `db-data` volume is first created.
- `COOKIE_SECURE=true`, the Compose default, needs HTTPS for admin sign-in on any host other than localhost.
- Compose is the deployment target: an Oracle Cloud free VM, either ARM or the 1 GB AMD micro. Keep the images multi-arch and the backend's memory low (`BACKEND_MEMORY`, default 512m).
