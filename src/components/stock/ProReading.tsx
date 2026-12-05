"use client";

import { useEffect, useState } from "react";
import { usePrefs } from "@/components/providers";
import { Prose } from "@/components/ui/Prose";
import { ProLock } from "@/components/ui/ProLock";
import { Num } from "@/components/ui/primitives";
import { Term } from "@/components/ui/Term";
import type { Reading } from "@/lib/ai/reading";
import { useAccount } from "@/lib/client/account";
import { formatNumber } from "@/lib/format";

/**
 * The paid half of the reading (levels + three scenarios). Not in the cached
 * page HTML: fetched from /api/reading, which only returns it to Pro users.
 */
export function ProReading({ market, symbol }: { market: string; symbol: string }) {
  const { t, prefs } = usePrefs();
  const account = useAccount();
  const [r, setR] = useState<(Reading & { full: boolean }) | null>(null);
  const L = prefs.locale;
  const pro = account?.limits.readingFull;

  useEffect(() => {
    if (!pro) return;
    fetch(`/api/reading?market=${market}&symbol=${encodeURIComponent(symbol)}&locale=${L}`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : null)).then(setR).catch(() => {});
  }, [pro, market, symbol, L]);

  if (!account) return null;
  if (!pro) return <ProLock text={t("lock.readingFull")} />;
  if (!r?.full) return <p className="text-text-2 text-[14px]" aria-busy="true">{t("lock.loading")}</p>;

  const s = r.snapshot;
  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-2 gap-3 text-[14px]">
        <div><dt className="text-text-2 text-[12px]"><Term k="support">{t("ai.support")}</Term></dt><dd className="text-info">{s.support.map((x, i) => <Num key={i} className="me-2">{formatNumber(x, L, 2)}</Num>)}</dd></div>
        <div><dt className="text-text-2 text-[12px]"><Term k="resistance">{t("ai.resistance")}</Term></dt><dd className="text-info">{s.resistance.map((x, i) => <Num key={i} className="me-2">{formatNumber(x, L, 2)}</Num>)}</dd></div>
      </dl>
      <div>
        <h3 className="!text-[16px] mb-2">{t("ai.scenarios")}</h3>
        <div className="grid md:grid-cols-3 gap-3">
          {(["bull", "base", "bear"] as const).map((k) => {
            const sc = r.scenarios[k];
            const tone = k === "bull" ? "var(--up)" : k === "bear" ? "var(--down)" : "var(--flat)";
            return (
              <div key={k} className="rounded border border-line p-3 flex flex-col gap-2" style={{ borderInlineStartColor: tone, borderInlineStartWidth: 3 }}>
                <div className="font-medium">{t(`ai.${k}`)}</div>
                <p className="text-[14px] text-text-2"><Prose text={sc.text} /></p>
                <div className="text-[13px]">
                  {t("ai.trigger")}:{" "}
                  <Num>{k === "base"
                    ? `${formatNumber(r.scenarios.base.trigger, L, 2)} – ${formatNumber(r.scenarios.base.triggerHigh, L, 2)}`
                    : `${k === "bull" ? ">" : "<"} ${formatNumber(sc.trigger, L, 2)}`}</Num>
                </div>
                <div className="text-[13px]">
                  {t("ai.invalidation")}:{" "}
                  <Num>{k === "base"
                    ? `${formatNumber(r.scenarios.base.trigger, L, 2)} / ${formatNumber(r.scenarios.base.triggerHigh, L, 2)}`
                    : `${k === "bull" ? "<" : ">"} ${formatNumber(sc.invalidation, L, 2)}`}</Num>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
