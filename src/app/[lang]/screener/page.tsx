import { pageMeta } from "@/lib/seo";
import { ScreenerClient } from "@/components/ScreenerClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/screener", locale, t("screener.title"), t("seo.screener")); }

export default async function ScreenerPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-4">
      <h1>{t("screener.title")}</h1>
      <ScreenerClient />
    </div>
  );
}
