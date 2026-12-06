import { demoHidden } from "@/lib/data/provider";
import { RealScreener } from "@/components/tradingview/RealScreener";
import type { Screen } from "@/components/tradingview/config";
import { pageMeta } from "@/lib/seo";
import { ScreenerClient } from "@/components/ScreenerClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/screener", locale, t("screener.title"), t("seo.screener")); }

export default async function ScreenerPage({ searchParams }: { searchParams: Promise<{ m?: string; s?: string }> }) {
  const { t, locale } = await getI18n();
  if (demoHidden()) {
    const sp = await searchParams;
    return <div className="flex flex-col gap-4"><h1>{t("screener.title")}</h1><RealScreener t={t} locale={locale} market={sp.m ?? "EGX"} screen={(sp.s ?? "general") as Screen} base="/screener" /></div>;
  }
  return (
    <div className="flex flex-col gap-4">
      <h1>{t("screener.title")}</h1>
      <ScreenerClient />
    </div>
  );
}
