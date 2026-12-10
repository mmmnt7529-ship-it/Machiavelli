import { NewsletterAction } from "@/components/NewsletterClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("newsletter.confirmTitle"), robots: { index: false } };
}

export default async function Page() {
  const { t } = await getI18n();
  return (
    <div className="max-w-md mx-auto flex flex-col gap-4 py-8">
      <h1>{t("newsletter.confirmTitle")}</h1>
      <NewsletterAction kind="confirm" />
    </div>
  );
}
