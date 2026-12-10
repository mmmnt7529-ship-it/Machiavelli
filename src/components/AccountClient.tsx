"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "@/components/ui/Link";
import { refreshAccount, useAccount } from "@/lib/client/account";
import type { Prefs } from "@/lib/i18n";
import { usePrefs } from "./providers";

function Seg<K extends keyof Prefs>({ k, label, options }: { k: K; label: string; options: { v: Prefs[K]; label: string }[] }) {
  const { prefs, setPref } = usePrefs();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-3 border-b border-line last:border-0">
      <span>{label}</span>
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => <button key={o.v} aria-pressed={prefs[k] === o.v} onClick={() => setPref(k, o.v)}>{o.label}</button>)}
      </div>
    </div>
  );
}

export function AccountClient() {
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="flex flex-col gap-4">
        <SignInCard />
        <PlanCard />
        <NotificationsCard />
        <RequestsCard />
      </div>
      <div className="flex flex-col gap-4">
        <PrefsCard />
        <PrivacyCard />
      </div>
    </div>
  );
}

function PrefsCard() {
  const { t } = usePrefs();
  return (
    <section className="card p-4 self-start w-full">
      <h2 className="!text-[16px] mb-2">{t("account.prefs")}</h2>
      <Seg k="locale" label={t("account.language")} options={[{ v: "ar", label: "العربية" }, { v: "en", label: "English" }]} />
      <Seg k="theme" label={t("account.theme")} options={[{ v: "dark", label: t("account.dark") }, { v: "light", label: t("account.light") }]} />
      <Seg k="digits" label={t("account.digits")} options={[{ v: "latin", label: t("account.latin") }, { v: "arab", label: t("account.arabicIndic") }]} />
      <Seg k="colors" label={t("account.colors")} options={[{ v: "florence", label: t("account.colorsDefault") }, { v: "classic", label: t("account.colorsClassic") }, { v: "inverted", label: t("account.colorsInverted") }]} />
      <Seg k="tz" label={t("account.timezone")} options={[{ v: "market", label: t("account.tzMarket") }, { v: "user", label: t("account.tzUser") }]} />
    </section>
  );
}

export function SignInCard() {
  const { t } = usePrefs();
  const account = useAccount();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "sent" | "error"; msg?: string; devLink?: string }>({ kind: "idle" });

  if (account?.signedIn) {
    return (
      <section className="card p-4 flex flex-col gap-2">
        <h2 className="!text-[16px]">{t("account.signIn")}</h2>
        <p className="text-[14px] text-text-2">{t("account.signedInAs")} <bdi dir="ltr" className="text-text">{account.email}</bdi></p>
        <button className="btn self-start min-h-11" onClick={async () => { await fetch("/api/auth/signout", { method: "POST" }); await refreshAccount(); }}>
          {t("account.signOut")}
        </button>
      </section>
    );
  }

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setState({ kind: "sending" });
    const r = await fetch("/api/auth/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, next: location.pathname }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (r?.ok) setState({ kind: "sent", msg: t("account.linkSent", { email }), devLink: j.devLink });
    else setState({ kind: "error", msg: t(r?.status === 429 ? "account.tooMany" : r?.status === 400 ? "account.badEmail" : "account.failed") });
  };

  return (
    <section className="card p-4 flex flex-col gap-3">
      <h2 className="!text-[16px]">{t("account.signIn")}</h2>
      <p className="text-text-2 text-[14px]">{t("account.signInNote")} {t("account.whySignIn")}</p>
      <form onSubmit={send} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-[13px] text-text-2">{t("account.email")}
          <input className="input min-h-11" type="email" required dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <button className="btn btn-brand self-start min-h-11" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? t("account.sending") : t("account.sendLink")}
        </button>
        <p className="text-[12px] text-text-2">
          {t("legal.agreeA")} <Link href="/legal/terms" className="underline">{t("legal.terms")}</Link> {t("legal.agreeAnd")}<Link href="/legal/privacy" className="underline">{t("legal.privacy")}</Link>.
        </p>
      </form>
      {state.msg && <p role="status" className={`text-[14px] ${state.kind === "error" ? "text-down" : "text-up"}`}>{state.msg}</p>}
      {state.devLink && (
        <p className="text-[13px] text-warn">{t("account.devLink")}: <a className="underline break-all" dir="ltr" href={state.devLink}>{state.devLink}</a></p>
      )}
    </section>
  );
}

function PlanCard() {
  const { t, prefs } = usePrefs();
  const account = useAccount();
  if (!account) return <section className="card p-4 min-h-32" aria-busy="true" />;
  const pro = account.plan === "pro";
  const until = account.planUntil
    ? new Intl.DateTimeFormat(prefs.locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(new Date(account.planUntil))
    : null;
  return (
    <section className="card p-4 flex flex-col gap-3">
      <h2 className="!text-[16px]">{t("account.subscription")}</h2>
      <p className="flex flex-wrap items-center gap-2">
        <span className={`chip ${pro ? "!text-brand !border-brand" : ""}`}>{pro ? t("account.planPro") : t("account.planFree")}</span>
        {until && <span className="text-[14px] text-text-2">{t("account.until", { date: until })}</span>}
      </p>
      <p className="text-[14px] text-text-2">{t("account.askToday", { used: account.usage.askToday, limit: account.limits.askPerDay })}</p>
      <Link href="/subscribe" className="btn btn-brand self-start min-h-11">{pro ? t("account.renew") : t("account.upgrade")}</Link>
    </section>
  );
}

interface Note { id: string; title_ar: string; title_en: string; body_ar: string | null; body_en: string | null; link: string | null; created_at: string; read_at: boolean }
interface Req { id: string; reference: string; period: string; bundle?: string; amount: number; currency: string; status: string; rejectReason: string | null; createdAt: string }

const STATUS_TONE: Record<string, string> = {
  awaiting_payment: "", pending_review: "chip-warn", approved: "chip-info", paid: "chip-info", rejected: "!text-down", expired: "",
};

function useSignedInFetch<T>(url: string, key: string): T[] | null {
  const account = useAccount();
  const [rows, setRows] = useState<T[] | null>(null);
  useEffect(() => {
    if (!account?.signedIn) return;
    fetch(url, { cache: "no-store" }).then((r) => r.json()).then((j) => setRows(j[key] ?? [])).catch(() => setRows([]));
  }, [account?.signedIn, account?.plan, url, key]);
  return account?.signedIn ? rows : null;
}

function NotificationsCard() {
  const { t, prefs } = usePrefs();
  const notes = useSignedInFetch<Note>("/api/notifications", "notifications");
  const [read, setRead] = useState(false);
  if (!notes || notes.length === 0) return null;
  const unread = !read && notes.some((n) => !n.read_at);
  const fmt = new Intl.DateTimeFormat(prefs.locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });
  return (
    <section className="card p-4 flex flex-col gap-3" aria-labelledby="notes-h">
      <div className="flex items-center gap-2">
        <h2 id="notes-h" className="!text-[16px]">{t("subscribe.notifications")}</h2>
        {unread && <button className="btn ms-auto min-h-11" onClick={async () => { await fetch("/api/notifications", { method: "POST" }); setRead(true); }}>{t("subscribe.markRead")}</button>}
      </div>
      <ul className="flex flex-col gap-3">
        {notes.slice(0, 6).map((n) => (
          <li key={n.id} className={`border-s-2 ps-3 ${!read && !n.read_at ? "border-brand" : "border-line"}`}>
            <p className="font-semibold text-[14px]">{prefs.locale === "ar" ? n.title_ar : n.title_en}</p>
            <p className="text-[13px] text-text-2">{prefs.locale === "ar" ? n.body_ar : n.body_en}</p>
            <p className="text-[12px] text-text-3">{fmt.format(new Date(n.created_at))}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RequestsCard() {
  const { t, prefs } = usePrefs();
  const reqs = useSignedInFetch<Req>("/api/payments/requests", "requests");
  if (!reqs) return null;
  const fmt = new Intl.DateTimeFormat(prefs.locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium", timeZone: "Africa/Cairo" });
  return (
    <section className="card p-4 flex flex-col gap-3" aria-labelledby="reqs-h">
      <h2 id="reqs-h" className="!text-[16px]">{t("subscribe.myRequests")}</h2>
      {reqs.length === 0 ? <p className="text-[14px] text-text-2">{t("subscribe.noRequests")}</p> : (
        <ul className="flex flex-col divide-y divide-line">
          {reqs.map((r) => (
            <li key={r.id} className="py-2 flex flex-wrap items-center gap-2">
              <bdi dir="ltr" className="num font-semibold">{r.reference}</bdi>
              <span className={`chip ${STATUS_TONE[r.status] ?? ""}`}>{t(`subscribe.status.${r.status}`)}</span>
              <span className="text-[13px] text-text-2">{r.bundle === "duo" ? t("duo.title") : t(`subscribe.${r.period}`)} · <bdi><span className="num">{r.amount}</span> {prefs.locale === "ar" && r.currency === "EGP" ? "ج.م" : r.currency}</bdi> · <bdi>{fmt.format(new Date(r.createdAt))}</bdi></span>
              <Link href={`/subscribe?request=${r.id}`} className="btn ms-auto min-h-11">{t("subscribe.open")}</Link>
              {r.status === "rejected" && r.rejectReason && <p className="basis-full text-[13px] text-down">{t("subscribe.rejectedBody", { reason: r.rejectReason })}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Local data this site keeps in the browser (prefixes mb: and mb.), minus the admin token. */
function localData(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (!/^mb[.:]/.test(k) || k === "mb.adminToken" || k === "mb.logos.v1") continue;
    const v = localStorage.getItem(k);
    try { out[k] = JSON.parse(v ?? "null"); } catch { out[k] = v; }
  }
  return out;
}

function clearLocalData() {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (/^mb[.:]/.test(k)) keys.push(k); }
  keys.forEach((k) => localStorage.removeItem(k));
}

function PrivacyCard() {
  const { t } = usePrefs();
  const account = useAccount();
  const [busy, setBusy] = useState<"export" | "delete" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const doExport = async () => {
    setBusy("export");
    try {
      const server = await fetch("/api/me/export", { cache: "no-store" }).then((r) => r.json());
      const blob = new Blob([JSON.stringify({ ...server, browser: localData() }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `machiavelli-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } finally { setBusy(null); }
  };

  const doDelete = async () => {
    setBusy("delete");
    const r = await fetch("/api/me/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true }) }).catch(() => null);
    setBusy(null);
    if (!r?.ok) { setDone(t("account.failed")); return; }
    clearLocalData();
    setConfirming(false);
    setDone(t("privacy.deleted"));
    await refreshAccount();
  };

  return (
    <section className="card p-4 flex flex-col gap-3">
      <h2 className="!text-[16px]">{t("privacy.title")}</h2>
      <p className="text-[13px] text-text-2 leading-6">{t("privacy.note")} <Link href="/legal/privacy" className="underline">{t("legal.privacy")}</Link></p>
      <div className="flex flex-wrap gap-2">
        <button className="btn min-h-11" onClick={doExport} disabled={busy !== null}>{busy === "export" ? t("privacy.exporting") : t("privacy.export")}</button>
        <button className="btn min-h-11" onClick={() => { setDone(null); setConfirming(true); }} disabled={busy !== null} style={{ color: "var(--down)" }}>
          {account?.signedIn ? t("privacy.delete") : t("privacy.deleteLocal")}
        </button>
      </div>
      {confirming && (
        <div role="alertdialog" aria-labelledby="del-title" className="rounded border p-3 flex flex-col gap-2" style={{ borderColor: "color-mix(in srgb, var(--down) 50%, transparent)" }}>
          <p id="del-title" className="text-[14px] font-semibold">{t("privacy.confirmTitle")}</p>
          <p className="text-[13px] text-text-2 leading-6">{account?.plan === "pro" ? t("privacy.confirmPro") : ""} {t("privacy.confirmBody")}</p>
          <div className="flex gap-2">
            <button className="btn min-h-11" style={{ background: "var(--down)", color: "#fff" }} onClick={doDelete} disabled={busy !== null}>
              {busy === "delete" ? t("privacy.deleting") : t("privacy.confirm")}
            </button>
            <button className="btn min-h-11" onClick={() => setConfirming(false)}>{t("privacy.cancel")}</button>
          </div>
        </div>
      )}
      {done && <p role="status" className="text-[14px]">{done}</p>}
    </section>
  );
}
