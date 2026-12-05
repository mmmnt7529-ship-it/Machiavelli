"use client";

import { useId, useState, type ReactNode } from "react";
import { term } from "@/lib/glossary";
import { usePrefs } from "../providers";

/** Hover/focus a financial term to see a two-line plain explanation. */
export function Term({ k, children }: { k: string; children: ReactNode }) {
  const { prefs } = usePrefs();
  const [open, setOpen] = useState(false);
  const id = useId();
  const g = term(k);
  if (!g) return <>{children}</>;
  const e = g[prefs.locale];
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="underline decoration-dotted decoration-text-3 underline-offset-4 text-start" aria-describedby={id} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
        {children}
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute z-40 top-full mt-1 start-0 w-64 card p-3 text-[13px] leading-6 shadow-none">
          <span className="block font-medium mb-1">{e.name}</span>
          <span className="text-text-2">{e.def}</span>
        </span>
      )}
    </span>
  );
}
