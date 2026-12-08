// Facebook-style stock-market groups on the in-game phone ("جروبات"). All groups, members and numbers
// are fictional; they reproduce the *dynamics* of real retail groups — ad banners for "VIP channels",
// gurus with badges, moderators blaming "them", anonymous "what do I do???" loss screenshots, polls —
// next to the game's own official group, which teaches instead of selling tips.
// Posts are generated from the real state of the game (yesterday's movers, today's planted rumour,
// the index level, the world), deterministically per career and day.

import { RNG } from '../engine/rng.js';
import { dayPlan } from './career.js';

export const GROUPS = {
  official: {
    ar: 'البورصة المصرية مع ميكافيلي البورصة', en: 'The Egyptian Bourse with Machiavelli Bourse', members: 8100, privacy: 'public', official: true,
    tagline: 'مجتمع نخبة سوق المال المصري', cover: ['#0b0b0f', '#d4a937'], icon: '♟️', admin: 'machiavelli',
    about: 'الجروب الرسمي للعبة: ملخص الجلسة، درس كل يوم، وتحذير من الإشاعات. ممنوع التوصيات المدفوعة.',
  },
  big: {
    ar: 'جروب البورصجية الكبير | Nile Market Talk', en: 'The Big Bourse Group', members: 412000, privacy: 'public',
    tagline: 'كل اللي يخص البورصة المصرية', cover: ['#1d3b6a', '#4a8ad8'], icon: '📈', admin: 'adminbig',
    ad: true, about: 'جروب عام ضخم. أي حد ينشر. الإعلانات كتير.',
  },
  expert: {
    ar: 'مدرسة أهل الخبرة للأسهم', en: 'The Experts School', members: 98000, privacy: 'public',
    tagline: 'خبرة ٢٠ سنة في خدمتك', cover: ['#3a1a4a', '#c7a03a'], icon: '🎓', admin: 'guru',
    pending: true, about: 'الجروب بتاع أ. حازم — بيظهر في كل بوست بصورته.',
  },
  orbit: {
    ar: 'كوكب المضاربين ⭐', en: 'Planet Speculators', members: 16400, privacy: 'private',
    tagline: 'للمضاربين بس — مفيش شكاوى', cover: ['#4a1a1a', '#e04848'], icon: '⭐', admin: 'mod_orbit',
    about: 'جروب خاص. المشرف بيكتب كتير عن "هم".',
  },
  lounge: {
    ar: 'صالون البورصة - Bourse Lounge', en: 'Bourse Lounge', members: 74000, privacy: 'public',
    tagline: 'اسأل من غير ما حد يعرفك', cover: ['#1f4a3a', '#4ade80'], icon: '🛋️', admin: 'adminlounge',
    anonymous: true, about: 'مسموح بالنشر كعضو مجهول — فيه ناس كتير بتسأل "اي الحل؟".',
  },
};

export const PEOPLE = {
  machiavelli: { ar: 'ميكافيلي البورصة', badge: 'مسؤول', npc: 'shadow', color: '#d4a937' },
  adminbig: { ar: 'إدارة الجروب', badge: 'مسؤول', npc: 'coworker' },
  guru: { ar: 'أ. حازم — أسرار البورصة', badge: 'مساهم بارز', npc: 'guru' },
  mod_orbit: { ar: 'أبو يوسف — مشرف', badge: 'مشرف', npc: 'uncle' },
  adminlounge: { ar: 'إدارة الصالون', badge: 'مسؤول', npc: 'clerk' },
};
const MEMBERS = ['محمود عبد العال', 'أم ياسين', 'أحمد سعد البورصجي', 'هشام فوزي', 'ياسمين علاء', 'عمرو المضارب', 'حاج صلاح', 'دينا مجدي', 'مصطفى أبو الدهب', 'إسلام الطحان', 'شيماء رأفت', 'كابتن تامر', 'ميدو تريدر', 'رضا الفرارجي', 'نهى عصام', 'وليد مرسي', 'أبو حمزة', 'سامح ٢٠٠٨', 'مينا جرجس', 'إيمان الشاذلي'];
const ANON_F = ['سمكة', 'قطة', 'غزالة', 'بومة', 'نحلة'], ANON_M = ['صقر', 'دب', 'ذئب', 'نسر', 'جمل', 'ثعلب'];
const ADJ = ['صادق', 'هادي', 'حزين', 'صابر', 'مستعجل', 'متفائل', 'تايه', 'مخلص', 'زهقان', 'عنيد'];
const fmtK = (x) => (x >= 1000 ? `${(x / 1000).toFixed(x >= 100000 ? 0 : 1).replace(/\.0$/, '')} ألف` : String(x));

export const LESSONS = [
  ['الإفصاح قبل الإشاعة', 'أي خبر مالوش إفصاح على شاشة البورصة يبقى كلام قهاوي لحد ما يثبت العكس. اللي بيستعجل يشتري الإشاعة غالبًا بيشيل البضاعة لغيره.'],
  ['متوسط التكلفة مش استراتيجية', 'التبريد (تشتري تاني وهو نازل) بيكبر المركز الغلط. اسأل نفسك: لو معاكش السهم النهارده، كنت هتشتريه بالسعر ده؟'],
  ['الرافعة بتقطع في الاتجاهين', 'الكريدت والمارجن بيكبروا المكسب… وبيكبروا الخسارة أسرع. نزول ٢٠٪ برافعة ٥× = حسابك صفر.'],
  ['حجم التداول بيقول الحقيقة', 'صعود من غير فوليوم ضعيف. صعود بفوليوم عالي جدًا بعد بوستات في الجروبات = حد بيصرّف.'],
  ['الاستوب لوس قبل الدخول', 'حدد هتخرج فين قبل ما تشتري، مش بعد ما تخسر. الخطة اللي بتتكتب وقت الخسارة اسمها أمل.'],
  ['P/E لوحده مش كفاية', 'مكرر رخيص ممكن يبقى شركة أرباحها هتقع. بص على الديون والتدفق النقدي.'],
  ['التنويع', 'متحطش أكتر من ١٠–١٥٪ من فلوسك في سهم واحد مهما كنت متأكد.'],
  ['المحافظ "الإدارة بالتفويض"', 'محدش بيدير فلوسك "بنسبة من الربح" من غير ترخيص. اللي بيضمنلك ربح ثابت شهري ده نصاب.'],
  ['الدولار والدهب والبورصة', 'لما الدولار يتحرك، الدهب بيتحرك معاه، وأسهم التصدير بتستفيد. افهم العلاقة قبل ما تجري ورا أي واحد فيهم.'],
  ['الفوركس والبونص', 'بروكر بيديك "بونص ١٠٠٪" ورافعة ١:٥٠٠ ومش مرخص في أي حتة؟ البونص طُعم، والسحب هيتقفل.'],
  ['P2P والبنك', 'تحويلات كتير لناس مجهولة عشان تشتري USDT ممكن تخلي البنك يجمّد حسابك ويسألك عن مصدر الفلوس. والكريبتو من غير ترخيص من المركزي عليه قيود قانونية.'],
  ['السهم الأحمر مش لازم يرجع', 'فيه أسهم نزلت ٩٠٪ وماطلعتش تاني. "هيرجع" مش تحليل.'],
];

/** State of the player's groups (joined, requests, likes, comments). */
export function initGroups(career) {
  career.groups = career.groups || { joined: { official: true }, pending: {}, liked: {}, comments: {}, lessonDay: -1, lessons: 0 };
  const g = career.groups;
  for (const [id, day] of Object.entries(g.pending)) if (career.dayIndex > day) { g.joined[id] = true; delete g.pending[id]; }
  return g;
}
export function members(career, id) {
  const G = GROUPS[id];
  return Math.round(G.members * (1 + 0.0018 * career.dayIndex) + (career.dayIndex * 37 + id.length * 11) % 97);
}
export function join(career, id) {
  const g = initGroups(career);
  if (!GROUPS[id] || g.joined[id]) return { ok: false };
  if (GROUPS[id].privacy === 'private') { g.pending[id] = career.dayIndex; return { ok: true, pending: true }; }
  g.joined[id] = true;
  return { ok: true };
}
export function leave(career, id) { const g = initGroups(career); if (id === 'official') return { ok: false }; delete g.joined[id]; delete g.pending[id]; return { ok: true }; }

function movers(career) {
  const m = career.market;
  const rows = m.companies.map((c) => { const h = m.history[c.symbol] || []; const prev = h.at(-2) ?? c.price; return { c, ch: prev ? c.price / prev - 1 : 0 }; });
  rows.sort((a, b) => b.ch - a.ch);
  return rows;
}
const nm = (c) => c.nick_ar || c.name_ar;

/** Posts for a group today (newest first). */
export function feed(career, id) {
  const G = GROUPS[id], rng = new RNG(`${career.seed}:grp:${id}:${career.dayIndex}`);
  const rows = movers(career), top = rows.slice(0, 8), bottom = rows.slice(-12).reverse();
  const ix = career.market.indexLevels?.NX30 || 0;
  // today's planted traps (the session hasn't happened yet): the big groups hype them, the official one warns
  const { plan } = dayPlan(career);
  const trapSym = plan.pump || plan.fake || plan.guru;
  const fake = trapSym ? { symbol: trapSym } : null;
  const warnToday = fake && new RNG(`${career.seed}:grpwarn:${career.dayIndex}`).chance(0.6);
  const g = career.world?.global;
  const posts = [];
  const P = (by, text, extra = {}) => posts.push({ id: `${id}:${career.dayIndex}:${posts.length}`, by, text, likes: rng.int(3, 60) * (G.members > 50000 ? 9 : 1), comments: [], ...extra });
  const who = () => rng.pick(MEMBERS);
  const anon = () => { const f = rng.chance(0.5), a = rng.pick(f ? ANON_F : ANON_M), adj = rng.pick(ADJ); return `${a} ${f ? (adj.endsWith('ي') ? adj + 'ة' : adj + 'ة') : adj} ${rng.int(1000, 9999)}`; };
  const cm = (arr) => arr.map((t) => ({ who: who(), text: t }));
  const ixChg = (() => { const h = career.world?.indexHist || []; const a = h.at(-2), b = h.at(-1); return a && b ? b.NX30 / a.NX30 - 1 : 0; })();
  if (id === 'official') {
    const L = LESSONS[(career.dayIndex + (career.seed?.length || 0)) % LESSONS.length];
    P('machiavelli', `📊 ملخص الجلسة\nالمؤشر الرئيسي ${ixChg >= 0 ? 'كسب' : 'خسر'} ${(Math.abs(ixChg) * 100).toFixed(2)}٪ عند ${Math.round(ix).toLocaleString('en-US')} نقطة.\n🟢 الأعلى: ${top[0].c.symbol} (${nm(top[0].c)}) ${(top[0].ch * 100).toFixed(1)}٪\n🔴 الأقل: ${bottom[0].c.symbol} (${nm(bottom[0].c)}) ${(bottom[0].ch * 100).toFixed(1)}٪\nمش توصية — ده ملخص عشان تفهم السوق.`, { pinned: true, likes: rng.int(80, 300), comments: cm(['تسلم إيدك يا ريس 🙏', 'أحسن جروب والله، مفيش أوهام هنا', 'ممكن درس عن الفوليوم؟']) });
    P('machiavelli', `🎓 درس النهارده: ${L[0]}\n${L[1]}`, { lesson: true, likes: rng.int(60, 200), comments: cm(['معلومة ذهب', 'ياريتني قريت ده من سنة 😅']) });
    if (warnToday) P('machiavelli', `⚠️ تنبيه: فيه بوستات منتشرة في جروبات تانية عن سهم ${fake.symbol} من غير أي إفصاح رسمي. ماتدخلش على كلام. استنى الإفصاح أو ابعد.`, { warn: true, likes: rng.int(100, 400), comments: cm(['شوفت البوست ده فعلاً في جروب كبير 👀', 'محدش بيتعلم ببلاش']) });
    if (g?.headlines?.length) { const h = g.headlines.find((x) => x.big) || g.headlines[0]; P('machiavelli', `🌍 من بره: ${h.ar}\nخلي بالك: الأسواق العالمية بتأثر على الأجانب في البورصة المصرية وعلى الدهب والدولار.`, { likes: rng.int(30, 120) }); }
    P('machiavelli', '📊 استطلاع: هتعمل إيه الجلسة الجاية؟', { poll: [['هشتري على خطة واضحة', rng.int(30, 60)], ['هستنى وأتفرج', rng.int(20, 50)], ['هبيع وأخد ربحي', rng.int(10, 30)], ['هتبع الجروبات 😅', rng.int(2, 12)]] });
  }
  if (id === 'big') {
    posts.push({ id: `${id}:${career.dayIndex}:ad`, by: 'adminbig', ad: true, text: '📢 عايز تنضم لقناة التوصيات VIP؟ أرباح يومية مضمونة ٥–١٠٪! كلّم الأدمن واتس: ٠١٠-XXXX-XXXX', likes: 0, comments: [] });
    P(who(), `${top[0].c.symbol} طاير 🚀🚀 حد لحق؟`, { comments: cm(['دخلت من تحت 😎', 'اتأخرت كالعادة 😭', 'ده هيعمل ليمت تاني بكرة اكتب كلامي']) });
    P(who(), `حد عنده فكرة ${bottom[0].c.symbol} نازل ليه؟ 😟`, { feeling: 'قلقان', comments: cm(['تصريف من الكبار', 'شيل وماتبصش', 'متبيعش في القاع يا باشا']) });
    if (fake) P(who(), `يا جماعة ${fake.symbol} عليه خبر كبير جاي، واحد صاحبي في الشركة قالي 🤫 الحقوا`, { hype: true, symbol: fake.symbol, comments: cm(['مصدر موثوق؟', 'دخلت ٥٠٠٠ سهم 🙏', 'كل يوم نفس الكلام']) });
    P(who(), rng.pick(['هو البنك المركزي هيعمل إيه في الفايدة؟', 'أحسن شركة سمسرة بعمولة قليلة؟', 'أنا جديد، أبدأ بكام؟', 'الدهب ولا البورصة دلوقتي؟']), { comments: cm(['دهب يا معلم', 'اقرا الأول وبعدين ادخل', 'ابدأ بقليل']) });
  }
  if (id === 'expert') {
    const sym = fake?.symbol || top[rng.int(0, 3)].c.symbol;
    P('guru', `🔥 فرصة العمر في ${sym}\nالهدف الأول +٣٠٪ والتاني +٧٠٪ ✅\nاللي عايز التحليل الكامل والتوصيات اللحظية: اشتراك القناة المدفوعة (الرابط في أول كومنت) 💰`, { hype: true, symbol: sym, likes: rng.int(400, 1500), comments: cm(['دخلنا يا أستاذنا 🙏', 'الاشتراك بكام؟', 'المرة اللي فاتت خسّرتنا ٤٠٪!!']) });
    P('guru', `${top[0].c.symbol} حقق الهدف 💯 مبروك للمشتركين (اللي قلناله في القناة الخاصة)`, { likes: rng.int(300, 900), comments: cm(['فين البوست ده قبل كده؟ 🤔', 'أسطورة']) });
    posts.push({ id: `${id}:${career.dayIndex}:pend`, by: 'guru', pendingNote: rng.int(8, 30), text: '', likes: 0, comments: [] });
  }
  if (id === 'orbit') {
    const lvl = Math.ceil((ix * 1.012) / 100) * 100;
    P('mod_orbit', `والله تحس إنهم بيلاعبونا… كل ما نقرب يرجعوه 😤 المهم تقفلوا فوق ${lvl.toLocaleString('en-US')} وبعدها الكلام هيختلف`, { comments: cm(['هم مين؟ 😂', 'صناع السوق يا عم', 'السوق بيلعب علينا من زمان']) });
    P(who(), `دخلت ${top[1].c.symbol} مارجن ٢:١ 🤞 لو قفل أحمر بكرة هتتعمل عليا مارجن كول`, { comments: cm(['ربنا معاك', 'المارجن ده نار', 'خفّف شوية']) });
    P(who(), `حد جرب الفوركس؟ واحد عرض عليا بروكر بيدي بونص ١٠٠٪ 😍`, { comments: cm(['اهرب', 'أنا كسبت منه!! (بس لسه ماسحبتش 😅)', 'شوف هو مرخص فين الأول']) });
  }
  if (id === 'lounge') {
    for (let i = 0; i < 2; i++) {
      const b = bottom[i + rng.int(0, 4)];
      const price = b.c.price, avg = price * rng.range(1.15, 1.9), qty = rng.int(2, 60) * 100;
      P(anon(), rng.pick(['اي الحل ؟؟؟؟', 'اعمل ايه دلوقتي؟؟ 😭', 'أكمل ولا أقطع خسارتي؟', 'حد يرد عليا بالله 🙏']), { anon: true, shot: { sym: b.c.symbol, name: nm(b.c), qty, avg, price, pl: (price - avg) * qty }, comments: cm(['اقطع خسارتك وابدأ من جديد', 'متبيعش، هيرجع', 'ليه دخلت بكل فلوسك أصلاً؟', 'استنى الإفصاح وبعدين قرر']) });
    }
    P(anon(), 'خسرت فلوس الجمعية في البورصة ومحدش في البيت يعرف 😔', { anon: true, comments: cm(['ربنا يعوضك، قول لحد قريب منك', 'متدخلش بفلوس مش بتاعتك تاني']) });
  }
  return posts;
}

export function like(career, postId) { const g = initGroups(career); g.liked[postId] = !g.liked[postId]; }
export const REPLIES = [
  { id: 'cut', ar: 'اقطع خسارتك — الفلوس اللي فاضلة أهم.' },
  { id: 'wait', ar: 'استنى إفصاح رسمي قبل أي قرار.' },
  { id: 'hold', ar: 'اصبر، هيرجع 💪' },
  { id: 'avg', ar: 'برّد عليه واشتري تاني!' },
];
/** Reply to a post. Good advice builds reputation (and ethics), bad advice costs it. */
export function reply(career, postId, rid) {
  const g = initGroups(career);
  if (g.comments[postId]) return { ok: false };
  g.comments[postId] = rid;
  const good = rid === 'cut' || rid === 'wait';
  g.rep = (g.rep || 0) + (good ? 1 : -1);
  return { ok: true, good };
}
/** Read the official lesson of the day (once a day). */
export function readLesson(career) {
  const g = initGroups(career);
  if (g.lessonDay === career.dayIndex) return false;
  g.lessonDay = career.dayIndex; g.lessons++;
  return true;
}
export const groupMembersLabel = (career, id) => fmtK(members(career, id));
