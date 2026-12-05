import Link from "@/components/ui/Link";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="card p-10 flex flex-col gap-3 items-center text-center max-w-xl mx-auto mt-10">
      <h1>{t("notFound.title")}</h1>
      <p className="text-text-2">{t("notFound.body")}</p>
      <Link className="btn btn-brand" href="/">{t("notFound.home")}</Link>
    </div>
  );
}
