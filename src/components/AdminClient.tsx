"use client";

import { useCallback, useEffect, useState } from "react";
import type { MarketHoliday, MarketSession } from "@/lib/markets/types";
import { usePrefs } from "./providers";

const MARKETS = ["EGX", "TASI", "ADX", "DFM", "QSE", "BK", "BHB", "MSX"];
const WD_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AdminClient() {
  const { t, prefs } = usePrefs();
  const [token, setToken] = useState("");
  // A signed-in admin needs no token; the field appears only when the API refuses this browser.
  const [needToken, setNeedToken] = useState(false);
  const [cal, setCal] = useState<{ sessions: MarketSession[]; holidays: MarketHoliday[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [market, setMarket] = useState("EGX");
  const [hol, setHol] = useState({ date: "", reason: "" });
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/calendar", { headers: { "x-admin-token": token } });
    if (r.ok) setCal(await r.json()); else { if (r.status === 403) setNeedToken(true); setCal(null); setMsg(t("admin.failed")); }
  }, [token, t]);
  useEffect(() => { load(); }, [load]);

  const post = async (body: object) => {
    const r = await fetch("/api/admin/calendar", { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": token }, body: JSON.stringify(body) });
    setMsg(r.ok ? t("admin.done") : t("admin.failed"));
    if (r.ok) load();
  };

  const wd = prefs.locale === "ar" ? WD_AR : WD_EN;
  const sessions = cal?.sessions.filter((s) => s.market === market) ?? [];
  const holidays = cal?.holidays.filter((h) => h.market === market).sort((a, b) => a.date.localeCompare(b.date)) ?? [];
  const egxExtended = cal?.sessions.some((s) => s.market === "EGX" && s.start === "09:30");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-3 items-end">
        {(needToken || token) && (
        <label className="flex flex-col text-[12px] text-text-2">{t("admin.token")}<input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} dir="ltr" /></label>
        )}
        <label className="flex flex-col text-[12px] text-text-2">{t("admin.market")}
          <select className="input" value={market} onChange={(e) => setMarket(e.target.value)}>{MARKETS.map((m) => <option key={m}>{m}</option>)}</select>
        </label>
        {msg && <span role="status" className="chip chip-info">{msg}</span>}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="card p-4 flex flex-col gap-2">
          <h2 className="!text-[16px]">{t("admin.sessions")}</h2>
          <table className="tbl"><thead><tr><th>{t("admin.days")}</th><th>{t("admin.type")}</th><th className="n">{t("admin.open")}</th><th className="n">{t("admin.close")}</th></tr></thead>
            <tbody>{sessions.map((s, i) => <tr key={i}><td>{wd[s.weekday]}</td><td>{t(`admin.stype.${s.type}`) === `admin.stype.${s.type}` ? s.type : t(`admin.stype.${s.type}`)}</td><td className="n">{s.start}</td><td className="n">{s.end}</td></tr>)}</tbody></table>
          {market === "EGX" && (
            <label className="flex gap-2 items-center mt-2"><input type="checkbox" checked={!!egxExtended} onChange={(e) => post({ action: "egx_extended", enabled: e.target.checked })} />{t("admin.egxExtended")}</label>
          )}
        </section>
        <section className="card p-4 flex flex-col gap-2">
          <h2 className="!text-[16px]">{t("admin.holidays")}</h2>
          {holidays.length === 0 && <p className="text-text-2">{t("admin.noHolidays")}</p>}
          <ul className="flex flex-col">
            {holidays.map((h) => (
              <li key={h.date} className="flex justify-between items-center py-1 border-b border-line">
                <span><span className="num">{h.date}</span> · {h.reason} {h.kind === "emergency" && <span className="chip chip-warn">{t("admin.emergency")}</span>}</span>
                <button className="text-text-2 hover:text-down" onClick={() => post({ action: "remove_holiday", market, date: h.date })}>{t("admin.remove")}</button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 items-end">
            <input className="input num" type="date" value={hol.date} onChange={(e) => setHol({ ...hol, date: e.target.value })} aria-label={t("admin.date")} />
            <input className="input flex-1" value={hol.reason} onChange={(e) => setHol({ ...hol, reason: e.target.value })} placeholder={t("admin.reason")} />
            <button className="btn" disabled={!hol.date || !hol.reason} onClick={() => post({ action: "add_holiday", market, ...hol })}>{t("admin.add")}</button>
          </div>
        </section>
      </div>
      <section className="card p-4 flex flex-col gap-2 !border-down">
        <h2 className="!text-[16px] text-down">{t("admin.emergency")} · {market}</h2>
        <div className="flex flex-wrap gap-2">
          <input className="input flex-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("admin.reason")} />
          <button className="btn !border-down text-down" disabled={reason.length < 2} onClick={() => { if (confirm(`${t("admin.emergencyConfirm")} — ${market}`)) post({ action: "emergency_close", market, reason }); }}>{t("admin.emergencyConfirm")}</button>
        </div>
      </section>
    </div>
  );
}
