import { games, services as localServices } from "../data/site";
import localPosts from "../data/posts.json";

/**
 * Offline fallback: when the API can't be reached the public pages show the content that ships
 * with the app (the original portfolio, services and sample posts), in English.
 */
const fallbackCards = games.map((g, i) => ({
  id: "local-" + g.slug,
  slug: g.slug,
  title: { en: g.title },
  summary: { en: g.description },
  coverImage: g.image,
  temporaryArtwork: !!g.temporary,
  platforms: g.platform,
  devStatus: g.slug === "timesplit" ? "in_development" : "completed",
  featured: g.slug === "timesplit",
  sortOrder: i,
  categories: [],
}));

const fallbackProject = (slug) => {
  const g = games.find((x) => x.slug === slug);
  if (!g) return null;
  return {
    ...fallbackCards.find((c) => c.slug === slug),
    description: { en: g.body },
    highlights: { en: (g.features || []).join("\n") },
    origin: g.origin ? { en: g.origin } : {},
    originUrl: g.originLink || "",
    storeUrl: g.link || "",
    demoUrl: "",
    trailerUrl: g.trailer || "",
    categories: [],
    media: (g.screenshots || []).map((url, i) => ({ id: `local-${i}`, kind: "image", url, caption: {} })),
    authors: [],
    coauthors: [],
    services: [],
  };
};

const fallbackServices = localServices.map((s, i) => ({
  id: "local-" + s.slug,
  slug: s.slug,
  title: { en: s.title },
  summary: { en: s.short },
  description: { en: s.description },
  deliverables: { en: s.deliverables.join("\n") },
  requestLabel: {},
  tags: s.tags.join(", "),
  sortOrder: i,
  members: [],
  projects: [],
}));

const fallbackPosts = localPosts
  .filter((p) => p.published)
  .map((p) => ({ ...p, title: { en: p.title }, excerpt: { en: p.excerpt }, body: { en: p.body }, authors: [] }));

const FALLBACKS = {
  "/site": () => ({ hero: null, socials: [] }),
  "/links": () => ({ links: { title: {}, bio: {}, showSocials: true, items: [] }, socials: [] }),
  "/legal/privacy": () => ({ document: {} }),
  "/legal/terms": () => ({ document: {} }),
  "/portfolio": () => ({ projects: fallbackCards, categories: [] }),
  "/services": () => ({ services: fallbackServices }),
  "/team": () => ({ members: [] }),
  "/posts": () => ({ posts: fallbackPosts }),
};

export function fallbackFor(path) {
  if (FALLBACKS[path]) return FALLBACKS[path]();
  let m = path.match(/^\/portfolio\/([a-z0-9-]+)$/);
  if (m) {
    const project = fallbackProject(m[1]);
    return project && { project };
  }
  m = path.match(/^\/services\/([a-z0-9-]+)$/);
  if (m) {
    const service = fallbackServices.find((s) => s.slug === m[1]);
    return service && { service };
  }
  m = path.match(/^\/posts\/([a-z0-9-]+)$/);
  if (m) {
    const post = fallbackPosts.find((p) => p.slug === m[1]);
    return post && { post };
  }
  return null;
}
