import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { CookieSettingsButton } from "@/components/ConsentBanner";
import { LEGAL_VERSION } from "@/lib/compliance";
import { providerName } from "@/lib/data/provider";
import { pageMeta } from "@/lib/seo";
import { getI18n } from "@/lib/i18n/server";
import { LEGAL, LEGAL_SLUGS, type LegalSlug } from "@/lib/legal/content";
import { enabledMarkets } from "@/lib/markets/calendar";

type P = { params: Promise<{ doc: string }> };

export function generateStaticParams() {
  return LEGAL_SLUGS.map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { doc } = await params;
  const { locale } = await getI18n();
  const d = LEGAL[doc as LegalSlug];
  return d ? pageMeta(`/legal/${doc}`, locale, d.title[locale], d.summary[locale]) : {};
}

export default async function LegalPage({ params }: P) {
  const { doc } = await params;
  const { t, locale } = await getI18n();
  const d = LEGAL[doc as LegalSlug];
  if (!d) notFound();
  const contact = process.env.CONTACT_EMAIL;
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr] items-start">
      <nav aria-label={t("legal.nav")} className="card p-3 flex flex-col gap-1 text-[14px] lg:sticky lg:top-20">
        {LEGAL_SLUGS.map((s) => (
          <Link key={s} href={`/legal/${s}`} aria-current={s === doc ? "page" : undefined}
            className={`px-2 py-2 rounded min-h-11 flex items-center ${s === doc ? "bg-surface-2 text-brand" : "text-text-2"}`}>
            {LEGAL[s].title[locale]}
          </Link>
        ))}
      </nav>
      <article className="card p-5 lg:p-8 flex flex-col gap-5 max-w-[820px]">
        <header className="flex flex-col gap-2">
          <h1>{d.title[locale]}</h1>
          <p className="text-[15px] leading-7">{d.summary[locale]}</p>
          <p className="text-[12px] text-text-3">{t("legal.version")} <bdi className="num">{LEGAL_VERSION}</bdi></p>
        </header>
        {d.sections.map((sec) => (
          <section key={sec.h.en} className="flex flex-col gap-2">
            <h2 className="!text-[18px]">{sec.h[locale]}</h2>
            {sec.p[locale].map((p) => <p key={p} className="leading-7 text-text-2">{p}</p>)}
          </section>
        ))}
        {doc === "data-sources" && (
          <section className="flex flex-col gap-2">
            <h2 className="!text-[18px]">{t("legal.delays")}</h2>
            <p className="text-text-2">{t("common.source")}: {providerName(locale)}</p>
            <div className="overflow-x-auto">
              <table className="tbl w-full text-[14px]">
                <thead><tr><th>{t("legal.market")}</th><th>{t("legal.delay")}</th><th>{t("legal.timezone")}</th></tr></thead>
                <tbody>
                  {enabledMarkets().map((m) => (
                    <tr key={m.code}>
                      <td>{locale === "ar" ? m.nameAr : m.nameEn} <span className="text-text-3">({m.code})</span></td>
                      <td>{m.delayMinutes > 0 ? t("common.delayed", { n: m.delayMinutes }) : t("common.realtime")}</td>
                      <td><bdi dir="ltr">{m.timezone}</bdi></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {doc === "cookies" && <CookieSettingsButton className="btn self-start min-h-11" />}
        <footer className="border-t border-line pt-4 text-[13px] text-text-2">
          {contact ? <>{t("legal.contact")} <a className="underline" href={`mailto:${contact}`}>{contact}</a></> : t("legal.contactAccount")}
        </footer>
      </article>
    </div>
  );
}
