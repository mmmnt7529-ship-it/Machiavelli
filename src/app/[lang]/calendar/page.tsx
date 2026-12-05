import { pageMeta } from "@/lib/seo";
import Link from "@/components/ui/Link";
import { MarketFilter } from "@/components/MarketFilter";
import { Num } from "@/components/ui/primitives";
import { getEvents } from "@/lib/events";
import { getI18n } from "@/lib/i18n/server";
import { getMarket } from "@/lib/markets/calendar";
import type { MarketCode } from "@/lib/markets/types";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/calendar", locale, t("calendar.title"), t("seo.calendar")); }

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const market = getMarket(sp.m ?? "")?.code as MarketCode | undefined;
  const events = await getEvents({ market });
  const byDate = new Map<string, typeof events>();
  for (const e of events) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const fmtDay = (d: string) => new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h1>{t("calendar.title")}</h1><span className="text-text-2 text-[13px]">{t("calendar.next45")}</span></div>
      <MarketFilter path="/calendar" current={market} allLabel={t("calendar.all")} locale={locale} />
      {events.length === 0 && <p className="text-text-2">{t("calendar.empty")}</p>}
      <ol className="flex flex-col gap-3">
        {[...byDate.entries()].map(([d, evs]) => (
          <li key={d} className="card p-0">
            <h2 className="!text-[15px] px-4 py-2 border-b border-line flex justify-between"><span>{fmtDay(d)}</span><Num className="text-text-2">{d}</Num></h2>
            <ul>
              {evs.map((e) => (
                <li key={e.id} className="px-4 py-2 flex flex-wrap gap-3 items-center border-b border-line last:border-0">
                  <span className={`chip ${e.kind === "holiday" ? "chip-warn" : e.kind === "earnings" ? "chip-info" : ""}`}>{t(`calendar.${e.kind}`)}</span>
                  <span className="chip">{e.market}</span>
                  {e.symbol ? <Link href={`/stock/${e.market}/${e.symbol}`}>{locale === "ar" ? e.titleAr : e.titleEn}</Link> : <span>{locale === "ar" ? e.titleAr : e.titleEn}</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
