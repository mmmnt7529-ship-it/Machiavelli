import { NewsletterSignup } from "@/components/NewsletterClient";
import { getI18n } from "@/lib/i18n/server";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata() {
  const { t, locale } = await getI18n();
  return pageMeta("/newsletter", locale, t("newsletter.title"), t("newsletter.pitch"));
}

export default async function Page() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <h1>{t("newsletter.pageTitle")}</h1>
      <p className="text-text-2">{t("newsletter.pageIntro")}</p>
      <NewsletterSignup />
      <p className="text-[13px] text-text-2">{t("newsletter.footnote")}</p>
    </div>
  );
}
