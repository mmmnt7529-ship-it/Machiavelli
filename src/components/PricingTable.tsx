"use client";

import Link from "@/components/ui/Link";
import { useAccount } from "@/lib/client/account";
import type { Limits } from "@/lib/plans";
import { usePrefs } from "./providers";

type T = (k: string, v?: Record<string, string | number>) => string;

/** One cell per plan, worded from the live limits (admin-editable). */
function rows(t: T, f: Limits, p: Limits): [string, string, string][] {
  const n = (v: number | null, s: (n: number) => string) => (v == null ? t("pricing.unlimited") : s(v));
  return [
    ["indicators", n(f.indicators, (x) => t("pricing.v.indicatorsN", { n: x })), n(p.indicators, (x) => t("pricing.v.indicatorsN", { n: x }))],
    ["drawings", f.drawings ? t("pricing.yes") : t("pricing.no"), p.drawings ? t("pricing.yes") : t("pricing.no")],
    ["reading", f.readingFull ? t("pricing.v.full") : t("pricing.v.summary"), p.readingFull ? t("pricing.v.full") : t("pricing.v.summary")],
    ["ask", t("pricing.v.askN", { n: f.askPerDay }), t("pricing.v.askN", { n: p.askPerDay })],
    ["screener", f.screenerText ? t("pricing.v.allFilters") : t("pricing.v.basic"), p.screenerText ? t("pricing.v.allFilters") : t("pricing.v.basic")],
    ["watchlists",
      f.watchlists == null ? t("pricing.unlimited") : t("pricing.v.listsN", { lists: f.watchlists, items: f.watchlistItems ?? "∞" }),
      p.watchlists == null ? t("pricing.unlimited") : t("pricing.v.listsN", { lists: p.watchlists, items: p.watchlistItems ?? "∞" })],
    ["alerts", n(f.alerts, (x) => t("pricing.v.alertsN", { n: x })), p.alerts == null ? t("pricing.v.alertsAll") : t("pricing.v.alertsN", { n: p.alerts })],
    ["portfolio", f.portfolio ? t("pricing.yes") : t("pricing.no"), p.portfolio ? t("pricing.yes") : t("pricing.no")],
    ["financials", t(f.financialExport ? "pricing.v.yearsExport" : "pricing.v.years", { n: f.financialYears }), t(p.financialExport ? "pricing.v.yearsExport" : "pricing.v.years", { n: p.financialYears })],
    ["ads", f.ads ? t("pricing.v.lightAds") : t("pricing.v.noAds"), p.ads ? t("pricing.v.lightAds") : t("pricing.v.noAds")],
  ];
}

export function PricingTable() {
  const { t, prefs } = usePrefs();
  const a = useAccount();
  if (!a) return <div className="card p-6 min-h-96" aria-busy="true" />;
  const fmt = new Intl.NumberFormat(prefs.locale === "ar" ? "ar-EG-u-nu-latn" : "en-US");
  const ccy = t("currency.EGP");
  const pro = a.plan === "pro";
  return (
    <div className="card overflow-x-auto relative">
      <table className="tbl">
        <caption className="sr-only">{t("pricing.title")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("pricing.feature")}</th>
            <th scope="col" className="!text-[16px]">{t("pricing.free")}<div className="text-[22px] text-text font-semibold"><bdi className="num">0</bdi> <span className="text-[13px] text-text-2 font-normal">{ccy}</span></div></th>
            <th scope="col" className="!text-[16px] !text-brand">{t("pricing.pro")}
              <div className="text-[22px] text-text font-semibold"><bdi className="num">{fmt.format(a.prices.monthly)}</bdi> <span className="text-[13px] text-text-2 font-normal">{ccy} {t("pricing.perMonth")}</span></div>
              <div className="text-[13px] text-text-2 font-normal">{t("pricing.or")} <bdi className="num">{fmt.format(a.prices.yearly)}</bdi> {ccy} {t("pricing.perYear")}</div>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows(t, a.freeLimits, a.proLimits).map(([k, f, p]) => (
            <tr key={k}><th scope="row" className="!text-text !font-normal">{t(`pricing.rows.${k}`)}</th><td className="text-text-2">{f}</td><td>{p}</td></tr>
          ))}
          <tr>
            <td />
            <td>{!pro && <span className="chip">{t("pricing.current")}</span>}</td>
            <td><Link href="/subscribe" className="btn btn-brand min-h-11">{pro ? t("pricing.renew") : t("pricing.choose")}</Link>{pro && <span className="chip ms-2">{t("pricing.current")}</span>}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
