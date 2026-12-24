/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";
import { negotiate, proxy, publicPath } from "./proxy";

// Redirects to a language and legacy addresses: the same rules as the backend's LocaleController,
// which nginx used for unprefixed addresses before the site moved to Next.

const visit = (path, headers = {}) => proxy(new NextRequest("http://localhost:3000" + path, { headers }));
const location = (response) => {
  const url = new URL(response.headers.get("location"));
  return url.pathname + url.search + url.hash;
};

test("Accept-Language picks the highest-weighted supported language, ignoring regions", () => {
  expect(negotiate("hy;q=0.4, ru-RU;q=0.9, en;q=0.5")).toBe("ru");
  expect(negotiate("de-DE, fr;q=0.9, hy;q=0.1")).toBe("hy");
  expect(negotiate("ru;q=0, en;q=0.2")).toBe("en");
  expect(negotiate("de")).toBe("en");
  expect(negotiate("")).toBe("en");
  expect(negotiate("not a ;; header")).toBe("en");
});

test("unprefixed and legacy paths map to their page; unsafe input goes home", () => {
  expect(publicPath("/portfolio/timesplit", "")).toBe("/portfolio/timesplit");
  expect(publicPath("/games/timesplit", "a=1")).toBe("/portfolio/timesplit?a=1");
  expect(publicPath("/oooogames/team", "")).toBe("/about#team");
  expect(publicPath("/oooogames", "")).toBe("/");
  expect(publicPath("//evil.example/x", "")).toBe("/");
  expect(publicPath("/a/../admin", "")).toBe("/");
  expect(publicPath("/%2e%2e/x", "")).toBe("/");
  expect(publicPath("/blog", "q=<script>")).toBe("/blog");
});

test("unprefixed URLs go to the saved language, then the browser's, keeping the page", () => {
  let response = visit("/portfolio/timesplit", { cookie: "oooo_locale=ru", "accept-language": "hy" });
  expect(response.status).toBe(302);
  expect(location(response)).toBe("/ru/portfolio/timesplit");
  expect(response.headers.get("cache-control")).toBe("no-store");

  response = visit("/games/timesplit", { cookie: "oooo_locale=xx", "accept-language": "hy-AM,en;q=0.5" });
  expect(location(response)).toBe("/hy/portfolio/timesplit");

  expect(location(visit("/"))).toBe("/en/");
  expect(location(visit("/oooogames/team", { cookie: "oooo_locale=hy" }))).toBe("/hy/about#team");
});

test("legacy addresses inside a language are permanent redirects", () => {
  let response = visit("/hy/games/timesplit");
  expect(response.status).toBe(301);
  expect(location(response)).toBe("/hy/portfolio/timesplit");
  response = visit("/ru/team");
  expect(response.status).toBe(301);
  expect(location(response)).toBe("/ru/about#team");
});

test("redirects use the visitor's address behind the HTTPS proxy", () => {
  const response = visit("/blog", { host: "oooogames.com", "x-forwarded-proto": "https" });
  expect(response.headers.get("location")).toBe("https://oooogames.com/en/blog");
});

test("pages and admin sections pass through with a nonce-based Content-Security-Policy", () => {
  for (const path of ["/en/portfolio", "/hy/team/ana", "/admin", "/admin/services", "/admin/team"]) {
    const response = visit(path);
    expect(response.headers.get("location")).toBeNull();
    const csp = response.headers.get("content-security-policy");
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).toContain("frame-ancestors 'self'");
  }
  const a = visit("/en/").headers.get("content-security-policy");
  const b = visit("/en/").headers.get("content-security-policy");
  expect(a).not.toBe(b);
});
