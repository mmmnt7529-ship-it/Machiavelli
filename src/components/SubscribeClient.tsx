"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { refreshAccount, useAccount } from "@/lib/client/account";
import { tList } from "@/lib/i18n";
import { SignInCard } from "./AccountClient";
import { usePrefs } from "./providers";

interface Method { id: string; nameAr: string; nameEn: string; kind: "gateway" | "manual_wallet"; numbers: string[]; status: "available" | "soon" | "disabled" }
interface Options { prices: { monthly: number; yearly: number; duoYearly: number; currency: string }; reviewHours: { ar: string; en: string }; methods: Method[] }
export interface PublicRequest {
  id: string; reference: string; period: "monthly" | "yearly"; amount: number; currency: string; method: string;
  bundle: "single" | "duo"; friendEmail: string | null;
  status: "awaiting_payment" | "pending_review" | "approved" | "rejected" | "paid" | "expired";
  rejectReason: string | null; gatewayRef: string | null; createdAt: string;
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = usePrefs();
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn min-h-11" aria-label={`${t("subscribe.copy")} ${label}`}
      onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } }}>
      {done ? t("subscribe.copied") : t("subscribe.copy")}
    </button>
  );
}

const money = (n: number, locale: string) => new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-US", { maximumFractionDigits: 2 }).format(n);

export function SubscribeClient() {
  const { t, prefs } = usePrefs();
  const account = useAccount();
  const [opts, setOpts] = useState<Options | null>(null);
  // ?offer=duo (from the pricing page) opens on the duo offer.
  const [choice, setChoice] = useState<"monthly" | "yearly" | "duo">(() =>
    typeof location !== "undefined" && new URLSearchParams(location.search).get("offer") === "duo" ? "duo" : "yearly");
  const [friendEmail, setFriendEmail] = useState("");
  const [method, setMethod] = useState<string>("");
  const [request, setRequest] = useState<PublicRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const L = prefs.locale;
  const err = (code?: string) => setError(t(`subscribe.errors.${code ?? "internal"}`));

  useEffect(() => { fetch("/api/payments/options").then((r) => r.json()).then(setOpts).catch(() => err()); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadRequest = useCallback(async (id: string) => {
    const r = await fetch(`/api/payments/requests/${id}`, { cache: "no-store" });
    if (r.ok) { const j = await r.json(); setRequest(j.request); if (["approved", "paid"].includes(j.request.status)) void refreshAccount(); }
  }, []);
  // Coming back from the card page or from the account page: ?request=<id>
  useEffect(() => { const id = new URLSearchParams(location.search).get("request"); if (id) void loadRequest(id); }, [loadRequest]);

  if (!account || !opts) return <div className="card p-4 min-h-40" aria-busy="true" />;
  if (!account.signedIn) return (<><p className="text-warn">{t("subscribe.signInFirst")}</p><SignInCard /></>);

  const reset = () => { setRequest(null); setError(null); history.replaceState(null, "", location.pathname); };

  if (request) {
    return (
      <div className="flex flex-col gap-4">
        <RequestView request={request} opts={opts} onChange={setRequest} onReload={() => loadRequest(request.id)} onReset={reset} />
      </div>
    );
  }

  const { monthly, yearly, duoYearly, currency } = opts.prices;
  const save = monthly > 0 ? Math.round((1 - yearly / (monthly * 12)) * 100) : 0;
  const ccyLabel = currency === "EGP" ? (L === "ar" ? "ج.م" : "EGP") : currency;
  const duoSave = Math.max(0, yearly * 2 - duoYearly);
  const period = choice === "monthly" ? "monthly" : "yearly";
  const friendOk = choice !== "duo" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(friendEmail.trim());
  const until = account.plan === "pro" && account.planUntil
    ? new Intl.DateTimeFormat(L === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "long" }).format(new Date(account.planUntil)) : null;

  const start = async () => {
    setBusy(true); setError(null);
    const r = await fetch("/api/payments/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ period, method, bundle: choice === "duo" ? "duo" : "single", friendEmail: choice === "duo" ? friendEmail.trim() : undefined }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return err(j?.error);
    setRequest(j.request);
    history.replaceState(null, "", `${location.pathname}?request=${j.request.id}`);
  };

  return (
    <div className="flex flex-col gap-4">
      {until && <p className="chip chip-info self-start !whitespace-normal">{t("subscribe.renewNote", { date: until })}</p>}
      <fieldset className="card p-4 flex flex-col gap-3">
        <legend className="px-1 font-semibold">{t("subscribe.period")}</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {(["monthly", "yearly"] as const).map((p) => (
            <label key={p} className={`card p-4 flex flex-col gap-1 cursor-pointer ${choice === p ? "!border-brand" : ""}`}>
              <span className="flex items-center gap-2">
                <input type="radio" name="period" value={p} checked={choice === p} onChange={() => setChoice(p)} className="accent-[var(--brand)] size-5" />
                <span className="font-semibold">{t(`subscribe.${p}`)}</span>
                {p === "yearly" && save > 0 && <span className="chip chip-warn ms-auto">{t("subscribe.yearlySave", { n: save })}</span>}
              </span>
              <span className="text-[22px] font-semibold"><bdi className="num">{money(p === "monthly" ? monthly : yearly, L)}</bdi> {ccyLabel} <span className="text-[14px] text-text-2 font-normal">{t(p === "monthly" ? "subscribe.perMonth" : "subscribe.perYear")}</span></span>
            </label>
          ))}
          <label className={`card p-4 flex flex-col gap-1 cursor-pointer sm:col-span-2 relative overflow-hidden ${choice === "duo" ? "!border-brand" : "border-dashed"}`}>
            <span className="flex items-center gap-2 flex-wrap">
              <input type="radio" name="period" value="duo" checked={choice === "duo"} onChange={() => setChoice("duo")} className="accent-[var(--brand)] size-5" />
              <span className="font-semibold">{t("duo.title")}</span>
              {duoSave > 0 && <span className="chip chip-warn ms-auto">{t("duo.save", { n: money(duoSave, L), ccy: ccyLabel })}</span>}
            </span>
            <span className="text-[22px] font-semibold">
              <bdi className="num">{money(duoYearly, L)}</bdi> {ccyLabel}{" "}
              <span className="text-[14px] text-text-2 font-normal">{t("duo.forTwo")}</span>{" "}
              {duoSave > 0 && <s className="text-[15px] text-text-2 font-normal"><bdi className="num">{money(yearly, L)} + {money(yearly, L)}</bdi></s>}
            </span>
            <span className="text-[13px] text-text-2">{t("duo.body")}</span>
          </label>
        </div>
        {choice === "duo" && (
          <label className="flex flex-col gap-1 text-[13px] text-text-2">{t("duo.friendEmail")}
            <input type="email" required dir="ltr" autoComplete="off" className="input min-h-11" placeholder="friend@example.com"
              value={friendEmail} onChange={(e) => setFriendEmail(e.target.value)} aria-invalid={!!friendEmail && !friendOk} />
            <span className="text-[12px]">{t("duo.friendHint")}</span>
          </label>
        )}
      </fieldset>

      <fieldset className="card p-4 flex flex-col gap-3">
        <legend className="px-1 font-semibold">{t("subscribe.method")}</legend>
        <div className="grid sm:grid-cols-2 gap-3">
          {opts.methods.map((m) => {
            const off = m.status !== "available";
            return (
              <label key={m.id} className={`card p-4 flex flex-col gap-1 ${off ? "opacity-60 cursor-not-allowed" : "cursor-pointer"} ${method === m.id ? "!border-brand" : ""}`}>
                <span className="flex items-center gap-2">
                  <input type="radio" name="method" value={m.id} disabled={off} checked={method === m.id} onChange={() => setMethod(m.id)} className="accent-[var(--brand)] size-5" />
                  <span className="font-semibold">{L === "ar" ? m.nameAr : m.nameEn}</span>
                  {off && <span className="chip ms-auto">{t("subscribe.soon")}</span>}
                </span>
                <span className="text-[13px] text-text-2">{m.kind === "gateway" ? t("subscribe.fawryNote") : t("subscribe.walletNote")}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {error && <p role="alert" className="text-down">{error}</p>}
      <button className="btn btn-brand self-start min-h-11 px-6" disabled={!method || busy || !friendOk} onClick={start}>
        {busy ? t("subscribe.creating") : t("subscribe.continue")}
      </button>
    </div>
  );
}

function RequestView({ request: r, opts, onChange, onReload, onReset }: {
  request: PublicRequest; opts: Options; onChange: (r: PublicRequest) => void; onReload: () => void; onReset: () => void;
}) {
  const { t, prefs, messages } = usePrefs();
  const L = prefs.locale;
  const method = opts.methods.find((m) => m.id === r.method);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(r.gatewayRef);
  const ccy = r.currency === "EGP" ? (L === "ar" ? "ج.م" : "EGP") : r.currency;

  const header = (
    <div className="card p-4 grid sm:grid-cols-2 gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-text-2">{t("subscribe.amount")}</span>
        <span className="text-[28px] font-semibold"><bdi className="num">{money(r.amount, L)}</bdi> {ccy}</span>
        <span className="text-[13px] text-text-2">{r.bundle === "duo" ? t("duo.title") : t(`subscribe.${r.period}`)} · {L === "ar" ? method?.nameAr : method?.nameEn}</span>
        {r.bundle === "duo" && r.friendEmail && <span className="text-[13px] text-text-2">{t("duo.withFriend")} <bdi dir="ltr">{r.friendEmail}</bdi></span>}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-text-2">{t("subscribe.reference")}</span>
        <span className="flex items-center gap-2"><bdi dir="ltr" className="num text-[22px] font-semibold text-brand">{r.reference}</bdi><CopyButton value={r.reference} label={t("subscribe.reference")} /></span>
        <span className="text-[12px] text-text-2">{t("subscribe.refHint")}</span>
      </div>
    </div>
  );

  if (r.status === "pending_review" || r.status === "approved" || r.status === "paid" || r.status === "rejected" || r.status === "expired") {
    const tone = r.status === "rejected" || r.status === "expired" ? "text-down" : r.status === "pending_review" ? "text-warn" : "text-up";
    return (
      <>
        {header}
        <div className="card p-4 flex flex-col gap-2" role="status">
          <h2 className={`!text-[18px] ${tone}`}>
            {t(r.status === "pending_review" ? "subscribe.pendingTitle" : r.status === "rejected" ? "subscribe.rejectedTitle" : r.status === "expired" ? "subscribe.expiredTitle" : "subscribe.approvedTitle")}
          </h2>
          {r.status === "pending_review" && <p>{t("subscribe.pendingBody", { ref: r.reference, hours: L === "ar" ? opts.reviewHours.ar : opts.reviewHours.en })}</p>}
          {(r.status === "approved" || r.status === "paid") && <p>{t("subscribe.approvedBody")}</p>}
          {r.status === "rejected" && <p>{t("subscribe.rejectedBody", { reason: r.rejectReason ?? "—" })}</p>}
          {(r.status === "rejected" || r.status === "expired") && <button className="btn btn-brand self-start min-h-11" onClick={onReset}>{t("subscribe.startOver")}</button>}
        </div>
      </>
    );
  }

  // awaiting_payment
  if (method?.kind === "gateway") {
    const go = async (mode: "code" | "card") => {
      setBusy(true); setError(null);
      const res = await fetch(`/api/payments/requests/${r.id}/fawry`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) }).catch(() => null);
      const j = await res?.json().catch(() => ({}));
      setBusy(false);
      if (!res?.ok) return setError(t(`subscribe.errors.${j?.error ?? "internal"}`));
      if (j.url) location.href = j.url; else setCode(j.code);
    };
    return (
      <>
        {header}
        <div className="card p-4 flex flex-col gap-3">
          {code ? (
            <>
              <span className="text-[13px] text-text-2">{t("subscribe.fawryCodeIs")}</span>
              <span className="flex items-center gap-2"><bdi dir="ltr" className="num text-[28px] font-semibold">{code}</bdi><CopyButton value={code} label={t("subscribe.fawryCodeIs")} /></span>
              <p className="text-[14px] text-text-2">{t("subscribe.fawryCodeHint")}</p>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-brand min-h-11" disabled={busy} onClick={() => go("code")}>{t("subscribe.fawryCode")}</button>
              <button className="btn min-h-11" disabled={busy} onClick={() => go("card")}>{t("subscribe.fawryCard")}</button>
            </div>
          )}
          <button className="btn self-start min-h-11" onClick={onReload}>{t("subscribe.checkStatus")}</button>
          {error && <p role="alert" className="text-down">{error}</p>}
        </div>
      </>
    );
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const res = await fetch(`/api/payments/requests/${r.id}/proof`, { method: "POST", body: new FormData(e.currentTarget) }).catch(() => null);
    const j = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(t(`subscribe.errors.${j?.error ?? "internal"}`));
    onChange(j.request);
  };

  return (
    <>
      {header}
      <div className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[18px]">{t("subscribe.payTitle")}</h2>
        <span className="text-[13px] text-text-2">{t("subscribe.sendTo")}</span>
        <ul className="flex flex-col gap-2">
          {method?.numbers.map((n) => (
            <li key={n} className="flex items-center gap-3"><bdi dir="ltr" className="num text-[22px] font-semibold tracking-wide">{n}</bdi><CopyButton value={n} label={n} /></li>
          ))}
        </ul>
        <ol className="list-decimal ps-5 flex flex-col gap-1 text-[14px]">
          {tList(messages, "subscribe.steps").map((s) => <li key={s}>{s}</li>)}
        </ol>
      </div>
      <form onSubmit={submit} className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[18px]">{t("subscribe.proofTitle")}</h2>
        <label className="flex flex-col gap-1 text-[13px] text-text-2">{t("subscribe.sender")}
          <input name="senderNumber" required inputMode="tel" autoComplete="tel" dir="ltr" className="input min-h-11 num" placeholder="01xxxxxxxxx" />
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-text-2">{t("subscribe.txn")}
          <input name="transactionId" required dir="ltr" className="input min-h-11 num" autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-text-2">{t("subscribe.receipt")}
          <input name="receipt" type="file" accept="image/*" className="text-[14px]" />
        </label>
        {error && <p role="alert" className="text-down">{error}</p>}
        <button className="btn btn-brand self-start min-h-11 px-6" disabled={busy}>{busy ? t("subscribe.submitting") : t("subscribe.submit")}</button>
      </form>
    </>
  );
}
