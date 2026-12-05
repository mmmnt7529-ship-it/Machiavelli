/**
 * Seed configuration. In production these rows live in the `markets`,
 * `market_sessions` and `market_holidays` tables (see db/migrations) and are
 * edited from the admin panel. This file is only the default seed and the
 * in-memory fallback when DATABASE_URL is not set.
 */
import type { Market, MarketCode, MarketHoliday, MarketSession, SessionType } from "./types";

export const MARKETS: Market[] = [
  {
    code: "EGX", mic: "XCAI", nameAr: "البورصة المصرية", nameEn: "Egyptian Exchange",
    cityAr: "القاهرة", cityEn: "Cairo", currency: "EGP", priceUnit: "EGP",
    timezone: "Africa/Cairo", dailyLimit: 0.2, mainIndex: "EGX30",
    indices: ["EGX30", "EGX70", "EGX100"], order: 1, enabled: true, delayMinutes: 15,
  },
  {
    code: "TASI", mic: "XSAU", nameAr: "تداول السعودية", nameEn: "Saudi Exchange",
    cityAr: "الرياض", cityEn: "Riyadh", currency: "SAR", priceUnit: "SAR",
    timezone: "Asia/Riyadh", dailyLimit: 0.1, mainIndex: "TASI",
    indices: ["TASI", "MT30"], order: 2, enabled: true, delayMinutes: 15,
  },
  {
    code: "ADX", mic: "XADS", nameAr: "سوق أبوظبي", nameEn: "Abu Dhabi Securities Exchange",
    cityAr: "أبوظبي", cityEn: "Abu Dhabi", currency: "AED", priceUnit: "AED",
    timezone: "Asia/Dubai", dailyLimit: 0.1, mainIndex: "FADGI",
    indices: ["FADGI"], order: 3, enabled: true, delayMinutes: 15,
  },
  {
    code: "DFM", mic: "XDFM", nameAr: "سوق دبي المالي", nameEn: "Dubai Financial Market",
    cityAr: "دبي", cityEn: "Dubai", currency: "AED", priceUnit: "AED",
    timezone: "Asia/Dubai", dailyLimit: 0.1, mainIndex: "DFMGI",
    indices: ["DFMGI"], order: 4, enabled: true, delayMinutes: 15,
  },
  {
    code: "QSE", mic: "DSMD", nameAr: "بورصة قطر", nameEn: "Qatar Stock Exchange",
    cityAr: "الدوحة", cityEn: "Doha", currency: "QAR", priceUnit: "QAR",
    timezone: "Asia/Qatar", dailyLimit: 0.1, mainIndex: "QE",
    indices: ["QE"], order: 5, enabled: true, delayMinutes: 15,
  },
  {
    code: "BK", mic: "XKUW", nameAr: "بورصة الكويت", nameEn: "Boursa Kuwait",
    cityAr: "الكويت", cityEn: "Kuwait City", currency: "KWD", priceUnit: "fils",
    timezone: "Asia/Kuwait", dailyLimit: 0.1, mainIndex: "BKA",
    indices: ["BKA", "BKP"], order: 6, enabled: true, delayMinutes: 15,
  },
  {
    code: "BHB", mic: "XBAH", nameAr: "بورصة البحرين", nameEn: "Bahrain Bourse",
    cityAr: "المنامة", cityEn: "Manama", currency: "BHD", priceUnit: "BHD",
    timezone: "Asia/Bahrain", dailyLimit: 0.1, mainIndex: "BAX",
    indices: ["BAX"], order: 7, enabled: true, delayMinutes: 15,
  },
  {
    code: "MSX", mic: "XMUS", nameAr: "بورصة مسقط", nameEn: "Muscat Stock Exchange",
    cityAr: "مسقط", cityEn: "Muscat", currency: "OMR", priceUnit: "OMR",
    timezone: "Asia/Muscat", dailyLimit: 0.1, mainIndex: "MSX30",
    indices: ["MSX30"], order: 8, enabled: true, delayMinutes: 15,
  },
];

export const DEFAULT_MARKET: MarketCode = "EGX";

const SUN_THU = [0, 1, 2, 3, 4];
const MON_FRI = [1, 2, 3, 4, 5];

type Row = [SessionType, string, string];

function expand(market: MarketCode, days: number[], rows: Row[]): MarketSession[] {
  return days.flatMap((weekday) =>
    rows.map(([type, start, end]) => ({ market, weekday, type, start, end })),
  );
}

/**
 * EGX: continuous 10:00–14:30. The board approved 9:30–15:00 but it is not
 * confirmed, so it is just another row set the admin can switch to.
 */
export const EGX_EXTENDED_SESSION: Row[] = [["continuous", "09:30", "15:00"]];

export const DEFAULT_SESSIONS: MarketSession[] = [
  ...expand("EGX", SUN_THU, [["continuous", "10:00", "14:30"]]),
  ...expand("TASI", SUN_THU, [
    ["opening_auction", "09:30", "10:00"],
    ["continuous", "10:00", "15:00"],
    ["closing_auction", "15:00", "15:10"],
    ["trade_at_last", "15:10", "15:20"],
  ]),
  ...expand("ADX", MON_FRI, [
    ["pre_open", "09:30", "10:00"],
    ["continuous", "10:00", "14:45"],
    ["closing_auction", "14:45", "15:00"],
  ]),
  ...expand("DFM", MON_FRI, [
    ["pre_open", "09:30", "10:00"],
    ["continuous", "10:00", "14:45"],
    ["closing_auction", "14:45", "15:00"],
  ]),
  ...expand("QSE", SUN_THU, [
    ["pre_open", "09:00", "09:30"],
    ["continuous", "09:30", "13:00"],
    ["closing_auction", "13:00", "13:15"],
  ]),
  ...expand("BK", SUN_THU, [
    ["continuous", "09:00", "13:00"],
    ["closing_auction", "13:00", "13:10"],
    ["trade_at_last", "13:10", "13:15"],
  ]),
  ...expand("BHB", SUN_THU, [
    ["pre_open", "09:15", "09:30"],
    ["continuous", "09:30", "13:00"],
  ]),
  ...expand("MSX", SUN_THU, [
    ["pre_open", "09:30", "10:00"],
    ["continuous", "10:00", "14:45"],
    ["closing_auction", "14:45", "15:00"],
  ]),
];

/** Seed holidays. Verify each year against the official exchange calendars. */
export const DEFAULT_HOLIDAYS: MarketHoliday[] = [
  { market: "EGX", date: "2026-12-24", reason: "إجازة رسمية (مثال)", kind: "official" },
  { market: "EGX", date: "2027-01-07", reason: "عيد الميلاد المجيد", kind: "official" },
  { market: "EGX", date: "2027-01-25", reason: "عيد الشرطة وثورة 25 يناير", kind: "official" },
  { market: "TASI", date: "2027-02-22", reason: "يوم التأسيس", kind: "official" },
  { market: "ADX", date: "2026-12-02", reason: "عيد الاتحاد", kind: "official" },
  { market: "DFM", date: "2026-12-02", reason: "عيد الاتحاد", kind: "official" },
  { market: "QSE", date: "2026-12-18", reason: "اليوم الوطني", kind: "official" },
  { market: "BHB", date: "2026-12-16", reason: "العيد الوطني", kind: "official" },
  { market: "BHB", date: "2026-12-17", reason: "العيد الوطني", kind: "official" },
];

export function getMarketConfig(code: string): Market | undefined {
  return MARKETS.find((m) => m.code === code.toUpperCase());
}
