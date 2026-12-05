"use client";

import { useEffect, useState } from "react";
import type { SearchHit } from "@/lib/search";
import { usePrefs } from "./providers";

export function SymbolPicker({ onPick, placeholder }: { onPick: (h: SearchHit) => void; placeholder?: string }) {
  const { prefs, t } = usePrefs();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  useEffect(() => {
    if (!q.trim()) return setHits([]);
    const id = setTimeout(() => fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setHits), 120);
    return () => clearTimeout(id);
  }, [q]);
  return (
    <div className="relative">
      <input className="input w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder ?? t("search.placeholder")} />
      {hits.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full card p-1 max-h-72 overflow-auto">
          {hits.filter((h) => h.kind === "stock").map((h) => (
            <li key={`${h.market}:${h.symbol}`}>
              <button type="button" className="w-full text-start px-3 py-1.5 rounded hover:bg-surface-2 flex justify-between gap-2 text-sm" onClick={() => { onPick(h); setQ(""); setHits([]); }}>
                <span>{prefs.locale === "ar" ? h.nameAr : h.nameEn}</span>
                <span className="num text-text-2">{h.market}:{h.symbol}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
