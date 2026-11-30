import pagePaths from "@/export/data/page_paths.json";
import { de } from "./dictionaries/de";
import { en, type Dictionary } from "./dictionaries/en";
import { es } from "./dictionaries/es";
import { fr } from "./dictionaries/fr";
import { it } from "./dictionaries/it";
import { nl } from "./dictionaries/nl";

export const locales = ["en", "fr", "nl", "de", "it", "es"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export const languageNames: Record<Locale, string> = {
  en: "English",
  fr: "Français",
  nl: "Nederlands",
  de: "Deutsch",
  it: "Italiano",
  es: "Español",
};

export const hasLocale = (value: string): value is Locale => (locales as readonly string[]).includes(value);

// Customer reviews stay in the customers' own words in every language.
const withReviews = (d: Dictionary): Dictionary => ({ ...d, reviews: { ...d.reviews, items: en.reviews.items } });
const dictionaries: Record<Locale, Dictionary> = { en, fr: withReviews(fr), nl: withReviews(nl), de: withReviews(de), it: withReviews(it), es: withReviews(es) };
export const getDictionary = (locale: Locale) => dictionaries[locale];

const translated = pagePaths as Record<string, Partial<Record<Locale, string>>>;

/**
 * Localised URL for an English site path: English has no prefix; other languages use the old site's
 * translated slug when there is one (/sell-diamond/ -> /fr/vendre-du-diamant/), else just the prefix.
 */
export const localePath = (locale: Locale, path: string) => {
  if (locale === defaultLocale) return path;
  if (path === "/") return `/${locale}/`;
  return translated[path]?.[locale] ?? `/${locale}${path}`;
};
