"use client";

import { useState, type FormEvent } from "react";
import Link from "@/components/ui/Link";
import { usePrefs } from "./providers";

/** Sign-up box: email, an explicit consent tick, then a confirmation email (double opt-in). */
export function NewsletterSignup({ compact = false }: { compact?: boolean }) {
  const { t } = usePrefs();
  const [state, setState] = useState<"idle" | "busy" | "confirm_sent" | "already" | "wait" | "error">("idle");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setState("busy");
    const r = await fetch("/api/newsletter/subscribe", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), name: f.get("name") || undefined, consent: f.get("consent") === "on", website: f.get("website") || undefined }),
    }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setState(r?.ok ? j.result : "error");
  };
  const done = state === "confirm_sent" || state === "already";
  return (
    <section className="card p-5 flex flex-col gap-3 relative overflow-hidden" style={{ borderColor: "var(--brand)" }} aria-labelledby="nl-title">
      <div aria-hidden className="pattern-layer pattern-star opacity-30" />
      <div className="relative flex flex-col gap-1">
        <h2 id="nl-title" className="!text-[20px] text-brand">{t("newsletter.title")}</h2>
        <p className="text-text-2 max-w-2xl">{t("newsletter.pitch")}</p>
        {!compact && <ul className="list-disc ps-5 text-[14px] text-text-2 mt-1">{(["b1", "b2", "b3", "b4"] as const).map((k) => <li key={k}>{t(`newsletter.${k}`)}</li>)}</ul>}
      </div>
      {done ? (
        <p role="status" className="relative text-up font-semibold">{t(`newsletter.${state}`)}</p>
      ) : (
        <form onSubmit={submit} className="relative flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row gap-2">
            {!compact && <input name="name" className="input min-h-11 sm:w-48" placeholder={t("newsletter.name")} autoComplete="given-name" maxLength={80} />}
            <input name="email" type="email" required dir="ltr" className="input min-h-11 grow" placeholder="you@example.com" autoComplete="email" aria-label={t("newsletter.email")} />
            <button className="btn btn-brand min-h-11 px-6 shrink-0" disabled={state === "busy"}>{state === "busy" ? t("newsletter.busy") : t("newsletter.cta")}</button>
          </div>
          {/* Honeypot for bots; hidden from people and screen readers. */}
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
          <label className="flex gap-2 items-start text-[13px] text-text-2">
            <input type="checkbox" name="consent" required className="accent-[var(--brand)] size-5 mt-0.5" />
            <span>{t("newsletter.consent")} <Link href="/legal/privacy" className="underline">{t("newsletter.privacy")}</Link></span>
          </label>
          {state === "wait" && <p role="alert" className="text-warn text-[13px]">{t("newsletter.wait")}</p>}
          {state === "error" && <p role="alert" className="text-down text-[13px]">{t("newsletter.error")}</p>}
        </form>
      )}
    </section>
  );
}

/** The confirm and unsubscribe links land on a page with a button: link scanners only GET. */
export function NewsletterAction({ kind }: { kind: "confirm" | "unsubscribe" }) {
  const { t } = usePrefs();
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  const go = async () => {
    const q = new URLSearchParams(location.search);
    setState("busy");
    const r = kind === "confirm"
      ? await fetch("/api/newsletter/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: q.get("token") ?? "" }) }).catch(() => null)
      : await fetch(`/api/newsletter/unsubscribe?t=${encodeURIComponent(q.get("t") ?? "")}`, { method: "POST" }).catch(() => null);
    setState(r?.ok ? "done" : "failed");
  };
  return (
    <div className="card p-5 flex flex-col gap-3">
      {state === "done" ? (
        <p role="status" className="text-up font-semibold">{t(`newsletter.${kind}Done`)}</p>
      ) : state === "failed" ? (
        <p role="alert" className="text-down">{t(`newsletter.${kind}Failed`)}</p>
      ) : (
        <>
          <p className="text-text-2">{t(`newsletter.${kind}Body`)}</p>
          <button className={`btn ${kind === "confirm" ? "btn-brand" : ""} self-start min-h-11 px-6`} onClick={go} disabled={state === "busy"}>
            {t(`newsletter.${kind}Button`)}
          </button>
        </>
      )}
      <Link href="/" className="text-[13px] text-info self-start">{t("newsletter.home")}</Link>
    </div>
  );
}
