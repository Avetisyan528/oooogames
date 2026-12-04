import { FALLBACK, isLocale } from "../i18n";

// Mirrors the backend's LocaleController so client-side navigation and direct visits agree.

export const LOCALE_COOKIE = "oooo_locale";

/** The language a visitor picked manually, if any. */
export function savedLocale() {
  const match = document.cookie.match(/(?:^|;\s*)oooo_locale=([a-z]{2})/);
  return match && isLocale(match[1]) ? match[1] : null;
}

/** Remembers a manual choice for a year; the server reads the same cookie on unprefixed URLs. */
export function saveLocale(locale) {
  if (!isLocale(locale)) return;
  document.cookie =
    `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax` +
    (window.location.protocol === "https:" ? "; Secure" : "");
}

/**
 * Best supported language from the browser's ordered preferences (the order already reflects
 * Accept-Language weights); regional variants count for their language: "ru-UA" → "ru".
 */
export function negotiate(languages = navigator.languages || [navigator.language]) {
  for (const tag of languages || []) {
    const primary = String(tag).toLowerCase().split("-")[0];
    if (isLocale(primary)) return primary;
  }
  return FALLBACK;
}

export const preferredLocale = () => savedLocale() || negotiate();

/**
 * Translates an old URL (hash routes like "#/games/timesplit", or unprefixed paths) into the
 * locale-free path of the new site: "/portfolio/timesplit".
 */
export function legacyPath(path) {
  if (!path) return "/";
  let [pathname, query = ""] = path.split("?");
  if (!pathname.startsWith("/")) pathname = "/" + pathname;
  if (pathname.startsWith("//") || pathname.includes("..")) return "/";
  pathname = pathname.replace(/^\/oooogames(?=\/|$)/, "") || "/";
  if (/^\/games(\/|$)/.test(pathname))
    pathname = pathname.replace(/^\/games/, "/portfolio");
  if (/^\/team\/?$/.test(pathname)) return "/about#team";
  return pathname + (query ? "?" + query : "");
}
