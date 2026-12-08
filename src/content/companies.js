// Fictional listed companies on the fictional "Nile Exchange" (modeled on EGX).
// Any resemblance to real issuers is structural only (sector mix, behavior), never names or numbers.
//
// price        : prior close (reference) in EGP
// fairValue    : hidden fundamental value in EGP (engine only — never shown directly)
// shares       : shares outstanding
// freeFloat    : free-float factor (FFF)
// liquidity    : agent arrival multiplier (1 = thin, 10 = very liquid)
// vol          : typical daily volatility (σ)
// fx           : FX exposure: +1 dollar earner/exporter … −1 importer with USD costs
// mix          : relative agent populations

export const COMPANIES = [
  {
    symbol: 'DCBK', name_ar: 'بنك الدلتا التجاري', name_en: 'Delta Commercial Bank',
    sector: 'banks', sector_ar: 'بنوك', price: 84.6, fairValue: 92.0, shares: 3_050_000_000, freeFloat: 0.85,
    tags: ['NX30'], t0: true, margin: true, regime: 'standard', liquidity: 10, vol: 0.016, fx: 0.2,
    mix: { retail: 0.45, value: 0.2, foreign: 0.25, arab: 0.1 },
    fundamentals: { eps: 14.1, bvps: 52.3, dps: 3.0, netDebtToEquity: null, revenueUsdPct: 0.12, roe: 0.29 },
    desc_ar: 'أكبر بنك خاص في السوق، معشوق الأجانب، أي حركة فيه بتحرك المؤشر.',
  },
  {
    symbol: 'TIBH', name_ar: 'طيبة القابضة للاستثمارات المالية', name_en: 'Thebes Financial Holding',
    sector: 'financials', sector_ar: 'خدمات مالية', price: 21.9, fairValue: 23.5, shares: 1_460_000_000, freeFloat: 0.62,
    tags: ['NX30'], t0: true, margin: true, regime: 'standard', liquidity: 8, vol: 0.022, fx: 0.3,
    mix: { retail: 0.55, value: 0.15, foreign: 0.2, arab: 0.1 },
    fundamentals: { eps: 2.4, bvps: 14.8, dps: 0.5, netDebtToEquity: 0.4, revenueUsdPct: 0.25, roe: 0.16 },
    desc_ar: 'بنك استثمار وسمسرة وإدارة أصول — بيستفيد من أحجام التداول العالية.',
  },
  {
    symbol: 'AHRE', name_ar: 'مجموعة أهرام للتطوير العقاري', name_en: 'Ahram Real Estate Group',
    sector: 'real_estate', sector_ar: 'عقارات', price: 9.84, fairValue: 12.4, shares: 2_060_000_000, freeFloat: 0.45,
    tags: ['NX30', 'SHARIAH'], t0: true, margin: true, regime: 'standard', liquidity: 9, vol: 0.026, fx: 0.4,
    mix: { retail: 0.6, value: 0.15, foreign: 0.15, arab: 0.1 },
    fundamentals: { eps: 0.92, bvps: 6.1, dps: 0.1, netDebtToEquity: 0.7, revenueUsdPct: 0.2, roe: 0.15 },
    desc_ar: 'مطور عقاري كبير — بيتحرك مع أخبار الدولار وصفقات الأراضي وبيع الوحدات بالدولار.',
  },
  {
    symbol: 'SNFR', name_ar: 'سيناء للأسمدة والكيماويات', name_en: 'Sinai Fertilizers & Chemicals',
    sector: 'fertilizers', sector_ar: 'أسمدة', price: 47.8, fairValue: 51.0, shares: 1_300_000_000, freeFloat: 0.38,
    tags: ['NX30', 'SHARIAH'], t0: true, margin: true, regime: 'standard', liquidity: 7, vol: 0.02, fx: 1.0,
    mix: { retail: 0.4, value: 0.25, foreign: 0.2, arab: 0.15 },
    fundamentals: { eps: 6.9, bvps: 22.0, dps: 4.5, netDebtToEquity: 0.1, revenueUsdPct: 0.8, roe: 0.31 },
    desc_ar: 'مصدّر يوريا — إيراداته بالدولار، بيطير مع أي كلام عن تعويم وبيتأثر بأزمات الغاز.',
  },
  {
    symbol: 'NTOB', name_ar: 'النيل للدخان والسجائر', name_en: 'Nile Tobacco',
    sector: 'tobacco', sector_ar: 'سجائر', price: 31.2, fairValue: 33.0, shares: 2_250_000_000, freeFloat: 0.45,
    tags: ['NX30', 'SHARIAH'], t0: true, margin: true, regime: 'standard', liquidity: 8, vol: 0.015, fx: -0.2,
    mix: { retail: 0.45, value: 0.25, foreign: 0.2, arab: 0.1 },
    fundamentals: { eps: 3.1, bvps: 6.2, dps: 2.2, netDebtToEquity: 0.0, revenueUsdPct: 0.05, roe: 0.5 },
    desc_ar: 'شبه محتكر للسوق المحلي — أخبار زيادة أسعار السجائر بتحركه، سهم توزيعات.',
  },
  {
    symbol: 'CDGT', name_ar: 'القاهرة للاتصالات الرقمية', name_en: 'Cairo Digital Telecom',
    sector: 'telecom', sector_ar: 'اتصالات', price: 41.05, fairValue: 44.0, shares: 1_700_000_000, freeFloat: 0.3,
    tags: ['NX30'], t0: true, margin: true, regime: 'standard', liquidity: 6, vol: 0.017, fx: -0.4,
    mix: { retail: 0.4, value: 0.3, foreign: 0.2, arab: 0.1 },
    fundamentals: { eps: 3.6, bvps: 18.5, dps: 1.5, netDebtToEquity: 0.9, revenueUsdPct: 0.03, roe: 0.19 },
    desc_ar: 'مشغل اتصالات وإنترنت — تكاليفه بالدولار وإيراداته بالجنيه.',
  },
  {
    symbol: 'ALST', name_ar: 'الإسكندرية الوطنية للحديد والصلب', name_en: 'Alexandria National Steel',
    sector: 'basic_resources', sector_ar: 'موارد أساسية', price: 71.5, fairValue: 68.0, shares: 540_000_000, freeFloat: 0.35,
    tags: ['NX30'], t0: true, margin: true, regime: 'standard', liquidity: 5, vol: 0.024, fx: 0.3,
    mix: { retail: 0.55, value: 0.2, foreign: 0.15, arab: 0.1 },
    fundamentals: { eps: 8.0, bvps: 40.0, dps: 2.0, netDebtToEquity: 0.6, revenueUsdPct: 0.3, roe: 0.2 },
    desc_ar: 'حديد تسليح — بيتأثر بتخفيف الأحمال وأسعار الغاز وخام البليت.',
  },
  {
    symbol: 'SACM', name_ar: 'الصعيد للأسمنت', name_en: 'Upper Egypt Cement',
    sector: 'building', sector_ar: 'مواد بناء', price: 18.32, fairValue: 19.1, shares: 600_000_000, freeFloat: 0.4,
    tags: ['NX70', 'SHARIAH'], t0: false, margin: true, regime: 'standard', liquidity: 4, vol: 0.022, fx: 0.4,
    mix: { retail: 0.65, value: 0.2, foreign: 0.05, arab: 0.1 },
    fundamentals: { eps: 1.9, bvps: 11.0, dps: 0.8, netDebtToEquity: 0.2, revenueUsdPct: 0.35, roe: 0.17 },
    desc_ar: 'أسمنت — بيصدّر الفائض، وبيتأثر بقرارات تحديد الإنتاج.',
  },
  {
    symbol: 'PHPC', name_ar: 'فاروس للبتروكيماويات', name_en: 'Pharos Petrochemicals',
    sector: 'chemicals', sector_ar: 'كيماويات', price: 13.96, fairValue: 15.2, shares: 900_000_000, freeFloat: 0.3,
    tags: ['NX70', 'SHARIAH'], t0: false, margin: true, regime: 'standard', liquidity: 4, vol: 0.023, fx: 0.9,
    mix: { retail: 0.6, value: 0.2, foreign: 0.1, arab: 0.1 },
    fundamentals: { eps: 1.7, bvps: 8.0, dps: 1.0, netDebtToEquity: 0.1, revenueUsdPct: 0.7, roe: 0.21 },
    desc_ar: 'بولي بروبيلين للتصدير — ربح دولاري، بيتحرك مع الدولار الموازي والنفط.',
  },
  {
    symbol: 'DLFD', name_ar: 'الدلتا للصناعات الغذائية', name_en: 'Delta Foods',
    sector: 'food', sector_ar: 'أغذية ومشروبات', price: 25.7, fairValue: 24.0, shares: 700_000_000, freeFloat: 0.4,
    tags: ['NX70'], t0: false, margin: true, regime: 'standard', liquidity: 4, vol: 0.019, fx: -0.8,
    mix: { retail: 0.6, value: 0.25, foreign: 0.05, arab: 0.1 },
    fundamentals: { eps: 1.5, bvps: 7.0, dps: 0.6, netDebtToEquity: 0.5, revenueUsdPct: 0.05, roe: 0.21 },
    desc_ar: 'مستورد خامات (لبن بودرة وسكر وزيوت) — بيتضرب من أي تعويم.',
  },
  {
    symbol: 'WAHA', name_ar: 'الواحة للتنمية العمرانية', name_en: 'Oasis Urban Development',
    sector: 'real_estate', sector_ar: 'عقارات', price: 6.52, fairValue: 7.1, shares: 1_100_000_000, freeFloat: 0.33,
    tags: ['NX70', 'SHARIAH'], t0: false, margin: false, regime: 'standard', liquidity: 4, vol: 0.028, fx: 0.4,
    mix: { retail: 0.75, value: 0.15, foreign: 0.03, arab: 0.07 },
    fundamentals: { eps: 0.41, bvps: 9.3, dps: 0.0, netDebtToEquity: 0.1, revenueUsdPct: 0.1, roe: 0.04 },
    desc_ar: 'عندها بنك أراضي ضخم بسعر دفتري قديم — المحللين بيقولوا القيمة الحقيقية أضعاف سعر السهم.',
  },
  {
    symbol: 'QNSH', name_ar: 'القناة للنقل البحري والتوكيلات', name_en: 'Canal Shipping & Agencies',
    sector: 'transport', sector_ar: 'نقل وشحن', price: 11.18, fairValue: 10.5, shares: 500_000_000, freeFloat: 0.42,
    tags: ['NX70'], t0: false, margin: false, regime: 'standard', liquidity: 3, vol: 0.025, fx: 0.7,
    mix: { retail: 0.7, value: 0.15, foreign: 0.05, arab: 0.1 },
    fundamentals: { eps: 0.9, bvps: 6.5, dps: 0.5, netDebtToEquity: 0.0, revenueUsdPct: 0.85, roe: 0.14 },
    desc_ar: 'توكيلات ملاحية — إيراداتها مرتبطة بحركة القناة والتوترات الإقليمية.',
  },
  {
    symbol: 'MDCR', name_ar: 'ميدي كير للرعاية الصحية', name_en: 'MediCare Healthcare',
    sector: 'healthcare', sector_ar: 'رعاية صحية', price: 13.4, fairValue: 14.3, shares: 450_000_000, freeFloat: 0.5,
    tags: ['NX70', 'SHARIAH'], t0: false, margin: true, regime: 'standard', liquidity: 3, vol: 0.02, fx: -0.3,
    mix: { retail: 0.55, value: 0.3, foreign: 0.1, arab: 0.05 },
    fundamentals: { eps: 0.95, bvps: 5.0, dps: 0.3, netDebtToEquity: 0.3, revenueUsdPct: 0.0, roe: 0.19 },
    desc_ar: 'مستشفيات ومعامل — سهم دفاعي هادي.',
  },
  {
    symbol: 'OBEN', name_ar: 'العبور للصناعات الهندسية', name_en: 'Obour Engineering Industries',
    sector: 'industrials', sector_ar: 'صناعات هندسية', price: 0.684, fairValue: 0.52, shares: 1_800_000_000, freeFloat: 0.22,
    tags: ['SME'], t0: false, margin: false, regime: 'small_cap_strict', liquidity: 3, vol: 0.04, fx: -0.2,
    mix: { retail: 0.9, value: 0.05, foreign: 0.0, arab: 0.05 },
    fundamentals: { eps: -0.03, bvps: 0.41, dps: 0.0, netDebtToEquity: 1.8, revenueUsdPct: 0.0, roe: -0.07 },
    desc_ar: 'سهم قروش خسران بقاله سنين، فري فلوت صغير — ملعب مفضل للشلة.',
  },
  {
    symbol: 'RMTX', name_ar: 'رمسيس للغزل والنسيج', name_en: 'Ramses Spinning & Weaving',
    sector: 'textiles', sector_ar: 'غزل ونسيج', price: 0.415, fairValue: 0.39, shares: 2_400_000_000, freeFloat: 0.28,
    tags: ['SME'], t0: false, margin: false, regime: 'small_cap_strict', liquidity: 4, vol: 0.035, fx: 0.1,
    mix: { retail: 0.92, value: 0.03, foreign: 0.0, arab: 0.05 },
    fundamentals: { eps: -0.01, bvps: 0.22, dps: 0.0, netDebtToEquity: 2.4, revenueUsdPct: 0.15, roe: -0.05 },
    desc_ar: 'شركة قطاع أعمال قديمة — كل شوية إشاعة "مستثمر أجنبي داخل".',
  },
];


// Career mode and the detective use the wider universe (25 issuers). The quick single-day demo keeps
// the original 15 so its tuned story mix and the regression tests stay stable.
export const EXTRA_COMPANIES = [
  {
    symbol: 'AMIB', name_ar: 'بنك آمون الإسلامي', name_en: 'Amun Islamic Bank',
    sector: 'banks', sector_ar: 'بنوك', price: 18.62, fairValue: 20.4, shares: 1_200_000_000, freeFloat: 0.55,
    tags: ['NX30', 'SHARIAH'], t0: true, margin: true, regime: 'standard', liquidity: 6, vol: 0.018, fx: 0.1,
    mix: { retail: 0.5, value: 0.2, foreign: 0.1, arab: 0.2 },
    fundamentals: { eps: 3.45, bvps: 15.9, dps: 0.9, netDebtToEquity: null, revenueUsdPct: 0.08, roe: 0.22 },
    desc_ar: 'بنك إسلامي متوسط الحجم، مساهم خليجي كبير، توزيعات منتظمة وحركة هادية.',
  },
  {
    symbol: 'KRNK', name_ar: 'الكرنك للمقاولات والإنشاءات', name_en: 'Karnak Contracting',
    sector: 'construction', sector_ar: 'مقاولات', price: 27.4, fairValue: 30.5, shares: 1_100_000_000, freeFloat: 0.48,
    tags: ['NX30'], t0: true, margin: true, regime: 'standard', liquidity: 6, vol: 0.021, fx: 0.6,
    mix: { retail: 0.45, value: 0.2, foreign: 0.25, arab: 0.1 },
    fundamentals: { eps: 3.1, bvps: 17.2, dps: 0.6, netDebtToEquity: 0.15, revenueUsdPct: 0.55, roe: 0.18 },
    desc_ar: 'مقاول كبير بمشاريع في الخليج وأفريقيا — إيراداته بالدولار، وأي تعويم بيفيده.',
  },
  {
    symbol: 'TABA', name_ar: 'طابا للأسمدة النيتروجينية', name_en: 'Taba Nitrogen Fertilizers',
    sector: 'fertilizers', sector_ar: 'أسمدة', price: 62.0, fairValue: 64.5, shares: 480_000_000, freeFloat: 0.25,
    tags: ['NX30', 'SHARIAH'], t0: true, margin: true, regime: 'standard', liquidity: 5, vol: 0.019, fx: 1.0,
    mix: { retail: 0.4, value: 0.25, foreign: 0.2, arab: 0.15 },
    fundamentals: { eps: 8.9, bvps: 30.1, dps: 5.0, netDebtToEquity: -0.35, revenueUsdPct: 0.75, roe: 0.31 },
    desc_ar: 'مُصدّر يوريا — كاش كتير وتوزيعات سخية، بس رهينة لسعر الغاز وأسعار اليوريا العالمية.',
  },
  {
    symbol: 'DAFA', name_ar: 'دفعة لخدمات الدفع الإلكتروني', name_en: 'Dafaa Payments',
    sector: 'tech', sector_ar: 'تكنولوجيا مالية', price: 6.85, fairValue: 6.2, shares: 3_400_000_000, freeFloat: 0.6,
    tags: ['NX30'], t0: true, margin: true, regime: 'standard', liquidity: 8, vol: 0.03, fx: -0.2,
    mix: { retail: 0.65, value: 0.1, foreign: 0.2, arab: 0.05 },
    fundamentals: { eps: 0.14, bvps: 1.3, dps: 0, netDebtToEquity: 0.2, revenueUsdPct: 0.02, roe: 0.11 },
    desc_ar: 'قصة نمو: إيرادات بتجري ٤٠٪ في السنة بس الربح لسه صغير — مكرر ربحية فلكي والأفراد بيحبوه.',
  },
  {
    symbol: 'OSIN', name_ar: 'أوزوريس للتأمين', name_en: 'Osiris Insurance',
    sector: 'insurance', sector_ar: 'تأمين', price: 32.4, fairValue: 35.0, shares: 260_000_000, freeFloat: 0.35,
    tags: ['NX70'], t0: false, margin: true, regime: 'standard', liquidity: 2, vol: 0.017, fx: 0.2,
    mix: { retail: 0.4, value: 0.35, foreign: 0.1, arab: 0.15 },
    fundamentals: { eps: 4.6, bvps: 24.0, dps: 1.75, netDebtToEquity: -0.5, revenueUsdPct: 0.1, roe: 0.19 },
    desc_ar: 'شركة تأمين هادية بمحفظة أذون خزانة ضخمة — الفايدة العالية بتكسبها.',
  },
  {
    symbol: 'ISIS', name_ar: 'إيزيس للأدوية والكيماويات', name_en: 'Isis Pharmaceuticals',
    sector: 'healthcare', sector_ar: 'رعاية صحية', price: 54.2, fairValue: 49.0, shares: 150_000_000, freeFloat: 0.4,
    tags: ['NX70', 'SHARIAH'], t0: false, margin: true, regime: 'standard', liquidity: 2, vol: 0.022, fx: -0.9,
    mix: { retail: 0.55, value: 0.25, foreign: 0.05, arab: 0.15 },
    fundamentals: { eps: 3.2, bvps: 21.5, dps: 1.0, netDebtToEquity: 0.6, revenueUsdPct: 0.05, roe: 0.15 },
    desc_ar: 'أدوية بأسعار مسعّرة جبريًا وخامات مستوردة بالدولار — كل تعويم بيضغط الهامش.',
  },
  {
    symbol: 'MNRA', name_ar: 'منارة للخدمات التعليمية', name_en: 'Manara Education',
    sector: 'education', sector_ar: 'تعليم', price: 7.92, fairValue: 9.1, shares: 800_000_000, freeFloat: 0.42,
    tags: ['NX70', 'SHARIAH'], t0: true, margin: true, regime: 'standard', liquidity: 3, vol: 0.02, fx: 0.0,
    mix: { retail: 0.5, value: 0.3, foreign: 0.1, arab: 0.1 },
    fundamentals: { eps: 0.71, bvps: 3.9, dps: 0.3, netDebtToEquity: 0.1, revenueUsdPct: 0.0, roe: 0.18 },
    desc_ar: 'مدارس وجامعة خاصة — مصاريف بتزيد كل سنة والطلب ثابت. بيزنس دفاعي.',
  },
  {
    symbol: 'SHSG', name_ar: 'سوهاج للسكر والصناعات التكاملية', name_en: 'Sohag Sugar Industries',
    sector: 'food', sector_ar: 'أغذية ومشروبات', price: 9.35, fairValue: 9.9, shares: 520_000_000, freeFloat: 0.3,
    tags: ['NX70'], t0: false, margin: false, regime: 'standard', liquidity: 2, vol: 0.024, fx: 0.1,
    mix: { retail: 0.6, value: 0.25, foreign: 0.0, arab: 0.15 },
    fundamentals: { eps: 1.05, bvps: 6.8, dps: 0.4, netDebtToEquity: 0.9, revenueUsdPct: 0.0, roe: 0.15 },
    desc_ar: 'سكر قصب — أرباح موسمية وتسعير حكومي. مديونية تشغيلية عالية في موسم العصير.',
  },
  {
    symbol: 'FSTT', name_ar: 'الفسطاط للإسكان والتعمير', name_en: 'Fustat Housing & Development',
    sector: 'real_estate', sector_ar: 'عقارات', price: 4.18, fairValue: 5.6, shares: 1_350_000_000, freeFloat: 0.27,
    tags: ['NX70'], t0: true, margin: true, regime: 'standard', liquidity: 4, vol: 0.027, fx: 0.3,
    mix: { retail: 0.65, value: 0.15, foreign: 0.05, arab: 0.15 },
    fundamentals: { eps: 0.38, bvps: 4.9, dps: 0.05, netDebtToEquity: 0.3, revenueUsdPct: 0.05, roe: 0.08 },
    desc_ar: 'أرض بالمليارات مسجلة بالتكلفة التاريخية — سهم "قيمة" بس الإدارة بطيئة جدًا.',
  },
  {
    symbol: 'DMFR', name_ar: 'دمياط للأثاث والأخشاب', name_en: 'Damietta Furniture & Wood',
    sector: 'industrials', sector_ar: 'صناعات هندسية', price: 0.918, fairValue: 0.61, shares: 1_500_000_000, freeFloat: 0.3,
    tags: ['SME'], t0: false, margin: false, regime: 'small_cap_strict', liquidity: 3, vol: 0.038, fx: -0.4,
    mix: { retail: 0.85, value: 0.05, foreign: 0.0, arab: 0.1 },
    fundamentals: { eps: -0.06, bvps: 0.42, dps: 0, netDebtToEquity: 2.4, revenueUsdPct: 0.15, roe: -0.14 },
    desc_ar: 'خسائر متراكمة وديون بنوك متأخرة — بس السهم بيطير كل شوية على "إعادة هيكلة قريبة".',
  },
];

export const ALL_COMPANIES = [...COMPANIES, ...EXTRA_COMPANIES];

export const PRIOR_INDEX_LEVELS = {
  NX30: 41830.55, NX30C: 51210.4, NX70EW: 11042.7, NX100EW: 15388.2, NX33SH: 4210.9, NXSME: 1922.35,
};

export const SECTORS_AR = Object.fromEntries(ALL_COMPANIES.map((c) => [c.sector, c.sector_ar]));
