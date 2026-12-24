import "server-only";
import { notFound } from "next/navigation";
import { isLocale } from "../i18n/core";

const SLUG = /^[a-z0-9-]{1,120}$/;

/**
 * Reads a public route's params. Unknown languages and malformed slugs are 404s before any API
 * request is built from them, so a slug can never reach another API path ("..", "/", "?").
 */
export async function routeParams(params) {
  const values = await params;
  if (!isLocale(values.locale)) notFound();
  if ("slug" in values && !SLUG.test(values.slug || "")) notFound();
  return values;
}

/** The same check for generateMetadata, which must not throw for a bad slug. */
export async function metadataParams(params) {
  const values = await params;
  const locale = isLocale(values.locale) ? values.locale : "en";
  const slug = "slug" in values && SLUG.test(values.slug || "") ? values.slug : null;
  return { ...values, locale, slug };
}

/** A detail page whose record is missing: 404, or an error page (status 500) when the API is down. */
export function missing(result) {
  if (result.status && result.status < 500) notFound();
  throw new Error(result.error || "The studio server is unavailable.");
}
