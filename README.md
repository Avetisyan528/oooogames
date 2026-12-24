# ooOo Games website

The ooOo Games studio site: a public site in English, Armenian and Russian (portfolio, services, about and team, blog, contact) and a studio admin where each team member signs in with their own account. Next.js 16 (server-rendered pages, Tailwind, shadcn/ui) + Spring Boot 4 (Java 25) + PostgreSQL 18, deployed with Docker Compose.

## Project layout

| Folder | What it contains |
|---|---|
| `frontend/` | Next.js app and its `Dockerfile` (standalone Node server). Routes in `src/app/`, page views in `src/views/`, admin in `src/admin/`, UI text in `src/i18n/messages.js` |
| `backend/` | Spring Boot API, Flyway migrations in `src/main/resources/db/migration/`, its `Dockerfile` |
| `infrastructure/` | Docker Compose stack, nginx site config, `.env` (secrets, git-ignored), setup script |

## Addresses

| URL | What |
|---|---|
| `/en/`, `/hy/`, `/ru/` | Home: hero → featured work (`#work`) → services → studio and team → latest stories → contact |
| `/{lang}/portfolio`, `/{lang}/portfolio/<slug>` | Portfolio (`?category=<slug>` filter) and project pages |
| `/{lang}/services`, `/{lang}/services/<slug>` | Services; “request” buttons open `/{lang}/contact?service=…&project=…&media=…` |
| `/{lang}/about` (`#team`), `/{lang}/team/<slug>` | About us with the team section; member profiles with their credited work |
| `/{lang}/blog`, `/{lang}/blog/<slug>` | Stories |
| `/{lang}/contact`, `/{lang}/privacy`, `/{lang}/terms` | Contact form, legal placeholders |
| `/admin` | Studio admin (not linked from the public navigation) |

**Language choice.** A URL with a language always wins. A URL without one (`/`, `/portfolio/timesplit`) is redirected by the Next server (`frontend/src/proxy.js`, same rules as the backend's `/api/locale-redirect`) to: the language the visitor picked in the switcher before (cookie `oooo_locale`), else the best `Accept-Language` match by weight (regional variants count, e.g. `ru-UA` → `ru`), else English. The switcher keeps the visitor on the same page.

**Old links keep working.** `/oooogames/...` → 301 to the same path at the root. Old hash routes (`/oooogames/#/games/timesplit`, `#/team`, `#/blog/<slug>`) are mapped by the app after the redirect; `/games/<slug>` → `/{lang}/portfolio/<slug>` and `/team` → `/{lang}/about#team`. Renamed project or post slugs redirect to the current address (`slug_redirects`).

## Run with Docker Compose

Requires Docker and Node.js 22.9+ (only for the setup script).

```sh
node infrastructure/scripts/setup.mjs   # creates infrastructure/.env (POSTGRES_PASSWORD, and a first admin password, see below)
cd infrastructure
docker compose up -d --build            # http://localhost:8080/  — admin at http://localhost:8080/admin
```

## Develop locally

Requires Node.js 22.9+, Java 25 and Maven.

```sh
cd infrastructure && docker compose -f compose.yaml -f compose.dev.yaml up -d db   # PostgreSQL on 127.0.0.1:5432
cd backend && mvn spring-boot:run                                                  # API on :3001, reads ../infrastructure/.env
cd frontend && npm install && npm run dev                                          # http://localhost:3000/ (rewrites /api and /uploads to :3001)
```

## Accounts and the first administrator

Accounts live in the database; passwords are stored as Argon2id hashes. There are no default passwords and no shared credential. Roles: the **main administrator** (owner) manages team profiles, accounts, permissions and the homepage hero; **members** get per-operation permissions (create/edit/publish projects, write/edit/publish stories, manage categories, services, inquiries, comments) and per-project editor rights. Being credited on a project does not grant edit rights.

**Fresh installation** — create the main administrator with a single-use link (valid 7 days, only its SHA-256 is stored):

```sh
cd infrastructure && docker compose run --rm backend --owner-invite=you@example.com
# local: cd backend && mvn spring-boot:run -Dspring-boot.run.arguments=--owner-invite=you@example.com
```

Open the printed link and choose a password (at least 12 characters). Running the command again for an existing login issues a new link (and reactivates the account as main administrator): this is also the recovery path if the owner is locked out. Set `PUBLIC_ORIGIN` so the printed link uses the real address.

**Upgrading the current site** (it uses the shared `ADMIN_PASSWORD_HASH`): on first start of the new backend, when no main administrator exists, that hash becomes the password of a main administrator account named `OWNER_LOGIN` (default `admin`). Sign in at `/admin` with `admin` and the old password, change it under *Account* (it is re-hashed with Argon2id on first sign-in), then invite the team. After that `ADMIN_PASSWORD_HASH` is ignored and can be removed from `.env`.

**Team members** — under *Team* create the profile, under *Accounts* create the login, link it to the profile, set permissions and send the invitation link (or a password-reset link later). Links are single-use, expire (invites 7 days, resets 24 hours) and can be revoked; using a reset link signs the account out everywhere. Deactivating an account ends its sessions but keeps the member's credits, bylines and profile (“former team member”). The last active main administrator cannot be deactivated or demoted.

## Content and data migration

Flyway applies these automatically on backend start; every statement is idempotent (`if not exists`, `on conflict do nothing`), and the seed uses fixed IDs, so a rerun never duplicates content:

- `V2__studio_platform.sql` — accounts, sessions, invitation/reset tokens, team members, categories, projects (+ media, credits, editors), services, slug redirects, site settings. Converts existing post titles, excerpts and bodies to `{"en": …}` without losing text, keeps post IDs, slugs and dates, and extends inquiries (status, assignee, service/project/media reference, language). Existing inquiries, comments and uploads are untouched.
- `V3__seed_portfolio.sql` — moves the portfolio into the database: categories (Games, Interactive experiences, VR, 3D art, Education, Game jams, with hy/ru names), TimeSplit (featured, with its gallery), Truth Dealer, GTC Sandbox VR and Puff’s Adventure (published at their old slugs so shared links survive; the last three are flagged “temporary artwork”), **State Mixer as a draft** (not public), the services (3D character modeling is inactive until its responsible artist and work are set up), and the homepage hero (poster: a TimeSplit screenshot until the reel exists).

Before upgrading production, back up the database and uploads (below). `V1__init.sql` is never edited.

## Editing content

- **Portfolio** — *Projects*: localized text tabs (missing translations are marked; visitors see English with a matching `lang` attribute), slug, cover, ordered gallery (images/video), development status, categories, authors and co-authors (ordered, from team profiles; a person can’t be in both), links, featured flag. Save, *Preview* in any language, then publish / unpublish / archive. *Categories*: create, translate, rename, reorder, archive; the public filter only lists categories with published work.
- **Services** — responsible members (inquiries for the service go to the first one with an active account), related projects, request button text.
- **Inquiries** — *My requests* shows what is assigned to you; the main administrator (or anyone with inquiry management) sees all, reassigns, and receives everything unassigned. Each request keeps the service, project and gallery item it came from.
- **Homepage hero** — video (MP4/WebM upload ≤150 MB or HTTPS URL), poster, localized headline, text and buttons. Visitors with reduced motion, or when the video is missing or fails, see the poster; the video plays muted and inline with a pause button.
- **Fonts** — the bundled Chakra Petch and Space Grotesk only cover Latin; Armenian and Cyrillic currently use system fonts (`src/redesign.css`). Add multi-script webfonts (e.g. Noto Sans Armenian) to `public/fonts/` for a consistent look.

## Review before deploying

1. Backend and frontend checks (below) pass.
2. Restore a copy of the production database locally (`pg_dump` below → `psql` into the dev database), start the backend, and confirm the migration log reaches v3; check that existing posts, comments and inquiries appear in `/admin`, and that you can sign in as `admin` with the current password.
3. Walk the journeys: create a category and a featured project with an author and a co-author → it is on Home, in the filter, on its page and on both profiles; open an Armenian project URL, refresh, switch to Русский; invite a member, accept, change the password, confirm they can’t edit others’ projects; from a project in the 3D service, “Request similar” → it lands in the assigned artist’s *My requests* with the image attached; a draft story is hidden publicly but visible in preview; with “reduce motion” enabled the hero shows the poster; `/oooogames/#/games/timesplit` opens the project.
4. Have native speakers review `src/i18n/messages.js` (hy, ru) and the seeded hy/ru texts in `V3__seed_portfolio.sql`.
5. Replace the privacy/terms placeholders, and supply real artwork for the temporary-art projects.

## Storage and deployment

Posts, projects, accounts and inquiries live in PostgreSQL (`db-data` volume); uploads in the `uploads` volume. Back up both (from `infrastructure/`):

```sh
docker compose exec db pg_dump -U oooo oooo > backup.sql
docker run --rm -v oooogames_uploads:/u -v "$PWD":/b alpine tar czf /b/uploads.tgz -C /u .
```

Migrating from the old Node store: on first start against an empty database, mount a copy of `.data/content.json` at `/app/seed/posts.json` in the backend service instead of `posts.json` and copy `.data/uploads/*` into the `uploads` volume.

The site is now served from the domain root; nginx redirects the former `/oooogames/` address. The GitHub Pages deploy scripts were removed: the site needs the backend (language redirects, content).

### Oracle Cloud free VM

All images are multi-arch (Ampere A1 or the 1 GB AMD micro shape); the backend is capped by `BACKEND_MEMORY` (default 512m).

1. Install Docker Engine and the Compose plugin, clone the repo, and run `node infrastructure/scripts/setup.mjs` (or create `infrastructure/.env` from `.env.example`).
2. In `infrastructure/.env` set `HTTP_PORT=80` and `PUBLIC_ORIGIN=https://your-domain` (the exact URL visitors use).
3. Open port 80/443 in both the VCN security list and the VM firewall.
4. `cd infrastructure && docker compose up -d --build`.
5. Terminate HTTPS in front of nginx, keeping the `Origin` and `Accept-Language` headers intact. `COOKIE_SECURE=true` requires HTTPS for admin sign-in on anything other than localhost.

## Checks

```sh
cd frontend && npm run build && npm test
cd backend && mvn test        # needs Docker: PostgreSQL via Testcontainers
```

Backend tests run against real PostgreSQL: the migrated portfolio (State Mixer private), owner migration and Argon2id upgrade, invitations and resets (single use, expiry, session invalidation), per-record permissions, credits and profiles, category filters, service routing of inquiries (with the gallery item), reassignment, deactivation keeping credits, the last-owner guard, drafts and scheduled posts, slug redirects, comments, uploads, body limits and locale negotiation. Frontend tests cover locale redirects, old links, the language switch on a project page, credits, the filter, the hero poster under reduced motion, the offline fallback and localized contact validation.

## SEO

The search plan (what's done, what's next, and who does each step) is in [`docs/SEO-PLAN.md`](docs/SEO-PLAN.md).

## Sources and assets

Content and structure:

- https://docs.google.com/document/d/1TbMjrrJjPY0LnA24H7_znvu7jQcwR7kVGGqgd0f15Jo/
- https://docs.google.com/document/d/16SfImJm8JuioJRdstvMrA3PMsQFREW3fwio_hSDtZ5Y/
- https://docs.google.com/document/d/1pNULDAeuS2UdCPPpANs2TR9FYRcr-Q9rF-q9xmsMhQY/

Initial layout reference: https://mindlabz.studio/

Current branding references: the four Google Drive business cards and the supplied ooOo_Logo_2.0.png.

- https://drive.google.com/file/d/1ixx2RbMsIjmUcBuv4ztpZu_hPDQQFdeG/view
- https://drive.google.com/file/d/1xb-gLhKIqZmko5DI2bDkKWzUl0Gtci37/view
- https://drive.google.com/file/d/17_XWOoZuq9mX1iMLrQtXKZcqXvXjmVHp/view
- https://drive.google.com/file/d/1KMIbdbpTGhEHORvt2Lfkh0vGq9H2Hlmw/view

TimeSplit key art and screenshots: the studio’s official Steam listing at https://store.steampowered.com/app/3781610/TimeSplit/. TimeSplit’s current listing supplies the gameplay description and coming-soon status.

Temporary stock imagery (Unsplash license):

- Workspace: Kevin Canlas, https://unsplash.com/photos/ia7-T2bjDb4
- Coral reef: NEOM, https://unsplash.com/photos/HYHYGLs-Rp8
- VR: https://unsplash.com/s/photos/oculus — source image photo-1588590560438-5e27fe3f6b71

UI primitives follow the shadcn/ui composition patterns (MIT) using Radix, class-variance-authority, and Tailwind. Theme and page layouts are custom.
