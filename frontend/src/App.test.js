import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AppRoutes } from "./App";
import { clearContentCache } from "./lib/content";

// Public-site journeys against a mocked API: locale routing, legacy links, portfolio filter and
// credits, language switching on a project page, offline fallback, localized validation, and the
// hero's poster for reduced motion or a missing video.

const timesplit = {
  id: "project-timesplit",
  slug: "timesplit",
  title: { en: "TimeSplit", hy: "ԹայմՍփլիթ", ru: "ТаймСплит" },
  summary: { en: "Bend the rules.", hy: "Խախտիր կանոնները։" },
  description: { en: "A fast-paced cartoon FPS." },
  highlights: { en: "Rewind time\nFast combat" },
  origin: {},
  coverImage: "/images/timesplit-cover.jpg",
  temporaryArtwork: false,
  platforms: "PC",
  devStatus: "in_development",
  featured: true,
  categories: [{ id: "cat-games", slug: "games", name: { en: "Games", hy: "Խաղեր", ru: "Игры" } }],
  media: [{ id: "media-1", kind: "image", url: "/images/timesplit-1.jpg", caption: {} }],
  authors: [{ id: "m-ana", slug: "ana", displayName: "Ana", role: { en: "Lead developer" }, profile: true }],
  coauthors: [{ id: "m-tonx", slug: "tonx", displayName: "TonX", role: { en: "3D artist" }, profile: true }],
  services: [{ id: "svc-3d", slug: "3d-character-modeling", title: { en: "3D" }, requestLabel: {} }],
};
const card = (slug, title, categories, featured = false) => ({
  id: "project-" + slug,
  slug,
  title: { en: title },
  summary: { en: title + " summary" },
  coverImage: "",
  devStatus: "completed",
  featured,
  categories,
});
const API = {
  "/api/site": {
    hero: {
      videoUrl: "/uploads/reel.mp4",
      posterUrl: "/images/timesplit-3.jpg",
      headline: { en: "Worlds worth playing.", hy: "Խաղալու արժանի աշխարհներ։" },
    },
    socials: [
      { network: "instagram", url: "https://instagram.com/oooogames" },
      { network: "x", url: "https://x.com/oooogames" },
    ],
  },
  "/api/legal/privacy": {
    document: {
      en: {
        updatedAt: "2026-12-01T10:00:00Z",
        blocks: [
          { type: "h2", spans: [{ text: "What we collect" }] },
          { type: "p", spans: [{ text: "Only what you " }, { text: "send us", b: true, u: true }, { text: "." }] },
          { type: "p", spans: [{ text: "<img src=x onerror=alert(1)>" }] },
        ],
      },
    },
  },
  "/api/legal/terms": { document: {} },
  "/api/links": {
    links: {
      title: { en: "ooOo Games", ru: "ooOo Games" },
      bio: { en: "Games 4 all." },
      showSocials: true,
      items: [
        { id: "l1", label: { en: "Our portfolio", ru: "Наше портфолио" }, url: "/ru/portfolio", visible: true },
        { id: "l2", label: { en: "Steam page" }, url: "https://store.steampowered.com/app/1", visible: true },
      ],
    },
    socials: [{ network: "youtube", url: "https://youtube.com/@oooogames" }],
  },
  "/api/portfolio": {
    projects: [card("timesplit", "TimeSplit", ["games"], true), card("gtc-sandbox-vr", "GTC Sandbox VR", ["vr"])],
    categories: [
      { id: "cat-games", slug: "games", name: { en: "Games", hy: "Խաղեր" }, publishedCount: 1 },
      { id: "cat-vr", slug: "vr", name: { en: "Virtual reality" }, publishedCount: 1 },
    ],
  },
  "/api/portfolio/timesplit": { project: timesplit },
  "/api/portfolio/old-name": { redirect: "timesplit" },
  "/api/services": {
    services: [
      { id: "svc-3d", slug: "3d-character-modeling", title: { en: "3D character modeling", ru: "3D-моделирование персонажей" }, summary: {}, tags: "" },
    ],
  },
  "/api/team": { members: [] },
  "/api/posts": { posts: [] },
};

function respond(body, status = 200) {
  return Promise.resolve({
    ok: status < 400,
    status,
    headers: { get: () => "application/json" },
    json: async () => body,
  });
}

let reducedMotion = true;
let location;
function Probe() {
  location = useLocation();
  return null;
}
function renderAt(url) {
  return render(
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppRoutes />
      <Probe />
    </MemoryRouter>,
  );
}
const currentUrl = () => location.pathname + location.search + location.hash;

beforeEach(() => {
  reducedMotion = true;
  clearContentCache();
  document.cookie = "oooo_locale=; Max-Age=0; Path=/";
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: query.includes("reduce") ? reducedMotion : false,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
  window.scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  HTMLMediaElement.prototype.play = jest.fn(() => Promise.resolve());
  HTMLMediaElement.prototype.pause = jest.fn();
  global.fetch = jest.fn((url) => (API[url] ? respond(API[url]) : respond({ error: "Not found." }, 404)));
});
afterEach(cleanup);

test("unprefixed URLs go to the saved language, keeping the page", async () => {
  document.cookie = "oooo_locale=ru; Path=/";
  renderAt("/portfolio/timesplit");
  expect(await screen.findByRole("heading", { level: 1, name: "ТаймСплит" })).toBeInTheDocument();
  expect(currentUrl()).toBe("/ru/portfolio/timesplit");
});

test("old hash links and /games URLs land on the new pages", async () => {
  document.cookie = "oooo_locale=hy; Path=/";
  renderAt("/#/games/timesplit");
  expect(await screen.findByRole("heading", { level: 1, name: "ԹայմՍփլիթ" })).toBeInTheDocument();
  expect(currentUrl()).toBe("/hy/portfolio/timesplit");
  cleanup();
  renderAt("/en/games/timesplit");
  expect(await screen.findByRole("heading", { level: 1, name: "TimeSplit" })).toBeInTheDocument();
  expect(currentUrl()).toBe("/en/portfolio/timesplit");
  cleanup();
  renderAt("/oooogames/team");
  expect(currentUrl()).toBe("/hy/about#team");
});

test("admin sections named like public pages stay in the admin", async () => {
  for (const url of ["/admin/services", "/admin/team", "/admin/blog"]) {
    renderAt(url);
    expect(await screen.findByRole("heading", { level: 1, name: "Behind the scenes." })).toBeInTheDocument();
    expect(currentUrl()).toBe(url);
    cleanup();
  }
});

test("renamed project slugs redirect to the current permanent URL", async () => {
  renderAt("/en/portfolio/old-name");
  expect(await screen.findByRole("heading", { level: 1, name: "TimeSplit" })).toBeInTheDocument();
  expect(currentUrl()).toBe("/en/portfolio/timesplit");
});

test("an Armenian project page shows credits, and switching to Russian stays on the project", async () => {
  renderAt("/hy/portfolio/timesplit");
  expect(await screen.findByRole("heading", { level: 1, name: "ԹայմՍփլիթ" })).toBeInTheDocument();
  expect(document.documentElement.lang).toBe("hy");
  expect(screen.getByText("Հեղինակներ", { selector: ".credit-group > span" })).toBeInTheDocument();
  expect(screen.getByText("Համահեղինակներ", { selector: ".credit-group > span" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Ana" })).toHaveAttribute("href", "/hy/team/ana");
  expect(screen.getByRole("link", { name: "TonX" })).toHaveAttribute("href", "/hy/team/tonx");
  // A missing Armenian description falls back to English and is marked lang="en".
  expect(screen.getByText("A fast-paced cartoon FPS.")).toHaveAttribute("lang", "en");
  // The globe opens a menu of the three languages.
  fireEvent.keyDown(screen.getByRole("button", { name: /Փոխել լեզուն/ }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Русский" }));
  expect(await screen.findByRole("heading", { level: 1, name: "ТаймСплит" })).toBeInTheDocument();
  expect(currentUrl()).toBe("/ru/portfolio/timesplit");
  expect(document.cookie).toContain("oooo_locale=ru");
});

test("the language menu opens from the globe, closes on Escape and marks the current language", async () => {
  renderAt("/en/portfolio");
  const globe = await screen.findByRole("button", { name: "Change language (current: English)" });
  expect(globe).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  globe.focus();
  fireEvent.keyDown(globe, { key: "Enter" });
  const menu = await screen.findByRole("menu");
  const items = within(menu).getAllByRole("menuitemradio");
  expect(items.map((i) => i.textContent)).toEqual(["English", "Հայերեն", "Русский"]);
  expect(items[0]).toHaveAttribute("aria-checked", "true");
  expect(items[1]).toHaveAttribute("aria-checked", "false");
  fireEvent.keyDown(menu, { key: "Escape" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await waitFor(() => expect(globe).toHaveFocus());
});

test("the footer shows the visible social links as icon links", async () => {
  renderAt("/en/portfolio");
  const instagram = await screen.findByRole("link", { name: "ooOo Games on Instagram" });
  expect(instagram).toHaveAttribute("href", "https://instagram.com/oooogames");
  expect(instagram).toHaveAttribute("target", "_blank");
  expect(screen.getByRole("link", { name: "ooOo Games on X" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /on YouTube/ })).not.toBeInTheDocument();
});

test("legal pages show the saved text as text, and a placeholder until there is one", async () => {
  renderAt("/ru/privacy");
  // No Russian version yet: English is shown, marked as English.
  const heading = await screen.findByRole("heading", { level: 2, name: "What we collect" });
  expect(heading.closest(".legal-prose")).toHaveAttribute("lang", "en");
  const strong = screen.getByText("send us");
  expect(strong.closest("strong")).toBeInTheDocument();
  expect(strong.closest("u")).toBeInTheDocument();
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  expect(document.querySelector(".legal-prose img")).toBeNull();
  cleanup();
  renderAt("/en/terms");
  expect(await screen.findByText("Draft — replace before public launch")).toBeInTheDocument();
});

test("/links is a page of its own with the saved links and social icons", async () => {
  document.cookie = "oooo_locale=ru; Path=/";
  renderAt("/links");
  expect(await screen.findByRole("link", { name: /Наше портфолио/ })).toHaveAttribute("href", "/ru/portfolio");
  expect(currentUrl()).toBe("/ru/links");
  expect(screen.getByRole("heading", { level: 1, name: "ooOo Games" })).toBeInTheDocument();
  const steam = screen.getByRole("link", { name: /Steam page/ });
  expect(steam).toHaveAttribute("target", "_blank");
  expect(screen.getByRole("link", { name: "ooOo Games в YouTube" })).toBeInTheDocument();
  // No site navigation on this page.
  expect(document.querySelector(".site-header")).toBeNull();
});

test("the homepage stories carousel shows up to ten posts, with All stories below it", async () => {
  const posts = Array.from({ length: 12 }, (_, i) => ({
    id: "p" + i,
    slug: "post-" + i,
    title: { en: "Story " + i },
    excerpt: { en: "" },
    category: "Blog",
    date: "2026-11-" + String(20 - i).padStart(2, "0"),
  }));
  global.fetch = jest.fn((url) =>
    url === "/api/posts" ? respond({ posts }) : API[url] ? respond(API[url]) : respond({ error: "Not found." }, 404),
  );
  renderAt("/en/");
  const carousel = await screen.findByRole("region", { name: "Latest stories" });
  expect(await within(carousel).findByRole("heading", { name: "Story 0" })).toBeInTheDocument();
  expect(within(carousel).getAllByRole("listitem")).toHaveLength(10);
  expect(within(carousel).queryByRole("heading", { name: "Story 10" })).not.toBeInTheDocument();
  const all = screen.getByRole("link", { name: /All stories/ });
  expect(all).toHaveAttribute("href", "/en/blog");
  // The button sits after the carousel, not in the section heading.
  expect(carousel.compareDocumentPosition(all) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(all.closest(".section-heading")).toBeNull();
});

test("the portfolio filter is built from published categories", async () => {
  renderAt("/en/portfolio");
  expect(await screen.findByRole("heading", { name: "GTC Sandbox VR" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /^Games/ }));
  expect(screen.queryByRole("heading", { name: "GTC Sandbox VR" })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "TimeSplit" })).toBeInTheDocument();
  expect(currentUrl()).toBe("/en/portfolio?category=games");
});

test("the hero shows the poster for reduced motion, and the reel with a pause control otherwise", async () => {
  renderAt("/hy/");
  // The headline stays for screen readers but nothing is drawn over the video.
  expect(await screen.findByRole("heading", { level: 1, name: "Խաղալու արժանի աշխարհներ։" })).toHaveClass("sr-only");
  const hero = document.querySelector(".video-hero");
  expect(hero.querySelectorAll("a")).toHaveLength(0);
  expect(document.querySelector(".studio-strip")).toBeNull();
  expect(screen.getByTestId("hero-poster")).toHaveAttribute("src", "/images/timesplit-3.jpg");
  expect(screen.queryByTestId("hero-video")).not.toBeInTheDocument();
  // The featured project is on Home, next to a link to the full portfolio.
  expect(await screen.findByRole("heading", { name: "TimeSplit" })).toBeInTheDocument();
  const portfolioLinks = screen.getAllByRole("link", { name: /Ամբողջ պորտֆոլիոն/ });
  expect(portfolioLinks).toHaveLength(1);
  expect(portfolioLinks[0]).toHaveAttribute("href", "/hy/portfolio");
  expect(portfolioLinks[0].closest(".section-footer")).toBeInTheDocument();
  cleanup();

  reducedMotion = false;
  renderAt("/en/");
  const video = await screen.findByTestId("hero-video");
  expect(video.muted).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Pause background video" }));
  expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Play background video" })).toBeInTheDocument();
  // A reel that fails to load falls back to the poster.
  act(() => {
    video.dispatchEvent(new Event("error"));
  });
  expect(screen.getByTestId("hero-poster")).toBeInTheDocument();
});

test("when the API is unreachable, the bundled portfolio is shown", async () => {
  global.fetch = jest.fn(() => Promise.reject(new TypeError("offline")));
  renderAt("/en/portfolio");
  for (const name of ["TimeSplit", "Truth Dealer", "GTC Sandbox VR", "Puff’s Adventure"])
    expect(await screen.findByRole("heading", { name })).toBeInTheDocument();
  expect(screen.getByText(/Showing saved content/)).toBeInTheDocument();
});

test("contact validation is localized and the project reference is attached", async () => {
  renderAt("/ru/contact?service=3d-character-modeling&project=timesplit&media=media-1");
  expect(await screen.findByText("ТаймСплит")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Отправить сообщение/ }));
  expect(screen.getByText("Пожалуйста, укажите имя.")).toBeInTheDocument();
  expect(screen.getByText("Пожалуйста, укажите корректный адрес почты.")).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalledWith("/api/contact", expect.anything());

  global.fetch.mockImplementation((url) =>
    url === "/api/contact" ? respond({ ok: true, reference: "AB12CD34" }, 201) : respond(API[url] || {}),
  );
  fireEvent.change(screen.getByLabelText(/Ваше имя/), { target: { value: "Visitor" } });
  fireEvent.change(screen.getByLabelText(/Электронная почта/), { target: { value: "v@example.com" } });
  fireEvent.change(screen.getByLabelText(/Ваше сообщение/), { target: { value: "Need a similar character." } });
  fireEvent.click(screen.getByRole("button", { name: /Отправить сообщение/ }));
  expect(await screen.findByText("Номер запроса: AB12CD34")).toBeInTheDocument();
  const [, options] = global.fetch.mock.calls.find(([url]) => url === "/api/contact");
  expect(JSON.parse(options.body)).toMatchObject({
    project: "timesplit",
    media: "media-1",
    service: "3d-character-modeling",
    locale: "ru",
  });
});
