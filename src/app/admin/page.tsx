import { AdminClient } from "@/components/AdminClient";
import { getI18n } from "@/lib/i18n/server";

export const metadata = { robots: { index: false } };
export default async function Page() {
  const { t } = await getI18n();
  return <div className="flex flex-col gap-4"><h1>{t("admin.title")}</h1><AdminClient /></div>;
}
