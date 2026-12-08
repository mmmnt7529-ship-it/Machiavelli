// The event deck: life outside the screen. Each career draws its own order from the deck (seeded),
// one event every couple of sessions, gated by chapter. Every event offers choices; many resolve
// later (a savings circle pays out in two weeks, a Ponzi pays twice and then vanishes, a lent friend
// may or may not pay you back). Outcomes are drawn per player, so two careers never play the same.
// story.js wires it in: drawEvent() in the morning, choose() from answer(), dueEvents() each morning.

import { RNG } from '../engine/rng.js';

export const EVENT_CONTACTS = {
  ziad: { ar: 'زياد كريبتو 🪙', en: 'Ziad Crypto 🪙', npc: 'cryptobro' },
  mazen: { ar: 'الكوتش مازن 💸 حرية مالية', en: 'Coach Mazen 💸', npc: 'fxcoach' },
  neighbor: { ar: 'طنط أم حسن (الجارة)', en: 'Auntie Umm Hassan (neighbour)', npc: 'neighbor' },
  journalist: { ar: 'منة — صحفية اقتصادية', en: 'Menna — business reporter', npc: 'journalist' },
  professor: { ar: 'د. عصمت — أستاذ الاستثمار', en: 'Prof. Esmat', npc: 'professor' },
  cousin: { ar: 'ابن عمك شادي', en: 'Cousin Shady', npc: 'cousin' },
  sms: { ar: 'رسائل SMS', en: 'SMS', system: true, npc: 'shadow' },
  goldsmith: { ar: 'الحاج عطية الصايغ', en: 'Hajj Attia', npc: 'goldsmith' },
};

const r0 = (x) => Math.round(x);
const egp = (x) => `${r0(x).toLocaleString('en-US')} ج`;

/**
 * Event: { id, min (chapter), thread, from?, kind?, text(ctx), choices: [{ id, ar, run(ctx) }], later: { key(ctx, data) } }
 * ctx: { career, rng, pay(x) → bool, get(x), fx(deltas), reply(ar, from?), later(days, key, data), post(thread, ar, from?) }
 */
export const EVENTS = [
  { id: 'phish', min: 1, thread: 'sms', text: () => '⚠️ عميلنا العزيز: تم إيقاف بطاقتك البنكية مؤقتًا. لإعادة التفعيل اضغط: bnk-dlta-verify.xyz خلال ٢٤ ساعة.',
    choices: [
      { id: 'click', ar: '🔗 أضغط وأدخل بياناتي', run: (c) => { c.fx({ knowledge: -2 }); c.later(1, 'stolen'); } },
      { id: 'ignore', ar: '🗑️ أمسحها', run: (c) => c.fx({ discipline: 1 }) },
      { id: 'report', ar: '📞 أكلم البنك على الرقم الرسمي', run: (c) => { c.fx({ knowledge: 2, discipline: 2 }); c.post('bank', 'شكرًا لتواصلك. البنك لا يرسل روابط لتحديث البيانات أبدًا. الرسالة احتيالية وتم الإبلاغ عنها.'); } },
    ],
    later: { stolen: (c) => { const x = Math.min(c.career.wallet, Math.max(3000, c.career.wallet * 0.18)); c.get(-x); c.post('bank', `تم خصم ${egp(x)} من حسابك بعملية شراء أونلاين. لو مش إنت كلم خدمة العملاء فورًا. (اللينك اللي فتحته كان تصيّد)`); c.fx({ nerve: -4 }); } } },

  { id: 'otp', min: 1, thread: 'sms', text: () => '📞 (مكالمة) "أنا من إدارة الأمان في شركة السمسرة، فيه محاولة دخول على حسابك. هيوصلك كود دلوقتي، قولهولي عشان أوقفها."',
    choices: [
      { id: 'give', ar: 'أقوله الكود', run: (c) => c.later(1, 'drain') },
      { id: 'hang', ar: 'أقفل وأكلم الشركة بنفسي', run: (c) => { c.fx({ knowledge: 2 }); c.post('dealer', 'برافو! إحنا عمرنا ما بنطلب كود. ده نصاب.', 'dealer'); } },
    ],
    later: { drain: (c) => { const x = Math.min(c.career.wallet, Math.max(2000, c.career.wallet * 0.25)); c.get(-x); c.post('bank', `تحويل ${egp(x)} من حسابك لمحفظة إلكترونية مجهولة. محدش بيطلب الكود غير النصابين.`); c.fx({ nerve: -5 }); } } },

  { id: 'ipo', min: 2, thread: 'dealer', from: 'dealer', text: () => 'باشا 🔔 فيه طرح عام أولي (اكتتاب) لشركة تعليم خاص بكرة. التغطية متوقعة ١٠ مرات. تكتتب بكام؟',
    choices: [
      { id: 'big', ar: 'أكتتب بـ ٤٠٬٠٠٠', run: (c) => (c.pay(40000) ? c.later(3, 'alloc', { amt: 40000 }) : c.reply('رصيدك مش مكفي.')) },
      { id: 'small', ar: 'أكتتب بـ ١٠٬٠٠٠', run: (c) => (c.pay(10000) ? c.later(3, 'alloc', { amt: 10000 }) : c.reply('رصيدك مش مكفي.')) },
      { id: 'skip', ar: 'مش هدخل', run: () => {} },
    ],
    later: { alloc: (c, d) => { const cover = c.rng.range(3, 14), got = d.amt / cover, ret = c.rng.chance(0.6) ? c.rng.range(0.08, 0.35) : -c.rng.range(0.05, 0.25); c.get(d.amt - got + got * (1 + ret)); c.post('dealer', `الاكتتاب اتغطى ${cover.toFixed(1)} مرة، يعني اتخصصلك ${egp(got)} بس والباقي رجعلك. السهم ${ret >= 0 ? 'فتح طالع' : 'فتح نازل'} ${(ret * 100).toFixed(0)}٪ وبعتهولك على الافتتاح.`, 'dealer'); c.fx(ret >= 0 ? { knowledge: 1 } : { nerve: -2 }); } } },

  { id: 'discretionary', min: 1, thread: 'dealer', from: 'dealer', text: () => 'بقولك إيه 🤫 سيبلي الباسورد بتاعك وأنا أشتغلك على الحساب. ٥٠٪ من الربح ليا والخسارة عليا… أنا شغال كده مع ٣٠ عميل.',
    choices: [
      { id: 'yes', ar: 'ماشي، خد الباسورد', run: (c) => { c.fx({ discipline: -5, greed: 4 }); c.later(4, 'churn'); } },
      { id: 'no', ar: 'لأ، الحساب بتاعي أنا', run: (c) => c.fx({ discipline: 3 }) },
      { id: 'report', ar: 'ده ممنوع — هبلّغ الالتزام', run: (c) => { c.fx({ ethics: 6 }); c.post('broker', '[الالتزام] شكرًا لبلاغك. إدارة حساب العميل بدون تفويض رسمي مخالفة. تم إيقاف المندوب عن التعامل مع حسابك.'); } },
    ],
    later: { churn: (c) => { const x = Math.min(c.career.wallet, Math.max(2500, c.career.wallet * c.rng.range(0.08, 0.22))); c.get(-x); c.post('dealer', `معلش يا باشا السوق قلب علينا 😬 الحساب خسر شوية… وعمولات الصفقات كانت كتير (عملنا ٤٠ صفقة). اعتبر الخسارة ${egp(x)} درس.`, 'dealer'); c.fx({ nerve: -3, discipline: 2 }); } } },

  { id: 'ponzi', min: 1, thread: 'cousin', from: 'cousin', text: () => 'ابن عمك: فيه راجل في البلد "مستريح" بيشغّل الفلوس في تجارة مواشي وبيدي ١٠٪ كل أسبوعين 🐄💰 أنا حاطط معاه ١٠٠ ألف. تدخل؟',
    choices: [
      { id: 'in', ar: 'أدخل بـ ٢٠٬٠٠٠', run: (c) => (c.pay(20000) ? (c.fx({ greed: 5 }), c.later(3, 'pay1', { amt: 20000 })) : c.reply('معاكش؟ خلاص المرة الجاية.')) },
      { id: 'out', ar: '١٠٪ كل أسبوعين؟ ده نصب', run: (c) => c.fx({ knowledge: 2, discipline: 2 }) },
    ],
    later: {
      pay1: (c, d) => { c.get(d.amt * 0.1); c.postChoice('cousin', `شوفت؟ 😎 أول أرباح: ${egp(d.amt * 0.1)}. الراجل بيقول اللي يزود دلوقتي ياخد ١٥٪. تزوّد؟`, [{ id: 'more', ar: 'أزود ٢٠٬٠٠٠ كمان' }, { id: 'stay', ar: 'لأ كفاية كده' }], 'cousin', { amt: d.amt }); },
      collapse: (c, d) => { c.post('cousin', `مصيبة 😭 المستريح اختفى وقافل تليفونه. الناس في البلد رايحة القسم. فلوسك (${egp(d.amt)}) راحت مع فلوسنا.`, 'cousin'); c.fx({ nerve: -6, greed: -4, knowledge: 3 }); },
    },
    sub: { more: (c, d) => { if (c.pay(20000)) { c.fx({ greed: 4 }); c.later(3, 'collapse', { amt: d.amt + 20000 - d.amt * 0.1 }); } else c.later(3, 'collapse', { amt: d.amt - d.amt * 0.1 }); }, stay: (c, d) => c.later(3, 'collapse', { amt: d.amt - d.amt * 0.1 }) } },

  { id: 'gameya', min: 1, thread: 'neighbor', from: 'neighbor', text: () => 'إزيك يا حبيبي 😊 عاملين جمعية ١٠ أنفار، كل واحد ٢٬٠٠٠ كل أسبوع، وإنت تقبض الدور السادس ٢٠٬٠٠٠. تدخل معانا؟',
    choices: [
      { id: 'join', ar: 'أدخل الجمعية', run: (c) => (c.pay(2000) ? (c.fx({ discipline: 3 }), c.later(5, 'turn')) : c.reply('ولا يهمك لما تتيسر.')) },
      { id: 'no', ar: 'مش دلوقتي يا طنط', run: () => {} },
    ],
    later: { turn: (c) => { if (c.rng.chance(0.85)) { c.pay(8000); c.get(20000); c.post('neighbor', 'دورك جه يا حبيبي 🎉 قبضت ٢٠٬٠٠٠ (ودفعت الأقساط اللي عليك ٨٬٠٠٠). ربنا يبارك.', 'neighbor'); c.fx({ discipline: 2 }); } else { c.post('neighbor', 'والله ما أعرف أقولك إيه… واحدة من الجمعية قبضت وسافرت 😔 الجمعية وقفت وفلوسك عندها.', 'neighbor'); c.fx({ nerve: -3 }); } } } },

  { id: 'surgery', min: 2, thread: 'family', from: 'mom', text: () => 'بابا تعبان شوية والدكتور قال محتاج عملية بسيطة 🙏 التأمين مش هيغطي غير جزء. ناقصنا ١٥٬٠٠٠.',
    choices: [
      { id: 'pay', ar: 'متشيليش هم، أنا هدفع', run: (c) => (c.pay(15000) ? (c.fx({ ethics: 4, nerve: 2 }), c.reply('ربنا يخليك لينا ❤️ العملية عدت على خير.', 'mom')) : (c.reply('معلش يا حبيبي، هنتصرف ❤️', 'mom'), c.fx({ nerve: -3 }))) },
      { id: 'stocks', ar: 'فلوسي في الأسهم ومش هينفع أبيع خسران', run: (c) => { c.fx({ ethics: -4, greed: 3 }); c.reply('ماشي يا ابني… خالك هيسلفنا.', 'mom'); } },
    ] },

  { id: 'blackfx', min: 2, thread: 'cousin', from: 'cousin', text: (c) => `بيقولوا الجنيه هيتعوّم تاني الشهر ده 😱 فيه واحد بيبيع دولار بـ ${(c.career.world.macro.usd * 1.07).toFixed(2)} (الرسمي ${c.career.world.macro.usd.toFixed(2)}). أجيبلك ١٠٠٠ دولار؟`,
    choices: [
      { id: 'buy', ar: 'هات', run: (c) => { const cost = 1000 * c.career.world.macro.usd * 1.07; if (!c.pay(cost)) return c.reply('معاكش؟ خلاص.'); c.fx({ greed: 3, ethics: -2 }); c.later(6, 'fxback', { cost }); } },
      { id: 'gold', ar: 'لأ، لو خايف هشتري دهب من محل مرخص', run: (c) => c.fx({ knowledge: 2 }) },
      { id: 'no', ar: 'تجارة العملة برا البنوك مخالفة', run: (c) => c.fx({ ethics: 3, knowledge: 1 }) },
    ],
    later: { fxback: (c, d) => { const u = c.career.world.macro.usd, back = 1000 * u * 0.99; c.get(back); c.post('cousin', `التعويم مجاش 🤷 بعتلك الـ ١٠٠٠ دولار بـ ${egp(back)} (دفعت ${egp(d.cost)}). ${back < d.cost ? 'الفرق راح للتاجر.' : 'طلعت كسبان شوية.'}`, 'cousin'); } } },

  { id: 'brokerbust', min: 2, thread: 'karim', from: 'young', text: () => 'إلحق 😨 شركة سمسرة صغيرة اتقفلت والعملاء مش عارفين يوصلوا لفلوسهم! هي شركتك مضمونة؟ ننقل الحساب؟',
    choices: [
      { id: 'move', ar: 'أنقل الحساب فورًا (رسوم ٣٠٠)', run: (c) => { c.pay(300); c.fx({ nerve: -2 }); c.reply('نقلته؟ طيب الحمد لله… بس كان فيه "صندوق حماية المستثمر" على فكرة 😅', 'young'); } },
      { id: 'check', ar: 'أسأل: الأسهم باسمي في الإيداع المركزي', run: (c) => { c.fx({ knowledge: 3 }); c.reply('آه صح! الأسهم مش عند الشركة نفسها… والكاش ليه حماية. تمام 👌', 'young'); } },
    ] },

  { id: 'job', min: 2, thread: 'analyst', from: 'analyst', text: () => 'عندي مكان لمساعد باحث نص الوقت: تكتب ملخص لـ ٣ شركات كل أسبوع، ٦٬٠٠٠ ج. مش هتأثر على تداولك. موافق؟',
    choices: [
      { id: 'yes', ar: 'موافق', run: (c) => { c.fx({ knowledge: 3, discipline: 2 }); c.later(5, 'salary', { n: 3 }); } },
      { id: 'no', ar: 'مش فاضي', run: () => {} },
    ],
    later: { salary: (c, d) => { c.get(6000); c.post('analyst', `مرتب الأسبوع ٦٬٠٠٠ ج وصلك 👍 ${d.n > 1 ? 'شغلك كويس.' : 'ده آخر شهر في العقد، شكرًا!'}`, 'analyst'); c.fx({ knowledge: 1 }); if (d.n > 1) c.later(5, 'salary', { n: d.n - 1 }); } } },

  { id: 'wedding', min: 1, thread: 'family', from: 'mom', text: () => 'فرح بنت خالتك الخميس 💃 ومتنساش النقطة… العيلة كلها هتبقى هناك.',
    choices: [
      { id: 'gift', ar: 'هنقّط ٣٬٠٠٠', run: (c) => (c.pay(3000) ? c.fx({ ethics: 1 }) : null) },
      { id: 'small', ar: '١٬٠٠٠ كفاية', run: (c) => c.pay(1000) },
      { id: 'skip', ar: 'عندي جلسة مهمة 😅', run: (c) => { c.fx({ ethics: -1 }); c.reply('الناس هتتكلم… 🙄', 'mom'); } },
    ] },

  { id: 'car', min: 1, thread: 'work', from: 'coworker', text: () => 'عربيتك بتطلع صوت غريب من امبارح 🚗 الميكانيكي قال صيانة ٤٬٠٠٠ دلوقتي أحسن من بعدين.',
    choices: [
      { id: 'fix', ar: 'أصلحها دلوقتي', run: (c) => c.pay(4000) },
      { id: 'later', ar: 'بعدين، الفلوس في السوق', run: (c) => c.later(6, 'break') },
    ],
    later: { break: (c) => { const x = 11000; c.get(-Math.min(c.career.wallet, x)); c.post('work', `العربية وقفت بيك على الدائري 😬 الإصلاح بقى ${egp(x)}. الصيانة اللي اتأجلت دايمًا أغلى.`, 'coworker'); c.fx({ discipline: 1 }); } } },

  { id: 'tax', min: 3, thread: 'sms', text: () => '[مصلحة الضرايب — رسالة توعية في اللعبة] برجاء مراجعة الإقرار الضريبي عن أرباح الأوراق المالية والتوزيعات قبل نهاية المهلة.',
    choices: [
      { id: 'file', ar: 'أكلم محاسب وأقدّم (أتعاب ١٬٥٠٠)', run: (c) => { c.pay(1500); c.fx({ discipline: 2, ethics: 2 }); } },
      { id: 'ignore', ar: 'مش هتفرق', run: (c) => c.later(8, 'fine') },
    ],
    later: { fine: (c) => { const x = Math.min(c.career.wallet, 5000); c.get(-x); c.post('sms', `غرامة تأخير ${egp(x)}. (الأرقام توضيحية — راجع القواعد الحالية مع محاسب.)`); } } },

  { id: 'airdrop', min: 1, thread: 'ziad', from: 'cryptobro', text: () => 'برو 🔥 عملة جديدة عاملة "إيردروب": ابعت ٥٠٠ USDT على المحفظة دي وياخد ٥٠٠٠ USDT بعد الإطلاق 🚀🚀 الفرصة لأول ١٠٠ بس.',
    choices: [
      { id: 'send', ar: 'هبعت', run: (c) => { const a = c.career.assets?.crypto; if (a && a.usdt >= 500) { a.usdt -= 500; c.fx({ greed: 5 }); c.later(2, 'rug'); } else c.reply('معاكش USDT؟ اشتري من المحفظة الأول برو 😉', 'cryptobro'); } },
      { id: 'no', ar: 'مين بيدي فلوس ببلاش؟', run: (c) => c.fx({ knowledge: 2 }) },
    ],
    later: { rug: (c) => { c.post('ziad', 'برو… المشروع طلع "راج بول" 😶 المطورين سحبوا السيولة واختفوا. حتى أنا اتنصب عليا.', 'cryptobro'); c.fx({ nerve: -3, knowledge: 2 }); } } },

  { id: 'memecoin', min: 2, thread: 'ziad', from: 'cryptobro', text: () => 'عملة ميم اسمها "فول كوين" 🫘 ماشية ١٠٠x في أسبوع. أحطلك ٥٬٠٠٠ ج؟ ماتتأخرش!',
    choices: [
      { id: 'in', ar: 'حط ٥٬٠٠٠', run: (c) => (c.pay(5000) ? (c.fx({ greed: 6 }), c.later(4, 'moon')) : c.reply('ولا يهمك.', 'cryptobro')) },
      { id: 'no', ar: 'دي قمار', run: (c) => c.fx({ discipline: 2 }) },
    ],
    later: { moon: (c) => { if (c.rng.chance(0.18)) { const g = 5000 * c.rng.range(2.5, 6); c.get(g); c.post('ziad', `🚀🚀🚀 فول كوين طارت! بعتلك ${egp(g)}. متتعودش 😂`, 'cryptobro'); c.fx({ greed: 6, discipline: -3 }); } else { const g = 5000 * c.rng.range(0.03, 0.2); c.get(g); c.post('ziad', `فول كوين وقعت ٩٠٪ 😭 رجعلك ${egp(g)} بس.`, 'cryptobro'); c.fx({ nerve: -2, knowledge: 2 }); } } } },

  { id: 'course', min: 1, thread: 'mazen', from: 'fxcoach', text: () => 'أهلاً يا بطل 💎 كورس "من الصفر للمليون في الفوركس" بـ ٧٬٥٠٠ بدل ١٥٬٠٠٠ النهارده بس! + جروب توصيات VIP + بروكر بيدي بونص ١٠٠٪.',
    choices: [
      { id: 'buy', ar: 'اشترك', run: (c) => (c.pay(7500) ? (c.fx({ greed: 4, knowledge: 1 }), c.later(2, 'push')) : c.reply('معاكش؟ في تقسيط يا بطل 😉', 'fxcoach')) },
      { id: 'no', ar: 'لو بتكسب مليون، بتبيع كورسات ليه؟', run: (c) => c.fx({ knowledge: 3 }) },
    ],
    later: { push: (c) => c.post('mazen', 'الدرس الأول: افتح حساب عند البروكر بتاعي (اللينك في المحفظة → فوركس → بونص ١٠٠٪) ورافعة ١:٥٠٠ 🔥 "اللي مش بيخاطر مش بيكسب". (ملاحظة: الكوتش بياخد عمولة عن كل لوت بتتاجره.)', 'fxcoach') } },

  { id: 'copytrade', min: 2, thread: 'mazen', from: 'fxcoach', text: () => 'إديني ٢٠٬٠٠٠ وأنا أتاجرلك "كوبي تريد" بضمان ٢٠٪ شهريًا 📈 الأرباح بتتسحب كل أسبوع.',
    choices: [
      { id: 'give', ar: 'اتفضل', run: (c) => (c.pay(20000) ? c.later(4, 'first') : c.reply('معاكش؟ ولا يهمك.', 'fxcoach')) },
      { id: 'no', ar: 'محدش يضمن ربح', run: (c) => c.fx({ knowledge: 2, discipline: 2 }) },
    ],
    later: { first: (c) => { c.get(1500); c.post('mazen', 'أول أرباح ١٬٥٠٠ ج 💸 كمّل معايا!', 'fxcoach'); c.later(5, 'gone'); }, gone: (c) => { c.post('mazen', '⚠️ "هذا الرقم غير متاح حاليًا" — الكوتش قفل الأكونت وغيّر اسمه. فلوسك راحت.'); c.fx({ nerve: -5, knowledge: 3 }); } } },

  { id: 'prize', min: 1, thread: 'sms', text: () => '🎉 مبروك! كسبت آيفون في سحب صفحة "عروض مصر". ادفع ٣٥٠ ج مصاريف شحن على فودافون كاش للرقم ٠١٠XXXXXXX.',
    choices: [
      { id: 'pay', ar: 'هدفع الشحن', run: (c) => { c.pay(350); c.later(2, 'none'); } },
      { id: 'no', ar: 'أنا ماشتركتش في أي سحب', run: (c) => c.fx({ knowledge: 1 }) },
    ],
    later: { none: (c) => { c.post('sms', 'تم دفع "رسوم جمارك" إضافية مطلوبة: ٩٠٠ ج للإفراج عن الجهاز. (اللعبة: ده نصب. محدش هيبعت آيفون.)'); c.fx({ knowledge: 1 }); } } },

  { id: 'rent', min: 2, thread: 'family', from: 'dad', text: () => 'صاحب البيت عايز يزوّد الإيجار ٣٬٠٠٠ في الشهر من دلوقتي 😤 أتفاوض ولا ندفع؟',
    choices: [
      { id: 'pay', ar: 'ندفع ونرتاح', run: (c) => c.pay(3000) },
      { id: 'nego', ar: 'هتفاوض بنفسي', run: (c) => { if (c.rng.chance(0.55)) { c.pay(1000); c.reply('اتفقنا على ١٬٠٠٠ بس 👏 إنت جامد في التفاوض.', 'dad'); c.fx({ nerve: 2 }); } else { c.pay(3000); c.reply('مارضيش 🤷 دفعنا التلاتة.', 'dad'); } } },
    ] },

  { id: 'lecture', min: 1, thread: 'professor', from: 'professor', text: () => 'محاضرة مجانية في الجامعة الخميس: "لماذا يخسر ٩٠٪ من المضاربين؟" أتمنى أشوفك.',
    choices: [
      { id: 'go', ar: 'هحضر', run: (c) => { c.fx({ knowledge: 4, discipline: 2 }); c.reply('سعيد بحضورك. الخلاصة: التكاليف + الإفراط في التداول + غياب الخطة. افتكرها.', 'professor'); } },
      { id: 'no', ar: 'مش وقته', run: () => {} },
    ] },

  { id: 'quote', min: 2, thread: 'journalist', from: 'journalist', text: () => 'بكتب تقرير عن "جروبات التوصيات". ممكن تصريح منك؟ هيتنشر باسمك.',
    choices: [
      { id: 'honest', ar: 'أحذر من التوصيات المدفوعة', run: (c) => { c.fx({ ethics: 4, fame: 4 }); if (c.career.social) c.career.social.followers += 300; c.reply('تصريحك اتنشر 👏 والناس بتشيره.', 'journalist'); } },
      { id: 'hype', ar: 'أقول إن السوق هيطير وأرشّح سهم', run: (c) => { c.fx({ ethics: -5, fame: 6, greed: 3 }); if (c.career.social) c.career.social.followers += 600; c.later(3, 'backlash'); } },
      { id: 'no', ar: 'من غير اسمي', run: (c) => c.fx({ discipline: 1 }) },
    ],
    later: { backlash: (c) => { c.post('journalist', 'السهم اللي رشحته في التقرير وقع، والقراء بيعلقوا عليك 😬 والرقابة سألت عن علاقتك بالشركة.', 'journalist'); c.fx({ fame: -4, nerve: -3 }); if (c.career.social) c.career.social.followers = Math.max(0, c.career.social.followers - 900); } } },

  { id: 'loan', min: 1, thread: 'karim', from: 'young', text: () => 'محرج أطلب بس محتاج ١٠٬٠٠٠ سلف لحد أول الشهر 🙏 والله هرجعهم.',
    choices: [
      { id: 'lend', ar: 'خد', run: (c) => (c.pay(10000) ? (c.fx({ ethics: 2 }), c.later(7, 'back')) : c.reply('ولا يهمك، هتصرف.', 'young')) },
      { id: 'half', ar: 'معايا ٤٬٠٠٠ بس', run: (c) => (c.pay(4000) ? c.later(7, 'back', { amt: 4000 }) : null) },
      { id: 'no', ar: 'معلش مش هقدر', run: (c) => c.reply('ولا يهمك يا صاحبي 👍', 'young') },
    ],
    later: { back: (c, d) => { const amt = d?.amt || 10000; if (c.rng.chance(0.6)) { c.get(amt); c.post('karim', `رجعتلك ${egp(amt)} 🙏 جدع والله.`, 'young'); } else { c.post('karim', 'معلش يا صاحبي اتزنقت تاني… هرجعهم أكيد (مش هيرجعهم 😅).', 'young'); c.fx({ nerve: -1 }); } } } },

  { id: 'land', min: 3, thread: 'cousin', from: 'cousin', text: () => 'نصيبك في أرض جدك: أنا أشتريه منك دلوقتي بـ ٣٠٬٠٠٠ كاش. لو استنيت المحكمة ممكن تاخد أكتر… أو ولا حاجة.',
    choices: [
      { id: 'sell', ar: 'موافق — ٣٠٬٠٠٠', run: (c) => c.get(30000) },
      { id: 'wait', ar: 'هستنى القسمة الرسمية', run: (c) => c.later(10, 'court') },
    ],
    later: { court: (c) => { if (c.rng.chance(0.55)) { c.get(48000); c.post('cousin', 'المحكمة حكمت بالقسمة وبعنا الأرض. نصيبك ٤٨٬٠٠٠ 👌', 'cousin'); c.fx({ nerve: 2 }); } else { c.post('cousin', 'القضية اتأجلت سنة كمان 🤦 ومفيش فلوس دلوقتي.', 'cousin'); } } } },

  { id: 'cert', min: 1, thread: 'bank', text: (c) => `[بنك الدلتا] شهادة ادخار جديدة بعائد ${(c.career.world.macro.rate * 100 + 1).toFixed(1)}٪ سنويًا. ربط ٢٠٬٠٠٠ ج لمدة ٣ أشهر (في اللعبة: ١٥ جلسة)، وكسر الشهادة بغرامة.`,
    choices: [
      { id: 'buy', ar: 'أربط ٢٠٬٠٠٠', run: (c) => (c.pay(20000) ? c.later(15, 'mature', { rate: c.career.world.macro.rate + 0.01 }) : c.reply('رصيد غير كافٍ.')) },
      { id: 'no', ar: 'لأ، الكاش للفرص', run: () => {} },
    ],
    later: { mature: (c, d) => { const v = 20000 * (1 + d.rate / 4); c.get(v); c.post('bank', `[بنك الدلتا] استحقت شهادتك: ${egp(v)} اتضافت لحسابك.`); c.fx({ discipline: 2 }); } } },

  { id: 'usedgold', min: 1, thread: 'cousin', from: 'cousin', text: () => 'واحد صاحبي بيبيع غوايش دهب ٢١ مستعملة بأقل من السوق ٢٠٪ — من غير فاتورة بس "مضمونة". ١٠٬٠٠٠ ج؟',
    choices: [
      { id: 'buy', ar: 'هاتها', run: (c) => (c.pay(10000) ? c.later(2, 'assay') : null) },
      { id: 'souk', ar: 'هشتري من الصاغة بفاتورة', run: (c) => c.fx({ knowledge: 2 }) },
    ],
    later: { assay: (c) => { if (c.rng.chance(0.5)) { c.get(3000); c.post('goldsmith', 'يا بني دي مطلية! 😔 مش دهب. أديك فيها ٣٬٠٠٠ عشان الفضة اللي جواها.', 'goldsmith'); c.fx({ knowledge: 3 }); } else { c.get(11500); c.post('goldsmith', 'لا، دي دهب سليم. بعتهالي بـ ١١٬٥٠٠. بس المرة الجاية خلي معاك فاتورة.', 'goldsmith'); } } } },

  { id: 'charity', min: 1, thread: 'family', from: 'mom', text: () => 'جمعية خيرية في الحي بتجمع لمصاريف مدارس العيال الأيتام 🤲 هتشارك بحاجة؟',
    choices: [
      { id: 'give', ar: '٢٬٠٠٠', run: (c) => (c.pay(2000) ? c.fx({ ethics: 4 }) : null) },
      { id: 'small', ar: '٥٠٠', run: (c) => (c.pay(500) ? c.fx({ ethics: 2 }) : null) },
      { id: 'no', ar: 'مش الشهر ده', run: () => {} },
    ] },

  { id: 'idlend', min: 2, thread: 'unknown', from: 'shadow', text: () => 'محتاج أفتح حساب تداول وماعنديش بطاقة سارية 🙏 ممكن تفتحهولي باسمك وأديك ٥٬٠٠٠ ج؟ مجرد شكليات.',
    choices: [
      { id: 'yes', ar: 'ماشي، هات الـ ٥٬٠٠٠', run: (c) => { c.get(5000); c.fx({ ethics: -8, greed: 4 }); c.later(6, 'summons'); } },
      { id: 'no', ar: 'لأ طبعًا', run: (c) => c.fx({ ethics: 3 }) },
    ],
    later: { summons: (c) => { const x = Math.min(c.career.wallet, 25000); c.get(-x); c.post('chief', `الحساب المفتوح باسمك اتستخدم في تنفيذ عمليات تلاعب منسقة على سهم صغير. إنت المسؤول قانونيًا عن حسابك. غرامة ${egp(x)} وإيقاف الحساب التاني. "تأجير الهوية" مش شكليات.`, 'chief'); c.fx({ nerve: -6 }); } } },

  { id: 'structured', min: 2, thread: 'bank', text: () => '[بنك الدلتا] مدير علاقتك يرشحلك "وثيقة استثمار وتأمين" بعائد "حتى ٣٠٪" — رسوم الإصدار ٥٪ ورسوم إدارة سنوية ٣٪. تحجز موعد؟',
    choices: [
      { id: 'buy', ar: 'أشترك بـ ١٥٬٠٠٠', run: (c) => (c.pay(15000) ? c.later(10, 'statement') : null) },
      { id: 'ask', ar: 'أطلب نشرة المنتج وأقرا الرسوم', run: (c) => c.fx({ knowledge: 3, discipline: 1 }) },
    ],
    later: { statement: (c) => { const v = 15000 * (1 - 0.05 - 0.0075 + c.rng.range(-0.02, 0.04)); c.get(v); c.post('bank', `[بنك الدلتا] قيمة الوثيقة الحالية ${egp(v)} وتم الاسترداد بناءً على طلبك. ("حتى ٣٠٪" كانت حد أقصى نظري.)`); c.fx({ knowledge: 2 }); } } },

  { id: 'insider', min: 2, thread: 'unknown', from: 'shadow', text: () => 'قناة تليجرام "أرقام قبل الإفصاح" 📊 بنبعت نتايج الشركات قبل ما تنزل بيوم. الاشتراك ٢٬٠٠٠ ج.',
    choices: [
      { id: 'sub', ar: 'أشترك', run: (c) => (c.pay(2000) ? (c.fx({ ethics: -6, greed: 4 }), c.later(2, 'fake')) : null) },
      { id: 'report', ar: 'أبلغ الرقابة', run: (c) => { c.fx({ ethics: 6 }); c.post('chief', 'شكرًا. لو الأرقام حقيقية دي معلومات داخلية، ولو مزيفة ده نصب. في الحالتين بنتابع.', 'chief'); } },
      { id: 'no', ar: 'أتجاهل', run: () => {} },
    ],
    later: { fake: (c) => { c.post('unknown', '📊 "نتايج الربع: أرباح +٢٠٠٪" … (طلعت الأرقام غلط تمامًا يوم الإفصاح. القناة بتبيع تخمينات — والتعامل على معلومات داخلية حقيقية جريمة أصلاً.)'); c.fx({ knowledge: 2 }); } } },

  { id: 'momsavings', min: 2, thread: 'family', from: 'mom', text: () => 'معايا ٥٠٬٠٠٠ تحويشة عمري 🥺 الناس بتقول البورصة بتكسب. شغلهملي وأنا واثقة فيك.',
    choices: [
      { id: 'take', ar: 'هاتيهم، هشغلهم', run: (c) => { c.get(50000); c.fx({ greed: 2, nerve: -1 }); c.later(15, 'need', { amt: 50000 }); } },
      { id: 'cert', ar: 'الأحسن تحطيهم شهادة في البنك يا ماما', run: (c) => { c.fx({ ethics: 4, knowledge: 1 }); c.reply('عندك حق يا حبيبي ❤️ ربنا يحفظك.', 'mom'); } },
    ],
    later: { need: (c, d) => { const can = c.career.wallet >= d.amt; if (can) { c.get(-d.amt); c.post('family', `محتاجة فلوسي يا حبيبي 🙏 (رجعتلها ${egp(d.amt)}). ${c.career.wallet > 0 ? '' : ''}`, 'mom'); c.fx({ ethics: 2 }); } else { c.get(-c.career.wallet); c.post('family', 'رجعتلي اللي قدرت عليه… وفلوسي التانية؟ 💔 مش زعلانة منك، زعلانة إني صدقت إنها مضمونة.', 'mom'); c.fx({ ethics: -6, nerve: -6 }); } } } },

  { id: 'phone', min: 1, thread: 'work', from: 'coworker', text: () => 'سمعت إن موبايلك اتسرق في المترو 😳 عندك تطبيق السمسرة متسجل عليه؟ غيّر الباسورد وفعّل التحقق بخطوتين.',
    choices: [
      { id: 'secure', ar: 'أغيّر كل الباسوردات وأوقف الخط فورًا', run: (c) => { c.pay(2500); c.fx({ discipline: 2, knowledge: 1 }); } },
      { id: 'later', ar: 'بكرة', run: (c) => c.later(1, 'hacked') },
    ],
    later: { hacked: (c) => { const x = Math.min(c.career.wallet, Math.max(2000, c.career.wallet * 0.12)); c.get(-x); c.post('bank', `تحويل ${egp(x)} من الموبايل المسروق قبل ما توقف الخط. الأمان مش بكرة.`); } } },

  { id: 'gold_tip', min: 1, thread: 'goldsmith', from: 'goldsmith', text: (c) => `يا بني الدهب ${c.career.world.global && c.career.world.global.px.xau / (c.career.world.global.prev?.xau || c.career.world.global.px.xau) > 1 ? 'طالع' : 'نازل'} من كام يوم والناس بتتزاحم. نصيحتي: اللي بيحوّش يقسّط الشرا على كذا شهر، والمستعجل بيشتري القمة.`,
    choices: [
      { id: 'thx', ar: 'كلامك صح يا حاج', run: (c) => c.fx({ knowledge: 2, discipline: 1 }) },
      { id: 'all', ar: 'أنا هحط فلوسي كلها دهب', run: (c) => { c.fx({ greed: 2 }); c.reply('براحتك يا بني… بس متقولش ماقولتلكش 😄', 'goldsmith'); } },
    ] },

  { id: 'margin_offer', min: 2, thread: 'broker', text: () => '[شركة السمسرة] 🎁 عرض: تفعيل الشراء بالهامش (كريدت) لحد ١٠٠٪ من محفظتك بفايدة سنوية مخفضة! رد بـ "موافق".',
    choices: [
      { id: 'ok', ar: 'موافق', run: (c) => { c.fx({ greed: 3, discipline: -2 }); c.post('dealer', 'اتفعّل الكريدت يا باشا 💪 بس خد بالك: لو المحفظة نزلت ٣٠٪ هيتعمل مارجن كول وممكن نبيع غصب عنك.', 'dealer'); } },
      { id: 'no', ar: 'شكرًا، مش محتاج', run: (c) => c.fx({ discipline: 2 }) },
    ] },
];
export const EVENT_BY_ID = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export function initEvents(career) {
  if (!career.events) {
    const rng = new RNG(`${career.seed}:deck`);
    const order = EVENTS.map((e) => e.id);
    for (let i = order.length - 1; i > 0; i--) { const j = rng.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
    career.events = { order, seen: [], pending: [], last: -9, log: [] };
  }
  return career.events;
}

/** Build the context the event handlers use. api: { post(career, key, thread, msg), nudge(career, fx, why) } */
function ctx(career, api, ev, rng) {
  const c = {
    career, rng,
    pay: (x) => { x = Math.round(x); if (career.wallet < x) return false; career.wallet = Math.round((career.wallet - x) * 100) / 100; return true; },
    get: (x) => { career.wallet = Math.max(0, Math.round((career.wallet + x) * 100) / 100); },
    fx: (d) => api.nudge(career, d, `ev_${ev.id}`),
    post: (thread, ar, from) => api.post(career, `ev_${ev.id}`, thread, { ar, en: ar, from: from || thread }),
    reply: (ar, from) => api.post(career, `ev_${ev.id}_r`, ev.thread, { ar, en: ar, from: from || ev.from || ev.thread }),
    later: (days, key, data = null) => career.events.pending.push({ day: career.dayIndex + days, ev: ev.id, key, data }),
    postChoice: (thread, ar, choices, from, data) => api.post(career, `ev_${ev.id}_sub`, thread, { ar, en: ar, from, choices: choices.map((x) => ({ id: `ev:${ev.id}:sub:${x.id}:${encodeURIComponent(JSON.stringify(data ?? null))}`, ar: x.ar, en: x.ar })) }),
  };
  return c;
}

/** Morning: maybe deal the next event of this career's deck (one every ~2 sessions). */
export function drawEvent(career, api, chapter) {
  const E = initEvents(career);
  const rng = new RNG(`${career.seed}:evdraw:${career.dayIndex}`);
  if (career.dayIndex - E.last < 2 || !rng.chance(0.6)) return null;
  const id = E.order.find((x) => !E.seen.includes(x) && EVENT_BY_ID[x].min <= chapter);
  if (!id) return null;
  const ev = EVENT_BY_ID[id];
  E.seen.push(id); E.last = career.dayIndex;
  const c = ctx(career, api, ev, rng);
  api.post(career, `ev_${id}`, ev.thread, { ar: ev.text(c), en: ev.text(c), from: ev.from || ev.thread, choices: ev.choices.map((x) => ({ id: `ev:${id}:${x.id}`, ar: x.ar, en: x.ar })) });
  return id;
}

/** The player picked a choice on an event message (choiceId = 'ev:<event>:<choice>' or 'ev:<event>:sub:<choice>:<data>'). */
export function choose(career, api, choiceId) {
  const E = initEvents(career);
  const parts = choiceId.split(':');
  const ev = EVENT_BY_ID[parts[1]];
  if (!ev) return false;
  const rng = new RNG(`${career.seed}:evc:${ev.id}:${career.dayIndex}:${choiceId}`);
  const c = ctx(career, api, ev, rng);
  if (parts[2] === 'sub') {
    const data = JSON.parse(decodeURIComponent(parts.slice(4).join(':')) || 'null');
    ev.sub?.[parts[3]]?.(c, data);
  } else ev.choices.find((x) => x.id === parts[2])?.run(c);
  E.log.push({ day: career.dayIndex, id: ev.id, choice: parts.slice(2).join(':').split(':')[0] === 'sub' ? 'sub:' + parts[3] : parts[2] });
  if (E.log.length > 100) E.log.shift();
  return true;
}

/** Morning: resolve delayed consequences that are due. */
export function dueEvents(career, api) {
  const E = initEvents(career);
  const due = E.pending.filter((p) => p.day <= career.dayIndex);
  E.pending = E.pending.filter((p) => p.day > career.dayIndex);
  for (const p of due) {
    const ev = EVENT_BY_ID[p.ev];
    const rng = new RNG(`${career.seed}:evl:${p.ev}:${p.key}:${p.day}`);
    ev?.later?.[p.key]?.(ctx(career, api, ev, rng), p.data);
  }
  return due.length;
}
