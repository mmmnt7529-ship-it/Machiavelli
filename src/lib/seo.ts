import type { Metadata } from "next";
import type { Locale } from "./i18n";
import { localizePath } from "./i18n/paths";

/** Public origin used for canonical URLs, hreflang, sitemap and JSON-LD. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "http://localhost:3000")
).replace(/\/$/, "");

export const abs = (path: string) => `${SITE_URL}${path === "/" ? "" : path}` || SITE_URL;

/** Canonical + hreflang for a locale-less path such as "/stock/EGX/COMI". */
export function alternatesFor(path: string, locale: Locale): NonNullable<Metadata["alternates"]> {
  const ar = abs(localizePath(path, "ar"));
  const en = abs(localizePath(path, "en"));
  return { canonical: locale === "ar" ? ar : en, languages: { ar, en, "x-default": ar } };
}

/** Title, description, canonical, hreflang and Open Graph for one page. */
export function pageMeta(path: string, locale: Locale, title: string, description?: string, extra: Metadata = {}): Metadata {
  const alternates = alternatesFor(path, locale);
  return {
    title,
    description,
    alternates,
    openGraph: {
      title, description, url: alternates.canonical as string, type: "website",
      locale: locale === "ar" ? "ar_EG" : "en_US", alternateLocale: locale === "ar" ? ["en_US"] : ["ar_EG"],
    },
    twitter: { card: "summary", title, description },
    ...extra,
  };
}

export const NOINDEX: Metadata = { robots: { index: false, follow: false } };

/** JSON-LD as a safe string for <script type="application/ld+json">. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
