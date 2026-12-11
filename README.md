# Machiavelli 🤖📈
بوت تحليل وتداول على الموبايل: **TradingView ← Claude ← MetaTrader 5 (XS) ← Telegram**

```
TradingView (تنبيه Pine)          MT5 على حساب XS (EA)
        │ webhook                     │ كل 10ث: الحساب + الشموع (M15/H1/H4/D1)
        ▼                             ▼
   ┌──────────────── سيرفر Machiavelli (Railway) ────────────────┐
   │  1. يجمع بيانات XS الحقيقية لكل الفريمات + مؤشرات (EMA/RSI/ATR) │
   │  2. Claude يحلل ويطلّع قرار JSON: دخول/وقف/هدف/ثقة/سبب          │
   │  3. فحص أمان: مستويات منطقية، عائد/مخاطرة، ثقة، حد الصفقات       │
   └───────────────────────────┬──────────────────────────────────┘
                               ▼
              📱 Telegram: الإشارة + زرار ✅ نفّذ / ❌ تجاهل
                               │ موافقة
                               ▼
              EA ينفذ على XS بلوت محسوب من نسبة المخاطرة ويبلغك بالتيكت
```

## الملفات
| ملف | الدور |
|---|---|
| `app/main.py` | السيرفر (FastAPI): webhooks لـ TradingView وتليجرام والـ EA |
| `app/analyst.py` | التحليل بـ Claude + مخرجات JSON منظمة + فحص المستويات |
| `app/indicators.py` | EMA / RSI / ATR / القمم والقيعان |
| `app/store.py` | SQLite: الشموع، الإشارات وحالتها، الحساب |
| `app/telegram.py` | واجهة الموبايل |
| `mt5/MachiavelliBridge.mq5` | الـ Expert Advisor اللي بيشتغل على MT5 بحساب XS |
| `pine/machiavelli_signals.pine` | مؤشر TradingView اللي بيبعت التنبيهات |

## خطوات التشغيل

### 1) المفاتيح
- **Claude:** مفتاح API من console.anthropic.com
- **تليجرام:** كلّم `@BotFather` ← `/newbot` ← خد التوكن. وبعدين ابعت أي رسالة للبوت وافتح
  `https://api.telegram.org/bot<TOKEN>/getUpdates` علشان تعرف `chat.id` بتاعك.
- اعمل كلمتين سر عشوائيتين لـ `TV_PASSPHRASE` و `EA_TOKEN`، وواحدة لـ `TELEGRAM_WEBHOOK_SECRET`.

### 2) رفع السيرفر على Railway
1. New Project ← Deploy from GitHub ← اختار الريبو ده.
2. في Variables حط كل اللي في `.env.example`.
3. خد الرابط العام (مثلاً `https://machiavelli.up.railway.app`) واتأكد إن `/health` شغال.
4. اربط تليجرام مرة واحدة:
   `python -m scripts.set_telegram_webhook https://machiavelli.up.railway.app`

> ملاحظة: ملف SQLite على Railway بيتمسح مع كل deploy. ده مش مشكلة للشموع لأن الـ EA بيرفعها تاني،
> بس الإشارات المعلقة هتضيع. لو عايز سجل دائم ضيف Volume واعمل `DB_PATH=/data/machiavelli.db`.

### 3) MT5 على حساب XS
> الـ EA **مش بيشتغل على موبايل MT5**. محتاج MT5 Desktop شغال 24 ساعة:
> على VPS ويندوز، أو على **MQL5 VPS** من جوه المنصة نفسها (Right-click على الحساب ← Register a Virtual Server).

1. افتح MT5 وسجّل دخول بحساب XS (**ابدأ بحساب Demo**).
2. `File ← Open Data Folder ← MQL5/Experts` وحط `MachiavelliBridge.mq5`، وبعدين افتحه في MetaEditor واعمل Compile (F7).
3. `Tools ← Options ← Expert Advisors`: فعّل **Allow WebRequest** وضيف رابط السيرفر.
4. اسحب الـ EA على أي شارت، وحط `ServerURL` و `EAToken`. لو رموز XS عندها لاحقة (زي `XAUUSD.x`) حطها في `SymbolSuffix`.
5. فعّل زرار **Algo Trading**.

### 4) TradingView
1. Pine Editor ← الصق `pine/machiavelli_signals.pine` ← غيّر الـ Passphrase ← Add to chart.
2. Create Alert ← Condition: *Machiavelli Trigger* ← *Any alert() function call*.
3. Notifications ← Webhook URL: `https://machiavelli.up.railway.app/tv/webhook`
   (Webhook محتاج باقة مدفوعة + تفعيل 2FA على حساب TradingView).

> ممكن تستغنى عن TradingView خالص وتستخدم `/analyze XAUUSD` من تليجرام. البيانات أصلاً جاية من XS.

## أوامر تليجرام
| أمر | يعمل إيه |
|---|---|
| `/analyze XAUUSD` | تحليل فوري على كل الفريمات |
| `/status` | الرصيد والإكويتي والصفقات المفتوحة |
| `/signals` | آخر 10 إشارات وحالتها |
| `/mode confirm` أو `/mode auto` | بموافقتك أو تنفيذ تلقائي |
| `/pause` و `/resume` | إيقاف التنفيذ أو تشغيله |

## طبقات الحماية
- الوضع الافتراضي **confirm**: مفيش صفقة بتتنفذ من غير ما تدوس ✅.
- البوت بيرد على `TELEGRAM_CHAT_ID` بتاعك بس. وكل رابط محمي بكلمة سر.
- الإشارة بتنتهي بعد `SIGNAL_TTL_SECONDS`. والـ EA بيرفض أمر الـ MARKET لو السعر اتحرك أكتر من `0.3×ATR`.
- أي إشارة مستوياتها مش منطقية أو العائد/المخاطرة فيها أقل من 1.2 بتتحول لـ WAIT.
- اللوت بيتقرب لتحت دايماً. ولو الوقف أوسع من اللي حسابك يستحمله بالحد الأدنى للوت، الأمر بيترفض بدل ما يزوّد المخاطرة.
- سقف محلي في الـ EA (`MaxRiskPercent`) بيمنع أي مخاطرة أعلى منه حتى لو السيرفر طلب.
- حد أقصى للصفقات المفتوحة (`MAX_OPEN_POSITIONS`).

⚠️ التداول بالرافعة فيه مخاطرة عالية وممكن تخسر رأس المال. تحليلات Claude مساعدة في اتخاذ القرار ومش ضمان ربح.
جرّب على Demo لمدة كافية قبل أي حساب حقيقي.

## تشغيل محلي واختبارات
```bash
pip install -r requirements.txt pytest
cp .env.example .env   # واملا القيم
uvicorn app.main:app --reload
pytest -q
```
