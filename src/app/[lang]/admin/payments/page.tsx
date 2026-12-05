import { PaymentsAdminClient } from "@/components/PaymentsAdminClient";
import Link from "@/components/ui/Link";
import { getI18n } from "@/lib/i18n/server";

export const metadata = { robots: { index: false } };

export default async function Page() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-4">
      <nav className="text-[13px] text-text-2"><Link href="/admin" className="hover:text-brand">{t("logos.back")}</Link></nav>
      <h1>{t("payadmin.title")}</h1>
      <PaymentsAdminClient fawryReady={!!(process.env.FAWRY_MERCHANT_CODE && process.env.FAWRY_SECURE_KEY)} />
    </div>
  );
}
