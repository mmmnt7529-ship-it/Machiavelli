import { pageMeta } from "@/lib/seo";
import { DuoBanner, PricingTable } from "@/components/PricingTable";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/pricing", locale, t("pricing.title"), t("seo.pricing")); }

export default async function PricingPage() {
  const { t } = await getI18n();
  const pay = ["fawry", "vodafone", "orange", "instapay"] as const;
  return (
    <div className="flex flex-col gap-6">
      <header className="relative overflow-hidden card p-8 text-center flex flex-col gap-2 items-center">
        <div aria-hidden className="pattern-layer pattern-star" />
        <h1 className="relative">{t("pricing.title")}</h1>
        <p className="relative text-text-2">{t("pricing.tagline")}</p>
      </header>
      <DuoBanner />
      <PricingTable />
      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("pricing.payWith")}</h2>
        <div className="flex flex-wrap gap-2">{pay.map((p) => <span key={p} className="chip">{t(`pricing.${p}`)}</span>)}</div>
        <p className="text-[13px] text-text-2">{t("pricing.note")}</p>
        <p className="text-[13px] text-text-2">{t("pricing.trackingOnly")}</p>
      </section>
    </div>
  );
}
