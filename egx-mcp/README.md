# EGX MCP: بيانات البورصة المصرية لـ Claude

Custom connector لـ Claude بيجيب بيانات البورصة المصرية من Yahoo Finance (الرموز بلاحقة `.CA`).

**الرابط:** `https://egx-mcp-production.up.railway.app/mcp`

## إضافته في Claude
Customize ← Connectors ← `+` ← Add custom connector ← الاسم `EGX` ← الصق الرابط ← Add.

## الأدوات
| الأداة | بتعمل إيه |
|---|---|
| `egx_speculation_radar` | يمسح ~80 سهم ويصنّفهم: تجميع هادي / انطلاق / مراقبة / ذروة مضاربة / تصريف / خامل |
| `egx_speculation_check` | فحص مضاربة تفصيلي لسهم واحد بخطة ووقف خسارة |
| `egx_quote` | أسعار سريعة لأكتر من سهم |
| `egx_technicals` | متوسطات، RSI، دعم/مقاومة، سيولة، أداء مقابل الأسهم القيادية |
| `egx_price_history` | بيانات لرسم شارت |
| `egx_fundamentals` | مكررات، هوامش، ديون، آخر 4 أرباع |
| `egx_usd_performance` | الأداء بالجنيه مقابل الدولار |
| `egx_market_overview` | مستوى EGX30، اتجاه السوق، سعر الدولار |
| `egx_screen` | فلترة بقواعد (سيولة، اتجاه، P/E، ربحية، ديون، RSI) |
| `egx_portfolio` | تحليل محفظة: أوزان، تركيز، قطاعات، أيام الخروج |
| `egx_symbols` | قائمة الرموز |

## حدود البيانات
- Yahoo مفيهوش تاريخ لمؤشر EGX30، فالمقارنة بتتعمل مع سلة متساوية الأوزان من 10 أسهم قيادية.
- رموز زي ESRS (حديد عز) و EKHO و TAQA و VALU مش موجودة على Yahoo.
- الأسعار يومية ومتأخرة، ومش معدّلة دايماً بالأسهم المجانية (الأدوات بتنبّه عليها).
- الرادار بيقرا الحجم والسعر اليومي بس (مش دفتر الأوامر): احتمالات مش يقين، ومش توصية.

## التشغيل محلياً
```
pip install -r requirements.txt
python server.py   # http://localhost:8000/mcp
```
## النشر
Railway: project `egx-mcp`، الأمر `railway up` من الفولدر ده.
