/** Pure payment helpers (no server dependencies; unit-tested). */
import { randomInt } from "node:crypto";

export type Period = "monthly" | "yearly";

const toLatinDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** Egyptian mobile wallet number: 01XXXXXXXXX (also accepts +20 / 0020 and Arabic digits). */
export function normalizeWallet(raw: string): string | null {
  let s = toLatinDigits(raw).replace(/[\s\-()]/g, "");
  s = s.replace(/^(\+20|0020)/, "0");
  return /^01[0125]\d{8}$/.test(s) ? s : null;
}

/** Transaction id from the wallet's confirmation SMS. Compared case- and space-insensitively. */
export function normalizeTxn(raw: string): string | null {
  const s = toLatinDigits(raw).replace(/[\s\-]/g, "").toUpperCase();
  return /^[A-Z0-9]{6,30}$/.test(s) ? s : null;
}

/** A plausible email address, lower-cased; null otherwise. */
export function normalizeEmail(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : null;
}

export function newReference(digits = 4): string {
  const n = randomInt(10 ** (digits - 1), 10 ** digits);
  return `MB-${n}`;
}

export function addPeriod(from: Date, period: Period): Date {
  const d = new Date(from);
  if (period === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

