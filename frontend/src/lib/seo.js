import { INTL, LOCALES, translate } from "../i18n/core";
import { safeImage } from "./api";

/**
 * The address visitors use (the first PUBLIC_ORIGIN entry, as in the backend's sitemap), so that
 * canonical links, hreflang alternates and Open Graph images are absolute.
 */
export const SITE_ORIGIN =
  (process.env.PUBLIC_ORIGIN || "").split(",")[0].trim().replace(/\/$/, "") || "https://oooogames.com";

const ogLocale = (locale) => INTL[locale].replace("-", "_");

/**
 * Metadata for a public page. path is the page's address without the language ("/", "/portfolio",
 * "/blog/slug"); title is the page's own title (the site name is appended), or empty on the home
 * page. Each language version names the others (hreflang), and x-default is the unprefixed address,
 * which sends visitors to their own language.
 */
export function pageMetadata(locale, path, { title, description, image, type = "website", noindex = false } = {}) {
  const site = translate(locale, "title.site");
  const fullTitle = title ? `${title} — ${site}` : `${site} — ${translate(locale, "title.home")}`;
  const text = (description || translate(locale, "meta.description")).replace(/\s+/g, " ").trim();
  const summary = text.length > 200 ? text.slice(0, 197).replace(/\s+\S*$/, "") + "…" : text;
  const suffix = path === "/" ? "/" : path;
  const picture = safeImage(image);
  return {
    title: { absolute: fullTitle },
    description: summary,
    alternates: {
      canonical: `/${locale}${suffix}`,
      languages: {
        ...Object.fromEntries(LOCALES.map((l) => [l, `/${l}${suffix}`])),
        "x-default": suffix,
      },
    },
    openGraph: {
      type,
      siteName: site,
      title: fullTitle,
      description: summary,
      url: `/${locale}${suffix}`,
      locale: ogLocale(locale),
      alternateLocale: LOCALES.filter((l) => l !== locale).map(ogLocale),
      images: picture
        ? [{ url: picture }]
        : [{ url: "/og-image.png", width: 1200, height: 630, alt: "The ooOo Games eye logo" }],
    },
    twitter: { card: "summary_large_image" },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Metadata for a missing page: its own title, and kept out of search results. */
export function notFoundMetadata(locale) {
  return {
    title: { absolute: `${translate(locale, "title.notFound")} — ${translate(locale, "title.site")}` },
    robots: { index: false, follow: true },
  };
}
