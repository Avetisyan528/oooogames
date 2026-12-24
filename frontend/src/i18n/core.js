import { messages } from "./messages";

export const LOCALES = ["en", "hy", "ru"];
export const FALLBACK = "en";
/** Each language's name in its own script, as shown in the language switcher. */
export const LANGUAGE_NAMES = { en: "English", hy: "Հայերեն", ru: "Русский" };
export const INTL = { en: "en-GB", hy: "hy-AM", ru: "ru-RU" };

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
