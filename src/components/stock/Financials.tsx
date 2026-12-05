"use client";

import { useState } from "react";
import type { Fundamentals, StatementLine } from "@/lib/data/types";
import { formatCompact } from "@/lib/format";
import { usePrefs } from "../providers";

function MiniBars({ values }: { values: number[] }) {
  const max = Math.max(...values.map(Math.abs), 1);
  return (
    <svg width="72" height="22" viewBox="0 0 72 22" aria-hidden style={{ direction: "ltr" }}>
      {values.map((v, i) => {
        const h = (Math.abs(v) / max) * 20;
        const w = 72 / values.length - 3;
        return <rect key={i} x={i * (72 / values.length)} y={22 - h} width={w} height={h} rx={1} fill={v >= 0 ? "var(--info)" : "var(--down)"} opacity={0.4 + (0.6 * (i + 1)) / values.length} />;
      })}
    </svg>
  );
}

export function Financials({ f }: { f: Fundamentals }) {
  const { t, prefs } = usePrefs();
  const [tab, setTab] = useState<"income" | "balance" | "cashflow">("income");
  const [period, setPeriod] = useState<"annual" | "quarterly">("annual");
  const lines: StatementLine[] = f[tab][period];
  const periods = lines[0]?.values.map((v) => v.period) ?? [];
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        <div className="seg">
          {(["income", "balance", "cashflow"] as const).map((x) => (
            <button key={x} aria-pressed={tab === x} onClick={() => setTab(x)}>{t(`stock.${x}`)}</button>
          ))}
        </div>
        <div className="seg">
          {(["annual", "quarterly"] as const).map((x) => (
            <button key={x} aria-pressed={period === x} onClick={() => setPeriod(x)}>{t(`stock.${x}`)}</button>
          ))}
        </div>
        <span className="chip ms-auto">{f.currency}</span>
      </div>
      <div className="relative overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th />
              {periods.map((p) => <th key={p} className="n">{p}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.key}>
                <td className="whitespace-nowrap">{t(`lines.${l.key}`)}</td>
                {l.values.map((v) => <td key={v.period} className="n" title={`${f.source} · ${f.asOf}`}>{formatCompact(v.value, prefs.locale)}</td>)}
                <td><MiniBars values={l.values.map((v) => v.value)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
