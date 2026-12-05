# ميكافيلي البورصة — Machiavelli Bourse

> اقرأ السوق كما يقرأ الأمير مملكته

منصة عربية أولًا (RTL) مع واجهة إنجليزية كاملة لتحليل أسهم البورصة المصرية ثم أسواق الخليج الست:
EGX · تداول · أبوظبي · دبي · قطر · الكويت · البحرين · مسقط. الشارتات تتجدد كل 15 دقيقة، والتحليل يشرح «لماذا» يتحرك السهم.

> **تنبيه:** مزوّد البيانات الافتراضي `mock` يولّد بيانات تجريبية حتمية، وتظهر عليها شارة «بيانات تجريبية» في كل صفحة. لا تُستخدم لاتخاذ قرار.

## التشغيل السريع

```bash
npm install
cp .env.example .env.local      # كل المتغيرات اختيارية في وضع التطوير
npm run dev                     # http://localhost:3000
```

بدون قاعدة بيانات ولا Redis يعمل كل شيء في الذاكرة: المجدول يعمل داخل عملية الويب، والتحديثات تصل للمتصفح عبر SSE.

### مع قاعدة البيانات وRedis

```bash
docker compose up -d            # TimescaleDB + pgvector + Redis، ويطبّق db/migrations تلقائيًا
# في .env.local: DATABASE_URL و REDIS_URL و INPROCESS_WORKER=false
npm run worker                  # العامل المستقل
npm run dev
```

### أوامر أخرى

| الأمر | الوظيفة |
|---|---|
| `npm run build && npm start` | بناء وتشغيل الإنتاج |
| `npm run typecheck` | فحص TypeScript (strict) |
| `npm test` | اختبارات الوحدات (الجلسات والعطلات والتوقيت الصيفي، المؤشرات الفنية، قواعد جودة البيانات، البحث العربي، الفلتر بالكلام) |
| `npm run worker -- --once [--force] [--at 2026-12-03T11:00:00Z]` | دورة واحدة، مفيدة للفحص والتعبئة الخلفية |

## المعمارية

```
Vendor ──▶ MarketDataProvider (mock | twelvedata)
              │
   worker (:00/:15/:30/:45 + 60s, الأسواق المفتوحة فقط + دورة الإغلاق الرسمي)
              │  validate → bars_15m (hypertable) → continuous aggregates 1h/1d/1w
              │  retries 5s/20s/60s ثم شريط فشل أصفر
              ▼
        Redis pub/sub ──▶ /api/stream (SSE) ──▶ المتصفح: series.update بدون إعادة ضبط الزوم
                                     └─ fallback: polling /api/bars?since=
```

- **Next.js 16 App Router** مع React Server Components، و**Tailwind v4**، وTypeScript strict.
- **الجلسات والعطلات** في جدولي `market_sessions` و`market_holidays`، وتُعدَّل من `/admin`: إضافة عطلة، إغلاق طارئ، تفعيل جلسة EGX الممتدة. كل الأوقات مخزنة بـUTC.
- **جودة البيانات** (`src/lib/data/quality.ts`): رفض الشموع غير المنطقية أو المتجاوزة للحد السعري دون إفصاح، وتسجيلها في `rejected_bars`.
- **التعديل للأحداث المؤسسية**: الأسعار معدّلة افتراضيًا مع خيار «غير معدّل».
- **الذكاء الاصطناعي** (`src/lib/ai/`): Claude عبر `@anthropic-ai/sdk`، مع حلقة أدوات تقرأ من بيانات المنصة نفسها فلا تُخترع أرقام. تُخزَّن القراءات لكل شريحة 15 دقيقة. الحصص 10 أسئلة يوميًا للمجاني و200 للمدفوع. بدون `ANTHROPIC_API_KEY` تعمل قراءات وفلتر قائمة على قواعد.
- **التصميم**: كل الألوان في `src/styles/tokens.css` (ثيم «حبر فلورنسا» الداكن والفاتح، وخيارا ألوان كلاسيكي ومعكوس). اللون لا يحمل المعنى وحده؛ يصاحبه دائمًا سهم وإشارة.
- **الشعار**: `public/brand/logo.svg` ومكوّن `src/components/ui/Logo.tsx` (`fill="currentColor"` بلون `var(--brand)`). الأيقونات `src/app/icon.svg` و`public/brand/icon-{32,180,512}.png`.

## تبديل مزوّد البيانات

نفّذ الواجهة `MarketDataProvider` في `src/lib/data/types.ts` (getQuote وgetIntradayBars وgetDailyBars وgetFundamentals وgetCorporateActions وgetNews وgetDisclosures)، ثم سجّلها في `src/lib/data/provider.ts` واختر المزوّد بالمتغير `MARKET_DATA_PROVIDER`. لا يلزم تغيير أي شيء آخر.

## متغيرات البيئة

راجع `.env.example`. أهمها `MARKET_DATA_PROVIDER` و`DATABASE_URL` و`REDIS_URL` و`ANTHROPIC_API_KEY` و`AI_MODEL` و`ADMIN_TOKEN` و`INPROCESS_WORKER`.

## ما زال يحتاج إلى backend قبل الإطلاق

- الحسابات وتسجيل الدخول بالبريد: الواجهة جاهزة، والجداول موجودة في المخطط.
- إرسال التنبيهات بالبريد والإشعارات: التقييم يعمل الآن في المتصفح لقناة «الموقع».
- بوابات الدفع: فوري وفودافون كاش وأورنج كاش وإنستاباي.
- ربط مزوّد بيانات مرخّص. محوّل Twelve Data مكتوب لكنه لم يُختبر بمفتاح حقيقي.

الرسوم البيانية مبنية على [TradingView Lightweight Charts](https://www.tradingview.com/).
