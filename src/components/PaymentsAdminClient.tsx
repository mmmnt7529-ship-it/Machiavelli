"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PRICE_ALERT_KINDS, type Limits, type Plan } from "@/lib/plans";
import { refreshAccount } from "@/lib/client/account";
import { usePrefs } from "./providers";
import { CopyButton } from "./SubscribeClient";

interface AdminReq {
  id: string; reference: string; period: "monthly" | "yearly"; amount: number; currency: string; method: string; status: string;
  bundle?: "single" | "duo"; friendEmail?: string | null;
  rejectReason: string | null; senderNumber: string | null; transactionId: string | null; hasReceipt: boolean; gatewayRef: string | null;
  createdAt: string; email: string | null; reviewedBy: string | null;
}
interface Method { id: string; name_ar: string; name_en: string; kind: string; numbers: string[]; status: "available" | "soon" | "disabled" }
interface Data {
  requests: AdminReq[]; methods: Method[]; prices: { monthly: number; yearly: number; duoYearly: number };
  settings: { reviewHoursAr: string; reviewHoursEn: string; reminderDays: number };
  limits: Record<Plan, Limits>;
}

const TABS = ["pending_review", "awaiting_payment", "approved", "paid", "rejected", "all"] as const;
const TOKEN_KEY = "mb.adminToken";

export function PaymentsAdminClient({ fawryReady }: { fawryReady: boolean }) {
  const { t } = usePrefs();
  const [token, setToken] = useState("");
  // A signed-in admin needs no token; the field appears only when the API refuses this browser.
  const [needToken, setNeedToken] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending_review");
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setToken(sessionStorage.getItem(TOKEN_KEY) ?? ""); }, []);
  const headers = useMemo(() => ({ "x-admin-token": token }), [token]);

  const load = useCallback(async () => {
    const r = await fetch(`/api/admin/payments?status=${tab}`, { headers, cache: "no-store" });
    if (!r.ok) { if (r.status === 403) setNeedToken(true); setData(null); setMsg(t("payadmin.failed")); return; }
    setData(await r.json()); setMsg(null);
  }, [headers, tab, t]);
  useEffect(() => { void load(); }, [load]);

  const post = useCallback(async (body: object) => {
    const r = await fetch("/api/admin/payments", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setMsg(r.ok ? t("payadmin.saved") : t("payadmin.failed"));
    if (r.ok) await load();
    return r.ok;
  }, [headers, load, t]);

  return (
    <div className="flex flex-col gap-4">
      {(needToken || token) && (
        <label className="flex flex-col text-[12px] text-text-2 self-start">
        {t("admin.token")}
        <input className="input min-h-11" type="password" dir="ltr" value={token}
          onChange={(e) => { setToken(e.target.value); sessionStorage.setItem(TOKEN_KEY, e.target.value); }} />
      </label>
        )}
      {!fawryReady && <p className="chip chip-warn self-start !whitespace-normal">{t("payadmin.fawryOff")}</p>}

      <div role="tablist" className="flex flex-wrap gap-1">
        {TABS.map((s) => (
          <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)} className={`btn min-h-11 ${tab === s ? "!border-brand text-brand" : ""}`}>
            {t(`payadmin.tabs.${s}`)}
          </button>
        ))}
      </div>
      {msg && <p role="status" className="text-[14px] text-brand">{msg}</p>}

      <div className="flex flex-col gap-3">
        {data?.requests.length === 0 && <p className="text-text-2">{t("payadmin.empty")}</p>}
        {data?.requests.map((r) => <RequestCard key={r.id} r={r} methods={data.methods} headers={headers} post={post} />)}
      </div>

      {data && <Settings data={data} post={post} />}
      {data && <LimitsEditor initial={data.limits} post={post} />}
    </div>
  );
}

function RequestCard({ r, methods, headers, post }: { r: AdminReq; methods: Method[]; headers: Record<string, string>; post: (b: object) => Promise<boolean> }) {
  const { t, prefs } = usePrefs();
  const L = prefs.locale;
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [receipt, setReceipt] = useState<string | null>(null);
  const m = methods.find((x) => x.id === r.method);
  const ccy = L === "ar" && r.currency === "EGP" ? "ج.م" : r.currency;
  const when = new Intl.DateTimeFormat(L === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(r.createdAt));

  // Receipts are private: fetched with the admin header, shown from a blob URL.
  const showReceipt = async () => {
    const res = await fetch(`/api/payments/requests/${r.id}/receipt`, { headers });
    if (res.ok) setReceipt(URL.createObjectURL(await res.blob()));
  };
  const reject = async (e: FormEvent) => { e.preventDefault(); if (await post({ action: "reject", id: r.id, reason })) setRejecting(false); };

  return (
    <article className="card p-4 flex flex-col gap-3" aria-labelledby={`req-${r.id}`}>
      <header className="flex flex-wrap items-center gap-2">
        <h2 id={`req-${r.id}`} className="!text-[18px]"><bdi dir="ltr" className="num">{r.reference}</bdi></h2>
        <span className="chip">{t(`subscribe.status.${r.status}`)}</span>
        <span className="text-[14px] font-semibold"><bdi className="num">{r.amount}</bdi> {ccy} · {r.bundle === "duo" ? t("duo.title") : t(`subscribe.${r.period}`)}</span>
        {r.bundle === "duo" && r.friendEmail && <span className="text-[13px] text-text-2">{t("duo.withFriend")} <bdi dir="ltr">{r.friendEmail}</bdi></span>}
        <span className="text-[13px] text-text-2 ms-auto">{t("payadmin.created")} {when}</span>
      </header>
      <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[14px]">
        <div><dt className="text-[12px] text-text-2">{t("payadmin.customer")}</dt><dd><bdi dir="ltr">{r.email ?? "—"}</bdi></dd></div>
        <div><dt className="text-[12px] text-text-2">{t("subscribe.method")}</dt><dd>{m ? (L === "ar" ? m.name_ar : m.name_en) : r.method}{r.gatewayRef && <> · <bdi dir="ltr" className="num">{r.gatewayRef}</bdi></>}</dd></div>
        <div><dt className="text-[12px] text-text-2">{t("payadmin.sender")}</dt><dd><bdi dir="ltr" className="num">{r.senderNumber ?? "—"}</bdi></dd></div>
        <div><dt className="text-[12px] text-text-2">{t("payadmin.txn")}</dt><dd className="flex items-center gap-2"><bdi dir="ltr" className="num">{r.transactionId ?? "—"}</bdi>{r.transactionId && <CopyButton value={r.transactionId} label={t("payadmin.txn")} />}</dd></div>
      </dl>
      {r.hasReceipt ? (
        receipt
          ? <a href={receipt} target="_blank" rel="noreferrer" className="self-start">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={receipt} alt={`${t("payadmin.receipt")} ${r.reference}`} className="max-h-80 rounded border border-line" /></a>
          : <button className="btn self-start min-h-11" onClick={showReceipt}>{t("payadmin.receipt")}</button>
      ) : r.status === "pending_review" && <p className="text-[13px] text-text-2">{t("payadmin.noReceipt")}</p>}
      {r.reviewedBy && <p className="text-[12px] text-text-3">{t("payadmin.reviewed", { by: r.reviewedBy })}</p>}
      {r.rejectReason && <p className="text-[13px] text-down">{t("subscribe.rejectedBody", { reason: r.rejectReason })}</p>}

      {r.status === "pending_review" && (
        <>
          <p className="text-[13px] text-warn">{t("payadmin.checkHint", { amount: r.amount, ccy, sender: r.senderNumber ?? "", txn: r.transactionId ?? "" })}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-brand min-h-11" onClick={() => {
              if (confirm(t("payadmin.confirmApprove", { amount: r.amount, ccy, ref: r.reference }))) void post({ action: "approve", id: r.id });
            }}>{t("payadmin.approve")}</button>
            <button className="btn min-h-11" aria-expanded={rejecting} onClick={() => setRejecting((v) => !v)}>{t("payadmin.reject")}</button>
          </div>
          {rejecting && (
            <form onSubmit={reject} className="flex flex-wrap gap-2 items-end">
              <label className="flex flex-col gap-1 text-[12px] text-text-2 grow">{t("payadmin.reason")}
                <input className="input min-h-11" required minLength={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <button className="btn min-h-11 !text-down">{t("payadmin.sendReject")}</button>
            </form>
          )}
        </>
      )}
    </article>
  );
}

function Settings({ data, post }: { data: Data; post: (b: object) => Promise<boolean> }) {
  const { t, prefs } = usePrefs();
  const [prices, setPrices] = useState(data.prices);
  const [s, setS] = useState(data.settings);
  return (
    <div className="grid lg:grid-cols-2 gap-4 mt-4">
      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("payadmin.methods")}</h2>
        {data.methods.map((m) => <MethodRow key={m.id} m={m} post={post} locale={prefs.locale} />)}
      </section>
      <div className="flex flex-col gap-4">
        <form className="card p-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void post({ action: "prices", ...prices }); }}>
          <h2 className="!text-[16px]">{t("payadmin.prices")}</h2>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("payadmin.monthly")}
              <input className="input min-h-11 w-32 num" type="number" min={1} step="any" dir="ltr" value={prices.monthly} onChange={(e) => setPrices({ ...prices, monthly: Number(e.target.value) })} /></label>
            <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("payadmin.yearly")}
              <input className="input min-h-11 w-32 num" type="number" min={1} step="any" dir="ltr" value={prices.yearly} onChange={(e) => setPrices({ ...prices, yearly: Number(e.target.value) })} /></label>
            <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("duo.adminPrice")}
              <input className="input min-h-11 w-32 num" type="number" min={1} step="any" dir="ltr" value={prices.duoYearly} onChange={(e) => setPrices({ ...prices, duoYearly: Number(e.target.value) })} /></label>
          </div>
          <p className="text-[12px] text-text-2">{t("payadmin.pricesNote")}</p>
          <button className="btn btn-brand self-start min-h-11">{t("payadmin.save")}</button>
        </form>
        <form className="card p-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void post({ action: "settings", ...s }); }}>
          <h2 className="!text-[16px]">{t("payadmin.settings")}</h2>
          <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("payadmin.hoursAr")}
            <input className="input min-h-11" value={s.reviewHoursAr} onChange={(e) => setS({ ...s, reviewHoursAr: e.target.value })} /></label>
          <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("payadmin.hoursEn")}
            <input className="input min-h-11" dir="ltr" value={s.reviewHoursEn} onChange={(e) => setS({ ...s, reviewHoursEn: e.target.value })} /></label>
          <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("payadmin.reminderDays")}
            <input className="input min-h-11 w-24 num" type="number" min={1} max={30} dir="ltr" value={s.reminderDays} onChange={(e) => setS({ ...s, reminderDays: Number(e.target.value) })} /></label>
          <button className="btn btn-brand self-start min-h-11">{t("payadmin.save")}</button>
        </form>
      </div>
    </div>
  );
}

function MethodRow({ m, post, locale }: { m: Method; post: (b: object) => Promise<boolean>; locale: string }) {
  const { t } = usePrefs();
  const [numbers, setNumbers] = useState(m.numbers.join(", "));
  const [status, setStatus] = useState(m.status);
  return (
    <form className="flex flex-col gap-2 border-b border-line pb-3 last:border-0" onSubmit={(e) => {
      e.preventDefault();
      void post({ action: "method", id: m.id, status, ...(m.kind === "manual_wallet" ? { numbers: numbers.split(/[,،\s]+/).filter(Boolean) } : {}) });
    }}>
      <span className="font-semibold">{locale === "ar" ? m.name_ar : m.name_en}</span>
      <div className="flex flex-wrap gap-2 items-end">
        {m.kind === "manual_wallet" && (
          <label className="flex flex-col gap-1 text-[12px] text-text-2 grow">{t("payadmin.numbers")}
            <input className="input min-h-11 num" dir="ltr" value={numbers} onChange={(e) => setNumbers(e.target.value)} /></label>
        )}
        <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("payadmin.statusLabel")}
          <select className="input min-h-11" value={status} onChange={(e) => setStatus(e.target.value as Method["status"])}>
            {(["available", "soon", "disabled"] as const).map((v) => <option key={v} value={v}>{t(`payadmin.mstatus.${v}`)}</option>)}
          </select></label>
        <button className="btn min-h-11">{t("payadmin.save")}</button>
      </div>
    </form>
  );
}

const NUM_NULLABLE = ["indicators", "watchlists", "watchlistItems", "alerts"] as const;
const NUM = ["askPerDay", "financialYears"] as const;
const BOOL = ["readingFull", "drawings", "screenerAdvanced", "screenerText", "portfolio", "financialExport", "ads"] as const;
const ALL_ALERT_KINDS: Limits["alertKinds"] = ["price_above", "price_below", "change_pct", "unusual_volume", "sma_cross", "disclosure"];

/** Every Free/Pro limit, editable; empty number = unlimited. */
function LimitsEditor({ initial, post }: { initial: Record<Plan, Limits>; post: (b: object) => Promise<boolean> }) {
  const { t } = usePrefs();
  const [l, setL] = useState(initial);
  const set = (plan: Plan, patch: Partial<Limits>) => setL((x) => ({ ...x, [plan]: { ...x[plan], ...patch } }));
  const plans: Plan[] = ["free", "pro"];
  return (
    <form className="card p-4 flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); if (await post({ action: "limits", ...l })) void refreshAccount(); }}>
      <h2 className="!text-[16px]">{t("payadmin.limits")}</h2>
      <p className="text-[12px] text-text-2">{t("payadmin.limitsNote")}</p>
      <div className="relative overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("payadmin.field")}</th>{plans.map((p) => <th key={p}>{t(`payadmin.${p}`)}</th>)}</tr></thead>
          <tbody>
            {[...NUM_NULLABLE, ...NUM].map((k) => (
              <tr key={k}>
                <th scope="row" className="!font-normal !text-text">{t(`payadmin.f.${k}`)}</th>
                {plans.map((p) => (
                  <td key={p}>
                    <input className="input min-h-11 w-24 num" type="number" min={0} dir="ltr" aria-label={`${t(`payadmin.f.${k}`)} — ${t(`payadmin.${p}`)}`}
                      required={(NUM as readonly string[]).includes(k)} placeholder="∞"
                      value={l[p][k] ?? ""} onChange={(e) => set(p, { [k]: e.target.value === "" ? null : Number(e.target.value) } as Partial<Limits>)} />
                  </td>
                ))}
              </tr>
            ))}
            {BOOL.map((k) => (
              <tr key={k}>
                <th scope="row" className="!font-normal !text-text">{t(`payadmin.f.${k}`)}</th>
                {plans.map((p) => (
                  <td key={p}><input type="checkbox" className="size-5 accent-[var(--brand)]" aria-label={`${t(`payadmin.f.${k}`)} — ${t(`payadmin.${p}`)}`}
                    checked={l[p][k]} onChange={(e) => set(p, { [k]: e.target.checked } as Partial<Limits>)} /></td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row" className="!font-normal !text-text">{t("payadmin.f.advancedAlerts")}</th>
              {plans.map((p) => (
                <td key={p}><input type="checkbox" className="size-5 accent-[var(--brand)]" aria-label={`${t("payadmin.f.advancedAlerts")} — ${t(`payadmin.${p}`)}`}
                  checked={l[p].alertKinds.length > PRICE_ALERT_KINDS.length}
                  onChange={(e) => set(p, { alertKinds: e.target.checked ? ALL_ALERT_KINDS : PRICE_ALERT_KINDS })} /></td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <button className="btn btn-brand self-start min-h-11">{t("payadmin.save")}</button>
    </form>
  );
}
