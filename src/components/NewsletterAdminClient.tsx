"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/lib/client/account";
import { usePrefs } from "./providers";

interface IssueRow {
  id: string; kind: "weekly" | "daily" | "special"; focus: string | null;
  status: "generating" | "draft" | "sending" | "sent" | "failed";
  subject: string | null; preheader: string | null; error: string | null;
  usage: { inputTokens?: number; outputTokens?: number; webSearches?: number; webFetches?: number; removedSentences?: number } | null;
  created_at: string; sent_at: string | null; sent_count: number; progress?: string[];
}
interface Data {
  stats: { active: number; pending: number; unsubscribed: number; bounced: number };
  issues: IssueRow[]; aiReady: boolean; mailReady: boolean; auto: string;
}

export function NewsletterAdminClient() {
  const { t, prefs } = usePrefs();
  const account = useAccount();
  const [data, setData] = useState<Data | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [kind, setKind] = useState<"weekly" | "daily" | "special">("weekly");
  const [focus, setFocus] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [testTo, setTestTo] = useState("");
  const [emails, setEmails] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/newsletter", { cache: "no-store" });
    if (r.ok) setData(await r.json()); else setMsg(t("admin.failed"));
  }, [t]);
  useEffect(() => { void load(); }, [load]);
  // Poll while the agent is researching.
  const generating = data?.issues.some((i) => i.status === "generating" || i.status === "sending");
  useEffect(() => {
    if (!generating) return;
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [generating, load]);
  useEffect(() => { if (account?.email && !testTo) setTestTo(account.email); }, [account, testTo]);

  const post = async (body: object, okMsg?: (j: Record<string, unknown>) => string) => {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/admin/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    setMsg(r?.ok ? (okMsg ? okMsg(j) : t("admin.done")) : t(`nladmin.errors.${j?.error ?? "internal"}`));
    await load();
    return r?.ok ?? false;
  };

  if (!data) return <div className="card p-4 min-h-40" aria-busy="true">{msg}</div>;
  const fmt = (iso: string) => new Intl.DateTimeFormat(prefs.locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(iso));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(["active", "pending", "unsubscribed", "bounced"] as const).map((k) => (
          <div key={k} className="card p-4"><div className="text-[13px] text-text-2">{t(`nladmin.stats.${k}`)}</div><div className="text-[26px] font-semibold num">{data.stats[k]}</div></div>
        ))}
      </div>
      {!data.aiReady && <p className="chip chip-warn self-start !whitespace-normal">{t("nladmin.noAi")}</p>}
      {!data.mailReady && <p className="chip chip-warn self-start !whitespace-normal">{t("nladmin.noMail")}</p>}
      <p className="text-[13px] text-text-2">{t("nladmin.auto", { mode: data.auto })}</p>
      {msg && <p role="status" className="chip chip-info self-start !whitespace-normal">{msg}</p>}

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("nladmin.generate")}</h2>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="flex flex-col gap-1 text-[12px] text-text-2">{t("nladmin.kind")}
            <select className="input min-h-11" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {(["weekly", "daily", "special"] as const).map((k) => <option key={k} value={k}>{t(`nladmin.kinds.${k}`)}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[12px] text-text-2 grow">{t("nladmin.focus")}
            <input className="input min-h-11" value={focus} maxLength={500} onChange={(e) => setFocus(e.target.value)} placeholder={t("nladmin.focusPh")} />
          </label>
          <button className="btn btn-brand min-h-11 px-6" disabled={busy || !data.aiReady || generating} onClick={() => post({ action: "generate", kind, focus }, () => t("nladmin.started"))}>
            {t("nladmin.generateBtn")}
          </button>
        </div>
        <p className="text-[12px] text-text-2">{t("nladmin.generateNote")}</p>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("nladmin.issues")}</h2>
        {!data.issues.length && <p className="text-text-2">{t("nladmin.noIssues")}</p>}
        <ul className="flex flex-col gap-3">
          {data.issues.map((i) => (
            <li key={i.id} className="border-b border-line pb-3 last:border-0 flex flex-col gap-2">
              <div className="flex flex-wrap gap-2 items-center">
                <span className={`chip ${i.status === "failed" ? "chip-warn" : i.status === "sent" ? "chip-info" : ""}`}>{t(`nladmin.status.${i.status}`)}</span>
                <span className="text-[13px] text-text-2">{t(`nladmin.kinds.${i.kind}`)} · <bdi>{fmt(i.created_at)}</bdi></span>
                {i.status === "sent" && <span className="text-[13px] text-text-2">{t("nladmin.sentTo", { n: i.sent_count })}</span>}
              </div>
              {i.subject && <div className="font-semibold">{i.subject}</div>}
              {i.focus && <div className="text-[13px] text-text-2">{t("nladmin.focus")}: {i.focus}</div>}
              {i.status === "generating" && (
                <div className="text-[12px] text-text-2 font-mono bg-surface-2 rounded p-2 max-h-40 overflow-auto" dir="ltr" aria-live="polite">
                  {(i.progress?.length ? i.progress : [t("nladmin.researching")]).map((l, n) => <div key={n}>{l}</div>)}
                </div>
              )}
              {i.error && <div className="text-[13px] text-down" dir="ltr">{i.error}</div>}
              {i.usage && <div className="text-[12px] text-text-2 num" dir="ltr">
                searches {i.usage.webSearches ?? 0} · fetches {i.usage.webFetches ?? 0} · tokens in {i.usage.inputTokens ?? 0} / out {i.usage.outputTokens ?? 0}
                {i.usage.removedSentences ? ` · compliance removed ${i.usage.removedSentences}` : ""}
              </div>}
              {(i.status === "draft" || i.status === "sent") && (
                <div className="flex flex-wrap gap-2 items-end">
                  <button className="btn min-h-11" onClick={() => setPreview(preview === i.id ? null : i.id)}>{preview === i.id ? t("nladmin.hide") : t("nladmin.preview")}</button>
                  {i.status === "draft" && (<>
                    <input className="input min-h-11 w-64" type="email" dir="ltr" value={testTo} onChange={(e) => setTestTo(e.target.value)} aria-label={t("nladmin.testTo")} />
                    <button className="btn min-h-11" disabled={busy || !testTo} onClick={() => post({ action: "test", id: i.id, to: testTo }, () => t("nladmin.testSent"))}>{t("nladmin.sendTest")}</button>
                    <button className="btn btn-brand min-h-11" disabled={busy || !data.stats.active}
                      onClick={() => { if (confirm(t("nladmin.confirmSend", { n: data.stats.active }))) void post({ action: "send", id: i.id }, (j) => t("nladmin.sendDone", { sent: Number(j.sent ?? 0), failed: Number(j.failed ?? 0) })); }}>
                      {t("nladmin.sendAll", { n: data.stats.active })}
                    </button>
                  </>)}
                </div>
              )}
              {preview === i.id && (
                <iframe title={i.subject ?? "preview"} src={`/api/admin/newsletter?preview=${i.id}`} sandbox="" className="w-full h-[80vh] rounded border border-line bg-white" />
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[16px]">{t("nladmin.import")}</h2>
        <p className="text-[13px] text-text-2">{t("nladmin.importNote")}</p>
        <textarea className="input min-h-32 font-mono text-[13px]" dir="ltr" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder={"ahmed@example.com\nmona@example.com"} />
        <label className="flex gap-2 items-start text-[13px]">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="accent-[var(--brand)] size-5 mt-0.5" />
          <span>{t("nladmin.importConsent")}</span>
        </label>
        <button className="btn self-start min-h-11" disabled={busy || !consent || !emails.trim()}
          onClick={async () => { if (await post({ action: "import", emails, consentConfirmed: true }, (j) => t("nladmin.importDone", { invited: Number(j.invited ?? 0), skipped: Number(j.skipped ?? 0), invalid: Number(j.invalid ?? 0) }))) { setEmails(""); setConsent(false); } }}>
          {t("nladmin.importBtn")}
        </button>
      </section>
    </div>
  );
}
