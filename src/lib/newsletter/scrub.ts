import { findBanned } from "../compliance";
import type { Issue } from "./types";

/** Removes any sentence that reads as an order or a promise (see compliance.ts). */
export function scrubIssue(issue: Issue): { issue: Issue; removed: number } {
  let removed = 0;
  const clean = (t: string): string => {
    if (!findBanned(t).length) return t;
    const kept = t.split(/(?<=[.!?؟\n])\s+/).filter((sentence) => {
      const bad = findBanned(sentence).length > 0;
      if (bad) removed++;
      return !bad;
    });
    return kept.join(" ");
  };
  const walk = (v: unknown, key?: string): unknown => {
    if (typeof v === "string") return key === "url" ? v : clean(v);
    if (Array.isArray(v)) return v.map((x) => walk(x)).filter((x) => x !== "");
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    return v;
  };
  return { issue: walk(issue) as Issue, removed };
}
