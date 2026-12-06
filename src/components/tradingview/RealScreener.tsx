import Link from "@/components/ui/Link";
import type { TFn } from "@/lib/i18n";
import { getMarket } from "@/lib/markets/calendar";
import { SCREENER_MARKETS, SCREENS, tvScreenerMarket, type Screen } from "./config";
import { TVScreener } from "./widgets";

/** Market and screen chips plus the TradingView screener: real data, every listed stock. Server component. */
export function RealScreener({ t, locale, market, screen, base }: { t: TFn; locale: "ar" | "en"; market: string; screen: Screen; base: string }) {
  const m = (SCREENER_MARKETS as readonly string[]).includes(market) ? market : "EGX";
  const s = (SCREENS as readonly string[]).includes(screen) ? screen : "general";
  const name = (c: string) => (c === "ADX" ? t("tv.uae") : (locale === "ar" ? getMarket(c)?.nameAr : getMarket(c)?.nameEn) ?? c);
  const href = (mm: string, ss: string) => `${base}?m=${mm}&s=${ss}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1" aria-label={t("common.market")}>
        {SCREENER_MARKETS.map((c) => (
          <Link key={c} href={href(c, s)} scroll={false} aria-current={c === m ? "true" : undefined} className={`chip !text-[13px] !py-1 min-h-11 inline-flex items-center ${c === m ? "!text-brand !border-brand" : ""}`}>{name(c)}</Link>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {SCREENS.map((c) => (
          <Link key={c} href={href(m, c)} scroll={false} aria-current={c === s ? "true" : undefined} className={`btn min-h-11 ${c === s ? "!border-brand text-brand" : ""}`}>{t(`tv.screens.${c}`)}</Link>
        ))}
      </div>
      <div className="card p-2">
        <TVScreener key={`${m}-${s}`} market={tvScreenerMarket(m)!} screen={s} height={720} />
      </div>
      <p className="text-[12px] text-text-2">{t("tv.screenerNote")}</p>
    </div>
  );
}
