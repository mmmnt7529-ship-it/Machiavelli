import { Num } from "@/components/ui/primitives";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t } = await getI18n(); return { title: t("pricing.title") }; }

const TIERS = [
  { key: "free", price: 0, features: ["f1", "f2", "f3"] },
  { key: "pro", price: 199, features: ["p1", "p2", "p3", "p4"], featured: true },
  { key: "prince", price: 449, features: ["k1", "k2", "k3"] },
] as const;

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
      <div className="grid md:grid-cols-3 gap-4">
        {TIERS.map((tier) => (
          <section key={tier.key} className={`card p-6 flex flex-col gap-4 ${"featured" in tier ? "!border-brand" : ""}`}>
            <h2>{t(`pricing.${tier.key}`)}</h2>
            <p className="flex items-baseline gap-2"><Num className="text-[32px] text-brand">{tier.price}</Num><span className="text-text-2">{t("currency.EGP")} / {t("pricing.perMonth")}</span></p>
            <ul className="flex flex-col gap-2 text-[14px]">
              {tier.features.map((f) => <li key={f} className="flex gap-2"><span aria-hidden className="text-brand">—</span>{t(`pricing.features.${f}`)}</li>)}
            </ul>
            <button className={`btn mt-auto ${"featured" in tier ? "btn-brand" : ""}`} disabled={tier.key !== "free"} aria-disabled={tier.key !== "free"}>
              {tier.key === "free" ? t("pricing.current") : `${t("pricing.choose")} · ${t("pricing.soon")}`}
            </button>
          </section>
        ))}
      </div>
      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("pricing.payWith")}</h2>
        <div className="flex flex-wrap gap-2">{pay.map((p) => <span key={p} className="chip">{t(`pricing.${p}`)}</span>)}</div>
        <p className="text-[13px] text-text-2">{t("pricing.note")}</p>
      </section>
    </div>
  );
}
