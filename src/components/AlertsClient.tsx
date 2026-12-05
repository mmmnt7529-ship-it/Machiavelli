"use client";

import Link from "@/components/ui/Link";
import { useEffect, useState } from "react";
import { useStored, type AlertKind, type AlertRule } from "@/lib/client/store";
import { useAccount } from "@/lib/client/account";
import { useLive, usePrefs } from "./providers";
import { ProLock } from "./ui/ProLock";
import { SymbolPicker } from "./SymbolPicker";

const KINDS: AlertKind[] = ["price_above", "price_below", "change_pct", "unusual_volume", "sma_cross", "disclosure"];
const NEEDS_VALUE: AlertKind[] = ["price_above", "price_below", "change_pct", "unusual_volume"];

export function AlertsClient({ preset }: { preset?: { market: string; symbol: string } }) {
  const { t } = usePrefs();
  const live = useLive();
  const [rules, setRules, ready] = useStored<AlertRule[]>("mb:alerts", []);
  const [draft, setDraft] = useState<Partial<AlertRule>>({ ...preset, kind: "price_above", channels: ["site"] });
  const [toast, setToast] = useState<string | null>(null);
  const account = useAccount();
  const kindOk = (k: AlertKind) => !account || account.limits.alertKinds.includes(k);
  const active = rules.filter((r) => !r.triggeredAt).length;
  const full = account?.limits.alerts != null && active >= account.limits.alerts;

  // Re-evaluate after each 15-minute refresh.
  useEffect(() => {
    const pending = rules.filter((r) => !r.triggeredAt);
    if (!ready || !pending.length) return;
    fetch("/api/alerts/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rules: pending }) })
      .then((r) => r.json())
      .then((hits: { id: string; detail: string }[]) => {
        if (!hits.length) return;
        const now = new Date().toISOString();
        setRules((rs) => rs.map((r) => (hits.some((h) => h.id === r.id) ? { ...r, triggeredAt: now } : r)));
        for (const h of hits) {
          const r = rules.find((x) => x.id === h.id)!;
          const msg = `${r.market}:${r.symbol} · ${t(`alerts.${r.kind}`)} · ${h.detail}`;
          setToast(msg);
          if (r.channels.includes("push") && "Notification" in window && Notification.permission === "granted") new Notification(t("brand.full"), { body: `${msg}\n${t("legal.alertNote")}` });
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.version, ready]);

  const add = () => {
    if (!draft.market || !draft.symbol || !draft.kind || full || !kindOk(draft.kind)) return;
    if (NEEDS_VALUE.includes(draft.kind) && (draft.value == null || Number.isNaN(draft.value))) return;
    if (draft.channels?.includes("push") && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
    setRules([...rules, { id: crypto.randomUUID(), market: draft.market, symbol: draft.symbol, kind: draft.kind, value: draft.value, channels: draft.channels ?? ["site"], createdAt: new Date().toISOString() }]);
    setDraft({ kind: "price_above", channels: ["site"] });
  };

  return (
    <div className="flex flex-col gap-4">
      {toast && <div role="status" className="card p-3 border-info text-info flex justify-between">{toast}<button onClick={() => setToast(null)}>×</button></div>}
      <div className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[18px]">{t("alerts.new")}</h2>
        {draft.symbol ? <div className="num">{draft.market}:{draft.symbol} <button className="text-text-2" onClick={() => setDraft({ ...draft, market: undefined, symbol: undefined })}>×</button></div> : <SymbolPicker onPick={(h) => setDraft({ ...draft, market: h.market, symbol: h.symbol })} />}
        <div className="grid md:grid-cols-3 gap-2">
          <label className="flex flex-col text-[12px] text-text-2">{t("alerts.type")}
            <select className="input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as AlertKind })}>{KINDS.map((k) => <option key={k} value={k} disabled={!kindOk(k)}>{t(`alerts.${k}`)}{kindOk(k) ? "" : ` — ${t("lock.pro")}`}</option>)}</select>
          </label>
          {draft.kind && NEEDS_VALUE.includes(draft.kind) && (
            <label className="flex flex-col text-[12px] text-text-2">{draft.kind === "unusual_volume" ? "x" : draft.kind === "change_pct" ? "%" : t("common.price")}
              <input className="input num" type="number" step="any" value={draft.value ?? ""} onChange={(e) => setDraft({ ...draft, value: e.target.value === "" ? undefined : Number(e.target.value) })} placeholder={draft.kind === "unusual_volume" ? "3" : ""} />
            </label>
          )}
          <fieldset className="flex flex-col text-[12px] text-text-2">
            <legend>{t("alerts.channels")}</legend>
            <div className="flex gap-3 text-[14px] text-text">
              {(["site", "email", "push"] as const).map((c) => (
                <label key={c} className="flex gap-1 items-center"><input type="checkbox" checked={draft.channels?.includes(c) ?? false} onChange={() => setDraft({ ...draft, channels: draft.channels?.includes(c) ? draft.channels.filter((x) => x !== c) : [...(draft.channels ?? []), c] })} />{t(`alerts.${c}`)}</label>
              ))}
            </div>
          </fieldset>
        </div>
        {account && account.limits.alertKinds.length < KINDS.length && <ProLock compact text={t("lock.alertKinds")} />}
        {full
          ? <ProLock text={t("lock.alerts", { n: account?.limits.alerts ?? 0 })} />
          : <button className="btn btn-brand self-start min-h-11" onClick={add}>{t("common.add")}</button>}
      </div>
      {ready && rules.length === 0 && <p className="text-text-2">{t("alerts.empty")}</p>}
      <ul className="flex flex-col gap-2">
        {rules.map((r) => (
          <li key={r.id} className="card p-3 flex flex-wrap items-center gap-3 justify-between">
            <span><Link href={`/stock/${r.market}/${r.symbol}`} className="num">{r.market}:{r.symbol}</Link> · {t(`alerts.${r.kind}`)} {r.value != null && <bdi dir="ltr" className="num">{r.value}</bdi>}</span>
            <span className="flex gap-2 items-center text-[12px]">
              {r.channels.map((c) => <span key={c} className="chip">{t(`alerts.${c}`)}</span>)}
              {r.triggeredAt && <span className="chip chip-warn">{t("alerts.triggered")}</span>}
              <button className="text-text-2 hover:text-down" aria-label={t("common.delete")} onClick={() => setRules(rules.filter((x) => x.id !== r.id))}>×</button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
