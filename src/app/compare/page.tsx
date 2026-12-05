import { CompareClient } from "@/components/CompareClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("compare.title") }; }
export default async function ComparePage() {
  const { t } = await getI18n();
  return <div className="flex flex-col gap-4"><h1>{t("compare.title")}</h1><CompareClient /></div>;
}
