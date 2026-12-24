"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight, Globe, Menu } from "lucide-react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Brand, LocalLink } from "./site";
import { LANGUAGE_NAMES, LOCALES, useI18n } from "../i18n";
import { legacyPath, saveLocale } from "../lib/locale";
import { usePublic } from "../lib/content";
import { SocialLinks } from "./social";

const NAV = [
  ["/portfolio", "nav.portfolio"],
  ["/services", "nav.services"],
  ["/about", "nav.about"],
  ["/about#team", "nav.team"],
  ["/blog", "nav.blog"],
];

/**
 * The URL fragment. Next's router has no hook for it and changes it without a hashchange event,
 * so it is re-read after every navigation and whenever a navigation link is clicked.
 */
function useHash() {
  const pathname = usePathname();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    return () => {
      window.removeEventListener("hashchange", read);
      window.removeEventListener("popstate", read);
    };
  }, [pathname]);
  return [hash, setHash];
}

/** Swaps the locale segment of the current URL, keeping the page, query and hash. */
function useLocaleSwitch() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams()?.toString();
  return (next) => {
    saveLocale(next);
    const rest = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/";
    router.push(`/${next}${rest}${search ? "?" + search : ""}${window.location.hash}`);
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

export function Navigation() {
  const { t, path } = useI18n();
  const pathname = usePathname();
  const [hash, setHash] = useHash();
  const [open, setOpen] = useState(false);
  const active = (to) => {
    const [p, h] = to.split("#");
    if (h) return pathname === path(p) && hash === "#" + h;
    return pathname.startsWith(path(p)) && !(p === "/about" && hash === "#team");
  };
  return (
    <header className="site-header">
      <div className="shell nav-inner">
        <Brand />
        <nav className="desktop-nav" aria-label={t("nav.main")}>
          {NAV.map(([to, key]) => (
            <Link
              key={to}
              href={path(to)}
              className={active(to) ? "active" : ""}
              aria-current={active(to) ? "page" : undefined}
              onClick={() => setHash(to.includes("#") ? "#" + to.split("#")[1] : "")}
            >
              {t(key)}
            </Link>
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
            <Button variant="ghost" size="icon" className="mobile-menu" aria-label={t("nav.open")}>
              <Menu />
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>{t("nav.menuTitle")}</DialogTitle>
            <DialogDescription>{t("nav.menuDescription")}</DialogDescription>
            <nav className="mobile-nav" aria-label={t("nav.mobile")}>
              {[["/", "nav.home"], ...NAV, ["/contact", "nav.contact"]].map(([to, key]) => (
                <DialogClose asChild key={to}>
                  <Link href={path(to)}>
                    {t(key)}
                    <ArrowUpRight size={20} />
                  </Link>
                </DialogClose>
              ))}
            </nav>
          </DialogContent>
        </Dialog>
      </div>
    </header>
  );
}

export function Footer() {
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

export function SkipLink() {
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

/**
 * Old hash links (/hy/#/games/timesplit) reach a locale page after the server redirect, because
 * browsers keep the fragment, which servers never see. They are mapped to the new page here.
 */
export function LegacyHashRedirect() {
  const { locale } = useI18n();
  const router = useRouter();
  useEffect(() => {
    const { hash } = window.location;
    if (hash.startsWith("#/")) router.replace(`/${locale}${legacyPath(hash.slice(1))}`);
  }, [locale, router]);
  return null;
}
