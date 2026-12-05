import { NextResponse, type NextRequest } from "next/server";

/**
 * Locale routing. Public URLs: Arabic at the root (/stock/EGX/COMI), English
 * under /en (/en/stock/EGX/COMI). Internally every page lives under app/[lang].
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/ar" || pathname.startsWith("/ar/")) {
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  if (pathname === "/en" || pathname.startsWith("/en/")) return NextResponse.next();
  // Visitors who chose English land on the English home page.
  if (pathname === "/" && req.cookies.get("locale")?.value === "en") {
    const url = req.nextUrl.clone();
    url.pathname = "/en";
    return NextResponse.redirect(url, 307);
  }
  const url = req.nextUrl.clone();
  url.pathname = `/ar${pathname === "/" ? "" : pathname}`;
  url.search = search;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!api|_next|brand|uploads|icon|manifest|sw\\.js|robots\\.txt|sitemap\\.xml|favicon).*)"],
};
