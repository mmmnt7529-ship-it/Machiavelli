import { demoHidden } from "@/lib/data/provider";
import { RealWatchlist } from "@/components/tradingview/RealWatchlist";
import { NOINDEX } from "@/lib/seo";
import { WatchlistClient } from "@/components/WatchlistClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("watchlist.title"), ...NOINDEX }; }
export default async function Page() {
  const { t } = await getI18n();
  if (demoHidden()) return <div className="flex flex-col gap-4"><h1>{t("watchlist.title")}</h1><RealWatchlist /></div>;
  return <div className="flex flex-col gap-4"><h1>{t("watchlist.title")}</h1><p className="text-[13px] text-text-2">{t("legal.trackingOnly.watchlist")}</p><WatchlistClient /></div>;
}
