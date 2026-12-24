# SEO plan — oooogames.com

Goal: make ooOo Games show up for searches about the studio, its games and game development in
Armenia, in English, Armenian and Russian.

## How search works, in short

1. **Crawl.** Bots find pages through links and `/sitemap.xml`.
2. **Index.** They download each page and record its title, text, headings, images and links. Pages
   that only show content after JavaScript runs wait in a slower queue (Google), or are read poorly
   or not at all (Bing, Yandex, link-preview bots).
3. **Rank.** Results are ordered by relevance (does the page's title and text match the search),
   authority (links from other trusted sites) and experience (speed, mobile, HTTPS).
4. **Display.** The `<title>` becomes the headline, the meta description the snippet; structured
   data can add a logo, images or a brand panel.

## Where we stand (December 2026)

| Area | State |
| --- | --- |
| HTTPS, HSTS, mobile layout | Done |
| `robots.txt` (blocks `/admin`, `/api/`) | Done |
| `/sitemap.xml` with every public page × 3 languages and `hreflang` alternates | Done (`SitemapController`) |
| Clean, permanent URLs (`/en/portfolio/timesplit`), 301s for renamed slugs and old `/oooogames/` | Done |
| `<html lang>` and page `<title>` per page | Client-side only (`usePageTitle`, `App.js`) |
| Meta description, Open Graph, Twitter card | One generic set for every page (`frontend/public/index.html`) |
| Canonical URL, `hreflang` in the page head | Missing |
| Structured data (JSON-LD) | Missing |
| Server-rendered content | Missing: every URL returns the same HTML with an empty `<div id="root">` |

The biggest technical gap is that the server sends identical HTML for every page. Phase 2 fixes that.

## Phase 1 — Accounts and submission (owner, ~1 hour, do first)

- [ ] **Google Search Console**: add a *Domain* property for `oooogames.com`, verify with a DNS TXT
      record, submit `https://oooogames.com/sitemap.xml`. Use *URL inspection → Request indexing* for
      the home page and each game page.
- [ ] **Bing Webmaster Tools**: import the site from Search Console, submit the sitemap. (Also feeds
      DuckDuckGo, Yahoo, ChatGPT search.)
- [ ] **Yandex Webmaster**: verify (DNS or meta tag), submit the sitemap. Matters for Russian-language
      searches.
- [ ] **Google Business Profile**: create a profile for the studio in Gyumri (category: *Software
      company* / *Video game developer*), link the website, add the logo and photos.
- [ ] Re-check Search Console weekly for the first month: *Pages* (why pages aren't indexed) and
      *Performance* (which searches show us).

## Phase 2 — Per-page HTML for crawlers (code)

Make the server send the right head for each URL, so every page can rank and every shared link gets
its own preview.

**What each public URL should return in `<head>`:**

- `<html lang="hy">` matching the URL's locale.
- `<title>` and `<meta name="description">` in that language:
  - project → project title + short description;
  - blog post → post title + excerpt;
  - service → service name + summary;
  - team member → name + role;
  - static pages → the translated page title + a fixed description.
- `<link rel="canonical" href="https://oooogames.com/<locale>/<path>">`.
- `<link rel="alternate" hreflang="en|hy|ru|x-default">` for the three language versions
  (`x-default` → the English URL or the unprefixed `/`).
- `og:title`, `og:description`, `og:url`, `og:locale`, `og:image` (the project cover / post image,
  falling back to `/og-image.png`), `og:type` (`article` for posts).
- A short `<noscript>` or hidden-until-hydrated block with the page's heading and first paragraph,
  so bots that don't run JavaScript still see real text.
- Unknown or unpublished slugs: return HTTP **404** (today every path returns 200 and the app shows
  "not found"; search engines treat that as a "soft 404").

**Proposed implementation:**

1. Backend: new public `GET /api/page-meta?path=/hy/portfolio/timesplit` returning the head fragment
   built from `PortfolioStore`, `StudioStore`, `ServiceStore`, `TeamStore` and the translated static
   titles. All text HTML-escaped. Reuses the same "published only" rules as the public API and the
   sitemap.
2. nginx: for `^/(en|hy|ru)(/|$)` serve `index.html` with the fragment injected. Options, in order
   of preference:
   - **nginx SSI**: a post-build step in the frontend `Dockerfile` replaces a marker in the built
     `index.html` with `<!--# include virtual="/api/page-meta?path=$uri" -->` (CRA's minifier
     strips normal comments, so the include must be added after `npm run build`); enable `ssi on`
     only for those locations.
   - Or let the backend serve the whole HTML for those routes, reading the built `index.html` and
     replacing a marker.
3. Cache the fragment briefly (e.g. 60 s in nginx `proxy_cache`) so crawler bursts don't hit the DB.
4. Keep the React app as is; `usePageTitle` keeps titles right after client-side navigation. Extend
   it to update the meta description and canonical too, so they stay correct while browsing.
5. Tests: `JourneyTest` checks titles, canonical, hreflang and 404 for drafts; a frontend test for
   the client-side meta updates.

Alternative considered: full prerendering at build time (react-snap and similar). Rejected —
content lives in the database and changes from the admin, so pre-built HTML would go stale.

## Phase 3 — Structured data (code)

JSON-LD `<script type="application/ld+json">` blocks, injected by the same mechanism as Phase 2 (it
must be in the server HTML). The CSP `script-src 'self'` doesn't block JSON-LD, because it is data,
not executed script.

- **Home**: `Organization` — name, logo (`/brand/oooo-eye-512.png`), url, `sameAs` = the footer
  social links (from the admin's social settings), address Gyumri, Armenia. Plus `WebSite`.
- **Project pages**: `VideoGame` — name, description, image, genre, `gamePlatform`, `author` = the
  Organization, store link (Steam / itch) when present, `datePublished`.
- **Blog posts**: `BlogPosting` — headline, image, `datePublished`, `author`, `publisher`.
- **Every inner page**: `BreadcrumbList` (Home › Portfolio › TimeSplit).
- **Team pages**: `Person` with `worksFor`.

Validate with Google's Rich Results Test and the Schema.org validator after deploying.

## Phase 4 — Content (owner + team, ongoing)

Search engines can only rank us for words that appear on our pages.

- [ ] Target phrases (in all three languages): "game studio Armenia", "game development Gyumri",
      "Armenian indie games", "Armenian game developers", each game's name + "game".
- [ ] Make sure the home, about and services pages use these naturally in headings and the first
      paragraph (editable from the admin).
- [ ] Every project page: at least 150–300 words of real description per language, screenshots with
      alt text, platforms, release status, store links.
- [ ] Blog: one post per month, published in en/hy/ru — devlogs, game-jam write-ups, events,
      behind-the-scenes, hiring. Link each post to the related project page.
- [ ] Native-speaker review of the hy and ru texts (machine-like text ranks poorly).
- [ ] Alt text on every image added in the admin.

## Phase 5 — Links from other sites (owner, ongoing — biggest ranking factor)

- [ ] Add `https://oooogames.com` to every profile we control: Steam developer page, itch.io,
      Instagram, Facebook, X, LinkedIn company page, YouTube, TikTok, Discord, GitHub, Global Game
      Jam entries, each team member's LinkedIn/portfolio.
- [ ] Armenian directories and communities: tech/startup listings, Gyumri tech centres, university
      partner pages, local game-dev groups.
- [ ] Press: send a short press kit (logo, screenshots, one-paragraph studio blurb, contact) to
      Armenian tech and gaming media when a game or update ships.
- [ ] Game listings: IndieDB, Game Jolt; jam and festival pages that link back.
- [ ] Track new links in Search Console → *Links*.

## Phase 6 — Speed (code, smaller wins)

- [ ] Run Lighthouse / PageSpeed Insights on home, a project page and a post (mobile).
- [ ] Hero video: poster image, `preload="metadata"`, a compressed mobile rendition (target < 2 MB);
      skip it for `prefers-reduced-motion` / slow connections.
- [ ] Uploaded images: generate resized WebP variants on upload and use `srcset`/`sizes`; set
      `width`/`height` to avoid layout shift. Check `frontend/public/images` (1.8 MB) and
      `frontend/public/brand` (1 MB) for oversized files.
- [ ] Fonts: convert the preloaded `.ttf` files to `woff2` (≈ 50–70 % smaller), keep
      `font-display: swap`.
- [ ] nginx: confirm gzip for JS, CSS, JSON, SVG and `sitemap.xml`; long cache on hashed
      `/static/` assets.

## Measuring

| What | Where | Check |
| --- | --- | --- |
| Indexed pages, errors | Search Console → Pages | Weekly for a month, then monthly |
| Searches, clicks, position | Search Console → Performance | Monthly |
| Bing / Yandex coverage | Their webmaster tools | Monthly |
| Speed (Core Web Vitals) | Search Console → Core Web Vitals, PageSpeed Insights | After each release |
| Backlinks | Search Console → Links | Monthly |

Expect first movement 2–6 weeks after Phases 1–2, and steady growth over months as content and
links accumulate.

## Order of work

1. Phase 1 (owner, now).
2. Phases 2 + 3 together (one change: server-built head + JSON-LD + real 404s).
3. Phase 6 quick wins (fonts, hero video).
4. Phases 4 and 5 continuously.
