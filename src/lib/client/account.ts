"use client";

import { useSyncExternalStore } from "react";
import type { Limits, Plan, PlanPrices } from "@/lib/plans";

/** Mirror of the server's AccountView (/api/me). */
export interface Account {
  signedIn: boolean;
  email: string | null;
  role: "user" | "admin";
  plan: Plan;
  planUntil: string | null;
  limits: Limits;
  proLimits: Limits;
  freeLimits: Limits;
  prices: PlanPrices;
  usage: { askToday: number };
}

let current: Account | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Re-reads /api/me (after sign-in, sign-out, payment approval…). */
export function refreshAccount(): Promise<void> {
  inflight ??= fetch("/api/me", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((a: Account | null) => { if (a) current = a; })
    .catch(() => {})
    .finally(() => { inflight = null; listeners.forEach((l) => l()); });
  return inflight;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!current && !inflight) void refreshAccount();
  return () => listeners.delete(cb);
}

/** The visitor's account, or null while loading. Pages stay cacheable: this is fetched in the browser. */
export function useAccount(): Account | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
