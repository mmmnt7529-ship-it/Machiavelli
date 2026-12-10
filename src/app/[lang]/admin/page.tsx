import { AdminClient } from "@/components/AdminClient";
import Link from "@/components/ui/Link";
import { getI18n } from "@/lib/i18n/server";

export const metadata = { robots: { index: false } };
export default async function Page() {
  const { t } = await getI18n();
  return <div className="flex flex-col gap-4"><h1>{t("admin.title")}</h1><nav className="flex gap-2"><Link href="/admin/payments" className="btn btn-brand min-h-11">{t("payadmin.nav")}</Link><Link href="/admin/newsletter" className="btn min-h-11">{t("nladmin.nav")}</Link><Link href="/admin/logos" className="btn min-h-11">{t("logos.nav")}</Link></nav><AdminClient /></div>;
}
