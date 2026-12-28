import "server-only";
import pagesData from "@/export/data/pages.json";
import postsData from "@/export/data/posts.json";
import seoData from "@/export/data/seo_by_url.json";
import taxData from "@/export/data/taxonomies.json";
import nlContent from "@/export/i18n/content.nl.json";
import frContent from "@/export/i18n/content.fr.json";
import deContent from "@/export/i18n/content.de.json";
import itContent from "@/export/i18n/content.it.json";
import esContent from "@/export/i18n/content.es.json";
import type { Locale } from "./i18n";

// Server-only access to the exported site content (pages, posts, taxonomies, SEO).

export type Slugs = Partial<Record<Locale, string>>;
export type Seo = { title?: string; description?: string; noindex?: boolean | number; og_image?: string; canonical?: string };

export type Doc = {
  id: number;
  slug: string;
  title: string;
  status: string;
  date: string;
  modified: string;
  excerpt: string;
  content_html: string;
  elementor_text: { widget: string; field: string; text: string }[];
  featured_image: string | null;
  categories: string[];
  tags: string[];
  slugs: Slugs;
  seo: Seo;
};

export type Term = {
  taxonomy: string;
  slug: string;
  name: string;
  description: string;
  parent: number | null;
  count: number;
  slugs: Slugs;
};

const published = (d: Doc) => d.status === "publish" && d.slug !== "";

export const pages = (pagesData as unknown as Doc[]).filter(published);
export const posts = (postsData as unknown as Doc[])
  .filter(published)
  .sort((a, b) => b.date.localeCompare(a.date));
export const terms = taxData as unknown as Term[];

/** The old front page lives at "/" and is replaced by the new homepage. */
export const FRONT_PAGE_SLUG = "home-jewellery";

export const pageBySlug = (slug: string) => pages.find((p) => p.slug === slug);
export const postBySlug = (slug: string) => posts.find((p) => p.slug === slug);
export const termBySlug = (taxonomy: string, slug: string) => terms.find((t) => t.taxonomy === taxonomy && t.slug === slug);

/** A guide/post body translated out of English. Keyed by the (English) slug. */
export type Translated = { title?: string; excerpt?: string; content_html?: string; seo?: Seo };
const i18nContent: Partial<Record<Locale, Record<string, Translated>>> = {
  nl: nlContent as Record<string, Translated>,
  fr: frContent as Record<string, Translated>,
  de: deContent as Record<string, Translated>,
  it: itContent as Record<string, Translated>,
  es: esContent as Record<string, Translated>,
};

/** True when a translated body exists for this slug in this language. */
export const hasTranslation = (slug: string, lang: Locale) => lang !== "en" && !!i18nContent[lang]?.[slug]?.content_html;

/**
 * The document localized into `lang`: its translated title, excerpt, body and SEO when we have them,
 * otherwise the English document unchanged (so an untranslated page still renders, in English).
 */
export function localizedDoc<T extends Doc>(doc: T, lang: Locale): T {
  if (lang === "en") return doc;
  const t = i18nContent[lang]?.[doc.slug];
  if (!t) return doc;
  return {
    ...doc,
    title: t.title ?? doc.title,
    excerpt: t.excerpt ?? doc.excerpt,
    content_html: t.content_html ?? doc.content_html,
    seo: { ...doc.seo, ...t.seo },
  };
}

/** Yoast title/description for an old URL, if the old site had one. */
export const seoForUrl = (path: string) => (seoData as Record<string, Seo>)[`https://sothisdiamonds.com${path}`];
