import "server-only";
import type { Limits, Plan, PlanPrices } from "../plans";
import { askUsedToday } from "./quota";
import { effectivePlan, type User } from "./session";
import { getLimits, getPrices } from "./settings";

export interface AccountView {
  signedIn: boolean;
  email: string | null;
  role: "user" | "admin";
  plan: Plan;
  planUntil: string | null;
  limits: Limits;
  /** Pro limits, to tell free users what upgrading unlocks. */
  proLimits: Limits;
  freeLimits: Limits;
  prices: PlanPrices;
  usage: { askToday: number };
}

/** What the browser may know about the visitor: plan, effective limits, today's usage. */
export async function accountView(user: User | null): Promise<AccountView> {
  const [limits, prices] = await Promise.all([getLimits(), getPrices()]);
  const plan = effectivePlan(user);
  return {
    signedIn: !!user?.email,
    email: user?.email ?? null,
    role: user?.role ?? "user",
    plan,
    planUntil: plan === "pro" ? user!.plan_until : null,
    limits: limits[plan],
    proLimits: limits.pro,
    freeLimits: limits.free,
    prices,
    usage: { askToday: user ? await askUsedToday(user.id) : 0 },
  };
}

/** Effective limits for a user (server-side enforcement). */
export async function limitsFor(user: User | null): Promise<{ plan: Plan; limits: Limits }> {
  const plan = effectivePlan(user);
  return { plan, limits: (await getLimits())[plan] };
}
