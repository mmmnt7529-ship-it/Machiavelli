import Link from "@/components/ui/Link";
import { getI18n } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seo";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("offline.title"), ...NOINDEX }; }

/** Shown by the service worker when there is no network and the page was never visited. */
export default async function OfflinePage() {
  const { t } = await getI18n();
  return (
    <div className="card p-8 max-w-xl mx-auto flex flex-col gap-3 items-center text-center">
      <h1>{t("offline.title")}</h1>
      <p className="text-text-2">{t("offline.body")}</p>
      <Link href="/" className="btn btn-brand min-h-11">{t("offline.retry")}</Link>
    </div>
  );
}
