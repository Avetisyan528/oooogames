import { NextResponse } from "next/server";

/*
 * Runs before every page request (not /api, /uploads, /_next or the files in public/):
 *
 * 1. Unprefixed addresses ("/", "/portfolio/x", legacy "/games/x", "/team", "/oooogames/...") are
 *    sent to the same page in the visitor's language: their saved choice (cookie oooo_locale), then
 *    the highest-weighted Accept-Language match ignoring regions (ru-UA → ru), then English. This
 *    mirrors the backend's LocaleController, which nginx used for the same redirect before.
 * 2. Legacy addresses inside a language (/hy/games/x, /hy/team) are permanently moved.
 * 3. Every page gets a Content-Security-Policy with a fresh nonce. Next adds the nonce to its own
 *    scripts, so scripts stay limited to this site without allowing inline code.
 */

const LOCALES = ["en", "hy", "ru"];
const FALLBACK = "en";
const COOKIE = "oooo_locale";

/** The highest-weighted supported language in an Accept-Language header, or English. */
export function negotiate(header) {
  if (!header || !header.trim()) return FALLBACK;
  const ranges = [];
  for (const part of header.split(",")) {
    const [tag, ...params] = part.trim().split(";");
    if (!tag) continue;
    if (!/^(\*|[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*)$/.test(tag.trim())) return FALLBACK;
    let weight = 1;
    for (const p of params) {
      const m = p.trim().match(/^q=([0-9.]+)$/i);
      if (m) weight = Number(m[1]);
    }
    if (!(weight >= 0 && weight <= 1)) return FALLBACK;
    ranges.push({ primary: tag.trim().split("-")[0].toLowerCase(), weight });
  }
  // Array.prototype.sort is stable: equal weights keep the header's order.
  const best = ranges
    .filter((r) => r.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .find((r) => LOCALES.includes(r.primary));
  return best ? best.primary : FALLBACK;
}

/** Maps a request path and query to its path under a locale; unsafe input collapses to "/". */
export function publicPath(path, query) {
  if (!path.startsWith("/") || path.startsWith("//") || !/^[A-Za-z0-9/._~-]*$/.test(path) || path.includes(".."))
    return "/";
  if (path === "/oooogames" || path.startsWith("/oooogames/")) path = path.slice("/oooogames".length);
  if (!path) path = "/";
  if (path === "/games" || path.startsWith("/games/")) path = "/portfolio" + path.slice("/games".length);
  if (path === "/team" || path === "/team/") return "/about#team";
  if (query && /^[A-Za-z0-9=&._~%+-]{1,500}$/.test(query)) path += "?" + query;
  return path;
}

/** The origins visitors use (PUBLIC_ORIGIN, comma-separated, as for the backend). */
const PUBLIC_ORIGINS = (process.env.PUBLIC_ORIGIN || "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

/**
 * The scheme, host and port the visitor used. Redirects must be absolute here, and behind the
 * HTTPS proxy this server itself only sees http: the configured PUBLIC_ORIGIN for this host wins,
 * then what nginx forwards (X-Forwarded-Proto / X-Forwarded-Host), then the request itself.
 */
function visitorOrigin(request) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || request.nextUrl.host;
  for (const origin of PUBLIC_ORIGINS) {
    try {
      if (new URL(origin).host === host) return origin;
    } catch {}
  }
  const proto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  const scheme = proto === "https" || proto === "http" ? proto : request.nextUrl.protocol.replace(":", "");
  return `${scheme}://${host}`;
}

function redirect(request, location, status) {
  let target;
  try {
    target = new URL(location, visitorOrigin(request));
  } catch {
    target = new URL(location, request.nextUrl.origin);
  }
  const response = NextResponse.redirect(target, status);
  response.headers.set("Vary", "Accept-Language, Cookie");
  response.headers.set("Cache-Control", status === 301 ? "public, max-age=3600" : "no-store");
  return response;
}

function contentSecurityPolicy(nonce) {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${dev ? " ws: wss:" : ""}`,
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "manifest-src 'self'",
  ].join("; ");
}

export function proxy(request) {
  const { pathname } = request.nextUrl;
  const query = request.nextUrl.search.replace(/^\?/, "");
  const first = pathname.split("/")[1];

  if (first !== "admin" && !LOCALES.includes(first)) {
    const saved = request.cookies.get(COOKIE)?.value;
    const locale = LOCALES.includes(saved) ? saved : negotiate(request.headers.get("accept-language"));
    return redirect(request, `/${locale}${publicPath(pathname, query)}`, 302);
  }

  if (first !== "admin") {
    const rest = pathname.slice(first.length + 1);
    if (rest === "/team" || rest === "/team/") return redirect(request, `/${first}/about#team`, 301);
    if (rest === "/games" || rest.startsWith("/games/")) {
      const moved = "/portfolio" + rest.slice("/games".length);
      return redirect(request, `/${first}${moved}${request.nextUrl.search}`, 301);
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy(nonce);
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    "/((?!api/|uploads/|_next/|images/|brand/|fonts/|favicon\\.ico|manifest\\.json|robots\\.txt|og-image\\.png|sitemap\\.xml).*)",
  ],
};
