import type { Locale } from "./index";

/** Arabic lives at the root, English under /en. */
export const DEFAULT_LOCALE: Locale = "ar";

const PASSTHROUGH = /^\/(api|_next|brand|icon|manifest|sw\.js|robots|sitemap|favicon)/;

export function stripLocale(pathname: string): string {
  if (pathname === "/en" || pathname === "/ar") return "/";
  if (pathname.startsWith("/en/") || pathname.startsWith("/ar/")) return pathname.slice(3);
  return pathname;
}

export function localizePath(path: string, locale: Locale): string {
  if (!path.startsWith("/") || path.startsWith("//") || PASSTHROUGH.test(path)) return path;
  const bare = stripLocale(path);
  if (locale === DEFAULT_LOCALE) return bare;
  return bare === "/" ? "/en" : `/en${bare}`;
}
