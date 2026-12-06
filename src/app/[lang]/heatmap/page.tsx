import { demoHidden } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { pageMeta } from "@/lib/seo";
import { Heatmap } from "@/components/Heatmap";
import { getAllQuotes } from "@/lib/data/repo";
import { getI18n } from "@/lib/i18n/server";
import { enabledMarkets } from "@/lib/markets/calendar";
import { USD_PER } from "@/lib/screener";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/heatmap", locale, t("heatmap.title"), t("seo.heatmap")); }

const CCY: Record<string, string> = { EGX: "EGP", TASI: "SAR", ADX: "AED", DFM: "AED", QSE: "QAR", BK: "KWD", BHB: "BHD", MSX: "OMR" };

export default async function HeatmapPage() {
  const { t } = await getI18n();
  if (demoHidden()) return <div className="flex flex-col gap-4"><h1>{t("heatmap.title")}</h1><ComingSoon t={t} kind="feature" /></div>;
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
