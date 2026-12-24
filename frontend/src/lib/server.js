import "server-only";
import { cache } from "react";
import { fallbackFor } from "./fallback";

/**
 * Where the Next server reaches the studio API: the backend container in Compose, the local
 * Spring Boot app in development. Server-only, so it is never compiled into the browser bundle.
 */
const API = (process.env.API_INTERNAL_URL || "http://127.0.0.1:3001/api").replace(/\/$/, "");

/**
 * Loads a public API path for server rendering, with the same results as the browser's usePublic:
 * {data} on success, {data: null, status, error} for 4xx answers, and on network or server failure
 * the bundled fallback content as {data, offline: true} (or status 503 when there is none).
 * Content is read fresh on every request so admin edits show at once; React's cache() shares one
 * response between generateMetadata, the layout and the page of a single request.
 */
export const loadPublic = cache(async (path) => {
  try {
    const response = await fetch(API + path, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    const type = response.headers.get("content-type") || "";
    if (!type.includes("application/json")) throw new Error("not json");
    const body = await response.json();
    if (response.ok) return { data: body };
    if (response.status < 500) return { data: null, status: response.status, error: body.error || "" };
    throw new Error("server error " + response.status);
  } catch {
    const data = fallbackFor(path);
    return data
      ? { data, offline: true }
      : { data: null, status: 503, error: "The studio server is unavailable. Please try again later." };
  }
});

/** Loads several paths at once and returns them keyed by path, ready for <PublicData value>. */
export async function loadAll(paths) {
  const results = await Promise.all(paths.map((p) => loadPublic(p)));
  return Object.fromEntries(paths.map((p, i) => [p, results[i]]));
}
