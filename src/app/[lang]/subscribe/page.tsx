import { SubscribeClient } from "@/components/SubscribeClient";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("subscribe.title"), robots: { index: false } };
}

export default async function Page() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <h1>{t("subscribe.title")}</h1>
      <p className="text-text-2">{t("subscribe.intro")}</p>
      <SubscribeClient />
      <p className="text-[13px] text-text-2">{t("subscribe.trackingOnly")}</p>
    </div>
  );
}
