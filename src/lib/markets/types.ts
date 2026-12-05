export type MarketCode = "EGX" | "TASI" | "ADX" | "DFM" | "QSE" | "BK" | "BHB" | "MSX";

export type SessionType =
  | "pre_open"
  | "opening_auction"
  | "continuous"
  | "closing_auction"
  | "trade_at_last";

export type MarketStatus =
  | "open"
  | "pre_open"
  | "opening_auction"
  | "closing_auction"
  | "trade_at_last"
  | "closed"
  | "holiday";

export interface Market {
  code: MarketCode;
  mic: string;
  nameAr: string;
  nameEn: string;
  cityAr: string;
  cityEn: string;
  currency: "EGP" | "SAR" | "AED" | "QAR" | "KWD" | "BHD" | "OMR";
  /** Display unit for prices. Kuwait quotes in fils (1 KWD = 1000 fils). */
  priceUnit: "EGP" | "SAR" | "AED" | "QAR" | "fils" | "BHD" | "OMR";
  timezone: string;
  /** Max daily move (fraction). Used for data-quality checks. */
  dailyLimit: number;
  mainIndex: string;
  indices: string[];
  order: number;
  enabled: boolean;
  /** Licensed feed latency in minutes. 0 = realtime. */
  delayMinutes: number;
}

/** One row of the market_sessions table. Times are local "HH:MM". */
export interface MarketSession {
  market: MarketCode;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  type: SessionType;
  start: string;
  end: string;
}

/** One row of the market_holidays table. */
export interface MarketHoliday {
  market: MarketCode;
  /** Local date YYYY-MM-DD */
  date: string;
  reason: string;
  kind: "official" | "ramadan" | "emergency";
  /** Optional replacement sessions for that day (e.g. Ramadan hours). Empty = closed all day. */
  sessions?: Omit<MarketSession, "market" | "weekday">[];
}
