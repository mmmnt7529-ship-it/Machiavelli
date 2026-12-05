"use client";

import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { localizePath } from "@/lib/i18n/paths";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchHit } from "@/lib/search";
import { usePrefs } from "../providers";

export function SearchBox() {
  const { t, prefs } = usePrefs();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!q.trim()) return setHits([]);
    const ctl = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then((h: SearchHit[]) => { setHits(h); setActive(0); })
        .catch(() => {});
    }, 120);
    return () => { clearTimeout(id); ctl.abort(); };
  }, [q]);

  const go = (h: SearchHit) => {
    setOpen(false);
    setQ("");
    router.push(localizePath(h.kind === "index" ? `/market/${h.market}/${h.symbol}` : `/stock/${h.market}/${encodeURIComponent(h.symbol)}`, prefs.locale));
  };

  return (
    <div className="relative w-full max-w-md">
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && hits[active]) go(hits[active]);
          if (e.key === "Escape") { setOpen(false); inputRef.current?.blur(); }
        }}
        placeholder={t("search.placeholder")}
        aria-label={t("search.placeholder")}
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls="search-results"
        className="input w-full ps-9"
      />
      <svg aria-hidden className="absolute top-1/2 -translate-y-1/2 start-3 muted" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="7" cy="7" r="5" /><path d="M11 11l4 4" /></svg>
      <kbd className="hidden md:block absolute top-1/2 -translate-y-1/2 end-2 chip text-[11px]">/</kbd>
      {open && q && (
        <ul id="search-results" role="listbox" className="absolute z-50 mt-1 w-full card p-1 max-h-96 overflow-auto">
          {hits.length === 0 && <li className="px-3 py-2 muted text-sm">{t("search.empty")}</li>}
          {hits.map((h, i) => (
            <li key={`${h.market}:${h.symbol}`} role="option" aria-selected={i === active}>
              <button
                onMouseDown={(e) => { e.preventDefault(); go(h); }}
                className={`w-full text-start flex items-center justify-between gap-3 px-3 py-2 rounded text-sm ${i === active ? "bg-surface-2" : ""}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {h.kind !== "index" && <CompanyLogo market={h.market} symbol={h.symbol} nameAr={h.nameAr} nameEn={h.nameEn} size={20} />}
                  <span className="truncate">{prefs.locale === "ar" ? h.nameAr : h.nameEn}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <bdi dir="ltr" className="num text-text-2">{h.symbol}</bdi>
                  <span className="chip">{h.kind === "index" ? t("search.indices") : h.market}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
