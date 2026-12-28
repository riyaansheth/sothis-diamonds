import { NextResponse, type NextRequest } from "next/server";
import { locales, defaultLocale, localePath, type Locale } from "@/lib/i18n";

// English lives at the root (/, /shop/...), other languages under /fr, /nl, ... like the old site.

const COOKIE = "loc";
const YEAR = 60 * 60 * 24 * 365;

// Country -> language for visitors who have not chosen yet (Cloudflare's CF-IPCountry header).
// Unambiguous countries map straight to a language; multilingual ones fall back to the browser language.
const COUNTRY_LOCALE: Record<string, Locale> = {
  FR: "fr", MC: "fr",
  NL: "nl",
  DE: "de", AT: "de",
  IT: "it", SM: "it", VA: "it",
  ES: "es", MX: "es", AR: "es", CO: "es", PE: "es", VE: "es", CL: "es", EC: "es",
  GT: "es", CU: "es", BO: "es", DO: "es", HN: "es", PY: "es", SV: "es", NI: "es",
  CR: "es", PA: "es", UY: "es", PR: "es", GQ: "es",
};
// Multilingual countries: use the browser language, with this as the default.
const MULTILINGUAL: Record<string, Locale> = { BE: "nl", CH: "de", LU: "fr" };

/** The best of our languages named in an Accept-Language header, or null. */
function fromAcceptLanguage(header: string): Locale | null {
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.split("-")[0].toLowerCase(), q: q ? parseFloat(q) : 1 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { lang } of ranked) if ((locales as readonly string[]).includes(lang)) return lang as Locale;
  return null;
}

/** Which language to show a visitor who has not chosen one: country first, then browser language. */
function detectLocale(request: NextRequest): Locale {
  const country = (request.headers.get("cf-ipcountry") ?? "").toUpperCase();
  const accept = request.headers.get("accept-language") ?? "";
  if (COUNTRY_LOCALE[country]) return COUNTRY_LOCALE[country];
  if (MULTILINGUAL[country]) return fromAcceptLanguage(accept) ?? MULTILINGUAL[country];
  return fromAcceptLanguage(accept) ?? defaultLocale;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (first === defaultLocale) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(defaultLocale.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }

  // An explicit non-English URL: serve it and remember the language for next time.
  if ((locales as readonly string[]).includes(first)) {
    const res = NextResponse.next();
    res.cookies.set(COOKIE, first, { maxAge: YEAR, path: "/", sameSite: "lax" });
    return res;
  }

  // English content (no prefix). On a visitor's first GET, send them to their own language once;
  // after that the cookie decides, so they can stay on English or switch with the language picker.
  const chosen = request.cookies.get(COOKIE)?.value;
  const url = request.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname}`;

  if (!chosen && request.method === "GET") {
    const want = detectLocale(request);
    if (want !== defaultLocale) {
      const to = request.nextUrl.clone();
      to.pathname = localePath(want, pathname);
      const res = NextResponse.redirect(to, 307);
      res.cookies.set(COOKIE, want, { maxAge: YEAR, path: "/", sameSite: "lax" });
      return res;
    }
    const res = NextResponse.rewrite(url);
    res.cookies.set(COOKIE, defaultLocale, { maxAge: YEAR, path: "/", sameSite: "lax" });
    return res;
  }

  // Visiting an English URL is treated as choosing English (so the picker can switch back).
  const res = NextResponse.rewrite(url);
  if (chosen && chosen !== defaultLocale) res.cookies.set(COOKIE, defaultLocale, { maxAge: YEAR, path: "/", sameSite: "lax" });
  return res;
}

export const config = {
  matcher: ["/((?!_next|api|media|brand|icon|apple-icon|admin(?:/|$)|favicon.ico|robots.txt|sitemap.xml|llms.txt|google[0-9a-f]+\\.html).*)"],
};
