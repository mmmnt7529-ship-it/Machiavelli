/**
 * Listed securities used by the MockProvider and as the seed for the
 * `securities` table. EGX is the priority market: the list below covers the
 * EGX30 constituents and a broad slice of EGX70/EGX100. A real provider
 * replaces this with the full exchange listing (~220 EGX companies).
 *
 * basePrice is an approximate reference level so mock prices look plausible.
 * They are NOT market data.
 */
import type { MarketCode } from "../markets/types";

export type SectorKey =
  | "banks" | "financial_services" | "real_estate" | "basic_resources" | "industrial"
  | "telecom" | "food" | "healthcare" | "energy" | "construction" | "consumer"
  | "travel" | "chemicals" | "utilities" | "insurance" | "technology";

export interface Security {
  symbol: string;
  market: MarketCode;
  nameAr: string;
  nameEn: string;
  sector: SectorKey;
  basePrice: number;
  /** Shares outstanding, millions. */
  shares: number;
  indices: string[];
  /** Arabic search aliases (common spellings). */
  aliases?: string[];
}

const E = (
  symbol: string, nameAr: string, nameEn: string, sector: SectorKey,
  basePrice: number, shares: number, egx30 = false, aliases: string[] = [],
): Security => ({
  symbol, market: "EGX", nameAr, nameEn, sector, basePrice, shares,
  indices: egx30 ? ["EGX30", "EGX100"] : ["EGX70", "EGX100"], aliases,
});

export const EGX_SECURITIES: Security[] = [
  E("COMI", "البنك التجاري الدولي", "Commercial International Bank", "banks", 82.5, 3040, true, ["سي اي بي", "التجاري الدولي", "CIB"]),
  E("HRHO", "إي إف جي القابضة", "EFG Holding", "financial_services", 27.4, 1460, true, ["هيرميس", "هيرمس", "اي اف جي"]),
  E("TMGH", "مجموعة طلعت مصطفى القابضة", "Talaat Moustafa Group", "real_estate", 58.9, 2060, true, ["طلعت مصطفى"]),
  E("EAST", "الشرقية للدخان", "Eastern Company", "food", 33.2, 3000, true, ["ايسترن", "الدخان"]),
  E("SWDY", "السويدي إليكتريك", "Elsewedy Electric", "industrial", 74.1, 2180, true, ["السويدي"]),
  E("ETEL", "المصرية للاتصالات", "Telecom Egypt", "telecom", 41.6, 1707, true, ["تليكوم ايجبت", "WE"]),
  E("ABUK", "أبوقير للأسمدة", "Abu Qir Fertilizers", "chemicals", 56.3, 1262, true, ["ابو قير"]),
  E("EFIH", "إي فاينانس للاستثمارات المالية والرقمية", "e-finance", "technology", 21.8, 1778, true, ["اي فاينانس"]),
  E("FWRY", "فوري لتكنولوجيا البنوك", "Fawry", "technology", 12.4, 3410, true, ["فوري"]),
  E("ORAS", "أوراسكوم كونستراكشون", "Orascom Construction", "construction", 340.0, 110, true, ["اوراسكوم"]),
  E("ESRS", "حديد عز", "Ezz Steel", "basic_resources", 98.7, 543, true, ["عز", "حديد عز"]),
  E("AMOC", "الإسكندرية للزيوت المعدنية", "Alexandria Mineral Oils", "energy", 8.1, 1291, true, ["اموك"]),
  E("HELI", "مصر الجديدة للإسكان والتعمير", "Heliopolis Housing", "real_estate", 7.6, 1335, true, ["هليوبوليس"]),
  E("PHDC", "بالم هيلز للتعمير", "Palm Hills Developments", "real_estate", 7.9, 3110, true, ["بالم هيلز"]),
  E("MFPC", "مصر لإنتاج الأسمدة - موبكو", "Misr Fertilizers (MOPCO)", "chemicals", 39.5, 2290, true, ["موبكو"]),
  E("ADIB", "مصرف أبوظبي الإسلامي - مصر", "Abu Dhabi Islamic Bank Egypt", "banks", 36.2, 500, true, ["ابوظبي الاسلامي"]),
  E("EKHO", "القابضة المصرية الكويتية", "Egypt Kuwait Holding", "chemicals", 1.12, 1100, true, ["المصرية الكويتية"]),
  E("JUFO", "جهينة للصناعات الغذائية", "Juhayna Food Industries", "food", 23.7, 941, true, ["جهينة"]),
  E("ISPH", "ابن سينا فارما", "Ibnsina Pharma", "healthcare", 3.4, 1000, false, ["ابن سينا"]),
  E("EGAL", "مصر للألومنيوم", "Egypt Aluminum", "basic_resources", 215.0, 412, true, ["الومنيوم"]),
  E("SKPC", "سيدي كرير للبتروكيماويات", "Sidi Kerir Petrochemicals", "chemicals", 20.4, 756, true, ["سيدي كرير", "سيدبك"]),
  E("CLHO", "مستشفى كليوباترا", "Cleopatra Hospital", "healthcare", 7.2, 1600, true, ["كليوباترا"]),
  E("ORHD", "أوراسكوم للتنمية مصر", "Orascom Development Egypt", "real_estate", 22.1, 1140, true, ["اوراسكوم للتنمية"]),
  E("MASR", "مدينة مصر للإسكان والتعمير", "Madinet Masr", "real_estate", 5.1, 2140, true, ["مدينة نصر", "مدينة مصر"]),
  E("EMFD", "إعمار مصر للتنمية", "Emaar Misr", "real_estate", 8.6, 4530, true, ["اعمار مصر"]),
  E("ALCN", "الإسكندرية لتداول الحاويات والبضائع", "Alexandria Container & Cargo", "industrial", 20.3, 1490, true, ["الاسكندرية للحاويات"]),
  E("BTFH", "بلتون المالية القابضة", "Beltone Holding", "financial_services", 3.0, 6000, true, ["بلتون"]),
  E("CCAP", "القلعة للاستشارات المالية", "Qalaa Holdings", "financial_services", 2.9, 1820, true, ["القلعة"]),
  E("OCDI", "سوديك", "SODIC", "real_estate", 64.0, 356, false, ["سوديك", "السادس من اكتوبر للتنمية"]),
  E("GBCO", "جي بي كوربوريشن", "GB Corp", "consumer", 21.5, 1085, true, ["غبور", "جي بي اوتو"]),
  E("EFID", "إيديتا للصناعات الغذائية", "Edita Food Industries", "food", 34.8, 700, false, ["ايديتا"]),
  E("OLFI", "عبور لاند للصناعات الغذائية", "Obour Land", "food", 18.9, 400, false, ["عبور لاند"]),
  E("CIEB", "بنك كريدي أجريكول مصر", "Credit Agricole Egypt", "banks", 21.4, 1250, false, ["كريدي اجريكول"]),
  E("HDBK", "بنك التعمير والإسكان", "Housing & Development Bank", "banks", 67.0, 527, false, ["التعمير والاسكان"]),
  E("FAIT", "بنك فيصل الإسلامي المصري", "Faisal Islamic Bank of Egypt", "banks", 33.5, 610, false, ["فيصل الاسلامي"]),
  E("SAUD", "بنك البركة مصر", "Al Baraka Bank Egypt", "banks", 18.2, 820, false, ["البركة"]),
  E("CANA", "بنك قناة السويس", "Suez Canal Bank", "banks", 22.6, 340, false, ["قناة السويس"]),
  E("EXPA", "البنك المصري لتنمية الصادرات", "Export Development Bank of Egypt", "banks", 15.3, 950, false, ["تنمية الصادرات"]),
  E("ARCC", "العربية للأسمنت", "Arabian Cement", "construction", 39.0, 378, false, ["العربية للاسمنت"]),
  E("SUGR", "الدلتا للسكر", "Delta Sugar", "food", 61.0, 142, false, ["الدلتا للسكر"]),
  E("POUL", "القاهرة للدواجن", "Cairo Poultry", "food", 14.6, 479, false, ["القاهرة للدواجن"]),
  E("RAYA", "راية القابضة", "Raya Holding", "technology", 3.6, 2130, false, ["راية"]),
  E("EGCH", "الصناعات الكيماوية المصرية - كيما", "Egyptian Chemical Industries (KIMA)", "chemicals", 6.9, 1000, false, ["كيما"]),
  E("ATQA", "مصر الوطنية للصلب - عتاقة", "Misr National Steel (Ataqa)", "basic_resources", 4.8, 600, false, ["عتاقة"]),
  E("IRON", "الحديد والصلب المصرية", "Egyptian Iron & Steel", "basic_resources", 1.0, 976, false),
  E("PHAR", "المصرية الدولية للصناعات الدوائية - إيبيكو", "EIPICO", "healthcare", 66.0, 99, false, ["ايبيكو"]),
  E("MCQE", "مصر للأسمنت قنا", "Misr Cement Qena", "construction", 52.0, 225, false, ["اسمنت قنا"]),
  E("EGTS", "المصرية للمنتجعات السياحية", "Egyptian Resorts Company", "travel", 4.3, 1050, false, ["المنتجعات السياحية"]),
  E("ACGC", "العربية لحليج الأقطان", "Arab Cotton Ginning", "industrial", 5.7, 265, false, ["حليج الاقطان"]),
  E("ELEC", "الكابلات الكهربائية المصرية", "Electro Cable Egypt", "industrial", 2.3, 830, false, ["الكابلات"]),
];

const G = (
  market: MarketCode, symbol: string, nameAr: string, nameEn: string, sector: SectorKey,
  basePrice: number, shares: number, indices: string[], aliases: string[] = [],
): Security => ({ symbol, market, nameAr, nameEn, sector, basePrice, shares, indices, aliases });

export const GULF_SECURITIES: Security[] = [
  G("TASI", "2222", "أرامكو السعودية", "Saudi Aramco", "energy", 26.1, 242000, ["TASI"], ["ارامكو"]),
  G("TASI", "1120", "مصرف الراجحي", "Al Rajhi Bank", "banks", 92.4, 4000, ["TASI"], ["الراجحي"]),
  G("TASI", "1180", "البنك الأهلي السعودي", "Saudi National Bank", "banks", 34.9, 6000, ["TASI"], ["الاهلي السعودي"]),
  G("TASI", "2010", "سابك", "SABIC", "chemicals", 63.5, 3000, ["TASI"], ["سابك"]),
  G("TASI", "7010", "إس تي سي", "stc", "telecom", 41.2, 4987, ["TASI"], ["الاتصالات السعودية"]),
  G("TASI", "1211", "معادن", "Ma'aden", "basic_resources", 52.8, 3800, ["TASI"], ["معادن"]),
  G("ADX", "FAB", "بنك أبوظبي الأول", "First Abu Dhabi Bank", "banks", 15.3, 11050, ["FADGI"], ["ابوظبي الاول"]),
  G("ADX", "IHC", "الشركة العالمية القابضة", "International Holding Co.", "financial_services", 405.0, 2190, ["FADGI"], ["العالمية القابضة"]),
  G("ADX", "ADNOCGAS", "أدنوك للغاز", "ADNOC Gas", "energy", 3.4, 76750, ["FADGI"], ["ادنوك للغاز"]),
  G("ADX", "ALDAR", "الدار العقارية", "Aldar Properties", "real_estate", 8.6, 7860, ["FADGI"], ["الدار"]),
  G("DFM", "EMAAR", "إعمار العقارية", "Emaar Properties", "real_estate", 14.2, 8840, ["DFMGI"], ["اعمار"]),
  G("DFM", "ENBD", "بنك الإمارات دبي الوطني", "Emirates NBD", "banks", 21.8, 6320, ["DFMGI"], ["الامارات دبي الوطني"]),
  G("DFM", "DEWA", "هيئة كهرباء ومياه دبي", "DEWA", "utilities", 2.7, 50000, ["DFMGI"], ["ديوا"]),
  G("DFM", "SALIK", "سالك", "Salik", "industrial", 5.6, 7500, ["DFMGI"], ["سالك"]),
  G("QSE", "QNBK", "بنك قطر الوطني", "Qatar National Bank", "banks", 17.6, 9236, ["QE"], ["QNB", "قطر الوطني"]),
  G("QSE", "IQCD", "صناعات قطر", "Industries Qatar", "chemicals", 13.1, 6050, ["QE"], ["صناعات قطر"]),
  G("QSE", "QIBK", "مصرف قطر الإسلامي", "Qatar Islamic Bank", "banks", 21.4, 2363, ["QE"], ["قطر الاسلامي"]),
  G("QSE", "ORDS", "أوريدو", "Ooredoo", "telecom", 12.2, 3203, ["QE"], ["اوريدو"]),
  G("BK", "NBK", "بنك الكويت الوطني", "National Bank of Kuwait", "banks", 980, 8000, ["BKA", "BKP"], ["الوطني الكويتي"]),
  G("BK", "KFH", "بيت التمويل الكويتي", "Kuwait Finance House", "banks", 790, 16000, ["BKA", "BKP"], ["بيتك"]),
  G("BK", "ZAIN", "زين", "Zain", "telecom", 495, 4327, ["BKA", "BKP"], ["زين"]),
  G("BK", "AGLTY", "أجيليتي", "Agility", "industrial", 265, 2550, ["BKA", "BKP"], ["اجيليتي"]),
  G("BHB", "ALBH", "ألومنيوم البحرين", "Aluminium Bahrain", "basic_resources", 1.21, 1420, ["BAX"], ["البا"]),
  G("BHB", "NBB", "بنك البحرين الوطني", "National Bank of Bahrain", "banks", 0.5, 2240, ["BAX"], ["البحرين الوطني"]),
  G("BHB", "BATELCO", "بتلكو", "Batelco (Beyon)", "telecom", 0.48, 1660, ["BAX"], ["بتلكو", "بيون"]),
  G("MSX", "BKMB", "بنك مسقط", "Bank Muscat", "banks", 0.27, 7500, ["MSX30"], ["بنك مسقط"]),
  G("MSX", "OQGN", "أوكيو لشبكات الغاز", "OQ Gas Networks", "energy", 0.14, 4330, ["MSX30"], ["اوكيو"]),
  G("MSX", "OTEL", "العمانية للاتصالات", "Omantel", "telecom", 1.07, 750, ["MSX30"], ["عمانتل"]),
];

export const ALL_SECURITIES: Security[] = [...EGX_SECURITIES, ...GULF_SECURITIES];

export interface IndexDef {
  code: string;
  market: MarketCode;
  nameAr: string;
  nameEn: string;
  base: number;
  /** Which securities drive it. */
  members: (s: Security) => boolean;
}

export const INDICES: IndexDef[] = [
  { code: "EGX30", market: "EGX", nameAr: "إيجي إكس 30", nameEn: "EGX30", base: 36500, members: (s) => s.indices.includes("EGX30") },
  { code: "EGX70", market: "EGX", nameAr: "إيجي إكس 70", nameEn: "EGX70 EWI", base: 9800, members: (s) => s.indices.includes("EGX70") },
  { code: "EGX100", market: "EGX", nameAr: "إيجي إكس 100", nameEn: "EGX100 EWI", base: 13200, members: (s) => s.indices.includes("EGX100") },
  { code: "TASI", market: "TASI", nameAr: "تاسي", nameEn: "TASI", base: 11600, members: (s) => s.market === "TASI" },
  { code: "FADGI", market: "ADX", nameAr: "فوتسي أبوظبي العام", nameEn: "FADGI", base: 9700, members: (s) => s.market === "ADX" },
  { code: "DFMGI", market: "DFM", nameAr: "مؤشر سوق دبي العام", nameEn: "DFMGI", base: 5900, members: (s) => s.market === "DFM" },
  { code: "QE", market: "QSE", nameAr: "مؤشر بورصة قطر", nameEn: "QE Index", base: 10800, members: (s) => s.market === "QSE" },
  { code: "BKA", market: "BK", nameAr: "مؤشر السوق العام", nameEn: "All-Share", base: 8100, members: (s) => s.market === "BK" },
  { code: "BAX", market: "BHB", nameAr: "مؤشر البحرين العام", nameEn: "BAX", base: 1960, members: (s) => s.market === "BHB" },
  { code: "MSX30", market: "MSX", nameAr: "مؤشر مسقط 30", nameEn: "MSX30", base: 4650, members: (s) => s.market === "MSX" },
];

export const MAIN_INDEX_BY_MARKET: Record<MarketCode, string> = {
  EGX: "EGX30", TASI: "TASI", ADX: "FADGI", DFM: "DFMGI", QSE: "QE", BK: "BKA", BHB: "BAX", MSX: "MSX30",
};

export function findSecurity(market: string, symbol: string): Security | undefined {
  const m = market.toUpperCase();
  const s = decodeURIComponent(symbol).toUpperCase();
  return ALL_SECURITIES.find((x) => x.market === m && x.symbol === s);
}
