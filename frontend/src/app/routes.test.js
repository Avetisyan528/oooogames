/**
 * @jest-environment node
 */
import ProjectRoute, { generateMetadata as projectMetadata } from "./(site)/[locale]/(main)/portfolio/[slug]/page";
import PostRoute from "./(site)/[locale]/(main)/blog/[slug]/page";
import { generateMetadata as portfolioMetadata } from "./(site)/[locale]/(main)/portfolio/page";

// Server rendering: renamed slugs, missing pages and search-engine metadata.

const timesplit = {
  id: "project-timesplit",
  slug: "timesplit",
  title: { en: "TimeSplit", ru: "ТаймСплит" },
  summary: { en: "Bend the rules." },
  coverImage: "/images/timesplit-cover.jpg",
};
const API = {
  "/api/portfolio": { projects: [], categories: [] },
  "/api/portfolio/timesplit": { project: timesplit },
  "/api/portfolio/old-name": { redirect: "timesplit" },
  "/api/posts": { posts: [] },
  "/api/posts/old-post": { redirect: "new-post" },
};
const json = (body, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  global.fetch = jest.fn((url) => {
    const path = new URL(url).pathname;
    return API[path] ? json(API[path]) : json({ error: "Not found." }, 404);
  });
});

/** The navigation Next performs for an error thrown by redirect()/notFound(). */
async function outcome(promise) {
  try {
    await promise;
    return "rendered";
  } catch (error) {
    return error.digest || error.message;
  }
}
const params = (values) => ({ params: Promise.resolve(values) });

test("renamed project and post slugs are permanent redirects to the current address", async () => {
  expect(await outcome(ProjectRoute(params({ locale: "hy", slug: "old-name" })))).toMatch(
    /^NEXT_REDIRECT;replace;\/hy\/portfolio\/timesplit;308;/,
  );
  expect(await outcome(PostRoute(params({ locale: "en", slug: "old-post" })))).toMatch(
    /^NEXT_REDIRECT;replace;\/en\/blog\/new-post;308;/,
  );
});

test("unknown and malformed slugs are 404s, and malformed ones never reach the API", async () => {
  expect(await outcome(ProjectRoute(params({ locale: "en", slug: "nope" })))).toMatch(/404/);
  global.fetch.mockClear();
  expect(await outcome(ProjectRoute(params({ locale: "en", slug: "..%2Fadmin" })))).toMatch(/404/);
  expect(await outcome(ProjectRoute(params({ locale: "fr", slug: "timesplit" })))).toMatch(/404/);
  expect(global.fetch).not.toHaveBeenCalled();
  expect(await outcome(ProjectRoute(params({ locale: "en", slug: "timesplit" })))).toBe("rendered");
});

test("pages carry a localized title, description, canonical address and language alternates", async () => {
  const meta = await projectMetadata(params({ locale: "ru", slug: "timesplit" }));
  expect(meta.title.absolute).toBe("ТаймСплит — ooOo Games");
  expect(meta.description).toBe("Bend the rules.");
  expect(meta.alternates.canonical).toBe("/ru/portfolio/timesplit");
  expect(meta.alternates.languages).toEqual({
    en: "/en/portfolio/timesplit",
    hy: "/hy/portfolio/timesplit",
    ru: "/ru/portfolio/timesplit",
    "x-default": "/portfolio/timesplit",
  });
  expect(meta.openGraph.images).toEqual([{ url: "/images/timesplit-cover.jpg" }]);

  const list = await portfolioMetadata(params({ locale: "hy" }));
  expect(list.title.absolute).toMatch(/ — ooOo Games$/);
  expect(list.alternates.canonical).toBe("/hy/portfolio");

  const missing = await projectMetadata(params({ locale: "en", slug: "nope" }));
  expect(missing.robots).toEqual({ index: false, follow: true });
});

test("when the API is down, bundled projects still render and others are server errors", async () => {
  global.fetch = jest.fn(() => Promise.reject(new TypeError("offline")));
  expect(await outcome(ProjectRoute(params({ locale: "en", slug: "timesplit" })))).toBe("rendered");
  expect(await outcome(ProjectRoute(params({ locale: "en", slug: "nope" })))).toMatch(/unavailable/);
});
