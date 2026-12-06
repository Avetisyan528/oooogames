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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./components/ui/dropdown-menu";
import { Brand, LocalLink } from "./components/site";
import {
  I18nProvider,
  LANGUAGE_NAMES,
  LOCALES,
  useI18n,
} from "./i18n";
import { legacyPath, preferredLocale, saveLocale } from "./lib/locale";
import { usePublic } from "./lib/content";
import { SocialLinks } from "./components/social";
import Home from "./pages/Home";
import { Portfolio, ProjectPage } from "./pages/Portfolio";
import { ServicePage, Services } from "./pages/Services";
import { About, MemberPage } from "./pages/About";
import { Blog, BlogPost } from "./pages/Blog";
import { Contact } from "./pages/Contact";
import Legal from "./pages/Legal";
import Links from "./pages/Links";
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

/**
 * A globe button that opens the list of languages (Radix dropdown menu: arrow keys, typeahead,
 * Escape and outside clicks all work, and focus returns to the globe when it closes).
 */
export function LanguageSwitcher({ className = "" }) {
  const { locale, t } = useI18n();
  const switchTo = useLocaleSwitch();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={`language-trigger ${className}`}
        aria-label={t("lang.menu", { name: LANGUAGE_NAMES[locale] })}
        title={t("lang.label")}
      >
        <Globe size={19} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" aria-label={t("lang.label")}>
        <DropdownMenuRadioGroup value={locale} onValueChange={(l) => l !== locale && switchTo(l)}>
          {LOCALES.map((l) => (
            <DropdownMenuRadioItem key={l} value={l} lang={l}>
              {LANGUAGE_NAMES[l]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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
        <LanguageSwitcher className="header-language" />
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
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}

function Footer() {
  const { t } = useI18n();
  const socials = usePublic("/site").data?.socials;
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
          <SocialLinks socials={socials} className="footer-social" />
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

/** /en/links etc.: the link-in-bio page, without the site header and footer. */
function BareLayout({ locale, children }) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <I18nProvider locale={locale}>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </I18nProvider>
  );
}

/** /en/*, /hy/*, /ru/* — the public shell in that language. */
function LocaleLayout({ locale }) {
  const { hash } = useLocation();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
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
function LegacyInLocale({ locale }) {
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
      {/*
        One static route per language rather than "/:locale": a dynamic first segment would let
        public child routes such as /:locale/services outrank /admin/* for /admin/services.
      */}
      {LOCALES.map((locale) => (
        <Route
          key={locale + "-links"}
          path={`/${locale}/links`}
          element={
            <BareLayout locale={locale}>
              <Links />
            </BareLayout>
          }
        />
      ))}
      {LOCALES.map((locale) => (
        <Route key={locale} path={`/${locale}`} element={<LocaleLayout locale={locale} />}>
          <Route index element={<Home />} />
          <Route path="portfolio" element={<Portfolio />} />
          <Route path="portfolio/:slug" element={<ProjectPage />} />
          <Route path="games/*" element={<LegacyInLocale locale={locale} />} />
          <Route path="services" element={<Services />} />
          <Route path="services/:slug" element={<ServicePage />} />
          <Route path="about" element={<About />} />
          <Route path="team" element={<LegacyInLocale locale={locale} />} />
          <Route path="team/:slug" element={<MemberPage />} />
          <Route path="blog" element={<Blog />} />
          <Route path="blog/:slug" element={<BlogPost />} />
          <Route path="contact" element={<Contact />} />
          <Route path="privacy" element={<Legal type="privacy" />} />
          <Route path="terms" element={<Legal type="terms" />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      ))}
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
