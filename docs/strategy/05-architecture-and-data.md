# 05 — البنية التقنية، قاعدة البيانات، ومصادر البيانات وتكلفتها

---

## 1. طبقات البيانات (فصل صارم — كل رقم في النظام يحمل طبقته)

| الطبقة `data_tier` | المحتوى | التأخير | شرط الاستخدام | في الـMVP؟ |
|---|---|---|---|---|
| `T1_realtime_licensed` | أسعار/صفقات لحظية، Level 1/2 | ثوانٍ | عقد توزيع مرخص (EGID أو موزع معتمد) + رسوم لكل مستخدم غالباً | ❌ (V3) |
| `T2_delayed_licensed` | نفس البيانات متأخرة (عادة 15 دقيقة — يُتحقق من سياسة EGX) | 15 د+ | ترخيص توزيع متأخر (عادة أرخص لكنه **ليس مجانياً**) | ❌ (V2/V3) |
| `T3_eod_licensed` | OHLC، الحجم، القيمة، عدد الصفقات، لكل ورقة بنهاية اليوم | بعد الإغلاق | ترخيص بيانات نهاية اليوم/تاريخية | ✅ **أساس الـMVP** |
| `T4_historical` | التاريخ الكامل المعدّل + الإجراءات الشركاتية + المشطوبة | — | شراء لمرة واحدة أو اشتراك | ✅ |
| `T5_disclosures` | إفصاحات الشركات، القوائم المالية، قرارات الجمعيات | دقائق–ساعات | الإفصاحات عامة، لكن **السحب الآلي وإعادة النشر** يحتاج التحقق من شروط موقع البورصة أو اتفاق | ✅ |
| `T6_market_stats` | تقارير الجنسية/نوع المستثمر المجمّعة، إحصاءات السوق | يومي | مصدر البورصة/مزوّد | ✅ |
| `T7_derived` | كل ما نحسبه نحن (درجات، تفكيك، حالات) | — | ملكنا، لكن **بعض عقود البيانات تقيّد حتى البيانات المشتقة** — يجب قراءة بند "Derived Data" في العقد | ✅ |
| `T8_user` | توقعات المستخدمين، القوائم | — | قانون حماية البيانات الشخصية | ✅ |

**قاعدة واجهة:** كل مكون يعرض شارة الطبقة ووقت `as_of`. لا يُعرض رقم من `T3` على أنه "لحظي" أبداً.

---

## 2. مصادر البيانات وتكلفتها — ما نعرفه وما لا نعرفه

| المصدر | الطبقات | ما تحققنا منه | التكلفة | الخطوة التالية |
|---|---|---|---|---|
| **EGID** (تابعة للبورصة، المزوّد الحصري المعلن) | T1–T6 | تقدّم خدمة Data Feed | **غير منشورة** | طلب عرض سعر رسمي لـ: (أ) EOD + تاريخي للاستخدام الداخلي والعرض، (ب) ترخيص توزيع متأخر، (ج) لحظي لكل مستخدم، (د) بند البيانات المشتقة |
| **ICE Consolidated Feed** | T1–T4 (L1/L2) | يدرج EGX بكل المستويات | **غير منشورة** — عادة مؤسسية | عرض سعر بديل لتقوية موقف التفاوض |
| **LSEG / Refinitiv** | محتمل | لم يُتحقق في هذا البحث | غير معروف | سؤال |
| **Twelve Data / EGXAPI / egx.news / oanor** | يعلنون T1–T4 | يعلنون ذلك على مواقعهم | منشورة جزئياً على مواقعهم (لم أتحقق من الأرقام) | **لا يُبنى عليها منتج تجاري قبل الحصول على إثبات كتابي بحقهم في إعادة التوزيع داخل مصر**. مفيدة للنماذج الأولية والبحث الداخلي فقط إن سمحت شروطهم |
| **موقع البورصة/بوابة الإفصاح** | T5, T6 | الإفصاحات تُنشر؛ لا API/XBRL معروف | مجاني للاطلاع | مراجعة شروط الاستخدام؛ التفاوض على Feed إفصاحات ضمن عقد EGID |
| **التقارير الصحفية (Arab Finance/Zawya/Mubasher)** | T6 تكميلي، أخبار | تنشر نسب المستثمرين يومياً | اشتراكات إعلامية | للتحقق المتقاطع فقط، لا كمصدر أساسي |
| **مؤشرات البورصة (EGX30/70/100) وعضويتها التاريخية** | T3/T4 | — | ضمن عقد البيانات غالباً | يُطلب صراحة (مطلوب لـ Point-in-time) |

**قرار مهم:** نظراً لعدم معرفة أسعار البيانات، **نموذج العمل والتسعير لا يُعتمد قبل الحصول على عرضين على الأقل**. السيناريوهات الاقتصادية في `06-roadmap` مبنية على متغيرات لا على أرقام مفترضة.

**بديل احتياطي إن كانت تكلفة التوزيع مرتفعة جداً:** نموذج "أدلة بدون إعادة توزيع الأسعار الخام": نعرض فقط المشتقات (درجات، تفكيك، حالات) والرسوم النسبية — **إن سمح العقد بذلك** — ونحيل المستخدم لتطبيق وسيطه لرؤية السعر. يقلل تكلفة الترخيص لكن يُضعف التجربة. يُقرر بعد العروض.

---

## 3. البنية التقنية

### 3.1 المبادئ
1. **Batch-first, Stream-ready:** الـMVP على بيانات نهاية اليوم ⇒ خطوط معالجة دفعية موثوقة. لكن كل شيء يُبنى كأحداث (Events) حتى يصبح إدخال البث اللحظي لاحقاً إضافة لا إعادة كتابة.
2. **منطق حسابي واحد للبحث والإنتاج:** نفس مكتبة Python (`machiavelli-core`) تُستخدم في الاختبار التاريخي وفي الإنتاج — يمنع "الفجوة بين الباك تست والواقع".
3. **ثنائي الزمن في كل مكان** (valid/knowledge time).
4. **سجل غير قابل للتعديل** للإشارات (Append-only + Hash chain).
5. **Monolith معياري أولاً**، خدمات منفصلة فقط عند الحاجة الفعلية (فريق صغير).

### 3.2 المخطط

```
                              ┌──────────────────────────────────────────────┐
   مصادر خارجية               │              طبقة الاستيعاب (Ingestion)        │
 ┌───────────────┐           │  Dagster (جدولة + أصول بيانات + Lineage)       │
 │ EGID/ICE Feed │──EOD/FTP─▶│  ┌───────────┐  ┌────────────┐  ┌───────────┐ │
 │ الإفصاحات     │──HTTP────▶│  │ Raw Landing│─▶│ Validation │─▶│ Normalize │ │
 │ إحصاءات السوق │──────────▶│  │ (S3/MinIO) │  │ (Pandera)  │  │ + CorpAct │ │
 └───────────────┘           │  └───────────┘  └─────┬──────┘  └─────┬─────┘ │
 (V3: Live feed ─▶ Feed       │                 Quarantine◀─┘        │       │
  handler ─▶ Redis Streams)   └──────────────────────────────────────┼───────┘
                                                                      ▼
 ┌────────────────────────────────────────────────────────────────────────────┐
 │  PostgreSQL 16 + TimescaleDB  (hypertables للسلاسل الزمنية، pgvector للنصوص) │
 │  schemas: ref · market · corp · features · signals · ledger · users · audit  │
 └───────────────┬───────────────────────────────────────┬────────────────────┘
                 │                                       │
   ┌─────────────▼─────────────┐           ┌─────────────▼──────────────┐
   │ Compute (machiavelli-core) │           │  Disclosure Pipeline        │
   │ Fortuna/Virtù · Seismograph│           │  PDF ─▶ OCR ─▶ LLM extract   │
   │ Attention · Weather(HMM)   │           │  ─▶ validate ─▶ human review │
   │ ACH · Memory · EventStudy  │           │  ─▶ events + embeddings      │
   │ (polars/numpy/statsmodels/ │           └─────────────┬──────────────┘
   │  hmmlearn/lightgbm)        │                         │
   └─────────────┬─────────────┘                          │
                 │ events: features.computed, radar.case.opened, ledger.appended
                 ▼                                         ▼
        ┌─────────────────┐     ┌──────────────────────────────────────┐
        │ Redis            │◀──▶│ FastAPI (REST + WebSocket)            │
        │ cache · pub/sub  │     │ /v1/radar /v1/dossier /v1/weather ... │
        │ rate limits      │     │ Auth (OTP/JWT) · Entitlements          │
        └─────────────────┘     │ AI Analyst orchestrator (tool-use)     │
                                 └──────────────┬───────────────────────┘
                                                │
                     ┌──────────────────────────▼──────────────────────────┐
                     │ Next.js (App Router) + TypeScript                     │
                     │ RTL · ECharts (سلاسل) · D3/visx (Sankey/Stream)        │
                     │ deck.gl أو Canvas للخريطة الكبيرة · Framer Motion      │
                     │ SSR لصفحات SEO العامة (/registro /dispaccio /metodo)   │
                     └──────────────────────────────────────────────────────┘

 مراقبة: Prometheus + Grafana · Sentry · OpenTelemetry · Data-quality dashboard
 بحث: Jupyter + MLflow (تتبع كل التجارب) · نفس machiavelli-core
```

### 3.3 لماذا هذه الاختيارات (ومتى نغيّرها)
| المكون | الاختيار | السبب | البديل/متى نغير |
|---|---|---|---|
| لغة الحساب | Python 3.12 + Polars + NumPy | منظومة علمية كاملة، Polars سريع للعمليات المقطعية | Rust لمعالج البث اللحظي في V3 إن لزم |
| API | FastAPI | Async، Pydantic للعقود، WebSocket أصلي | — |
| قاعدة البيانات | PostgreSQL + TimescaleDB | SQL واحد للعلائقي والزمني، Continuous aggregates، ضغط | ClickHouse للتحليلات الثقيلة إن تجاوزنا مئات الملايين من الصفوف اللحظية |
| بحث دلالي | pgvector داخل نفس القاعدة | لا خدمة إضافية | خدمة متخصصة فقط عند الحاجة |
| الجدولة | Dagster | أصول بيانات + Lineage + اختبارات — مناسب للمالية | Airflow/Prefect بدائل مقبولة |
| الرسائل | Redis Streams | كافٍ لحجم EGX (~250 سهماً) | Redpanda/Kafka عند البث اللحظي متعدد المستهلكين |
| الواجهة | Next.js + TS | SSR للصفحات العامة (SEO للبرقيات والسجل)، منظومة كبيرة | — |
| الرسوم | ECharts + D3/visx | ECharts ممتاز للسلاسل الزمنية الكثيفة وRTL؛ D3 للمخططات المخصصة | — |
| الذكاء الاصطناعي | Claude API (Tool use) | استدعاء أدوات موثوق، عربية قوية، سياق طويل للإفصاحات | يُجرد خلف واجهة داخلية لتسهيل التبديل |
| الاستضافة | سحابة بمنطقة قريبة (أوروبا/الخليج) + CDN | زمن استجابة جيد لمصر | **تحقق: هل يشترط عقد البيانات أو قانون حماية البيانات تخزيناً داخل مصر؟** |

### 3.4 الأحداث (Event-driven)
| الحدث | المنتج | المستهلكون |
|---|---|---|
| `eod.bars.validated` | Ingestion | Fortuna, Seismograph, Attention, Weather |
| `corp_action.detected` | Ingestion | Adjuster ⇒ إعادة حساب السلاسل المعدلة |
| `features.computed` | Compute | Radar, Memory, Watchlists |
| `radar.case.opened/updated/closed` | Radar | Ledger, Notifications, Dossier, Dispatch |
| `ledger.appended` | Ledger | Public page, Outcome scheduler |
| `signal.outcome.resolved` | Outcome scheduler | Ledger stats, Calibration monitor |
| `disclosure.published` | Disclosure pipeline | Radar (MV-07), Dossier, Notifications |
| `forecast.question.closed` | Consiglio | Scoring, Ratings |

---

## 4. قاعدة البيانات (المخطط المنطقي)

```sql
-- ======== ref: البيانات المرجعية (ثنائية الزمن) ========
CREATE TABLE ref.securities (
  security_id    BIGSERIAL PRIMARY KEY,
  isin           TEXT UNIQUE NOT NULL,
  ticker         TEXT NOT NULL,          -- قد يتغير؛ التاريخ في ref.security_names
  name_ar        TEXT, name_en TEXT,
  market_segment TEXT,                   -- main / nilex / ...
  listed_on DATE, delisted_on DATE       -- المشطوبة تبقى
);
CREATE TABLE ref.sector_membership (
  security_id BIGINT REFERENCES ref.securities,
  sector_id INT, valid_from DATE, valid_to DATE,
  known_at TIMESTAMPTZ NOT NULL          -- متى عرفنا التصنيف
);
CREATE TABLE ref.index_membership (index_code TEXT, security_id BIGINT,
  valid_from DATE, valid_to DATE, weight NUMERIC, known_at TIMESTAMPTZ);
CREATE TABLE ref.trading_rules (          -- الحدود السعرية، ساعات التداول، القواطع
  rule_key TEXT, segment TEXT, value JSONB, valid_from DATE, valid_to DATE, source TEXT);
CREATE TABLE ref.trading_calendar (session_date DATE PRIMARY KEY, is_open BOOL, note TEXT);
CREATE TABLE ref.cost_schedule (          -- العمولات والرسوم والضرائب بتاريخ سريان
  item TEXT, rate NUMERIC, min_fee NUMERIC, valid_from DATE, valid_to DATE, source TEXT);

-- ======== corp: الإجراءات الشركاتية والإفصاحات ========
CREATE TABLE corp.corporate_actions (
  action_id BIGSERIAL PRIMARY KEY, security_id BIGINT, action_type TEXT,  -- bonus, split, rights, cash_div
  ratio NUMERIC, cash_amount NUMERIC, subscription_price NUMERIC,
  ex_date DATE, announced_at TIMESTAMPTZ NOT NULL, adj_factor NUMERIC, source_doc_id BIGINT);
CREATE TABLE corp.disclosures (
  doc_id BIGSERIAL PRIMARY KEY, security_id BIGINT, published_at TIMESTAMPTZ NOT NULL,
  title_ar TEXT, url TEXT, sha256 TEXT, storage_key TEXT, lang TEXT,
  ocr_needed BOOL, text_ar TEXT, embedding VECTOR(1024));
CREATE TABLE corp.disclosure_events (
  event_id BIGSERIAL PRIMARY KEY, doc_id BIGINT, event_type TEXT,      -- من تصنيف الأحداث
  payload JSONB,                       -- أرقام مستخرجة + اقتباس المصدر لكل حقل
  extraction_confidence NUMERIC, reviewed_by TEXT, reviewed_at TIMESTAMPTZ);
CREATE TABLE corp.extracted_financials (security_id BIGINT, period_end DATE, item TEXT,
  value NUMERIC, unit TEXT, currency TEXT, doc_id BIGINT, published_at TIMESTAMPTZ);

-- ======== market: السلاسل الزمنية (hypertables) ========
CREATE TABLE market.daily_bars (
  security_id BIGINT, session_date DATE,
  open NUMERIC, high NUMERIC, low NUMERIC, close NUMERIC,
  volume BIGINT, value NUMERIC, trades INT,
  traded BOOL, limit_hit TEXT,             -- up/down/none
  data_tier TEXT NOT NULL, source TEXT NOT NULL,
  knowledge_time TIMESTAMPTZ NOT NULL, revision INT DEFAULT 0,
  PRIMARY KEY (security_id, session_date, revision));
SELECT create_hypertable('market.daily_bars','session_date');
-- السلسلة المعدلة كـ view/materialized مع معامل تراكمي من corp.corporate_actions حسب announced_at
CREATE TABLE market.index_daily (index_code TEXT, session_date DATE, close NUMERIC, ...);
CREATE TABLE market.investor_flows_daily (session_date DATE, investor_class TEXT,  -- egyptian/arab/foreign × retail/institutional
  buy_value NUMERIC, sell_value NUMERIC, share_of_trades NUMERIC, source TEXT, knowledge_time TIMESTAMPTZ);
-- V3: market.intraday_bars_1m, market.trades (إن رُخِّص)

-- ======== features: مخرجات المحركات (Point-in-time، بإصدار النموذج) ========
CREATE TABLE features.decomposition_daily (security_id BIGINT, session_date DATE, model_version TEXT,
  f_market NUMERIC, f_sector NUMERIC, virtu NUMERIC, z_virtu NUMERIC, r2_oos NUMERIC, quality TEXT,
  PRIMARY KEY (security_id, session_date, model_version));
CREATE TABLE features.channels_daily (security_id BIGINT, session_date DATE, model_version TEXT,
  z_value NUMERIC, z_trades NUMERIC, z_avg_trade NUMERIC, z_range NUMERIC, z_turnover NUMERIC,
  z_gap NUMERIC, sta_lta NUMERIC, composite NUMERIC, clv NUMERIC, confirmation_count INT, ...);
CREATE TABLE features.liquidity_profile (security_id BIGINT, session_date DATE,
  amihud NUMERIC, zero_days_pct NUMERIC, cs_spread NUMERIC, adv20 NUMERIC, liquidity_tier TEXT);
CREATE TABLE features.sector_attention_daily (sector_id INT, session_date DATE,
  share NUMERIC, clr NUMERIC, z20 NUMERIC, z60 NUMERIC, slope10 NUMERIC, slope_se NUMERIC,
  breadth NUMERIC, hhi NUMERIC, spread_r NUMERIC);
CREATE TABLE features.market_breadth_daily (session_date DATE PRIMARY KEY, p1 NUMERIC, ..., p10 NUMERIC);
CREATE TABLE features.market_regime_daily (session_date DATE, model_version TEXT,
  state_probs JSONB, top_state TEXT, PRIMARY KEY (session_date, model_version));
CREATE TABLE features.price_levels (security_id BIGINT, as_of DATE, level NUMERIC,
  prominence NUMERIC, tests INT, bounce_rate NUMERIC, n INT);

-- ======== signals: الحالات والملفات ========
CREATE TABLE signals.radar_cases (
  case_id BIGSERIAL PRIMARY KEY, security_id BIGINT, sector_id INT,
  opened_on DATE, closed_on DATE, taxonomy_code TEXT, severity NUMERIC,
  channels JSONB, explanation_template TEXT, explanation_params JSONB, model_version TEXT);
CREATE TABLE signals.hypotheses (case_id BIGINT, code TEXT, inconsistency NUMERIC, rank INT);
CREATE TABLE signals.evidence (evidence_id BIGSERIAL, case_id BIGINT, kind TEXT, value JSONB,
  source TEXT, source_grade CHAR(1), credibility SMALLINT, as_of TIMESTAMPTZ);
CREATE TABLE signals.evidence_links (evidence_id BIGINT, hypothesis_code TEXT, consistency SMALLINT);
CREATE TABLE signals.scenarios (case_id BIGINT, kind TEXT, conditions JSONB,
  invalidation JSONB, analog_stats JSONB, status TEXT, status_changed_at TIMESTAMPTZ);

-- ======== ledger: السجل العلني غير القابل للتعديل ========
CREATE TABLE ledger.entries (
  seq BIGSERIAL PRIMARY KEY, recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  entry_type TEXT, case_id BIGINT, payload JSONB NOT NULL,
  prev_hash BYTEA NOT NULL, hash BYTEA NOT NULL);   -- hash = SHA256(prev_hash || canonical_json(payload) || recorded_at)
-- صلاحيات: INSERT فقط؛ لا UPDATE/DELETE لأي دور. نشر الـhash اليومي الأخير خارجياً (مثلاً في البرقية العامة) كمرساة.
CREATE TABLE ledger.outcomes (case_id BIGINT, horizon INT, resolved_at TIMESTAMPTZ,
  outcome JSONB, baseline_outcome JSONB);

-- ======== users / consiglio ========
CREATE TABLE users.accounts (...);  CREATE TABLE users.entitlements (...);
CREATE TABLE users.watchlist_rules (rule_id BIGSERIAL, user_id BIGINT, dsl JSONB, created_at TIMESTAMPTZ);
CREATE TABLE users.watchlist_membership_log (rule_id BIGINT, security_id BIGINT, entered_on DATE, exited_on DATE);
CREATE TABLE consiglio.questions (question_id BIGSERIAL, text_ar TEXT, resolution_rule JSONB,
  opens_at TIMESTAMPTZ, closes_at TIMESTAMPTZ, resolves_at TIMESTAMPTZ, outcome SMALLINT);
CREATE TABLE consiglio.forecasts (user_id BIGINT, question_id BIGINT, prob NUMERIC CHECK (prob BETWEEN 0 AND 1),
  submitted_at TIMESTAMPTZ, PRIMARY KEY (user_id, question_id));
CREATE TABLE consiglio.scores (user_id BIGINT, window TEXT, brier NUMERIC, n INT, elo NUMERIC, updated_at TIMESTAMPTZ);
CREATE TABLE consiglio.investigations (inv_id BIGSERIAL, case_id BIGINT, hidden_fields JSONB, publish_on DATE);

-- ======== audit ========
CREATE TABLE audit.data_lineage (asset TEXT, run_id TEXT, inputs JSONB, code_version TEXT, at TIMESTAMPTZ);
CREATE TABLE audit.ai_answers (answer_id UUID, user_id BIGINT, question TEXT, tool_calls JSONB,
  answer TEXT, grounding_check JSONB, at TIMESTAMPTZ);   -- لمراجعة الامتثال
```

**الحجم التقديري:** ~250 سهماً × ~250 جلسة × 20 سنة ≈ 1.25 مليون صف يومي — صغير جداً. الخصائص بعشرات الأعمدة ≈ عشرات الملايين من القيم. قاعدة واحدة متوسطة تكفي حتى V3. البيانات اللحظية (إن رُخصت) هي ما يغير الحجم بأضعاف.

---

## 5. الأمن، الامتثال، والتشغيل
- **عقد البيانات:** تطبيق تقني لشروطه (Entitlements لكل طبقة، عدّ المستخدمين الفعليين للتقارير للمزوّد، منع التصدير الخام إن نص العقد).
- **حماية المستخدم:** OTP + 2FA اختياري، تشفير، تقليل البيانات المجمعة.
- **سجل الامتثال:** كل إجابة للمحلل الذكي محفوظة بأدواتها (audit.ai_answers) لمراجعة دورية.
- **المراقبة:** لوحة جودة البيانات (اكتمال الأسهم، تأخر الوصول، الحجر الصحي)، تنبيه إن لم تكتمل بيانات الإغلاق خلال X دقيقة ⇒ تأجيل البرقية مع إشعار صادق بدلاً من نشر ناقص.
- **النسخ الاحتياطي:** PITR يومي لـ PostgreSQL، ونسخ غير قابل للتعديل (Object lock) لسجل `ledger` ولـ PDF الإفصاحات.

---

## 6. التكلفة التشغيلية التقديرية للبنية (بدون البيانات)

[تقدير هندسي تقريبي — يتغير بالمزود والمنطقة؛ للتخطيط فقط]
| البند | MVP (حتى ~5,000 مستخدم نشط) |
|---|---|
| قاعدة بيانات مُدارة + نسخ احتياطي | فئة صغيرة–متوسطة |
| خادم API + عمال الحساب | 2–3 خوادم صغيرة/متوسطة |
| Redis مُدار | صغير |
| تخزين كائنات (PDF، ملفات خام) | ضئيل (عشرات GB) |
| CDN + استضافة الواجهة | منخفض |
| المراقبة (Sentry/Grafana) | فئات مجانية/منخفضة في البداية |
| LLM | **البند الأكثر تغيراً**: يُضبط بحدود استخدام لكل باقة؛ البرقيات المجدولة تُولد مرة واحدة وتُخدم للجميع (تكلفة ثابتة)، والمحادثات تُحسب لكل مستخدم |
| OCR | حسب عدد الصفحات الممسوحة شهرياً |

> لم أضع أرقاماً بالدولار عمداً: أسعار السحابة تتغير والمنطقة غير محددة بعد. يُحسب الرقم الفعلي في المرحلة 0 بعد اختيار المزود — عادةً البنية لمنتج بهذا الحجم أصغر بكثير من **تكلفة ترخيص البيانات وتكلفة الفريق**، وهما المحددان الحقيقيان للميزانية.
