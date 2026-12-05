import { NOINDEX } from "@/lib/seo";
import { AccountClient } from "@/components/AccountClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("account.title"), ...NOINDEX }; }
export default async function Page() {
  const { t } = await getI18n();
  return <div className="flex flex-col gap-4"><h1>{t("account.title")}</h1><AccountClient /></div>;
}
