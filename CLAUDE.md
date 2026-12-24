# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

The ooOo Games studio website, split into three top-level folders:

- **`frontend/`**: the Next.js 16 app (App Router, React 19, server-rendered public pages) with Tailwind, shadcn/ui (Radix, in `src/components/ui/`) and lucide-react, written in plain JS/JSX, with `jsconfig.json` mapping `@/*` to `src/*`. Its `Dockerfile` builds the standalone Node server (port 3000).
- **`backend/`**: a Spring Boot 4.2 API on Java 25 (package `games.oooo.studio`). It uses JdbcClient with no JPA, Flyway for migrations, and BouncyCastle scrypt for passwords. Its `Dockerfile` has `backend/` as its build context.
- **`infrastructure/`**:
  - `compose.yaml`, the deployment stack, which runs `web` (stock nginx), `frontend` (Next.js), `backend` and `db` (PostgreSQL 18).
  - `compose.dev.yaml`, which exposes only the database.
  - `nginx/`, the site config, bind-mounted into the `web` container.
  - `.env`, which holds the secrets and is git-ignored.
  - `scripts/setup.mjs`.

## Commands

```sh
node infrastructure/scripts/setup.mjs     # create/complete infrastructure/.env: POSTGRES_PASSWORD (+ legacy ADMIN_PASSWORD_HASH, see Auth)
cd infrastructure && docker compose up -d --build     # full stack on http://localhost:${HTTP_PORT:-8080}/  (admin: /admin)
cd infrastructure && docker compose run --rm backend --owner-invite=you@example.com   # single-use link for the main administrator

# Local dev: DB in Docker, backend and frontend on the host
cd infrastructure && docker compose -f compose.yaml -f compose.dev.yaml up -d db   # Postgres on 127.0.0.1:5432
cd backend && mvn spring-boot:run        # API on :3001; reads ../infrastructure/.env via spring.config.import
cd frontend && npm run dev               # Next on :3000 (open /en/); next.config.mjs rewrites /api, /uploads and /sitemap.xml to :3001

cd backend && mvn test                   # integration tests; needs Docker (Testcontainers postgres:18-alpine)
cd backend && mvn test -Dtest=StudioApiTest#verifiesHashesCreatedByNodeSetup   # a single test
cd frontend && npm test                 # frontend Jest tests (-t "name" for a single test)
cd frontend && npm run build             # production Next build (.next/standalone)
```

## Architecture

**API contract.** In the browser the app talks to the backend only through `frontend/src/lib/api.js`; server rendering reads public GET endpoints through `src/lib/server.js` (`API_INTERNAL_URL`, default `http://127.0.0.1:3001/api`). Every request uses `credentials: "include"` and JSON. Every error response has the shape `{"error": "<message shown to the user>"}`, and the UI displays those messages word for word, so changing one changes what visitors see. JSON field names come from the Java record component names (`Post`, `PortfolioStore.Project`/`Card`/`Category`, `ServiceStore.Service`, `TeamController.PublicMember`, `StudioStore.Comment`/`Inquiry`, …). Localized fields are objects `{en, hy, ru}` (jsonb columns; `I18n.text` validates them, English is the fallback). Public `/api/portfolio/{slug}` and `/api/posts/{slug}` return `{redirect: newSlug}` for renamed slugs. Public pages translate server error messages via `server.<English message>` keys in `frontend/src/i18n/messages.js`, so keep those in sync when changing public error text.

**Request pipeline.** The checks happen in a specific order and are split across two classes:
1. `ApiGuardFilter` runs on every request:
   - It applies the CSRF rule: any method other than GET or HEAD needs an `Origin` header listed in `PUBLIC_ORIGIN`, a comma-separated list. When `PUBLIC_ORIGIN` is empty, it accepts the localhost:3000 and localhost:3001 origins instead.
   - It requires `Content-Type: application/json`, except on logout and comment moderation.
   - It buffers the request body with a size limit: 100 KB normally, 8 MB on `/api/admin/uploads`.
   - It sets `Cache-Control: no-store` and `nosniff` on responses.
2. The interceptor in `WebConfig` requires a signed-in account on `/api/admin/**` and `/api/account/**` and stores a `CurrentUser` request attribute. This check deliberately sits in Spring MVC's path matching rather than the filter, so that encoded-path tricks can't get past it.
3. Controllers check permissions per operation and per record (`CurrentUser.require(...)`, owner-only actions, `PortfolioStore.editorRight` for project editors; credits never grant edit rights), throw `ApiException(status, message)`, and `ApiExceptionHandler` maps every exception to the `{error}` shape. Unknown routes and wrong methods return 404 `"Not found."`.

**Auth.** Accounts are rows in `accounts` (login, Argon2id hash via `Passwords`, role `owner`|`member`, a `permissions` jsonb list, optional link to a `team_members` profile). `Passwords` still verifies the legacy `scrypt$salt:hex` form (N=16384, r=8, p=1, 64-byte key; byte-for-byte Node `scryptSync`, so `setup.mjs` must stay compatible; a test checks a Node-generated hash) and re-hashes on sign-in. `OwnerBootstrap` turns `ADMIN_PASSWORD_HASH` into the `OWNER_LOGIN` owner account once, when no owner exists; `--owner-invite=<login>` prints a single-use link and exits (also the lockout recovery). Invitation/reset links live in `account_tokens` (SHA-256 only, expiring, single use, revocable); accepting one ends all the account's sessions. The session cookie `oooo_session` holds a random token, and `sessions` stores only its SHA-256. Rate limits (`RateLimiter`) live in memory per client IP and per login. The real client IP comes from nginx's `X-Forwarded-For`, which nginx overwrites rather than appends, and Spring reads it via `server.forward-headers-strategy=native`.

**Data.**
- Schema changes go in new Flyway files under `backend/src/main/resources/db/migration/`. Never edit `V1__init.sql` after a deployment.
- A post's `date` field maps to the `publish_date` column, as text that is either `YYYY-MM-DD` or `''`.
- Post IDs are text, because the seed IDs such as `sample-timesplit` aren't UUIDs.
- `V3__seed_portfolio.sql` seeds the portfolio, categories, services and hero with fixed IDs (`on conflict do nothing`); State Mixer is a draft. Project/post slugs are permanent URLs: renames add rows to `slug_redirects`.
- `SeedRunner` imports `SEED_FILE` exactly once, guarded by an `app_meta` row. It defaults to `../frontend/src/data/posts.json` when run locally, and in Compose that file is bind-mounted at `/app/seed/posts.json`. It also accepts a legacy Node `.data/content.json`.
- The frontend also shows `posts.json` as a fallback when the API is unreachable (`src/lib/fallback.js`, on the server and in the browser).

**Uploads.** The backend writes `<uuid>.png|jpg|webp|mp4|webm` files into `UPLOADS_DIR`, detecting the type from the file's magic bytes: base64 JSON images on `/api/admin/uploads` (8 MB body), raw bodies on `/api/admin/uploads/file` (images ≤10 MB, video ≤150 MB; skipped by the filter's body buffering, nginx allows 160m there). The default is `backend/.data/uploads` locally and the `uploads` volume in Compose. It returns the root-relative URL `/uploads/<name>`. In Docker, nginx serves those files from the shared volume. In local dev, `WebConfig` registers a resource handler that serves them instead.

**Frontend routing.** Next.js App Router in `src/app/`, with two root layouts: `(site)/[locale]/` (`en`, `hy`, `ru`; `<html lang>`, `I18nProvider`) and `(admin)/admin/`. Public pages live in `(site)/[locale]/(main)/` (header and footer from `src/components/shell.jsx`; `links/` has neither). Each `page.jsx` is a server component: it loads its API data with `loadPublic`/`loadAll` (`src/lib/server.js`, `cache: "no-store"`, fallback content when the API is down), exports `generateMetadata` (`src/lib/seo.js`: title, description, canonical, hreflang incl. `x-default`, Open Graph, from `PUBLIC_ORIGIN`), turns `{redirect}` into `permanentRedirect` (308) and missing records into `notFound()` (404) or an error (500 when the API is down with no fallback), and renders the client view from `src/views/*.jsx` inside `<PublicData value>`, which `usePublic()` (`src/lib/content.js`) reads before fetching anything, so the HTML is complete without JavaScript. Don't name a folder `src/pages` (Next would treat it as Pages Router routes). Pure i18n helpers are in `src/i18n/core.js` (server-safe); `src/i18n/index.js` is the client context (`useI18n()`: `t`, `tn` for plurals, `loc`/`Text` for localized content). `src/proxy.js` runs before every page: it redirects unprefixed addresses to a locale (mirrors `LocaleController`: cookie `oooo_locale`, then Accept-Language weights, then English; `/games` → `/portfolio`, `/team` → `/about#team`, `/oooogames/` prefix), 301s legacy `/:locale/games/*` and `/:locale/team`, and sets a nonce-based Content-Security-Policy, which is why every route renders per request. Old `#/...` hash routes are mapped client-side by `LegacyHashRedirect`. The admin (`src/admin/`) is still a client-only React Router app, mounted at `/admin/[[...path]]` with `ssr: false`, deliberately left out of the navigation; it reuses `ProjectView` and `ArticleView` for previews. nginx sends `/api`, `/uploads` and `/sitemap.xml` to the backend and everything else to Next. Asset references to `public/` go through `asset()` from `src/data/site.js`. The CSS is layered: `index.css`, `App.css`, `views/pages.css`, `brand.css`, then `redesign.css` last (hero, portfolio, credits, switcher, hy/ru typography). Artwork shows in its original colours; only the brand marks are grayscale.

## Constraints

- No secrets in `NEXT_PUBLIC_*` variables: they're compiled into the bundle. Secrets live only in the git-ignored `infrastructure/.env`, and each app's `.dockerignore` keeps `.env` files out of its image.
- Compose project name `oooogames` fixes the volume names (`oooogames_db-data`, `oooogames_uploads`), so don't rename it.
- `POSTGRES_PASSWORD` only takes effect when the `db-data` volume is first created.
- `COOKIE_SECURE=true`, the Compose default, needs HTTPS for admin sign-in on any host other than localhost.
- Compose is the deployment target: an Oracle Cloud free VM, either ARM or the 1 GB AMD micro. Keep the images multi-arch and the backend's memory low (`BACKEND_MEMORY`, default 512m) and the Next server's too (`FRONTEND_MEMORY`, default 256m).
