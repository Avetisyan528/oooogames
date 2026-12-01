# ooOo Games website

A responsive React website using shadcn/ui components based on Radix, Tailwind CSS, and Lucide icons. Built in the existing Create React App project, with the structure from the three supplied documents. The current visual identity follows the supplied black-and-white ooOo business cards: geometric uppercase type, outlined dot grids, diagonal stripes, angular borders, and an inverted white studio section.

## Project layout

| Folder | What it contains |
|---|---|
| `frontend/` | React app (Create React App, Tailwind, shadcn/ui) and its `Dockerfile` (build + nginx image) |
| `backend/` | Spring Boot 4 API (Java 25, Maven), Flyway migrations in `src/main/resources/db/migration/`, its `Dockerfile` |
| `infrastructure/` | Docker Compose stack, nginx site config, `.env` (secrets, git-ignored), setup script |

The Compose stack runs three services: `web` (nginx serving the React build at `/oooogames/`, proxying `/api/` to the backend, serving `/uploads/` from a shared volume), `backend` (Spring) and `db` (PostgreSQL 18).

## Run with Docker Compose

Requires Docker and Node.js 22.9+ (only for the setup script).

```sh
node infrastructure/scripts/setup.mjs   # creates infrastructure/.env with ADMIN_PASSWORD_HASH and POSTGRES_PASSWORD
cd infrastructure
docker compose up -d --build
```

Open http://localhost:8080/oooogames/ (admin: http://localhost:8080/oooogames/#/admin). Navigation uses hash routes, which also keeps the frontend compatible with GitHub Pages.

## Develop locally

Requires Node.js 22.9+, Java 25 and Maven.

```sh
cd infrastructure && docker compose -f compose.yaml -f compose.dev.yaml up -d db   # PostgreSQL on 127.0.0.1:5432
cd backend && mvn spring-boot:run                                                  # API on :3001, reads ../infrastructure/.env
cd frontend && npm install && npm start                                            # http://127.0.0.1:3000/oooogames
```

The development server proxies /api and /uploads to the backend on port 3001.

## Administrator setup

`node infrastructure/scripts/setup.mjs` generates a strong random administrator password, displays it once, and writes only its scrypt hash to the ignored `infrastructure/.env`, along with a random POSTGRES_PASSWORD. Values already present are never changed. To rotate the admin password, delete the ADMIN_PASSWORD_HASH line, run setup again, and restart the backend. Never put credentials in REACT_APP_ variables.

Administration has no default password and is not linked in public navigation. Authorization is enforced on the server. Sessions are stored (hashed) in PostgreSQL, last 8 hours, and use HttpOnly, SameSite=Strict cookies, plus Secure when COOKIE_SECURE=true. Mutating requests require an Origin matching PUBLIC_ORIGIN, and login/contact/comment routes have basic IP rate limits.

The editor supports draft/published posts, Blog/News/Events categories, image uploads, YouTube/Vimeo videos, comment moderation, and contact inquiries. Unapproved comments and draft posts are never returned by public APIs. A contact success means the inquiry was saved in the admin inbox; there is no email-delivery service configured.

## Replace placeholder content

- `frontend/src/data/site.js`: studio text, contact details, social links, team profiles, game descriptions, store links, screenshots, and service descriptions.
- Set `site.promoVideo` to the final MP4/WebM URL to replace the home slideshow with a muted looping video.
- Each game’s `trailer` accepts a YouTube or Vimeo link.
- `frontend/public/images/`: replace the three temporary stock images and add team photos.
- `frontend/src/data/posts.json`: seed posts for a fresh content store and fallback preview. All supplied posts are explicitly labeled samples.
- The backend imports the seed once, into an empty database. After that, edit posts through the admin panel; changing the seed does not overwrite saved content.
- Privacy and terms pages are labeled draft placeholders for the studio’s final text.
- The supplied eye logo is stored unchanged at `frontend/public/brand/oooo-eye.png` and used in the header, hero, footer, and favicon.
- `frontend/src/brand.css` contains the business-card-inspired monochrome design. Game images use a reversible CSS grayscale filter; original assets retain their colors.
- The local Chakra Petch and Space Grotesk fonts and their OFL licenses live in `frontend/public/fonts/`.

## Storage and deployment

Posts, comments, inquiries and sessions live in PostgreSQL (`db-data` volume); uploaded images live in the `uploads` volume. Back up both (from `infrastructure/`):

```sh
docker compose exec db pg_dump -U oooo oooo > backup.sql
docker run --rm -v oooogames_uploads:/u -v "$PWD":/b alpine tar czf /b/uploads.tgz -C /u .
```

Migrating from the old Node store: on first start against an empty database, mount a copy of `.data/content.json` at `/app/seed/posts.json` in the backend service instead of `posts.json` (posts, comments and inquiries are imported) and copy `.data/uploads/*` into the `uploads` volume.

### Oracle Cloud free VM

All images are multi-arch, so this works on both the Ampere A1 (ARM) and the 1 GB AMD micro shape; the backend idles around 180 MB.

1. Install Docker Engine and the Compose plugin, clone the repo, and run `node infrastructure/scripts/setup.mjs` (or create `infrastructure/.env` from `.env.example`).
2. In `infrastructure/.env` set `HTTP_PORT=80` and `PUBLIC_ORIGIN=https://your-domain` (the exact URL visitors use).
3. Open port 80/443 in both the VCN security list and the VM firewall (`iptables`/`firewalld` on Oracle images).
4. `cd infrastructure && docker compose up -d --build`.
5. Terminate HTTPS in front of nginx (for example a host-level Caddy or certbot + nginx proxying to the `HTTP_PORT`), keeping the `Origin` header intact. `COOKIE_SECURE=true` requires HTTPS for admin sign-in on anything other than localhost.

`npm run deploy` (in `frontend/`) still deploys the static frontend alone to GitHub Pages. Without a backend, the frontend shows sample posts and contact/admin actions report that the server is unavailable rather than claiming success.

## Checks

```sh
cd frontend && npm run build && npm test -- --watchAll=false
cd backend && mvn test        # needs Docker: starts PostgreSQL via Testcontainers
```

Backend tests run against a real PostgreSQL container and cover authorization, CSRF origin checks, draft visibility, publishing, duplicate slugs, comment moderation, contact validation, upload validation, body limits, and compatibility with hashes from the setup script.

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
