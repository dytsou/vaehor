import { NextResponse, type NextRequest } from "next/server";
import {
  DEFAULT_LOCALE,
  LOCALES,
  isLocale,
  type AppLocale,
} from "@/lib/i18n-config";

/** Same cookie name next-intl used, so existing preferences (and share-create) keep working. */
export const LOCALE_COOKIE = "NEXT_LOCALE";
const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function localeFromPathname(pathname: string): AppLocale | null {
  for (const locale of LOCALES) {
    if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
      return locale;
    }
  }
  return null;
}

/** Picks the best supported locale from an Accept-Language header, honouring q-values. */
function matchAcceptLanguage(header: string): AppLocale | null {
  const ranked = header
    .split(",")
    .map((entry) => {
      const [rawTag, ...params] = entry.trim().split(";");
      const qParam = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="));
      const quality = qParam ? Number(qParam.slice(2)) : 1;
      return { tag: rawTag.trim().toLowerCase(), quality };
    })
    .filter(({ tag, quality }) => tag && tag !== "*" && !Number.isNaN(quality))
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of ranked) {
    const exact = LOCALES.find((locale) => locale.toLowerCase() === tag);
    if (exact) return exact;
    const language = tag.split("-")[0];
    const sameLanguage = LOCALES.find(
      (locale) => locale.toLowerCase().split("-")[0] === language,
    );
    if (sameLanguage) return sameLanguage;
  }
  return null;
}

export function resolvePreferredLocale(request: NextRequest): AppLocale {
  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  if (cookie && isLocale(cookie)) return cookie;

  const acceptLanguage = request.headers.get("accept-language");
  return (
    (acceptLanguage && matchAcceptLanguage(acceptLanguage)) || DEFAULT_LOCALE
  );
}

function setLocaleCookie(response: NextResponse, locale: AppLocale) {
  response.cookies.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: "lax",
  });
}

/**
 * Locale routing for page requests (replaces next-intl's middleware with
 * `localePrefix: "always"`): unprefixed paths redirect to `/<locale>/…`,
 * prefixed paths pass through and keep the locale cookie in sync.
 */
export function localeRoutingMiddleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const pathLocale = localeFromPathname(pathname);

  if (pathLocale) {
    const response = NextResponse.next();
    if (request.cookies.get(LOCALE_COOKIE)?.value !== pathLocale) {
      setLocaleCookie(response, pathLocale);
    }
    return response;
  }

  const locale = resolvePreferredLocale(request);
  const url = request.nextUrl.clone();
  url.pathname = pathname === "/" ? `/${locale}` : `/${locale}${pathname}`;
  const response = NextResponse.redirect(url, 307);
  setLocaleCookie(response, locale);
  return response;
}
