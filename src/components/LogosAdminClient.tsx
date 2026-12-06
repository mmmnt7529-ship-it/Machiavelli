"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePrefs } from "./providers";
import { CompanyLogo, reloadLogos } from "./ui/CompanyLogo";

interface Row {
  market: string; symbol: string; name_ar: string; name_en: string; website: string | null;
  source: "manual" | "provider" | "logo_service" | null; status: "found" | "missing" | null; version: number;
}
interface Services { logoDev: boolean; brandfetch: boolean; provider: string }

const TOKEN_KEY = "mb.adminToken";
const ERR: Record<string, string> = { too_large: "logos.tooLarge", bad_type: "logos.badType", bad_website: "logos.badWebsite" };

export function LogosAdminClient() {
  const { t } = usePrefs();
  const [token, setToken] = useState("");
  // A signed-in admin needs no token; the field appears only when the API refuses this browser.
  const [needToken, setNeedToken] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [services, setServices] = useState<Services | null>(null);
  const [filter, setFilter] = useState<"all" | "missing">("missing");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Bumped after a change so every CompanyLogo on the page picks up the new manifest.
  const [stamp, setStamp] = useState(0);

  useEffect(() => { setToken(sessionStorage.getItem(TOKEN_KEY) ?? ""); }, []);
  const headers = useMemo(() => ({ "x-admin-token": token }), [token]);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/logos", { headers });
    if (!r.ok) { if (r.status === 403) setNeedToken(true); setRows(null); setMsg(t("logos.failed")); return; }
    const j = (await r.json()) as { rows: Row[]; services: Services };
    setRows(j.rows); setServices(j.services); setMsg(null);
  }, [headers, t]);
  useEffect(() => { load(); }, [load]);

  const changed = async () => {
    reloadLogos();
    await load();
    setStamp((s) => s + 1);
  };

  const act = async (key: string, body: object) => {
    setBusy(key);
    const r = await fetch("/api/admin/logos", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    setMsg(r.ok ? ("checked" in j ? t("logos.fetched", { checked: j.checked, found: j.found }) : t("logos.saved")) : t(ERR[j.error] ?? "logos.failed"));
    if (r.ok) await changed();
  };

  const upload = async (row: Row, file: File) => {
    if (file.size > 2 * 1024 * 1024) { setMsg(t("logos.tooLarge")); return; }
    const fd = new FormData();
    fd.set("market", row.market); fd.set("symbol", row.symbol); fd.set("file", file);
    setBusy(`${row.market}:${row.symbol}`);
    const r = await fetch("/api/admin/logos", { method: "POST", headers, body: fd });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    setMsg(r.ok ? t("logos.saved") : t(ERR[j.error] ?? "logos.failed"));
    if (r.ok) await changed();
  };

  const visible = (rows ?? []).filter((r) =>
    (filter === "all" || r.status !== "found") &&
    (!q || `${r.symbol} ${r.name_ar} ${r.name_en}`.toLowerCase().includes(q.toLowerCase())));
  const found = rows?.filter((r) => r.status === "found").length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4 flex flex-wrap gap-4 items-end">
        {(needToken || token) && (
        <label className="flex flex-col text-[12px] text-text-2">
          {t("admin.token")}
          <input className="input" type="password" dir="ltr" value={token}
            onChange={(e) => { setToken(e.target.value); sessionStorage.setItem(TOKEN_KEY, e.target.value); }} />
        </label>
        )}
        {services && (
          <div className="flex flex-col gap-1 text-[13px]">
            <span className="text-text-2 text-[12px]">{t("logos.services")}</span>
            <span className="flex flex-wrap gap-2">
              <span className={`chip ${services.provider !== "mock" ? "chip-info" : ""}`}>{t("logos.provider")}: {services.provider !== "mock" ? services.provider : t("logos.off")}</span>
              <span className={`chip ${services.logoDev ? "chip-info" : ""}`}>{t("logos.logoDev")}: {services.logoDev ? t("logos.on") : t("logos.off")}</span>
              <span className={`chip ${services.brandfetch ? "chip-info" : ""}`}>{t("logos.brandfetch")}: {services.brandfetch ? t("logos.on") : t("logos.off")}</span>
            </span>
          </div>
        )}
        <button className="btn btn-brand ms-auto min-h-11" disabled={busy === "all"} onClick={() => act("all", { action: "refetch_missing" })}>
          {busy === "all" ? t("logos.fetching") : t("logos.fetchMissing")}
        </button>
      </div>

      {msg && <p role="status" className="text-[14px] text-brand">{msg}</p>}

      <div className="flex flex-wrap gap-3 items-center">
        <div role="radiogroup" className="flex gap-1">
          {(["missing", "all"] as const).map((f) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}
              className={`btn min-h-11 ${filter === f ? "!border-brand text-brand" : ""}`}>
              {f === "all" ? t("logos.filterAll") : t("logos.filterMissing")}
            </button>
          ))}
        </div>
        <input className="input min-h-11" type="search" placeholder={t("logos.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("logos.search")} />
        {rows && <span className="text-[13px] text-text-2">{t("logos.count", { found, total: rows.length })}</span>}
      </div>
      <p className="text-[12px] text-text-2">{t("logos.egxNote")}</p>

      <div className="card overflow-x-auto relative">
        <table className="tbl">
          <thead>
            <tr><th>{t("logos.company")}</th><th>{t("logos.website")}</th><th>{t("logos.source")}</th><th>{t("logos.actions")}</th></tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <LogoRow key={`${r.market}:${r.symbol}:${stamp}`} row={r} busy={busy === `${r.market}:${r.symbol}`}
                onUpload={(f) => upload(r, f)} onAct={(b) => act(`${r.market}:${r.symbol}`, { ...b, market: r.market, symbol: r.symbol })} />
            ))}
          </tbody>
        </table>
        {rows && visible.length === 0 && <p className="p-4 text-text-2 text-[14px]">—</p>}
      </div>
      <p className="text-[12px] text-text-2">{t("logos.uploadHint")}</p>
    </div>
  );
}

function LogoRow({ row, busy, onUpload, onAct }: { row: Row; busy: boolean; onUpload: (f: File) => void; onAct: (b: object) => void }) {
  const { t, prefs } = usePrefs();
  const [site, setSite] = useState(row.website ?? "");
  const file = useRef<HTMLInputElement>(null);
  const name = prefs.locale === "ar" ? row.name_ar : row.name_en;
  const inputId = `logo-${row.market}-${row.symbol}`;
  return (
    <tr aria-busy={busy}>
      <td>
        <span className="flex items-center gap-3">
          <CompanyLogo market={row.market} symbol={row.symbol} nameAr={row.name_ar} nameEn={row.name_en} size={32} />
          <span className="flex flex-col leading-tight">
            <span>{name}</span>
            <bdi dir="ltr" className="num text-[12px] text-text-2">{row.market}:{row.symbol}</bdi>
          </span>
        </span>
      </td>
      <td>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onAct({ action: "website", website: site.trim() || null }); }}>
          <input className="input w-48" dir="ltr" value={site} onChange={(e) => setSite(e.target.value)} placeholder="example.com" aria-label={`${t("logos.website")} — ${name}`} />
          <button className="btn min-h-11" disabled={busy || site === (row.website ?? "")}>{t("logos.saveWebsite")}</button>
        </form>
      </td>
      <td className="whitespace-nowrap">
        {row.status === "found" && row.source
          ? <span className="chip chip-info">{t(`logos.src.${row.source}`)}</span>
          : <span className="chip chip-warn">{row.status === "missing" ? t("logos.missing") : t("logos.notChecked")}</span>}
      </td>
      <td>
        <span className="flex flex-wrap gap-2">
          <input ref={file} id={inputId} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
          <button className="btn btn-brand min-h-11" disabled={busy} onClick={() => file.current?.click()}>
            {row.status === "found" ? t("logos.replace") : t("logos.upload")}
          </button>
          {row.source === "manual"
            ? <button className="btn min-h-11" disabled={busy} onClick={() => onAct({ action: "remove_manual" })}>{t("logos.removeManual")}</button>
            : <button className="btn min-h-11" disabled={busy} onClick={() => onAct({ action: "refetch" })}>{t("logos.refetch")}</button>}
        </span>
      </td>
    </tr>
  );
}
