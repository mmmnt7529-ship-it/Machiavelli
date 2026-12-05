import { NOINDEX } from "@/lib/seo";
import { AlertsClient } from "@/components/AlertsClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("alerts.title"), ...NOINDEX }; }
export default async function Page({ searchParams }: { searchParams: Promise<{ market?: string; symbol?: string }> }) {
  const { t } = await getI18n();
  const sp = await searchParams;
  return (
    <div className="flex flex-col gap-4">
      <h1>{t("alerts.title")}</h1><p className="text-[13px] text-text-2">{t("legal.trackingOnly.alerts")}</p>
      <AlertsClient preset={sp.market && sp.symbol ? { market: sp.market, symbol: sp.symbol } : undefined} />
    </div>
  );
}
