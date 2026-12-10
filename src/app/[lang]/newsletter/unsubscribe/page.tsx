import { NewsletterAction } from "@/components/NewsletterClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("newsletter.unsubscribeTitle"), robots: { index: false } };
}

export default async function Page() {
  const { t } = await getI18n();
  return (
    <div className="max-w-md mx-auto flex flex-col gap-4 py-8">
      <h1>{t("newsletter.unsubscribeTitle")}</h1>
      <NewsletterAction kind="unsubscribe" />
    </div>
  );
}
