# Content Bible

All companies, brokers, channels, outlets and people are **fictional**. Names must never reuse real issuers, brokers, apps, pages or public figures. When a real brand would come to mind, rename it (the brief's "Hermes Prime" became **Horus Prime** and "Thunderly" became **Barq Trade**, to stay clearly away from real brokers and apps).

## 1. The exchange world

| Fictional | Modeled on | Notes |
|---|---|---|
| **بورصة النيل — Nile Exchange (NX)** | EGX | Sessions, bands, indices, disclosures |
| **الهيئة الرقابية للأسواق** | FRA | Inquiries, fines, suspensions, approvals |
| Clearing & depository | MCDR | T+1 settlement, custody, corporate-action processing |
| Central bank | CBE | MPC decisions, FX regime, CDs (career) |
| Indices | EGX30 / Capped / EGX70 EWI / EGX100 EWI / EGX33 Shariah / Nilex | **NX30, NX30C, NX70EW, NX100EW, NX33SH, NXSME** |

### Brokers (`config.brokers`)

| Broker | Commission / min | Personality (in-game Arabic) | Gameplay |
|---|---|---|---|
| **Nile Securities — النيل للأوراق المالية** | 0.15% / 3 EGP | «خدمة عملاء محترمة بس الأبلكيشن بيهنج يوم الزحمة» | balanced, stops + margin |
| **Barq Trade — برق تريد** | 0.10% / 2 EGP | «أبلكيشن شيك وعمولة قليلة، بس مفيش مارجن ولا وقف خسارة، والسيرفر بيقع يوم الأخبار» | cheapest, most outages, no stops |
| **Pyramid Pro Trade — بيراميد برو تريد** | 0.20% / 5 EGP | «سمسار قديم، تليفون الديلر أسرع من الأبلكيشن» | expensive, reliable |
| **Horus Prime — حورس برايم** | 0.12% / 10 EGP | «للعملاء الكبار — حد أدنى للعمولة عالي بيأكل الصفقات الصغيرة» | punishes small tickets (teaches minimum commission) |

## 2. Listed companies (slice: 15)

| Symbol | Name | Sector | Role in the story engine |
|---|---|---|---|
| DCBK | بنك الدلتا التجاري | Banks | Index heavyweight, foreign favorite, daily earnings story |
| TIBH | طيبة القابضة للاستثمارات المالية | Financials | Benefits from turnover |
| AHRE | مجموعة أهرام للتطوير العقاري | Real estate | Dollar-hedge proxy, land deals |
| SNFR | سيناء للأسمدة والكيماويات | Fertilizers | Exporter: devaluation winner, gas-cut loser |
| NTOB | النيل للدخان والسجائر | Tobacco | Defensive, price-hike news, dividends |
| CDGT | القاهرة للاتصالات الرقمية | Telecom | USD costs, EGP revenue |
| ALST | الإسكندرية الوطنية للحديد والصلب | Steel | Power cuts, billet prices |
| SACM | الصعيد للأسمنت | Cement | Production quotas, exports |
| PHPC | فاروس للبتروكيماويات | Chemicals | USD earner |
| DLFD | الدلتا للصناعات الغذائية | Food | Importer, hurt by float |
| WAHA | الواحة للتنمية العمرانية | Real estate | **Real leak → tender offer** |
| QNSH | القناة للنقل البحري والتوكيلات | Shipping | Canal/regional shocks |
| MDCR | ميدي كير للرعاية الصحية | Healthcare | Quiet defensive |
| OBEN | العبور للصناعات الهندسية | Industrials (SME) | **Penny pump-and-dump target** |
| RMTX | رمسيس للغزل والنسيج | Textiles (SME) | **Fake "foreign buyer" rumor magnet** |

The full stock universe for career mode (designed: 60–100 names) keeps the same mix: about 30 NX30 blue chips, about 40 mid caps, about 20 SME/penny names, plus 2–3 dual-listed GDR names for the arbitrage agent.

## 3. Social personas (`src/content/personas.js`)

| Persona | Platform | Followers | True hit rate | Archetype |
|---|---|---|---|---|
| الكابتن سمير VIP 💰🚀 | Telegram | 186k | 22% | Paid VIP pump channel, "screenshots as proof" |
| صقور البورصة 🦅 | Telegram | 74k | 31% | Amplifier, reposts without checking sources |
| أسرار البورصة مع أ. حازم | Facebook | 412k | 28% | "Certified expert", nightly live, «ودي مش توصية 😉» |
| نور — تحليل فني بهدوء | Facebook | 38k | 61% | Honest analyst who writes the stop before the target |
| جروب الشلة 💎 | WhatsApp | 41 | 55% | Closed group where the leaks start |
| عمو فتحي 👴 | WhatsApp | — | 35% | Family tipster, voice notes, stuck since 2022 |
| مدحت — الديلر 📞 | WhatsApp | — | 50% | Your broker's dealer |
| Bull Nile 🐂 | Chirp | 52k | 40% | Egyptian fintwit, half English |
| الدب الحكيم 🐻 | Chirp | 23k | 50% | Permabear, sometimes right |

Career mode tracks each persona's **public track record** (calls versus outcomes), which the player can look up. Learning that the loudest channel hits 22% is a core lesson.

## 4. Voice and style guide

- **Social posts:** Egyptian dialect, emoji-heavy, ALL-CAPS hype, repeated letters («هيطيييير»), typos allowed, voice-note transcriptions («🎙️ رسالة صوتية ٠:٤٧»), the «اسكرين شوت في الكومنتات» culture, and «ودي مش توصية» disclaimers.
- **Official news and exchange notices:** Modern Standard Arabic, formal, passive voice («قررت إدارة البورصة…», «تؤكد الشركة عدم وجود…»).
- **UI:** short Egyptian-friendly Arabic with trading-floor vocabulary. English is a full toggle.

### Sample lines (in game)

```
🚨🚨 توصية VIP 🚨🚨  سهم OBEN 🔥🔥  دخول: 0.71  هدف أول: 0.92 🎯  هدف تاني: 1.23 🎯🎯  السهم ده هيطيييير 🚀🚀🚀
متقلقوش من النزلة 😎 دي جني أرباح طبيعي وهز للضعفاء 👋 … دي فرصة يعدّل متوسط 💪
⚠️ OBEN: الأحجام دي من غير أي إفصاح، وشكل الأوردر بوك "معطّش" بشكل مصطنع… أنا برا.
🎙️ (رسالة صوتية ١:١٢) "يا ابني أنا اتعلّقت في WAHA من سنة ٢٠٢٢ وعدّلت متوسطي ٣ مرات…"
البورصة تستفسر من العبور للصناعات الهندسية عن التحركات غير العادية على السهم
العبور للصناعات الهندسية: لا توجد أحداث جوهرية لم يتم الإفصاح عنها
```

### More lines for the writers' pool (career)

- «اللي هيبيع دلوقتي هيندم» · «السهم ده لقطة» · «ادخل قبل الخبر» · «متوسطش» · «ركنته وناسيه» · «اتعلّقت في السهم» · «السهم قافل ليميت أب ومفيش عروض» · «الأجانب بايعين على الآخر» · «العرب شارين» · «المعلم بيلم» · «الشلة دخلت» · «ضربوا السهم عشان يجمّعوا تحت» · «جني أرباح صحي» · «هز للضعفاء» · «الكابتن قال هدف تاني» · «الدولار في السوق السودا عدّى …» · «الشهادة الجديدة هتسحب السيولة» · «تسييل مارجن» · «مكالمة هامش يا باشا».

## 5. News template catalogue (`src/content/texts.js`)

Earnings beat/miss · exchange inquiry · "no material events" reply · suspension pending disclosure · mandatory tender offer · continued suspension · parallel-FX gap · bank CD launch · tax-law draft · Gulf direct-investment deal · rating outlook · end-of-day foreign-flows bulletin · market-wide halt (L1/L2) · single-stock halt.

Designed for career: AGM/EGM invitations («دعوة جمعية عامة غير عادية»), dividend declarations with record and ex dates, bonus shares, rights issues, insider-transaction disclosures (board members and related parties), major-shareholder threshold crossings, capital-increase approvals, delisting, MPC decisions, inflation prints, IMF reviews, state IPO announcements and index rebalancing.

## 6. Glossary (UI ↔ English)

| Arabic | English | Arabic | English |
|---|---|---|---|
| الشاشة | watchlist / screen | الطلبات والعروض | bids & offers |
| الحد الأعلى / الأدنى | upper / lower limit | ليميت أب / داون | limit up / down |
| جلسة المزاد | auction session | سعر الإقفال | closing price |
| تجميع | accumulation | تصريف | distribution |
| تعطيش | squeezing the offers | الشلة / الحيتان | the syndicate / whales |
| مارجن / مكالمة هامش / تسييل | margin / margin call / forced liquidation | T+0 | same-session trading |
| كوبون / منحة / حق اكتتاب | cash dividend / bonus / rights | عرض شراء إجباري | mandatory tender offer |
| إفصاح / استفسار البورصة | disclosure / exchange inquiry | لا توجد أحداث جوهرية | no material events |
| صافي تعاملات | net flows | سعر التعادل | break-even price |
