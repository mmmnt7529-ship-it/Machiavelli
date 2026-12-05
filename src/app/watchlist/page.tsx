import { WatchlistClient } from "@/components/WatchlistClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("watchlist.title") }; }
export default async function Page() {
  const { t } = await getI18n();
  return <div className="flex flex-col gap-4"><h1>{t("watchlist.title")}</h1><WatchlistClient /></div>;
}
