"use client";
import { createContext, createElement, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { fallbackFor } from "./fallback";

/**
 * Public API responses the server already loaded for this page, keyed by API path:
 * {"/portfolio": {data, offline}}. Server pages pass them in through <PublicData>, so the first
 * render (on the server, and again while hydrating) already has the content and makes no request.
 */
const PublicDataContext = createContext({});

/** Provides server-loaded responses; nested providers add to (and override) their parent's. */
export function PublicData({ value, children }) {
  const parent = useContext(PublicDataContext);
  const merged = useMemo(() => ({ ...parent, ...value }), [parent, value]);
  return createElement(PublicDataContext.Provider, { value: merged }, children);
}

const cache = new Map();

/** Forgets loaded responses (tests). */
export const clearContentCache = () => cache.clear();

/**
 * Loads a public API path. Returns {data, error, status, offline}. Server-loaded data is used as is.
 * Otherwise the browser asks the API; network or server failures use the bundled fallback content
 * when there is one, and 404s are reported as status 404.
 */
export function usePublic(path) {
  const seeded = useContext(PublicDataContext)[path];
  const [state, setState] = useState(() =>
    cache.has(path) ? { data: cache.get(path) } : { data: null },
  );
  useEffect(() => {
    if (!path || seeded) return undefined;
    let live = true;
    if (cache.has(path)) setState({ data: cache.get(path) });
    else setState({ data: null });
    api(path)
      .then((data) => {
        cache.set(path, data);
        if (live) setState({ data });
      })
      .catch((error) => {
        if (!live) return;
        if (error.status && error.status < 500) {
          setState({ data: null, error: error.message, status: error.status });
          return;
        }
        // Keep what this visit already loaded; otherwise use the bundled copy.
        const data = cache.get(path) || fallbackFor(path);
        setState(
          data
            ? { data, offline: true }
            : { data: null, error: error.message, status: error.status || 503 },
        );
      });
    return () => {
      live = false;
    };
  }, [path, seeded]);
  if (!path) return { data: null };
  return seeded || state;
}

/** Splits a newline-separated localized list ("highlights", "deliverables") into items. */
export const lines = (text) =>
  (text || "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

export const tagList = (text) =>
  (text || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
