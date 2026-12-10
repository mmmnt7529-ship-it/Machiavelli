/**
 * Free vs Pro ("ميكافيلي برو"). These are defaults only: the live values are
 * stored in app_settings and edited from the admin panel (/admin/settings).
 * Shared by server (enforcement) and client (locks), so no server imports here.
 */
export type Plan = "free" | "pro";
export type AlertKind = "price_above" | "price_below" | "change_pct" | "unusual_volume" | "sma_cross" | "disclosure";
export const PRICE_ALERT_KINDS: AlertKind[] = ["price_above", "price_below", "change_pct"];

export interface Limits {
  /** Technical indicators shown at once; null = unlimited. */
  indicators: number | null;
  drawings: boolean;
  /** Full reading: three scenarios and levels. Free gets the summary. */
  readingFull: boolean;
  askPerDay: number;
  screenerAdvanced: boolean;
  screenerText: boolean;
  watchlists: number | null;
  watchlistItems: number | null;
  alerts: number | null;
  alertKinds: AlertKind[];
  portfolio: boolean;
  financialYears: number;
  financialExport: boolean;
  ads: boolean;
}

export interface PlanPrices {
  monthly: number;
  yearly: number;
  /** "You and a friend": one payment, a year of Pro for two people. */
  duoYearly: number;
  currency: "EGP";
}

export const DEFAULT_LIMITS: Record<Plan, Limits> = {
  free: {
    indicators: 3, drawings: false, readingFull: false, askPerDay: 5, screenerAdvanced: false, screenerText: false,
    watchlists: 1, watchlistItems: 20, alerts: 3, alertKinds: PRICE_ALERT_KINDS, portfolio: false,
    financialYears: 2, financialExport: false, ads: true,
  },
  pro: {
    indicators: null, drawings: true, readingFull: true, askPerDay: 200, screenerAdvanced: true, screenerText: true,
    watchlists: null, watchlistItems: null, alerts: null,
    alertKinds: ["price_above", "price_below", "change_pct", "unusual_volume", "sma_cross", "disclosure"], portfolio: true,
    financialYears: 10, financialExport: true, ads: false,
  },
};

export const DEFAULT_PRICES: PlanPrices = { monthly: 99, yearly: 535, duoYearly: 750, currency: "EGP" };

export type Bundle = "single" | "duo";

/** What the duo offer saves against two separate yearly subscriptions. */
export const duoSaving = (p: Pick<PlanPrices, "yearly" | "duoYearly">) => Math.max(0, p.yearly * 2 - p.duoYearly);

/** Paid feature keys that show a gold lock for free users. */
export type Feature = "drawings" | "readingFull" | "screenerAdvanced" | "screenerText" | "portfolio" | "financialExport" | "financialYears" | "alertKinds" | "indicators" | "watchlists" | "watchlistItems" | "alerts" | "askPerDay";
