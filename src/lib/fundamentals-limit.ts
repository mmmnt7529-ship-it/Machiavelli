import type { Fundamentals, StatementLine } from "./data/types";

/** Keeps the most recent `years` of annual statements (and 4 quarters per year). Values run oldest → newest. */
export function limitStatements(f: Fundamentals, years: number): Fundamentals {
  const cut = (lines: StatementLine[], n: number) => lines.map((l) => ({ ...l, values: l.values.slice(-n) }));
  const part = (p: Fundamentals["income"]) => ({ annual: cut(p.annual, years), quarterly: cut(p.quarterly, years * 4) });
  return { ...f, income: part(f.income), balance: part(f.balance), cashflow: part(f.cashflow) };
}

/** CSV (UTF-8 with BOM so Excel shows Arabic correctly) of all statements. */
export function statementsCsv(f: Fundamentals, label: (key: string) => string, names: Record<"income" | "balance" | "cashflow" | "annual" | "quarterly", string>): string {
  const esc = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const out: string[] = [];
  for (const st of ["income", "balance", "cashflow"] as const) {
    for (const per of ["annual", "quarterly"] as const) {
      const lines = f[st][per];
      if (!lines.length) continue;
      out.push(esc(`${names[st]} — ${names[per]} (${f.currency})`));
      out.push(["", ...lines[0]!.values.map((v) => v.period)].map(esc).join(","));
      for (const l of lines) out.push([label(l.key), ...l.values.map((v) => v.value)].map(esc).join(","));
      out.push("");
    }
  }
  out.push(esc(`${f.source} · ${f.asOf}`));
  return "﻿" + out.join("\r\n");
}
