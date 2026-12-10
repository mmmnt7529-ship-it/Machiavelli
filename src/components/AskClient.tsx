"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/ui/Link";
import { useAccount } from "@/lib/client/account";
import { tList } from "@/lib/i18n";
import { Markdown } from "./Markdown";
import { usePrefs } from "./providers";

const CHAT_KEY = "mb.chat";
const MAX_SAVED = 40;

interface Msg { role: "user" | "assistant"; content: string; tools?: string[]; error?: string; upgrade?: boolean }

export function AskClient({ initialQuestion, aiOn }: { initialQuestion?: string; aiOn: boolean }) {
  const { t, messages: dict } = usePrefs();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(initialQuestion ?? "");
  const [dialect, setDialect] = useState<"fusha" | "egyptian">("egyptian");
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const account = useAccount();
  // Before the first answer, show the allowance from the account; afterwards the server's live count.
  const left = remaining ?? (account ? Math.max(0, account.limits.askPerDay - account.usage.askToday) : null);
  const endRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" });
  }, [msgs]);
  // The chat lives only in this browser (see /legal/privacy); restore it once, save after each answer.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CHAT_KEY) ?? "null") as Msg[] | null;
      if (Array.isArray(saved) && saved.length) setMsgs(saved.slice(-MAX_SAVED));
    } catch { /* ignore */ }
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current || busy) return;
    try {
      const keep = msgs.filter((m) => !m.error && !m.upgrade).slice(-MAX_SAVED);
      if (keep.length) localStorage.setItem(CHAT_KEY, JSON.stringify(keep));
      else localStorage.removeItem(CHAT_KEY);
    } catch { /* quota */ }
  }, [msgs, busy]);
  const clearChat = () => { setMsgs([]); try { localStorage.removeItem(CHAT_KEY); } catch { /* ignore */ } };

  const send = async (q: string) => {
    if (!q.trim() || busy) return;
    const history: Msg[] = [...msgs, { role: "user", content: q.trim() }];
    setMsgs([...history, { role: "assistant", content: "", tools: [] }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dialect, messages: history.filter((m) => !m.error).map(({ role, content }) => ({ role, content })) }),
      });
      if (res.status === 429) {
        setRemaining(0);
        const j = await res.json().catch(() => ({}));
        const pro = account?.plan === "pro";
        setMsgs((m) => [...m.slice(0, -1), {
          role: "assistant", content: "", upgrade: !pro,
          error: pro ? t("ai.quota", { n: 0 }) : t("ai.quotaDone", { n: j.limit ?? account?.limits.askPerDay ?? "", pro: account?.proLimits.askPerDay ?? "" }),
        }]);
        return;
      }
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          if (!p.trim()) continue;
          const ev = JSON.parse(p) as { type: string; delta?: string; name?: string; remaining?: number; message?: string };
          setMsgs((m) => {
            const last = { ...m[m.length - 1]! };
            if (ev.type === "text") last.content += ev.delta;
            if (ev.type === "tool") last.tools = [...(last.tools ?? []), ev.name!];
            if (ev.type === "error") last.error = ev.message;
            return [...m.slice(0, -1), last];
          });
          if (ev.type === "quota") setRemaining(ev.remaining ?? null);
        }
      }
    } catch {
      setMsgs((m) => [...m.slice(0, -1), { ...m[m.length - 1]!, error: "network" }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {!aiOn && <p className="text-[13px] px-3 py-2 rounded border border-line text-text-2">{t("ai.noKey")}</p>}
      <div className="flex flex-wrap items-center gap-3 text-[13px]">
        <span className="text-text-2">{t("ai.dialect")}</span>
        <div className="seg">
          {(["fusha", "egyptian"] as const).map((d) => <button key={d} aria-pressed={dialect === d} onClick={() => setDialect(d)}>{t(`ai.${d}`)}</button>)}
        </div>
        {left != null && <span className="chip ms-auto">{t("ai.quota", { n: left })}</span>}
        {msgs.length > 0 && <button className="btn min-h-11" onClick={clearChat} disabled={busy}>{t("ai.clearChat")}</button>}
      </div>

      {msgs.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {tList(dict, "ai.suggestions").map((s) => <button key={s} className="btn" onClick={() => send(s)}>{s}</button>)}
        </div>
      )}

      <div className="flex flex-col gap-4" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "self-end max-w-[85%] card px-4 py-2 bg-surface-2" : "card p-4"}>
            {m.role === "assistant" && (m.tools?.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1 mb-2">{[...new Set(m.tools)].map((tl) => <span key={tl} className="chip chip-info num">{tl}</span>)}</div>
            )}
            {m.role === "assistant" ? (
              m.content ? <Markdown text={m.content} /> : !m.error && <p className="text-text-2 animate-pulse">{t("ai.thinking")}</p>
            ) : (
              <p>{m.content}</p>
            )}
            {m.error && <p className="text-[13px]" style={{ color: "var(--warn)" }}>{t(`ai.err.${m.error}`) !== `ai.err.${m.error}` ? t(`ai.err.${m.error}`) : m.error}</p>}
            {m.role === "assistant" && m.content && !(busy && i === msgs.length - 1) && (
              <p className="mt-3 pt-2 border-t border-line text-[12px] text-text-2">{t("common.notAdvice")}</p>
            )}
            {m.upgrade && <Link href="/subscribe" className="btn btn-brand self-start mt-2 min-h-11">{t("account.upgrade")}</Link>}
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] lg:bottom-2 card p-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="input flex-1" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("ai.askPlaceholder")} aria-label={t("nav.ask")} dir="auto" />
        <button className="btn btn-brand" disabled={busy || !input.trim()}>{t("ai.send")}</button>
      </form>
      <p className="text-[12px] text-text-2 leading-5">{t("ai.chatPrivacy")} <Link href="/legal/privacy" className="underline">{t("legal.privacy")}</Link></p>
    </div>
  );
}
