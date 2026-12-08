// The full listed universe of the fictional Nile Exchange: the 40 hand-written companies plus 216
// generated ones, 256 in all (about the size of the real market). Every name is invented. Generated
// companies follow sector norms (margins, multiples, leverage) so the financial statements, ratios,
// valuation and charts stay consistent. Some brand roots repeat across sectors on purpose: they are
// family "groups" with sister companies, which is how much of the real market looks.
// Each company also has a brand colour and the nickname the street gives it ("the green one").

import { RNG } from '../engine/rng.js';
import { ALL_COMPANIES } from './companies.js';

const ROOTS = [
  ['زمرد', 'Zomorrod'], ['ياقوت', 'Yaqout'], ['مرجان', 'Marjan'], ['لؤلؤة', 'Lulua'], ['عقيق', 'Aqiq'], ['كهرمان', 'Kahraman'],
  ['سنبلة', 'Sonbola'], ['رمانة', 'Rommana'], ['زيتونة', 'Zaytouna'], ['نخلة', 'Nakhla'], ['صفصاف', 'Safsaf'], ['جميز', 'Gemmeiz'],
  ['سدرة', 'Sedra'], ['ريحان', 'Rayhan'], ['ياسمينة', 'Yasmina'], ['بنفسج', 'Banafseg'], ['قرنفل', 'Oronfol'], ['زعفران', 'Zaafaran'],
  ['نجمة', 'Negma'], ['هلال', 'Helal'], ['سحاب', 'Sahab'], ['موج', 'Mawg'], ['شراع', 'Sheraa'], ['منارة', 'Manara'],
  ['قنطرة', 'Qantara'], ['مشربية', 'Mashrabeya'], ['فانوس', 'Fanous'], ['سبيل', 'Sabil'], ['خيامية', 'Khayameya'], ['نحاسين', 'Nahaseen'],
  ['مغربلين', 'Maghrabeleen'], ['باب زويلة', 'Bab Zuwayla'], ['الحسينية', 'Husseineya'], ['بولاق', 'Bulaq'], ['روض الفرج', 'Rod El Farag'], ['المنيل', 'Manial'],
  ['دمنهور', 'Damanhour'], ['رشيد', 'Rashid'], ['كفر الدوار', 'Kafr El Dawwar'], ['بنها', 'Benha'], ['قويسنا', 'Quweisna'], ['سمنود', 'Samanoud'],
  ['فارسكور', 'Fareskour'], ['إدفو', 'Edfu'], ['إسنا', 'Esna'], ['كوم أمبو', 'Kom Ombo'], ['دشنا', 'Deshna'], ['ملوي', 'Mallawi'],
  ['ديروط', 'Dayrout'], ['سيوة', 'Siwa'], ['الفرافرة', 'Farafra'], ['الداخلة', 'Dakhla'], ['الخارجة', 'Kharga'], ['مريوط', 'Mariout'],
  ['نويبع', 'Nuweiba'], ['القصير', 'Qusseir'], ['سفاجا', 'Safaga'], ['برنيس', 'Berenice'], ['حورس', 'Horus'], ['أنوبيس', 'Anubis'],
  ['حتحور', 'Hathor'], ['سخمت', 'Sekhmet'], ['تحوت', 'Thoth'], ['بتاح', 'Ptah'], ['أتون', 'Aten'], ['نفرتاري', 'Nefertari'],
  ['خوفو', 'Khufu'], ['منف', 'Memphis'], ['أبيدوس', 'Abydos'], ['المقطم', 'Mokattam'], ['الواحة البيضا', 'White Oasis'], ['الجبل الأخضر', 'Green Mountain'],
  ['سما', 'Sama'], ['ضي', 'Dee'], ['نسيم', 'Naseem'], ['ندى', 'Nada'], ['شروق', 'Shorouk'], ['غروب', 'Ghoroub'],
  ['فجر', 'Fagr'], ['ركن', 'Rokn'], ['أساس', 'Asas'], ['عمدان', 'Omdan'], ['جسور', 'Gosour'], ['ضفاف', 'Defaf'],
  ['مسلة', 'Masalla'], ['قبة', 'Qobba'], ['مئذنة', 'Mezana'], ['ساقية', 'Saqya'], ['طاحونة', 'Tahouna'], ['شادوف', 'Shadouf'],
  ['البشاير', 'Bashayer'], ['الخير', 'El Kheir'], ['البركة', 'Baraka'], ['السلامة', 'Salama'], ['الوفاء', 'Wafaa'], ['الرواد', 'Rowad'],
  ['أطلس', 'Atlas'], ['أوج', 'Awj'], ['ذروة', 'Zerwa'], ['مدار', 'Madar'], ['محور', 'Mehwar'], ['مرسى', 'Marsa'],
];
const COUNTS = { banks: 8, financials: 24, real_estate: 26, fertilizers: 4, tobacco: 1, telecom: 2, basic_resources: 8, building: 12, chemicals: 8, food: 26, transport: 9, healthcare: 16, industrials: 14, textiles: 10, construction: 10, tech: 8, insurance: 4, education: 6, tourism: 12, energy: 6, retail: 2 };
const SECTOR_AR = { banks: 'بنوك', financials: 'خدمات مالية', real_estate: 'عقارات', fertilizers: 'أسمدة', tobacco: 'دخان', telecom: 'اتصالات', basic_resources: 'موارد أساسية', building: 'مواد بناء', chemicals: 'كيماويات', food: 'أغذية ومشروبات', transport: 'نقل وشحن', healthcare: 'رعاية صحية وأدوية', industrials: 'صناعات هندسية', textiles: 'منسوجات', construction: 'مقاولات', tech: 'تكنولوجيا', insurance: 'تأمين', education: 'تعليم', tourism: 'سياحة وفنادق', energy: 'طاقة', retail: 'تجزئة' };
// [arabic pattern, english pattern, english sector letter]
const NAMES = {
  banks: [['مصرف {r}', '{R} Bank', 'B'], ['بنك {r} للتنمية', '{R} Development Bank', 'B'], ['بنك {r} التجاري', '{R} Commercial Bank', 'B']],
  financials: [['{r} لتداول الأوراق المالية', '{R} Securities', 'S'], ['{r} القابضة للاستثمار', '{R} Investment Holding', 'H'], ['{r} للتأجير التمويلي', '{R} Leasing', 'L'], ['{r} للتمويل متناهي الصغر', '{R} Microfinance', 'M'], ['{r} لإدارة الأصول', '{R} Asset Management', 'A']],
  real_estate: [['{r} للتعمير والإسكان', '{R} Housing & Development', 'H'], ['{r} للتنمية العقارية', '{R} Real Estate', 'R'], ['{r} للمنتجعات السياحية', '{R} Resorts', 'R'], ['{r} للمجتمعات العمرانية', '{R} Communities', 'C']],
  fertilizers: [['{r} للأسمدة', '{R} Fertilizers', 'F'], ['{r} للأسمدة الفوسفاتية', '{R} Phosphates', 'P']],
  tobacco: [['{r} للدخان والسجاير', '{R} Tobacco', 'T']],
  telecom: [['{r} للاتصالات والإنترنت', '{R} Telecom', 'T']],
  basic_resources: [['{r} للحديد والصلب', '{R} Steel', 'S'], ['{r} للألومنيوم', '{R} Aluminium', 'A'], ['{r} للتعدين والمحاجر', '{R} Mining', 'M']],
  building: [['{r} للأسمنت', '{R} Cement', 'C'], ['{r} للسيراميك والبورسلين', '{R} Ceramics', 'C'], ['{r} للطوب والمواد العازلة', '{R} Building Materials', 'B']],
  chemicals: [['{r} للبتروكيماويات', '{R} Petrochemicals', 'P'], ['{r} للبويات والكيماويات', '{R} Paints & Chemicals', 'C'], ['{r} للورق والتعبئة', '{R} Paper & Packaging', 'K']],
  food: [['{r} للألبان', '{R} Dairy', 'D'], ['{r} للصناعات الغذائية', '{R} Foods', 'F'], ['{r} للسكر والصناعات التكاملية', '{R} Sugar', 'S'], ['{r} للمطاحن والمخابز', '{R} Mills & Bakeries', 'M'], ['{r} للدواجن', '{R} Poultry', 'P'], ['{r} للزيوت والصابون', '{R} Oils & Soap', 'O'], ['{r} للاستصلاح والإنتاج الزراعي', '{R} Agriculture', 'G']],
  transport: [['{r} للنقل البحري', '{R} Shipping', 'S'], ['{r} للخدمات اللوجستية', '{R} Logistics', 'L'], ['{r} لتداول الحاويات', '{R} Container Handling', 'C']],
  healthcare: [['{r} للأدوية', '{R} Pharma', 'P'], ['{r} للمستشفيات', '{R} Hospitals', 'H'], ['{r} للمستلزمات الطبية', '{R} Medical Supplies', 'M'], ['{r} للتحاليل الطبية', '{R} Labs', 'L']],
  industrials: [['{r} للكابلات', '{R} Cables', 'C'], ['{r} للصناعات الهندسية', '{R} Engineering', 'E'], ['{r} لصناعة السيارات', '{R} Motors', 'V'], ['{r} للأجهزة المنزلية', '{R} Appliances', 'A']],
  textiles: [['{r} للغزل والنسيج', '{R} Spinning & Weaving', 'W'], ['{r} للملابس الجاهزة', '{R} Garments', 'G'], ['{r} للسجاد والمفروشات', '{R} Carpets', 'K']],
  construction: [['{r} للمقاولات', '{R} Contracting', 'C'], ['{r} للإنشاءات والطرق', '{R} Roads & Construction', 'R']],
  tech: [['{r} للحلول الرقمية', '{R} Digital', 'D'], ['{r} للمدفوعات الإلكترونية', '{R} Payments', 'P'], ['{r} للإعلام والإنتاج', '{R} Media', 'M']],
  insurance: [['{r} للتأمين', '{R} Insurance', 'I']],
  education: [['{r} للخدمات التعليمية', '{R} Education', 'E']],
  tourism: [['{r} للفنادق', '{R} Hotels', 'H'], ['{r} للاستثمار السياحي', '{R} Tourism', 'T'], ['{r} للعائمات النيلية', '{R} Nile Cruises', 'N']],
  energy: [['{r} لتوزيع الغاز', '{R} Gas', 'G'], ['{r} للطاقة الشمسية', '{R} Solar', 'P'], ['{r} لخدمات البترول', '{R} Oil Services', 'O']],
  retail: [['{r} للتجزئة', '{R} Retail', 'R']],
};
// sector norms: P/E range, P/B range, payout, ND/E, USD revenue share, FX exposure, vol
const NORMS = {
  banks: { pe: [3.5, 7], pb: [0.6, 1.6], payout: [0.15, 0.4], nde: null, usd: [0.05, 0.15], fx: 0.1, vol: 0.02 },
  financials: { pe: [5, 14], pb: [0.5, 2], payout: [0, 0.4], nde: [0, 1.2], usd: [0, 0.3], fx: 0.2, vol: 0.03 },
  real_estate: { pe: [3, 10], pb: [0.3, 1.5], payout: [0, 0.25], nde: [0.1, 1.2], usd: [0.05, 0.3], fx: 0.3, vol: 0.03 },
  fertilizers: { pe: [4, 9], pb: [1, 3.5], payout: [0.4, 0.8], nde: [-0.3, 0.6], usd: [0.5, 0.9], fx: 1, vol: 0.022 },
  tobacco: { pe: [6, 10], pb: [2, 5], payout: [0.6, 0.9], nde: [-0.2, 0.2], usd: [0.02, 0.1], fx: -0.4, vol: 0.016 },
  telecom: { pe: [5, 12], pb: [0.8, 2.5], payout: [0.2, 0.6], nde: [0.3, 1.5], usd: [0.1, 0.35], fx: -0.2, vol: 0.02 },
  basic_resources: { pe: [3, 9], pb: [0.5, 2], payout: [0, 0.4], nde: [0.2, 1.6], usd: [0.1, 0.5], fx: 0.2, vol: 0.03 },
  building: { pe: [4, 12], pb: [0.4, 2], payout: [0, 0.5], nde: [0, 1.2], usd: [0.1, 0.45], fx: 0.2, vol: 0.028 },
  chemicals: { pe: [4, 11], pb: [0.6, 2.2], payout: [0.2, 0.6], nde: [0, 1], usd: [0.3, 0.7], fx: 0.6, vol: 0.024 },
  food: { pe: [6, 16], pb: [0.8, 3.5], payout: [0.1, 0.6], nde: [0, 1.4], usd: [0, 0.25], fx: -0.4, vol: 0.026 },
  transport: { pe: [4, 10], pb: [0.6, 2.2], payout: [0.2, 0.7], nde: [-0.2, 0.8], usd: [0.4, 0.9], fx: 0.7, vol: 0.026 },
  healthcare: { pe: [7, 18], pb: [1, 4], payout: [0.1, 0.5], nde: [0, 0.9], usd: [0, 0.2], fx: -0.5, vol: 0.025 },
  industrials: { pe: [4, 12], pb: [0.4, 1.8], payout: [0, 0.4], nde: [0.2, 1.8], usd: [0.05, 0.4], fx: -0.2, vol: 0.03 },
  textiles: { pe: [5, 15], pb: [0.3, 1.2], payout: [0, 0.3], nde: [0.3, 2.2], usd: [0.2, 0.7], fx: 0.3, vol: 0.034 },
  construction: { pe: [4, 10], pb: [0.5, 1.8], payout: [0, 0.3], nde: [0, 1.4], usd: [0.05, 0.5], fx: 0.2, vol: 0.03 },
  tech: { pe: [10, 30], pb: [1.5, 6], payout: [0, 0.2], nde: [-0.4, 0.4], usd: [0, 0.3], fx: -0.1, vol: 0.032 },
  insurance: { pe: [5, 10], pb: [0.7, 1.8], payout: [0.3, 0.6], nde: [-0.3, 0.1], usd: [0, 0.15], fx: 0, vol: 0.022 },
  education: { pe: [8, 18], pb: [1.5, 4], payout: [0.3, 0.7], nde: [0, 0.8], usd: [0, 0.1], fx: -0.1, vol: 0.022 },
  tourism: { pe: [5, 14], pb: [0.5, 2], payout: [0, 0.5], nde: [0, 1.2], usd: [0.5, 0.9], fx: 0.8, vol: 0.03 },
  energy: { pe: [5, 12], pb: [0.8, 2.5], payout: [0.3, 0.7], nde: [0, 1.5], usd: [0, 0.4], fx: 0.1, vol: 0.024 },
  retail: { pe: [8, 18], pb: [1.2, 3.5], payout: [0.2, 0.5], nde: [0, 1], usd: [0, 0.05], fx: -0.5, vol: 0.024 },
};
const DESC = {
  banks: ['بنك متوسط الحجم بشبكة فروع في الدلتا والصعيد — أرباحه أغلبها من أذون الخزانة.', 'بنك صغير بيركّز على تمويل الشركات الصغيرة والمتوسطة — هامشه عالي ومخاطره أعلى.', 'بنك بمساهم عربي كبير، بيتحرك ببطء وبيوزع بانتظام.'],
  financials: ['سمسرة وإدارة محافظ — إيراداتها بتعلى وتوطى مع أحجام التداول في البورصة.', 'شركة قابضة عندها حصص في شركات مش مقيدة — صعب تعرف قيمتها الحقيقية.', 'تأجير تمويلي للمعدات والسيارات — بتكسب من الفرق بين الفايدة اللي بتاخدها واللي بتدفعها.', 'قروض صغيرة لأصحاب المشروعات الصغيرة — نمو سريع ومتعثرات لازم تتراقب.'],
  real_estate: ['مطور عقاري بيبيع شقق بالتقسيط على ٨ سنين — المبيعات بتعلى مع التضخم بس الكاش متأخر.', 'عنده رصيد أراضي كبير اشتراه زمان برخص — قيمته الدفترية أقل بكتير من قيمة الأرض.', 'منتجعات ساحلية — بتبيع للمصريين في الخارج بالدولار.'],
  fertilizers: ['مصنع أسمدة بيصدّر أغلب إنتاجه — بيكسب لما أسعار اليوريا العالمية تعلى والجنيه يضعف.', 'فوسفات وأسمدة فوسفاتية من مناجم في الصحرا — أسعارها مرتبطة بالسوق العالمي.'],
  tobacco: ['تصنيع وتوزيع سجاير ومعسل — طلب ثابت وضرايب بتزيد كل سنة.'],
  telecom: ['إنترنت منزلي وشبكات للشركات — استثمارات كبيرة ومعدات مستوردة بالدولار.'],
  basic_resources: ['مصنع حديد بيعتمد على الخردة والكهربا — أرباحه بتتقلب جامد مع أسعار الطاقة.', 'تعدين ومحاجر — رخص الحكومة أهم أصل عندها.'],
  building: ['أسمنت — السوق فيه فائض والأسعار بتتحكم فيها حصص الإنتاج.', 'سيراميك وبورسلين للسوق المحلي والتصدير — بيتأثر بأسعار الغاز.'],
  chemicals: ['بتروكيماويات من الغاز الطبيعي — بيصدّر جزء كبير.', 'بويات وكيماويات للبناء — بيعتمد على خامات مستوردة.', 'ورق كرتون وتعبئة — زبونه مصانع الأغذية.'],
  food: ['ألبان وعصاير ماركة معروفة في الأقاليم — الخامات بتغلى والأسعار بتتأخر.', 'سكر من البنجر — الحكومة بتحدد جزء كبير من السعر.', 'مطاحن ومخابز — هامش ضيق ودعم حكومي على جزء من الإنتاج.', 'مزارع دواجن — العلف المستورد بالدولار أكبر تكلفة.', 'استصلاح أراضي وتصدير خضار وفاكهة — إيراداتها بالدولار وموسمية.'],
  transport: ['سفن بضائع صب — أسعار الشحن العالمية بتعمل كل الفرق.', 'مخازن ونقل بري وتخليص جمركي — بيكبر مع حجم التجارة.'],
  healthcare: ['مصنع أدوية بيعتمد على خامات مستوردة وأسعار البيع مسعّرة جبريًا.', 'مستشفى خاص في مدينة كبيرة — الإشغال عالي والتوسعات مستمرة.', 'سلسلة معامل تحاليل — نمو سريع من عقود التأمين.'],
  industrials: ['كابلات ونحاس — بيكسب من مشروعات الكهربا الحكومية بس التحصيل بطيء.', 'تجميع سيارات وموتوسيكلات — بيتأثر بقيود الاستيراد والدولار.', 'أجهزة منزلية — بتبيع بالتقسيط ومكونات مستوردة.'],
  textiles: ['غزل ونسيج قطاع عام قديم — عمالة كتير وماكينات محتاجة تجديد.', 'ملابس جاهزة للتصدير لأوروبا — بيستفيد من ضعف الجنيه.', 'سجاد وموكيت — تصدير وسوق محلي.'],
  construction: ['مقاولات حكومية — حجم الأعمال كبير والمستخلصات بتتأخر.', 'طرق وكباري — هامش ضعيف ومخاطر ارتفاع الخامات.'],
  tech: ['حلول برمجية ومدفوعات إلكترونية — نمو سريع ومكرر عالي.', 'إعلام وإنتاج درامي — إيراداته مرتبطة بموسم رمضان والإعلانات.'],
  insurance: ['تأمين عام وطبي — بيستثمر الأقساط في أذون الخزانة.'],
  education: ['مدارس دولية وجامعة خاصة — مصاريف بتتدفع مقدم وطلب ثابت.'],
  tourism: ['فنادق في الغردقة وشرم — إيرادات بالدولار وحساسة لأي توتر إقليمي.', 'عائمات نيلية بين الأقصر وأسوان — موسم الشتا هو كل حاجة.'],
  energy: ['توصيل غاز للبيوت والمصانع — عقود حكومية وتحصيل منتظم.', 'محطات طاقة شمسية بعقود بيع طويلة بالدولار.', 'خدمات حفر وصيانة لحقول البترول.'],
  retail: ['سلسلة محلات في الأقاليم — التضخم بيرفع المبيعات بالجنيه.'],
};
export const COLORS = [
  ['الأخضر', 'Green', '#16a34a'], ['الأزرق', 'Blue', '#2563eb'], ['البرتقالي', 'Orange', '#f97316'], ['الأحمر', 'Red', '#dc2626'],
  ['البنفسجي', 'Purple', '#7c3aed'], ['الأصفر', 'Yellow', '#eab308'], ['اللبني', 'Sky', '#38bdf8'], ['النبيتي', 'Maroon', '#881337'],
  ['الذهبي', 'Gold', '#c9a45c'], ['الفيروزي', 'Teal', '#0d9488'], ['البني', 'Brown', '#92400e'], ['الرمادي', 'Grey', '#64748b'],
];

/** Short street name: the first word of the Arabic name (without "بنك/مصرف"), then the colour. */
function nickOf(c, col) {
  const words = c.name_ar.split(' ').filter((w) => !['بنك', 'مصرف', 'مجموعة', 'شركة'].includes(w));
  return `${words[0]} ${col[0]}`;
}

function brand(c, rng) {
  const col = COLORS[rng.int(0, COLORS.length - 1)];
  return { ...c, color: col[2], color_ar: col[0], nick_ar: c.nick_ar || nickOf(c, col) };
}

const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const tickRound = (p) => (p < 1 ? r3(p) : r2(p));

function generate() {
  const rng = new RNG('nile-universe-v1');
  const used = new Set(ALL_COMPANIES.map((c) => c.symbol));
  const usedNames = new Set(ALL_COMPANIES.map((c) => c.name_ar));
  const out = [];
  // shuffle roots; then walk them, letting ~25% of roots spawn a sister company in another sector
  const roots = ROOTS.slice();
  for (let i = roots.length - 1; i > 0; i--) { const j = rng.int(0, i); [roots[i], roots[j]] = [roots[j], roots[i]]; }
  const sectors = Object.entries(COUNTS).flatMap(([s, n]) => Array(n).fill(s));
  for (let i = sectors.length - 1; i > 0; i--) { const j = rng.int(0, i); [sectors[i], sectors[j]] = [sectors[j], sectors[i]]; }
  let ri = 0;
  for (const sector of sectors) {
    let name_ar, name_en, letter, root, tries = 0;
    do {
      root = roots[ri % roots.length]; ri++;
      const pat = rng.pick(NAMES[sector]);
      name_ar = pat[0].replace('{r}', root[0]); name_en = pat[1].replace('{R}', root[1]); letter = pat[2];
    } while (usedNames.has(name_ar) && ++tries < 50);
    usedNames.add(name_ar);
    const base = root[1].replace(/^(El|Bab|Kom|Rod|Kafr|White|Green|Qamar) /, '').replace(/[^A-Za-z]/g, '').toUpperCase();
    let sym = (base.slice(0, 3) + letter).slice(0, 4);
    for (let k = 0; used.has(sym); k++) sym = (base.slice(0, 2) + 'ABCDEFGHJKLMNPRSTUVWXYZ'[(k + base.length) % 23] + letter).slice(0, 4);
    used.add(sym);
    const n = NORMS[sector];
    // size tier: few large, many small (Zipf-like)
    const tier = rng.chance(0.2) ? 'mid' : rng.chance(0.45) ? 'small' : 'micro';
    const shares = Math.round(({ mid: rng.range(4e8, 2e9), small: rng.range(1e8, 6e8), micro: rng.range(2e7, 2.5e8) })[tier] / 1e6) * 1e6;
    const price = tickRound(Math.exp(rng.range(Math.log(tier === 'micro' ? 0.25 : 1.2), Math.log(tier === 'mid' ? 90 : tier === 'small' ? 40 : 12))));
    const loss = rng.chance(sector === 'textiles' ? 0.35 : 0.1);
    const pe = rng.range(n.pe[0], n.pe[1]);
    const eps = loss ? -price * rng.range(0.02, 0.12) : price / pe;
    const pb = rng.range(n.pb[0], n.pb[1]) * (loss ? 0.7 : 1);
    const bvps = price / pb;
    const dps = loss ? 0 : Math.max(0, eps * rng.range(n.payout[0], n.payout[1]));
    const liquidity = Math.max(1, Math.min(6, Math.round(tier === 'mid' ? rng.range(3, 6) : tier === 'small' ? rng.range(1.5, 4) : rng.range(1, 3))));
    const sme = tier === 'micro' && rng.chance(0.4);
    const tags = sme ? ['SME'] : tier !== 'micro' && rng.chance(tier === 'mid' ? 0.85 : 0.3) ? ['NX70'] : [];
    if (!['banks', 'financials', 'insurance', 'tobacco'].includes(sector) && rng.chance(0.35) && !sme) tags.push('SHARIAH');
    const c = {
      symbol: sym, name_ar, name_en, sector, sector_ar: SECTOR_AR[sector], price, fairValue: r2(Math.max(0.05, price * Math.exp(rng.normal(0, 0.2)))),
      shares, freeFloat: r2(rng.range(0.2, 0.7)), tags, t0: liquidity >= 4, margin: tags.includes('NX70') && liquidity >= 3,
      regime: sme || price < 2 ? 'small_cap_strict' : 'standard', liquidity, vol: r3(n.vol * rng.range(0.8, 1.5) * (tier === 'micro' ? 1.3 : 1)), fx: r2(n.fx + rng.normal(0, 0.15)),
      mix: tier === 'mid' ? { retail: 0.55, value: 0.2, foreign: 0.15, arab: 0.1 } : { retail: 0.8, value: 0.1, foreign: 0.03, arab: 0.07 },
      fundamentals: { eps: r3(eps), bvps: r2(bvps), dps: r2(dps), netDebtToEquity: n.nde ? r2(rng.range(n.nde[0], n.nde[1])) : null, revenueUsdPct: r2(rng.range(n.usd[0], n.usd[1])), roe: r3(eps / bvps) },
      desc_ar: rng.pick(DESC[sector]),
      gen: true, group: root[0],
    };
    out.push(c);
  }
  return out;
}

const brandRng = new RNG('nile-brands-v1');
// The core companies get colours and nicknames too (a few chosen by hand to match their story).
export const GENERATED = generate();
export const UNIVERSE = [...ALL_COMPANIES, ...GENERATED].map((c) => brand(c, brandRng));
/** Companies that run in quick modes (daily challenge, solo cases): the 40 hand-written ones. */
export const CORE = UNIVERSE.filter((c) => !c.gen);
