"use client";

import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/format";
import { formatTime } from "@/lib/markets/time";
import { TRADING_STATUSES, useLive, useMarketStatus, usePrefs } from "../providers";

/**
 * "متأخر 15 د" badge, countdown to next refresh, last update in market time,
 * and the yellow bar when the last refresh failed.
 */
/** Puts a time value into localized text, isolated and in mono digits. */
export function TimeText({ text, value }: { text: string; value: string }) {
  const [a, b] = text.split("\u0000");
  return <>{a}<bdi dir="ltr" className="num">{value}</bdi>{b}</>;
}

export function LiveStatus({
  market, timezone, cityAr, cityEn, delayMinutes, asOf, source, compact = false,
}: { market: string; timezone: string; cityAr: string; cityEn: string; delayMinutes: number; asOf: string | null; source?: string; compact?: boolean }) {
  const { t, prefs } = usePrefs();
  const live = useLive();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const u = live.updates[market];
  const st = useMarketStatus()[market];
  // Refreshes run only while the market trades (or is an index of one).
  const trading = st ? TRADING_STATUSES.has(st.status) : null;
  const tz = prefs.tz === "user" ? Intl.DateTimeFormat().resolvedOptions().timeZone : timezone;
  const city = prefs.tz === "user" ? "" : prefs.locale === "ar" ? cityAr : cityEn;
  const lastIso = (u?.ok ? u.asOf : null) ?? asOf;
  const last = lastIso ? formatTime(new Date(lastIso), tz, prefs.locale) : "—";
  const failed = u && !u.ok;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-2">
        <span className="chip chip-warn">{delayMinutes > 0 ? t("common.delayed", { n: delayMinutes }) : t("common.realtime")}</span>
        {source && <span>{t("common.source")}: {source}</span>}
        {!compact && (
          <span>
            {city ? t("common.lastUpdate", { time: last, city }) : `${t("common.lastUpdate", { time: last, city: "" }).trim()}`}
          </span>
        )}
        <span suppressHydrationWarning>
          {now == null || trading == null ? "" : trading
            ? <TimeText text={t("common.nextUpdate", { t: "\u0000" })} value={formatDuration(live.nextRunAt - now)} />
            : t("common.updatesPaused")}
        </span>
      </div>
      {failed && (
        <div role="status" className="text-[13px] px-3 py-1.5 rounded border" style={{ color: "var(--warn)", borderColor: "color-mix(in srgb, var(--warn) 45%, transparent)", background: "color-mix(in srgb, var(--warn) 10%, transparent)" }}>
          {t("common.updateFailed", { time: last })}
        </div>
      )}
    </div>
  );
}

/** Market status chip that stays correct on statically cached pages. */
export function StatusChip({ market, initial }: { market: string; initial: string }) {
  const { t } = usePrefs();
  const st = useMarketStatus()[market];
  return <span className="chip">{t(`status.${st?.status ?? initial}`)}</span>;
}
