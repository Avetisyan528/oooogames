import { createContext, createElement, useContext, useMemo } from "react";
import { messages } from "./messages";

export const LOCALES = ["en", "hy", "ru"];
export const FALLBACK = "en";
/** Each language's name in its own script, as shown in the language switcher. */
export const LANGUAGE_NAMES = { en: "English", hy: "Հայերեն", ru: "Русский" };
const INTL = { en: "en-GB", hy: "hy-AM", ru: "ru-RU" };

export const isLocale = (value) => LOCALES.includes(value);

/**
 * Picks the text for a locale from a localized value ({en, hy, ru} or a plain string, which older
 * content and the offline fallback use). Missing translations fall back to English, then to any
 * language present. Returns {text, lang}: lang differs from the locale when a fallback was used.
 */
export function pick(value, locale) {
  if (value == null) return { text: "", lang: locale };
  if (typeof value === "string") return { text: value, lang: FALLBACK };
  if (value[locale]) return { text: value[locale], lang: locale };
  if (value[FALLBACK]) return { text: value[FALLBACK], lang: FALLBACK };
  const any = LOCALES.find((l) => value[l]);
  return any ? { text: value[any], lang: any } : { text: "", lang: locale };
}

export const localize = (value, locale) => pick(value, locale).text;

/** Locales that have no text yet in a localized value (shown as "missing" in the editor). */
export const missingLocales = (value) =>
  LOCALES.filter((l) => !(value && typeof value === "object" && value[l]?.trim()));

function format(template, vars) {
  return vars
    ? template.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`))
    : template;
}

/** Looks up a UI string: requested locale, then English, then the key itself. */
export function translate(locale, key, vars) {
  const text = messages[locale]?.[key] ?? messages[FALLBACK][key] ?? key;
  return format(text, vars);
}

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
