/** Two-line plain-language definitions used for hover tooltips and /learn. */
export interface Term { key: string; ar: { name: string; def: string }; en: { name: string; def: string } }

export const GLOSSARY: Term[] = [
  { key: "pe", ar: { name: "مكرر الربحية P/E", def: "سعر السهم مقسومًا على ربحه السنوي. يوضح كم سنة من الأرباح الحالية يدفعها المشتري في السهم." }, en: { name: "P/E ratio", def: "Share price divided by annual earnings per share. How many years of current profit the buyer is paying for." } },
  { key: "pb", ar: { name: "مضاعف القيمة الدفترية P/B", def: "السعر مقسومًا على حقوق المساهمين للسهم. أقل من 1 يعني أن السوق يسعّر الشركة بأقل من دفاترها." }, en: { name: "P/B ratio", def: "Price divided by book equity per share. Below 1 means the market values the company under its books." } },
  { key: "eps", ar: { name: "ربحية السهم EPS", def: "صافي الربح مقسومًا على عدد الأسهم. نصيب السهم الواحد من الربح." }, en: { name: "EPS", def: "Net income divided by shares outstanding: the profit attributable to one share." } },
  { key: "dy", ar: { name: "عائد التوزيع", def: "التوزيعات النقدية السنوية للسهم كنسبة من سعره. لا يشمل تغير السعر نفسه." }, en: { name: "Dividend yield", def: "Annual cash dividend per share as a percentage of the price. Excludes price changes." } },
  { key: "beta", ar: { name: "بيتا", def: "حساسية السهم لحركة المؤشر. بيتا 1.5 تعني أن السهم يتحرك في المتوسط مرة ونصف حركة السوق." }, en: { name: "Beta", def: "Sensitivity to the index. A beta of 1.5 moves on average one and a half times the market." } },
  { key: "freeFloat", ar: { name: "التداول الحر", def: "نسبة الأسهم المتاحة فعلًا للتداول خارج أيدي المساهمين الاستراتيجيين." }, en: { name: "Free float", def: "Share of stock actually available to trade, outside strategic holders." } },
  { key: "marketCap", ar: { name: "القيمة السوقية", def: "السعر مضروبًا في عدد الأسهم. حجم الشركة كما يراه السوق اليوم." }, en: { name: "Market cap", def: "Price times shares outstanding: the company's size as the market sees it today." } },
  { key: "rsi", ar: { name: "مؤشر القوة النسبية RSI", def: "يقيس قوة الصعود مقابل الهبوط على 14 فترة بين 0 و100. فوق 70 تشبع شرائي، تحت 30 تشبع بيعي." }, en: { name: "RSI", def: "Measures up-move strength versus down-moves over 14 periods, 0 to 100. Above 70 overbought, below 30 oversold." } },
  { key: "macd", ar: { name: "الماكد MACD", def: "الفرق بين متوسطين أسيين 12 و26 مع خط إشارة 9. تقاطعهما يشير إلى تغير الزخم." }, en: { name: "MACD", def: "Difference between 12 and 26-period EMAs with a 9-period signal line. Crossovers flag momentum shifts." } },
  { key: "sma", ar: { name: "المتوسط المتحرك", def: "متوسط أسعار الإغلاق لعدد من الفترات. يُستخدم لقراءة الاتجاه وكمستوى دعم أو مقاومة متحرك." }, en: { name: "Moving average", def: "Average closing price over a number of periods, used to read trend and as moving support or resistance." } },
  { key: "bollinger", ar: { name: "نطاقات بولينجر", def: "متوسط 20 فترة مع نطاقين على بعد انحرافين معياريين. اتساعها يعكس التذبذب." }, en: { name: "Bollinger Bands", def: "A 20-period average with bands two standard deviations away. Their width reflects volatility." } },
  { key: "vwap", ar: { name: "متوسط السعر المرجح بالحجم VWAP", def: "متوسط سعر اليوم مرجحًا بالكميات. يُستخدم لمعرفة هل التداول الحالي أعلى أم أقل من متوسط تكلفة اليوم." }, en: { name: "VWAP", def: "The day's average price weighted by volume, used to see whether trading is above or below the day's average cost." } },
  { key: "support", ar: { name: "الدعم", def: "مستوى سعري ظهر عنده طلب كافٍ لإيقاف الهبوط أكثر من مرة." }, en: { name: "Support", def: "A price level where demand has repeatedly been enough to stop declines." } },
  { key: "resistance", ar: { name: "المقاومة", def: "مستوى سعري ظهر عنده عرض كافٍ لإيقاف الصعود أكثر من مرة." }, en: { name: "Resistance", def: "A price level where supply has repeatedly been enough to stop advances." } },
  { key: "high52", ar: { name: "أعلى وأدنى 52 أسبوعًا", def: "أعلى وأدنى سعر خلال آخر سنة. يوضح موقع السعر الحالي من مداه السنوي." }, en: { name: "52-week range", def: "Highest and lowest price over the past year, showing where the price sits in its annual range." } },
  { key: "delayed", ar: { name: "البيانات المتأخرة", def: "الأسعار المعروضة متأخرة 15 دقيقة عن السوق حسب ترخيص البيانات." }, en: { name: "Delayed data", def: "Prices shown lag the market by 15 minutes under the data licence." } },
];

export function term(key: string) {
  return GLOSSARY.find((g) => g.key === key);
}
