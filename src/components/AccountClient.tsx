"use client";

import { useState, type FormEvent } from "react";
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
      </div>
      <PrefsCard />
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

function SignInCard() {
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
