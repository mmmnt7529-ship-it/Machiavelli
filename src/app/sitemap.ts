import type { MetadataRoute } from "next";
import { ALL_SECURITIES, INDICES } from "@/lib/data/universe";
import { localizePath } from "@/lib/i18n/paths";
import { LEGAL_SLUGS } from "@/lib/legal/content";
import { enabledMarkets } from "@/lib/markets/calendar";
import { abs } from "@/lib/seo";

export const revalidate = 86400;

/** One entry per language, each listing both as hreflang alternates. */
function entry(path: string, priority: number, changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"], lastModified?: Date): MetadataRoute.Sitemap {
  const languages = { ar: abs(localizePath(path, "ar")), en: abs(localizePath(path, "en")) };
  return [languages.ar, languages.en].map((url) => ({ url, lastModified, changeFrequency, priority, alternates: { languages } }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const markets = enabledMarkets();
  const codes = new Set(markets.map((m) => m.code));
  return [
    ...entry("/", 1, "hourly", now),
    ...["/screener", "/heatmap", "/news", "/calendar", "/compare", "/ask"].flatMap((p) => entry(p, 0.7, "daily", now)),
    ...["/learn", "/pricing", "/newsletter"].flatMap((p) => entry(p, 0.5, "monthly")),
    ...markets.flatMap((m) => entry(`/market/${m.code}`, 0.9, "hourly", now)),
    ...INDICES.filter((i) => codes.has(i.market)).flatMap((i) => entry(`/market/${i.market}/${encodeURIComponent(i.code)}`, 0.6, "hourly", now)),
    ...ALL_SECURITIES.filter((s) => codes.has(s.market)).flatMap((s) => entry(`/stock/${s.market}/${encodeURIComponent(s.symbol)}`, s.market === "EGX" ? 0.8 : 0.7, "hourly", now)),
    ...LEGAL_SLUGS.flatMap((d) => entry(`/legal/${d}`, 0.2, "yearly")),
  ];
}
