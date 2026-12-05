import { rsi, sma, lastOf } from "./analysis/indicators";
import { getBars, getFundamentals, getMarketQuotes } from "./data/repo";
import type { SectorKey } from "./data/universe";
import { enabledMarkets } from "./markets/calendar";
import type { MarketCode } from "./markets/types";

export interface Filters {
  markets?: MarketCode[];
  sectors?: SectorKey[];
  peMin?: number; peMax?: number;
  pbMin?: number; pbMax?: number;
  dyMin?: number; dyMax?: number;
  mcapMinUsd?: number;
  changeMin?: number; changeMax?: number;
  rsiMin?: number; rsiMax?: number;
  aboveSma50?: boolean;
}

export interface ScreenRow {
  market: MarketCode; symbol: string; nameAr: string; nameEn: string; sector: string;
  price: number; changePct: number; pe: number | null; pb: number | null; dy: number; marketCap: number;
  marketCapUsd: number; rsi14: number | null; aboveSma50: boolean | null; asOf: string; source: string;
}

/** Approximate USD rates (daily-refreshed in production from the fx_rates table). */
export const USD_PER: Record<string, number> = {
  EGP: 1 / 48.5, SAR: 1 / 3.75, AED: 1 / 3.6725, QAR: 1 / 3.64, KWD: 3.25, BHD: 2.65, OMR: 2.6, USD: 1,
};
const CCY: Record<MarketCode, string> = { EGX: "EGP", TASI: "SAR", ADX: "AED", DFM: "AED", QSE: "QAR", BK: "KWD", BHB: "BHD", MSX: "OMR" };

export async function runScreen(f: Filters): Promise<ScreenRow[]> {
  const markets = f.markets?.length ? f.markets : enabledMarkets().map((m) => m.code);
  const needTech = f.rsiMin != null || f.rsiMax != null || f.aboveSma50 != null;
  const out: ScreenRow[] = [];
  for (const m of markets) {
    const rows = await getMarketQuotes(m);
    for (const r of rows) {
      if (f.sectors?.length && !f.sectors.includes(r.sector as SectorKey)) continue;
      const fu = await getFundamentals(m, r.symbol);
      const pe = fu?.pe ?? null, pb = fu?.pb ?? null, dy = fu?.dividendYield ?? 0;
      const mcapUsd = r.marketCap * (USD_PER[CCY[m]] ?? 0);
      if (f.peMin != null && (pe == null || pe < f.peMin)) continue;
      if (f.peMax != null && (pe == null || pe > f.peMax)) continue;
      if (f.pbMin != null && (pb == null || pb < f.pbMin)) continue;
      if (f.pbMax != null && (pb == null || pb > f.pbMax)) continue;
      if (f.dyMin != null && dy < f.dyMin) continue;
      if (f.dyMax != null && dy > f.dyMax) continue;
      if (f.mcapMinUsd != null && mcapUsd < f.mcapMinUsd) continue;
      if (f.changeMin != null && r.changePct < f.changeMin) continue;
      if (f.changeMax != null && r.changePct > f.changeMax) continue;
      let r14: number | null = null, above: boolean | null = null;
      if (needTech) {
        const { bars } = await getBars({ market: m, symbol: r.symbol, range: "1Y" });
        const closes = bars.map((b) => b.close);
        r14 = lastOf(rsi(closes));
        const s50 = lastOf(sma(closes, 50));
        above = s50 != null ? closes[closes.length - 1]! > s50 : null;
        if (f.rsiMin != null && (r14 == null || r14 < f.rsiMin)) continue;
        if (f.rsiMax != null && (r14 == null || r14 > f.rsiMax)) continue;
        if (f.aboveSma50 != null && above !== f.aboveSma50) continue;
      }
      out.push({
        market: m, symbol: r.symbol, nameAr: r.nameAr, nameEn: r.nameEn, sector: r.sector, price: r.price,
        changePct: r.changePct, pe, pb, dy, marketCap: r.marketCap, marketCapUsd: mcapUsd, rsi14: r14, aboveSma50: above,
        asOf: r.asOf, source: r.source,
      });
    }
  }
  return out.sort((a, b) => b.marketCapUsd - a.marketCapUsd);
}

// ---------- rule-based natural-language parser (works without AI) ----------
const MARKET_WORDS: [RegExp, MarketCode][] = [
  [/مصر(?!ف)|egypt|egx/i, "EGX"],
  [/سعودي|السعودي|سعوديه|السعودية|saudi|tasi|tadawul|تداول/i, "TASI"],
  [/ابوظبي|أبوظبي|ابو ظبي|abu dhabi|adx/i, "ADX"],
  [/دبي|dubai|dfm/i, "DFM"],
  [/قطر|قطري|qatar|qse/i, "QSE"],
  [/كويت|كويتي|kuwait/i, "BK"],
  [/بحرين|بحريني|bahrain/i, "BHB"],
  [/عمان|عماني|مسقط|oman|muscat/i, "MSX"],
];
const SECTOR_WORDS: [RegExp, SectorKey][] = [
  [/بنوك|بنك|مصارف|مصرف|banks?/i, "banks"],
  [/عقار|real estate|property/i, "real_estate"],
  [/اتصالات|telecom/i, "telecom"],
  [/اسمد|أسمد|كيماو|بتروكيم|chemical|fertili/i, "chemicals"],
  [/اغذي|أغذي|غذائ|food/i, "food"],
  [/صحه|صحة|ادوي|أدوي|دواء|مستشف|health|pharma/i, "healthcare"],
  [/طاقه|طاقة|بترول|نفط|غاز|energy|oil/i, "energy"],
  [/تكنولوج|فنتك|tech/i, "technology"],
  [/حديد|صلب|الومنيوم|ألومنيوم|معادن|steel|metal/i, "basic_resources"],
  [/خدمات ماليه|خدمات مالية|سمسره|استثمار|financial services|brokerage/i, "financial_services"],
  [/مقاولات|اسمنت|أسمنت|construction|cement/i, "construction"],
];

function num(s: string): number {
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  return Number(s.replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d))).replace("٫", ".").replace(",", "."));
}

export function parseScreenerText(text: string): Filters {
  const f: Filters = {};
  const t = text.replace(/[أإآ]/g, "ا");
  const markets = MARKET_WORDS.filter(([re]) => re.test(t)).map(([, m]) => m);
  if (/امارات|اماراتي|uae|emirat/i.test(t)) markets.push("ADX", "DFM");
  if (/خليج|gulf|gcc/i.test(t)) markets.push("TASI", "ADX", "DFM", "QSE", "BK", "BHB", "MSX");
  if (markets.length) f.markets = [...new Set(markets)];
  const sectors = SECTOR_WORDS.filter(([re]) => re.test(t)).map(([, s]) => s);
  if (sectors.length) f.sectors = [...new Set(sectors)];
  const N = "([0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?)";
  const LT = "(?:اقل من|أقل من|تحت|دون|below|under|less than|<)";
  const GT = "(?:اكبر من|أكبر من|اكتر من|أكثر من|فوق|اعلى من|أعلى من|above|over|more than|>)";
  const grab = (kw: string, op: string) => t.match(new RegExp(`${kw}[^0-9٠-٩]{0,25}?${op}\\s*${N}`, "i"));
  const PE = "(?:مكرر|مضاعف ربحي|مكرر ربحي|p/?e)";
  const DY = "(?:عائد|توزيع|yield)";
  const PB = "(?:القيمه الدفتريه|القيمة الدفترية|دفتري|p/?b)";
  const RSI = "(?:rsi|ار اس اي|القوه النسبيه|القوة النسبية)";
  let m;
  if ((m = grab(PE, LT))) f.peMax = num(m[1]!);
  if ((m = grab(PE, GT))) f.peMin = num(m[1]!);
  if ((m = grab(DY, GT))) f.dyMin = num(m[1]!);
  if ((m = grab(DY, LT))) f.dyMax = num(m[1]!);
  if ((m = grab(PB, LT))) f.pbMax = num(m[1]!);
  if ((m = grab(RSI, LT))) f.rsiMax = num(m[1]!);
  if ((m = grab(RSI, GT))) f.rsiMin = num(m[1]!);
  if (/فوق (?:متوسط|المتوسط) ?50|above (?:the )?50/i.test(t)) f.aboveSma50 = true;
  if (/نازل|هابط|منخفض|خسران|losers?|falling|down/i.test(t) && f.changeMax == null) f.changeMax = -0.01;
  if (/طالع|صاعد|رابح|gainers?|rising/i.test(t) && f.changeMin == null) f.changeMin = 0.01;
  return f;
}
