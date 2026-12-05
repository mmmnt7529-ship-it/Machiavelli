import { pageMeta } from "@/lib/seo";
import { CompareClient } from "@/components/CompareClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/compare", locale, t("compare.title"), t("seo.compare")); }
export default async function ComparePage() {
  const { t } = await getI18n();
  return <div className="flex flex-col gap-4"><h1>{t("compare.title")}</h1><CompareClient /></div>;
}
