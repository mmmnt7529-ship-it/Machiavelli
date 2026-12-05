import Link from "@/components/ui/Link";
import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { formatCompact } from "@/lib/format";
import type { Locale, TFn } from "@/lib/i18n";
import { getMarket } from "@/lib/markets/calendar";
import type { Row } from "@/lib/data/repo";
import { Change, Price } from "./ui/primitives";

export function QuoteTable({ rows, locale, t, cols = ["price", "changePct", "value"] }: { rows: Row[]; locale: Locale; t: TFn; cols?: ("price" | "changePct" | "value" | "volume" | "marketCap" | "sector")[] }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>{t("common.name")}</th>
            {cols.includes("sector") && <th>{t("common.sector")}</th>}
            {cols.includes("price") && <th className="n">{t("common.price")}</th>}
            {cols.includes("changePct") && <th className="n">{t("common.changePct")}</th>}
            {cols.includes("value") && <th className="n">{t("common.value")}</th>}
            {cols.includes("volume") && <th className="n">{t("common.volume")}</th>}
            {cols.includes("marketCap") && <th className="n">{t("common.marketCap")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const m = getMarket(r.market);
            return (
              <tr key={`${r.market}:${r.symbol}`}>
                <td className="max-w-[220px]">
                  <Link href={`/stock/${r.market}/${encodeURIComponent(r.symbol)}`} className="flex items-center gap-2 leading-tight min-w-0">
                    <CompanyLogo market={r.market} symbol={r.symbol} nameAr={r.nameAr} nameEn={r.nameEn} size={32} />
                    <span className="flex flex-col min-w-0">
                      <span className="truncate">{locale === "ar" ? r.nameAr : r.nameEn}</span>
                      <bdi dir="ltr" className="num text-[12px] text-text-2">{r.symbol}</bdi>
                    </span>
                  </Link>
                </td>
                {cols.includes("sector") && <td className="text-text-2 whitespace-nowrap">{t(`sectors.${r.sector}`)}</td>}
                {cols.includes("price") && <td className="n" title={`${r.source} · ${r.asOf}`}><Price value={r.price} market={m} locale={locale} /></td>}
                {cols.includes("changePct") && <td className="n"><Change pct={r.changePct} locale={locale} /></td>}
                {cols.includes("value") && <td className="n">{formatCompact(r.value, locale)}</td>}
                {cols.includes("volume") && <td className="n">{formatCompact(r.volume, locale)}</td>}
                {cols.includes("marketCap") && <td className="n">{formatCompact(r.marketCap, locale)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
