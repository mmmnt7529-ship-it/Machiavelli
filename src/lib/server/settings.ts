import "server-only";
import { DEFAULT_LIMITS, DEFAULT_PRICES, type Limits, type Plan, type PlanPrices } from "../plans";
import { appDb } from "./appdb";

export interface PaymentSettings {
  /** Shown to payers: "reviewed within working hours". */
  reviewHoursAr: string;
  reviewHoursEn: string;
  /** Days before expiry to remind. */
  reminderDays: number;
}

const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  reviewHoursAr: "الأحد إلى الخميس، 10 صباحًا إلى 6 مساءً بتوقيت القاهرة",
  reviewHoursEn: "Sunday to Thursday, 10:00 to 18:00 Cairo time",
  reminderDays: 3,
};

async function read<T>(key: string, def: T): Promise<T> {
  const db = await appDb();
  const { rows } = await db.query<{ value: T }>(`SELECT value FROM app_settings WHERE key = $1`, [key]);
  const v = rows[0]?.value;
  if (!v) return def;
  // Merge so new settings fields get their defaults.
  return (typeof def === "object" && def && !Array.isArray(def) ? deepMerge(def, v) : v) as T;
}

function deepMerge<T>(a: T, b: unknown): T {
  if (!b || typeof b !== "object" || Array.isArray(b)) return (b ?? a) as T;
  const out = { ...(a as Record<string, unknown>) };
  for (const [k, v] of Object.entries(b)) {
    const av = out[k];
    out[k] = av && typeof av === "object" && !Array.isArray(av) ? deepMerge(av, v) : v;
  }
  return out as T;
}

export const getLimits = () => read<Record<Plan, Limits>>("limits", DEFAULT_LIMITS);
export const getPrices = () => read<PlanPrices>("plans", DEFAULT_PRICES);
export const getPaymentSettings = () => read<PaymentSettings>("payments", DEFAULT_PAYMENT_SETTINGS);

export async function writeSetting(key: "limits" | "plans" | "payments", value: unknown, by: string) {
  const db = await appDb();
  await db.query(
    `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [key, JSON.stringify(value), by],
  );
}
