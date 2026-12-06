import { demoHidden } from "@/lib/data/provider";
import Link from "@/components/ui/Link";
import { HEATMAP_MARKETS, tvHeatmapSource } from "@/components/tradingview/config";
import { TVHeatmap } from "@/components/tradingview/widgets";
import { pageMeta } from "@/lib/seo";
import { Heatmap } from "@/components/Heatmap";
import { getAllQuotes } from "@/lib/data/repo";
import { getI18n } from "@/lib/i18n/server";
import { enabledMarkets } from "@/lib/markets/calendar";
import { USD_PER } from "@/lib/screener";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/heatmap", locale, t("heatmap.title"), t("seo.heatmap")); }

const CCY: Record<string, string> = { EGX: "EGP", TASI: "SAR", ADX: "AED", DFM: "AED", QSE: "QAR", BK: "KWD", BHB: "BHD", MSX: "OMR" };

export default async function HeatmapPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { t, locale } = await getI18n();
  if (demoHidden()) {
    const sp = await searchParams;
    const m = (HEATMAP_MARKETS as readonly string[]).includes(sp.m ?? "") ? sp.m! : "EGX";
    return (
      <div className="flex flex-col gap-4">
        <h1>{t("heatmap.title")}</h1>
        <div className="flex flex-wrap gap-1">
          {HEATMAP_MARKETS.map((c) => {
            const mk = enabledMarkets().find((x) => x.code === c);
            return <Link key={c} href={`/heatmap?m=${c}`} scroll={false} aria-current={c === m ? "true" : undefined} className={`chip !text-[13px] !py-1 min-h-11 inline-flex items-center ${c === m ? "!text-brand !border-brand" : ""}`}>{locale === "ar" ? mk?.nameAr : mk?.nameEn}</Link>;
          })}
        </div>
        <div className="card p-2"><TVHeatmap key={m} source={tvHeatmapSource(m)!} height={640} /></div>
      </div>
    );
  }
  const rows = await getAllQuotes();
  return (
    <div className="flex flex-col gap-4">
      <h1>{t("heatmap.title")}</h1>
      <div className="card p-4">
        <Heatmap
          allowAll height={620}
          markets={enabledMarkets().map((m) => ({ code: m.code, nameAr: m.nameAr, nameEn: m.nameEn }))}
          items={rows.map((r) => ({ market: r.market, symbol: r.symbol, nameAr: r.nameAr, nameEn: r.nameEn, changePct: r.changePct, sector: r.sector, weight: r.marketCap * (USD_PER[CCY[r.market]!] ?? 1) }))}
        />
      </div>
    </div>
  );
}
