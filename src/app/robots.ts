import type { MetadataRoute } from "next";
import { abs } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const privatePaths = ["/api/", "/admin", "/account", "/signin", "/subscribe", "/watchlist", "/portfolio", "/alerts"];
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...privatePaths, ...privatePaths.map((p) => `/en${p}`)] }],
    sitemap: abs("/sitemap.xml"),
  };
}
