import { Suspense, lazy, useEffect, useLayoutEffect, useState } from "react";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { ArrowUpRight, Globe, Menu } from "lucide-react";
import { Button } from "./components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./components/ui/dialog";
import { Brand, LocalLink } from "./components/site";
import {
  I18nProvider,
  LANGUAGE_NAMES,
  LOCALES,
  isLocale,
  useI18n,
} from "./i18n";
import { legacyPath, preferredLocale, saveLocale } from "./lib/locale";
import { site } from "./data/site";
import Home from "./pages/Home";
import { Portfolio, ProjectPage } from "./pages/Portfolio";
import { ServicePage, Services } from "./pages/Services";
import { About, MemberPage } from "./pages/About";
import { Blog, BlogPost } from "./pages/Blog";
import { Contact } from "./pages/Contact";
import Legal from "./pages/Legal";
import NotFound from "./pages/NotFound";
import "./App.css";
import "./pages/pages.css";
import "./brand.css";
import "./redesign.css";

const AdminApp = lazy(() => import("./admin/AdminApp"));

const NAV = [
  ["/portfolio", "nav.portfolio"],
  ["/services", "nav.services"],
  ["/about", "nav.about"],
  ["/about#team", "nav.team"],
  ["/blog", "nav.blog"],
];

/** Swaps the locale segment of the current URL, keeping the page, query and hash. */
function useLocaleSwitch() {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  return (next) => {
    saveLocale(next);
    const rest = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
    navigate(`/${next}${rest}${search}${hash}`);
  };
}

export function LanguageSwitcher({ className = "" }) {
  const { locale, t } = useI18n();
  const switchTo = useLocaleSwitch();
  return (
    <div
      className={`language-switcher ${className}`}
      role="group"
      aria-label={t("lang.label")}
    >
      <Globe size={15} aria-hidden="true" />
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === locale}
          className={l === locale ? "is-active" : ""}
          onClick={() => l !== locale && switchTo(l)}
        >
          {LANGUAGE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

function Navigation() {
  const { t, path } = useI18n();
  const { pathname, hash } = useLocation();
  const [open, setOpen] = useState(false);
  const active = (to) => {
    const [p, h] = to.split("#");
    if (h) return pathname === path(p) && hash === "#" + h;
    return (
      pathname.startsWith(path(p)) && !(p === "/about" && hash === "#team")
    );
  };
  return (
    <header className="site-header">
      <div className="shell nav-inner">
        <Brand />
        <nav className="desktop-nav" aria-label={t("nav.main")}>
          {NAV.map(([to, key]) => (
            <NavLink
              key={to}
              to={path(to)}
              className={() => (active(to) ? "active" : "")}
              aria-current={active(to) ? "page" : undefined}
            >
              {t(key)}
            </NavLink>
          ))}
        </nav>
        <LanguageSwitcher className="desktop-switcher" />
        <Button asChild className="contact-nav">
          <LocalLink to="/contact">
            {t("nav.contact")} <ArrowUpRight />
          </LocalLink>
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              aria-label={t("nav.open")}
            >
              <Menu />
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>{t("nav.menuTitle")}</DialogTitle>
            <DialogDescription>{t("nav.menuDescription")}</DialogDescription>
            <nav className="mobile-nav" aria-label={t("nav.mobile")}>
              {[["/", "nav.home"], ...NAV, ["/contact", "nav.contact"]].map(
                ([to, key]) => (
                  <DialogClose asChild key={to}>
                    <Link to={path(to)}>
                      {t(key)}
                      <ArrowUpRight size={20} />
                    </Link>
                  </DialogClose>
                ),
              )}
            </nav>
            <LanguageSwitcher className="mobile-switcher" />
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <div className="shell footer-top">
        <div>
          <Brand />
          <p>
            {t("footer.tagline")}
            <br />
            {t("footer.from")}
          </p>
        </div>
        <div className="footer-links">
          <div>
            <span>{t("footer.explore")}</span>
            <LocalLink to="/portfolio">{t("nav.portfolio")}</LocalLink>
            <LocalLink to="/services">{t("nav.services")}</LocalLink>
            <LocalLink to="/about">{t("nav.about")}</LocalLink>
            <LocalLink to="/about#team">{t("nav.team")}</LocalLink>
          </div>
          <div>
            <span>{t("footer.connect")}</span>
            <LocalLink to="/blog">{t("nav.blog")}</LocalLink>
            <LocalLink to="/contact">{t("nav.contact")}</LocalLink>
            {site.socials.map((s) => (
              <a key={s.name} href={s.url} target="_blank" rel="noreferrer">
                {s.name}
                <ArrowUpRight size={12} />
              </a>
            ))}
          </div>
        </div>
      </div>
      <div className="shell footer-bottom">
        <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
        <div>
          <LocalLink to="/privacy">{t("title.privacy")}</LocalLink>
          <LocalLink to="/terms">{t("title.terms")}</LocalLink>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            {t("footer.top")}
          </a>
        </div>
      </div>
    </footer>
  );
}

/** New pages start at the top; links with a hash (#team, #work) scroll to that section. */
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useLayoutEffect(() => {
    if (hash && hash.length > 1 && !hash.startsWith("#/")) {
      const target = document.getElementById(
        decodeURIComponent(hash.slice(1)),
      );
      if (target) {
        target.scrollIntoView({ block: "start" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function SkipLink() {
  const { t } = useI18n();
  return (
    <a
      href="#main-content"
      className="skip-link"
      onClick={(e) => {
        e.preventDefault();
        document.getElementById("main-content")?.focus();
      }}
    >
      {t("nav.skip")}
    </a>
  );
}

/** /:locale/* — validates the locale and renders the public shell in that language. */
function LocaleLayout() {
  const { locale } = useParams();
  const { hash } = useLocation();
  useEffect(() => {
    if (isLocale(locale)) document.documentElement.lang = locale;
  }, [locale]);
  if (!isLocale(locale)) return <LocaleRedirect />;
  // Old hash links that reached a locale root after the server redirect: /hy/#/games/timesplit.
  if (hash.startsWith("#/"))
    return (
      <Navigate to={`/${locale}${legacyPath(hash.slice(1))}`} replace />
    );
  return (
    <I18nProvider locale={locale}>
      <ScrollManager />
      <SkipLink />
      <Navigation />
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </I18nProvider>
  );
}

/**
 * Unprefixed or legacy URL → the same page under the visitor's language (saved choice, then the
 * browser's languages, then English). nginx performs the same redirect server-side for direct
 * visits; this covers in-app navigation, the dev server and old #/ links.
 */
export function LocaleRedirect() {
  const { pathname, search, hash } = useLocation();
  const source = hash.startsWith("#/") ? hash.slice(1) : pathname + search;
  return <Navigate to={`/${preferredLocale()}${legacyPath(source)}`} replace />;
}

/** /hy/games/x and /hy/team keep working after the rename to portfolio and about#team. */
function LegacyInLocale() {
  const { locale } = useParams();
  const { pathname, search } = useLocation();
  return (
    <Navigate
      to={`/${locale}${legacyPath(pathname.slice(locale.length + 1) + search)}`}
      replace
    />
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<div className="admin-loading">Loading…</div>}>
            <AdminApp />
          </Suspense>
        }
      />
      <Route path="/:locale" element={<LocaleLayout />}>
        <Route index element={<Home />} />
        <Route path="portfolio" element={<Portfolio />} />
        <Route path="portfolio/:slug" element={<ProjectPage />} />
        <Route path="games/*" element={<LegacyInLocale />} />
        <Route path="services" element={<Services />} />
        <Route path="services/:slug" element={<ServicePage />} />
        <Route path="about" element={<About />} />
        <Route path="team" element={<LegacyInLocale />} />
        <Route path="team/:slug" element={<MemberPage />} />
        <Route path="blog" element={<Blog />} />
        <Route path="blog/:slug" element={<BlogPost />} />
        <Route path="contact" element={<Contact />} />
        <Route path="privacy" element={<Legal type="privacy" />} />
        <Route path="terms" element={<Legal type="terms" />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<LocaleRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AppRoutes />
    </BrowserRouter>
  );
}
