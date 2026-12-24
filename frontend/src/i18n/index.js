"use client";
// The I18n React context. Pure helpers (LOCALES, pick, translate, …) live in ./core so server code
// can import them too; they are re-exported here for client components.
import { createContext, createElement, useContext, useMemo } from "react";
import { INTL, localize, pick, translate } from "./core";

export * from "./core";

const I18nContext = createContext(null);

export function I18nProvider({ locale, children }) {
  const value = useMemo(() => {
    const t = (key, vars) => translate(locale, key, vars);
    const rules = new Intl.PluralRules(INTL[locale]);
    return {
      locale,
      t,
      /** Plural-aware lookup: tn("portfolio.count", 3) → "3 projects" (key.one / .few / .many / .other). */
      tn: (key, count) => {
        const form = `${key}.${rules.select(count)}`;
        const text = translate(locale, form, { count });
        return text === form ? translate(locale, `${key}.other`, { count }) : text;
      },
      loc: (v) => localize(v, locale),
      pick: (v) => pick(v, locale),
      /** Prefixes an app path with the current locale: path("/portfolio") → "/hy/portfolio". */
      path: (p = "/") => `/${locale}${p === "/" ? "/" : p}`,
      formatDate: (iso, opts = { day: "numeric", month: "long", year: "numeric" }) => {
        if (!iso) return "";
        const date = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
        return Number.isNaN(date.getTime())
          ? ""
          : date.toLocaleDateString(INTL[locale], opts);
      },
      /** Translates server error messages that the public pages show (English from the API). */
      error: (message) => {
        const key = "server." + message;
        const text = translate(locale, key);
        return text === key ? message : text;
      },
    };
  }, [locale]);
  return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}

/**
 * Renders localized content. When the visitor's language is missing and English (or another
 * language) is shown instead, the element gets the matching lang attribute so screen readers and
 * hyphenation use the right language.
 */
export function Text({ value, as = "span", ...props }) {
  const { locale } = useI18n();
  const { text, lang } = pick(value, locale);
  return createElement(
    as,
    lang !== locale ? { lang, ...props } : props,
    text,
  );
}
