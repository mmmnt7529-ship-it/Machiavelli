import { demoHidden } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { NOINDEX } from "@/lib/seo";
import { PortfolioClient } from "@/components/PortfolioClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("portfolio.title"), ...NOINDEX }; }
export default async function Page() {
  const { t } = await getI18n();
  if (demoHidden()) return <div className="flex flex-col gap-4"><h1>{t("portfolio.title")}</h1><ComingSoon t={t} kind="feature" /></div>;
  return <div className="flex flex-col gap-4"><h1>{t("portfolio.title")}</h1><p className="text-[13px] text-text-2">{t("legal.trackingOnly.portfolio")}</p><PortfolioClient /></div>;
}
