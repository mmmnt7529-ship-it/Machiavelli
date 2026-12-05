"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "@/components/ui/Link";
import { LEGAL_VERSION } from "@/lib/compliance";
import { usePrefs } from "./providers";

/**
 * Cookie consent. Essential storage needs no consent; the only optional use is
 * personalised ads on the free plan. Until the visitor chooses, nothing
 * optional runs (ads, if enabled, are requested non-personalised).
 */

export interface Consent { v: string; ads: boolean; at: string }
const KEY = "mb.consent";
const OPEN = "mb:consent-open";
const listeners = new Set<() => void>();
let cached: Consent | null | undefined;

function read(): Consent | null {
  if (cached !== undefined) return cached;
  try { cached = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { cached = null; }
  return cached ?? null;
}

function subscribe(cb: () => void) { listeners.add(cb); return () => listeners.delete(cb); }

/** null = not chosen yet (or on the server). */
export function useConsent(): Consent | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

export function saveConsent(ads: boolean) {
  const c: Consent = { v: LEGAL_VERSION, ads, at: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode */ }
  cached = c;
  listeners.forEach((l) => l());
  fetch("/api/consent", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ads, version: LEGAL_VERSION }) }).catch(() => {});
}

export function CookieSettingsButton({ className = "underline" }: { className?: string }) {
  const { t } = usePrefs();
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN))}>{t("consent.settings")}</button>;
}

export function ConsentBanner() {
  const { t } = usePrefs();
  const consent = useConsent();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [ads, setAds] = useState(false);
  useEffect(() => {
    setMounted(true);
    const h = () => { setAds(read()?.ads ?? false); setOpen(true); };
    window.addEventListener(OPEN, h);
    return () => window.removeEventListener(OPEN, h);
  }, []);
  const needed = mounted && (!consent || consent.v !== LEGAL_VERSION);
  if (!needed && !open) return null;
  const choose = (v: boolean) => { saveConsent(v); setOpen(false); };
  return (
    <section role="region" aria-label={t("consent.title")}
      className="fixed inset-x-2 bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] lg:bottom-4 lg:inset-x-auto lg:end-4 lg:max-w-[440px] z-50 card p-4 flex flex-col gap-3 shadow-lg">
      <h2 className="!text-[16px]">{t("consent.title")}</h2>
      <p className="text-[13px] text-text-2 leading-6">
        {t("consent.body")} <Link href="/legal/cookies" className="underline">{t("consent.more")}</Link>
      </p>
      {open && (
        <label className="flex items-start gap-2 text-[13px] min-h-11">
          <input type="checkbox" className="mt-1 size-4" checked={ads} onChange={(e) => setAds(e.target.checked)} />
          <span>{t("consent.ads")}</span>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {open
          ? <button className="btn btn-brand min-h-11" onClick={() => choose(ads)}>{t("consent.save")}</button>
          : <button className="btn btn-brand min-h-11" onClick={() => choose(true)}>{t("consent.acceptAll")}</button>}
        <button className="btn min-h-11" onClick={() => choose(false)}>{t("consent.essential")}</button>
        {!open && <button className="btn min-h-11" onClick={() => { setAds(false); setOpen(true); }}>{t("consent.customize")}</button>}
      </div>
    </section>
  );
}
