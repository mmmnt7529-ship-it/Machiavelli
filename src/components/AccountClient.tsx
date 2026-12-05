"use client";

import { useState } from "react";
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
  const { t } = usePrefs();
  const [email, setEmail] = useState("");
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <section className="card p-4">
        <h2 className="!text-[16px] mb-2">{t("account.prefs")}</h2>
        <Seg k="locale" label={t("account.language")} options={[{ v: "ar", label: "العربية" }, { v: "en", label: "English" }]} />
        <Seg k="theme" label={t("account.theme")} options={[{ v: "dark", label: t("account.dark") }, { v: "light", label: t("account.light") }]} />
        <Seg k="digits" label={t("account.digits")} options={[{ v: "latin", label: t("account.latin") }, { v: "arab", label: t("account.arabicIndic") }]} />
        <Seg k="colors" label={t("account.colors")} options={[{ v: "florence", label: t("account.colorsDefault") }, { v: "classic", label: t("account.colorsClassic") }, { v: "inverted", label: t("account.colorsInverted") }]} />
        <Seg k="tz" label={t("account.timezone")} options={[{ v: "market", label: t("account.tzMarket") }, { v: "user", label: t("account.tzUser") }]} />
      </section>
      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("account.signIn")}</h2>
        <p className="text-text-2 text-[14px]">{t("account.signInNote")}</p>
        <label className="flex flex-col gap-1 text-[13px] text-text-2">{t("account.email")}
          <input className="input" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>
        <button className="btn btn-brand self-start" disabled aria-disabled>{t("account.sendLink")}</button>
        <p className="text-[13px] text-warn">{t("account.soon")}</p>
      </section>
    </div>
  );
}
