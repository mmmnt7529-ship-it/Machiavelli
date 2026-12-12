// The career story: the player's "mind" (traits that every choice and trade nudges), five chapters
// with several endings each, three career paths (investor · star · inspector), the phone (chat
// threads with choices, an in-game social network), the world economy (central bank, inflation,
// the dollar) and the press (a daily newspaper and a weekly magazine built from what really
// happened in the simulated market). Pure logic — no DOM — so it runs in Node tests.

import { RNG } from '../engine/rng.js';
import { advanceGlobal, initGlobal } from './world.js';
import { settleAssets, walletPnl } from './assets.js';
import { EVENT_CONTACTS, drawEvent, choose as chooseEvent, dueEvents } from './events.js';
import { wealth, dayPlan } from './career.js';
import { dossier, ratios } from '../content/financials.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fmt = (x, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = (x, d = 1) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%`;

// ------------------------------------------------------------------ the mind
export const TRAITS = {
  discipline: { ar: 'انضباط', en: 'Discipline', icon: '🎯' },
  greed: { ar: 'طمع', en: 'Greed', icon: '🤑' },
  ethics: { ar: 'نزاهة', en: 'Integrity', icon: '⚖️' },
  knowledge: { ar: 'علم', en: 'Knowledge', icon: '📚' },
  fame: { ar: 'شهرة', en: 'Fame', icon: '⭐' },
  nerve: { ar: 'أعصاب', en: 'Nerve', icon: '🧊' },
};
export const PATHS = {
  investor: { ar: 'مسيرة مستثمر', en: 'Investor career', icon: '📈', desc_ar: 'فلوسك إنت. تبني محفظة، تعدي الأزمات، وتوصل لإدارة صندوق — أو ترجع للشهادة.', desc_en: 'Your own money: build a portfolio, survive crises, end up running a fund — or back in a bank certificate.' },
  star: { ar: 'مسيرة نجم', en: 'Star career', icon: '🎙️', desc_ar: 'تبني جمهور على "ساحة": توصيات، متابعين، لقاءات تلفزيون. والشلل هتعرض عليك فلوس عشان تبيع ضميرك.', desc_en: 'Build an audience on Saha: calls, followers, TV. The crews will pay you to sell your conscience.' },
  inspector: { ar: 'مسيرة محقق', en: 'Inspector career', icon: '🕵️', desc_ar: 'تشتغل في الرقابة: قضايا تلاعب ومعلومات داخلية، وناس تقيلة هتضغط عليك تقفل الملف.', desc_en: 'Work surveillance: manipulation and insider cases — and powerful people pushing you to close the file.' },
};

export function initStory(career) {
  if (career.mind) return career;
  career.mind = { discipline: 50, greed: 25, ethics: 60, knowledge: 15, fame: 0, nerve: 35 };
  career.story = { chapter: 1, chapterStart: { day: career.dayIndex || 0, wealth: career.startWealth }, path: null, flags: {}, outcomes: [], final: null, queue: [] };
  career.phone = { threads: {}, unread: 0, chatDay: null, order: [] };
  career.social = { followers: 120, feed: [], feedDay: null, calls: [], liked: {} };
  career.world = { macro: { rate: 0.2525, inflation: 0.137, usd: 48.6, gold: 4920, nextCBE: 6, nextCPI: 4, lastDecision: null, decisionDay: null }, indexHist: [], forced: {}, papers: [] };
  return career;
}
/** Older saves (before the story existed) get the story added in place. */
export const ensureStory = initStory;

export function nudge(career, deltas, why = null) {
  const m = career.mind;
  const applied = {};
  for (const [k, v] of Object.entries(deltas)) {
    if (!(k in m) || !v) continue;
    const before = m[k];
    m[k] = clamp(Math.round(m[k] + v), 0, 100);
    if (m[k] !== before) applied[k] = m[k] - before;
  }
  if (why && Object.keys(applied).length) (career.story.mindLog = career.story.mindLog || []).push({ day: career.dayIndex, why, applied });
  if (career.story.mindLog?.length > 60) career.story.mindLog.shift();
  return applied;
}

// ------------------------------------------------------------------ endings
// kind: 'chapter' (closes a chapter, the career goes on), 'final' (closes the story), 'over' (game over)
export const ENDINGS = {
  ch1_gambler: { ch: 1, icon: '🎰', ar: 'المقامر', en: 'The Gambler', ep_ar: 'دخلت السوق زي ما الناس بتدخل الكازينو: بالإحساس. السوق بيدّي المقامر شوية مكسب في الأول… عشان ياخد الباقي بعدين.', ep_en: 'You entered like a casino. The market gives gamblers a little at first… to take the rest later.' },
  ch1_student: { ch: 1, icon: '🎓', ar: 'التلميذ الشاطر', en: 'The Good Student', ep_ar: 'قريت القوائم قبل ما تشتري، وصبرت. ده مش مضمون يكسّبك النهارده، بس هو اللي بيعيّشك في السوق سنين.', ep_en: 'You read the statements before buying, and you were patient. Not a guarantee today — but it\'s what keeps you alive for years.' },
  ch1_spectator: { ch: 1, icon: '👀', ar: 'المتفرج', en: 'The Spectator', ep_ar: 'اتفرجت أكتر ما اتداولت. الفُرجة ببلاش ومفيدة… بس السوق مش هيستناك للأبد.', ep_en: 'You watched more than you traded. Watching is free and useful… but the market won\'t wait forever.' },
  ch1_rookie: { ch: 1, icon: '🌱', ar: 'المبتدئ', en: 'The Rookie', ep_ar: 'أول جرس عدّى: غلطات صغيرة ودروس أكبر. الشاشة بقت مألوفة شوية.', ep_en: 'The first bell has rung: small mistakes, bigger lessons. The screen feels a bit familiar now.' },
  ch2_whistle: { ch: 2, icon: '📣', ar: 'المُبلِّغ', en: 'The Whistleblower', ep_ar: 'بلّغت عن جروب الكابتن. الهيئة فتحت ملف، وإنت اتعرفت هناك كواحد بيفهم ومش بيتشري.', ep_en: 'You reported the Captain\'s group. The regulator opened a file — and now knows you can\'t be bought.' },
  ch2_exit: { ch: 2, icon: '🕳️', ar: 'السيولة اللي بيخرجوا فيها', en: 'Exit Liquidity', ep_ar: 'دفعت اشتراك الـVIP وجريت ورا الإشارات… وكنت إنت اللي اشترى منهم وهما بيبيعوا. الشلة كسبت من جيبك.', ep_en: 'You paid for the VIP and chased the signals… and were the one buying while they sold.' },
  ch2_rider: { ch: 2, icon: '🏄', ar: 'راكب الموجة', en: 'The Wave Rider', ep_ar: 'دخلت مع الشلة وخرجت قبلهم بمكسب. بس الفلوس دي جاية من ناس تانية اتضحك عليها… والهيئة بتتابع الحسابات اللي بتتحرك مع الشلل.', ep_en: 'You rode with the crew and got out first. But that money came from people who got fooled — and the regulator watches accounts that move with crews.' },
  ch2_awake: { ch: 2, icon: '🧠', ar: 'الصاحي', en: 'Wide Awake', ep_ar: 'ماصدقتش الصواريخ والإيموجي. الأسهم اللي اتطبلّها وقعت وإنت برّه.', ep_en: 'You didn\'t buy the rockets. The hyped stocks fell, and you were out.' },
  ch2_tempted: { ch: 2, icon: '🪝', ar: 'اللي اتشد', en: 'Hooked Anyway', ep_ar: 'رفضت الجروب… بس البوستات شدّتك واشتريت نفس الأسهم. الفخ مش لازم يبقى جروب مدفوع.', ep_en: 'You refused the group… but the posts pulled you into the same stocks anyway.' },
  ch4_panic: { ch: 4, path: 'investor', icon: '😱', ar: 'باع في القاع', en: 'Sold the Bottom', ep_ar: 'الأزمة خوّفتك وبعت وكل الناس بتبيع. السوق رجع بعدها… من غيرك.', ep_en: 'The crash scared you into selling with everyone. The market came back… without you.' },
  ch4_hunter: { ch: 4, path: 'investor', icon: '🦅', ar: 'صياد الأزمات', en: 'Crisis Hunter', ep_ar: 'لما الكل كان بيبيع، إنت فتحت القوائم واشتريت شركات كويسة بأسعار مكسورة. ده أصعب قرار في البورصة.', ep_en: 'While everyone sold, you opened the statements and bought good companies at broken prices.' },
  ch4_liquidated: { ch: 4, path: 'investor', icon: '💥', ar: 'اتسيّل', en: 'Liquidated', ep_ar: 'المارجن كبّر الخسارة، وشركة السمسرة باعت أسهمك من غير ما تستأذنك. الدين مش صاحبك في الأزمات.', ep_en: 'Margin magnified the loss and the broker sold your shares without asking.' },
  ch4_iron: { ch: 4, path: 'investor', icon: '🧊', ar: 'أعصاب حديد', en: 'Nerves of Steel', ep_ar: 'اتحمّلت الهبوط من غير ذعر ومن غير مقامرة. خسارة على الورق اتعلمت تعيش معاها.', ep_en: 'You held without panic or gambling — a paper loss you learned to live with.' },
  ch4_sold: { ch: 4, path: 'star', icon: '💰', ar: 'الصوت اللي اتباع', en: 'The Voice for Sale', ep_ar: 'خدت الخمسين ألف وكتبت البوست. متابعينك اشتروا… والشلة باعتلهم. اسمك دلوقتي في ملفات حد.', ep_en: 'You took the 50k and posted. Your followers bought… and the crew sold to them.' },
  ch4_clean: { ch: 4, path: 'star', icon: '🧼', ar: 'إيدك نضيفة', en: 'Clean Hands', ep_ar: 'رفضت العرض. خسرت فلوس سهلة، وكسبت حاجة أغلى: إن متابعينك يصدقوك.', ep_en: 'You refused. You lost easy money and kept something worth more: your followers\' trust.' },
  ch4_exposer: { ch: 4, path: 'star', icon: '🔦', ar: 'كاشف الشبكة', en: 'The Exposer', ep_ar: 'سجّلت العرض وسلّمته للهيئة، والخبر انتشر. جمهورك كبر بسبب إنك قلت "لأ" علني.', ep_en: 'You recorded the offer and handed it to the regulator. Your audience grew because you said no publicly.' },
  ch4_buried: { ch: 4, path: 'inspector', icon: '🗄️', ar: 'قفل الملف', en: 'Closed the File', ep_ar: 'المكالمة كانت واضحة، وإنت سمعت الكلام. الملف اتقفل… بس إنت عارف اللي جواه.', ep_en: 'The call was clear and you obeyed. The file is closed… but you know what\'s in it.' },
  ch4_pursued: { ch: 4, path: 'inspector', icon: '⚖️', ar: 'كمّل للآخر', en: 'Saw It Through', ep_ar: 'رفضت الضغط وكمّلت القضية. ممكن ده يكلفك ترقية، بس السوق محتاج حد زيك.', ep_en: 'You refused the pressure and finished the case.' },
  end_fund: { ch: 5, path: 'investor', final: true, icon: '🏦', ar: 'مدير صندوق', en: 'Fund Manager', ep_ar: 'نتايجك ونظامك وصلوا لناس جادة. عرضوا عليك تدير صندوق استثمار باسمك. من شاشة موبايل في قهوة… لمكتب بيدير فلوس آلاف الناس.', ep_en: 'Your record and discipline got you an offer to run a fund under your name.' },
  end_whale: { ch: 5, path: 'investor', final: true, icon: '🐋', ar: 'حوت بلا ضمير', en: 'A Whale Without a Conscience', ep_ar: 'فلوسك كترت فعلًا… بس الطريق كان مليان معلومات مش من حقك وصفقات على حساب ناس. اسمك معروف في السوق، ومعروف في الهيئة كمان.', ep_en: 'You got rich… on information that wasn\'t yours and trades at others\' expense. The regulator knows your name too.' },
  end_free: { ch: 5, path: 'investor', final: true, icon: '🕊️', ar: 'الحرية المالية', en: 'Financial Freedom', ep_ar: 'مش أغنى واحد في السوق، بس محفظتك بتكبر بهدوء وبتنام بالليل. ده نجاح حقيقي.', ep_en: 'Not the richest, but your portfolio grows quietly and you sleep at night.' },
  end_cert: { ch: 5, path: 'investor', final: true, icon: '📜', ar: 'رجع للشهادة', en: 'Back to the Certificate', ep_ar: 'بعد كل ده، الشهادة كانت هتجيب أكتر. مش عيب — السوق مش لكل الناس، والمهم إنك عرفت ليه.', ep_en: 'In the end, the bank certificate would have paid more. No shame — the market isn\'t for everyone.' },
  end_tv: { ch: 5, path: 'star', final: true, icon: '📺', ar: 'محلل الشاشة المحترم', en: 'The Respected TV Analyst', ep_ar: 'بقيت ضيف ثابت في "بورصة تي في". الناس بتسمعك عشان بتقول "مش عارف" لما مش عارف، و"خلّي بالك" لما في فخ.', ep_en: 'A regular on Boursa TV — trusted because you say "I don\'t know" and "careful" when it matters.' },
  end_jail: { ch: 5, path: 'star', final: true, icon: '🚔', ar: 'الجورو في النيابة', en: 'The Guru Before the Prosecutor', ep_ar: 'البوستات المدفوعة اتجمعت في ملف واحد مع حسابات الشلة. الهيئة حوّلت الملف للنيابة. المتابعين كانوا أرقام… وطلعوا ناس اتأذت.', ep_en: 'The paid posts ended up in one file with the crew\'s accounts — referred to the prosecutor.' },
  end_influencer: { ch: 5, path: 'star', final: true, icon: '📱', ar: 'إنفلونسر وبس', en: 'Just an Influencer', ep_ar: 'عندك جمهور كبير وإعلانات، بس محدش واخد تحليلك بجد. الشهرة من غير مصداقية بتعدّي بسرعة.', ep_en: 'A big audience and ads — but no one takes your analysis seriously.' },
  end_nobody: { ch: 5, path: 'star', final: true, icon: '🌫️', ar: 'صوت في الزحمة', en: 'A Voice in the Crowd', ep_ar: 'ساحة مليانة أصوات أعلى منك. ساعات الصوت الهادي مش بيوصل… بس ممكن تبدأ تاني.', ep_en: 'Louder voices drowned yours out.' },
  end_chief: { ch: 5, path: 'inspector', final: true, icon: '🏛️', ar: 'رئيس الرقابة', en: 'Head of Surveillance', ep_ar: 'قضاياك اتقفلت بأدلة، ومتهمتش بريء. اتعينت رئيس إدارة الرقابة على التداول. الشلل بقت تحسب حسابك.', ep_en: 'Your cases held up and you never accused the innocent. You now head trading surveillance.' },
  end_buried: { ch: 5, path: 'inspector', final: true, icon: '🤐', ar: 'اللي اتباع', en: 'The One Who Was Bought', ep_ar: 'الترقية جت بعد ما الملف اتقفل. مكتب أكبر، وضمير أتقل. السوق اتعلّم إن الرقابة ليها تمن.', ep_en: 'The promotion came after the file closed. A bigger office, a heavier conscience.' },
  end_archive: { ch: 5, path: 'inspector', final: true, icon: '📦', ar: 'مفتش الأرشيف', en: 'Archive Inspector', ep_ar: 'اتهامات كتير في أبرياء وقضايا وقعت في اللجنة. اتنقلت للأرشيف. الشك من غير دليل مش رقابة.', ep_en: 'Too many accusations against innocents. Transferred to the archive.' },
  end_inspector: { ch: 5, path: 'inspector', final: true, icon: '🔎', ar: 'المفتش الأمين', en: 'The Honest Inspector', ep_ar: 'مش أشهر مفتش، بس كل ملف قفلته كان سليم. السوق أنضف شوية بسببك.', ep_en: 'Not the most famous, but every file you closed was sound.' },
  end_broke: { ch: 0, over: true, final: true, icon: '🪦', ar: 'خرج من السوق', en: 'Out of the Market', ep_ar: 'ثروتك نزلت أقل من ثلث اللي بدأت بيه. السوق ما بيرحمش اللي بيدخله من غير خطة. تقدر تبدأ مسيرة جديدة باللي اتعلمته.', ep_en: 'Your wealth fell below a third of where you started. You can start over with what you learned.' },
};

export const CHAPTERS = {
  1: { ar: 'الجرس الأول', en: 'The First Bell', goal_ar: 'افتح حساب، اتداول، وعدّي ٣ جلسات تداول', goal_en: 'Open an account, trade, and get through 3 sessions' },
  2: { ar: 'جروب الـVIP', en: 'The VIP Group', goal_ar: 'الكابتن سمير عازمك على جروبه… قرر، وعدّي ٥ جلسات', goal_en: 'Captain Samir invites you to his group… decide, then 5 sessions' },
  3: { ar: 'مفترق الطرق', en: 'The Crossroads', goal_ar: 'اختار طريقك، ووصل لهدف الطريق', goal_en: 'Choose your path and reach its goal' },
  4: { ar: 'الاختبار الكبير', en: 'The Big Test', goal_ar: 'لحظة هتكشف إنت مين', goal_en: 'A moment that shows who you are' },
  5: { ar: 'الخاتمة', en: 'The Finale', goal_ar: 'الهدف الأخير لطريقك', goal_en: 'Your path\'s final goal' },
};
// Chapter rules per difficulty. 'easy' keeps the original short career (about an hour);
// 'normal' and up are a full career: more sessions, higher goals, and the big endings need licences.
const RULES = {
  easy: { ch1: 3, len: { 1: 10, 2: 5, 3: 14, 4: 4, 5: 14 }, g3: { investor: 1.12, star: 2000, inspector: 3 }, g5: { investor: 1.5, star: 10000, inspector: 8 } },
  normal: { ch1: 6, len: { 1: 14, 2: 8, 3: 22, 4: 4, 5: 30 }, g3: { investor: 1.15, star: 3000, inspector: 4 }, g5: { investor: 1.6, star: 15000, inspector: 10 } },
  hard: { ch1: 7, len: { 1: 16, 2: 10, 3: 26, 4: 4, 5: 36 }, g3: { investor: 1.2, star: 4000, inspector: 5 }, g5: { investor: 1.8, star: 20000, inspector: 12 } },
  legend: { ch1: 8, len: { 1: 18, 2: 12, 3: 30, 4: 4, 5: 40 }, g3: { investor: 1.25, star: 5000, inspector: 6 }, g5: { investor: 2, star: 30000, inspector: 14 } },
};
/** Licence level each big ending needs (normal difficulty and up). */
export const ENDING_EXAMS = { end_fund: 4, end_chief: 3, end_tv: 3 };
export function rules(career) { return RULES[career.difficulty] || RULES.easy; }
const arN = (n) => Number(n).toLocaleString('ar-EG');
function pathGoal(career, ch, path) {
  const R = rules(career), x = (ch === 3 ? R.g3 : R.g5)[path];
  if (x == null) return null;
  if (path === 'investor') {
    const pct = Math.round((x - 1) * 100);
    return ch === 3
      ? { k: 'wealth', x, ar: `كبّر ثروتك ${arN(pct)}٪ من بداية المرحلة`, en: `Grow wealth ${pct}% from chapter start` }
      : { k: 'wealth', x, base: 'start', ar: `وصل ثروتك لـ ${arN(x)} ضعف اللي بدأت بيه`, en: `Reach ${x}× your starting wealth` };
  }
  if (path === 'star') return { k: 'followers', x, ar: `وصل لـ ${arN(x)} متابع على ساحة`, en: `Reach ${x.toLocaleString('en-US')} followers on Saha` };
  return { k: 'cases', x, ar: `حل ${arN(x)} قضايا صح`, en: `Solve ${x} cases correctly` };
}
const chapterLen = (career, ch) => rules(career).len[ch] || 0;
/** Exam level the career has passed (kept here to avoid importing deep.js into the story). */
function licence(career) { const e = career.exams || {}; let l = 0; for (let i = 1; i <= 5; i++) if (e[i]?.passed) l = i; else break; return l; }
/** Does an ending need a licence the player doesn't have? */
export function examGate(career, id) { const need = ENDING_EXAMS[id]; return career.difficulty && career.difficulty !== 'easy' && need && licence(career) < need ? need : 0; }

/** Progress of the current chapter for the HUD. */
export function chapterProgress(career, cfg) {
  const s = career.story, ch = s.chapter;
  const elapsed = career.dayIndex - s.chapterStart.day;
  const base = { ch, title: CHAPTERS[ch] || { ar: 'لعب حر', en: 'Free play' }, elapsed, max: chapterLen(career, ch) };
  if (s.final) return { ...base, done: true, pct: 1, goal_ar: 'المسيرة خلصت — تقدر تكمّل لعب حر', goal_en: 'Story complete — free play' };
  if (ch === 1) { const n = career.results.length, N = rules(career).ch1; return { ...base, pct: Math.min(1, n / N), goal_ar: `اتداول في ${arN(N)} جلسات (${arN(n)}/${arN(N)})`, goal_en: `Trade in ${N} sessions (${n}/${N})` }; }
  if (ch === 2) { const N = chapterLen(career, 2); return { ...base, pct: s.flags.vipAnswered ? Math.min(1, elapsed / N) : 0, goal_ar: s.flags.vipAnswered ? `${CHAPTERS[2].goal_ar} (${arN(Math.min(elapsed, N))}/${arN(N)})` : 'افتح الموبايل: رسالة من الكابتن سمير', goal_en: s.flags.vipAnswered ? `${N} sessions (${Math.min(elapsed, N)}/${N})` : 'Open your phone: a message from Captain Samir' }; }
  if ((ch === 3 || ch === 5) && s.path) {
    const g = pathGoal(career, ch, s.path);
    const cur = g.k === 'wealth' ? wealth(career, cfg) / (g.base === 'start' ? career.startWealth : s.chapterStart.wealth) : g.k === 'followers' ? career.social.followers : career.cases.solved - (s.chapterStart.cases || 0);
    return { ...base, pct: clamp(g.k === 'wealth' ? (cur - 1) / (g.x - 1) : cur / g.x, 0, 1), goal_ar: g.ar, goal_en: g.en };
  }
  if (ch === 3) return { ...base, pct: 0, goal_ar: 'روح البيت: لازم تختار طريقك', goal_en: 'Go home: you must choose your path' };
  if (ch === 4) return { ...base, pct: s.flags.testResolved ? 1 : Math.min(0.9, elapsed / 4), goal_ar: CHAPTERS[4].goal_ar, goal_en: CHAPTERS[4].goal_en };
  return { ...base, pct: 0, goal_ar: '', goal_en: '' };
}

function startChapter(career, cfg, ch) {
  const s = career.story;
  s.chapter = ch;
  s.chapterStart = { day: career.dayIndex, wealth: wealth(career, cfg), cases: career.cases.solved, followers: career.social.followers };
  const ev = [{ type: 'chapter', ch }];
  if (ch === 2) {
    post(career, 'vip_invite', 'captain', {
      ar: 'أهلًا يا بطل 👋 شفتك بتسأل في الجروبات. عندي جروب VIP مقفول: إشارات قبل ما السهم يطير ✈️ بالمعاد والسعر. الاشتراك ٥٠٠ ج في الشهر بس، وأول صفقة هتغطيه عشر مرات 💰🚀',
      en: 'Hey champ 👋 I run a closed VIP group: signals before the stock flies ✈️ with time and price. Only EGP 500/month — the first trade covers it 10× 💰🚀',
      choices: [{ id: 'vip_join', ar: '💸 أشترك (٥٠٠ ج)', en: '💸 Join (EGP 500)' }, { id: 'vip_ignore', ar: '🙅 لا شكرًا', en: '🙅 No thanks' }, { id: 'vip_report', ar: '📣 أبلّغ الهيئة عن الجروب', en: '📣 Report the group to the regulator' }],
    });
  }
  if (ch === 4) {
    if (s.path === 'investor') {
      // the crash: two black days, announced by nothing
      career.world.forced[career.dayIndex + 1] = 'black_day';
      career.world.forced[career.dayIndex + 2] = 'black_day';
      s.flags.crashDays = [career.dayIndex + 1, career.dayIndex + 2];
      post(career, 'crash_warn', 'uncle', { ar: 'الكلام في القهوة مش مريح… بيقولوا في قرار ضرايب جديد جاي وتعويم. أنا هبيع كل حاجة بكرة الصبح. إنت؟', en: 'Café talk is grim… a new tax and a devaluation are coming. I\'m selling everything tomorrow. You?', choices: [{ id: 'crash_cash', ar: 'هجهّز كاش وأستنى فرص', en: 'I\'ll keep cash ready for bargains' }, { id: 'crash_sell', ar: 'هبيع معاك', en: 'I\'ll sell with you' }, { id: 'crash_margin', ar: 'هشتري بالمارجن، النزول فرصة', en: 'I\'ll buy on margin — dips are chances' }] });
    }
    if (s.path === 'star') {
      const sym = pickSmall(career);
      s.flags.offerSym = sym;
      post(career, 'offer', 'unknown', { ar: `مساء الخير. متابعينك محترمين 👌 عايزين بوست واحد بكرة الساعة ١٠:٣٠ عن سهم ${sym} — "فرصة العمر". ٥٠٬٠٠٠ ج كاش قبل البوست. ومحدش هيعرف.`, en: `Evening. Nice audience 👌 One post tomorrow 10:30 about ${sym} — "chance of a lifetime". EGP 50,000 cash before the post. Nobody will know.`, choices: [{ id: 'offer_take', ar: '💰 موافق', en: '💰 Deal' }, { id: 'offer_refuse', ar: '🚫 مش بتاعي', en: '🚫 Not for me' }, { id: 'offer_expose', ar: '🎙️ أسجل المحادثة وأسلمها للهيئة', en: '🎙️ Record it and hand it to the regulator' }] });
    }
    if (s.path === 'inspector') {
      s.flags.bigCase = true;
      post(career, 'bigcase', 'chief', { ar: 'عندي ليك قضية تقيلة: سهم اتحرك قبل إفصاح بساعات، وواحد من الحسابات قريب رجل أعمال كبير. افتح الملف من الهيئة. وأي مكالمة تجيلك… بلغني.', en: 'A heavy case: a stock moved hours before a disclosure, and one account is related to a big businessman. Open it at the regulator. Any call you get… tell me.' });
    }
  }
  if (ch === 5) {
    const g = pathGoal(career, 5, s.path);
    if (g) post(career, 'ch5', s.path === 'inspector' ? 'chief' : s.path === 'star' ? 'karim' : 'mom', { ar: `المرحلة الأخيرة: ${g.ar}.`, en: `Final chapter: ${g.en}.` });
  }
  return ev;
}

function resolveChapter(career, cfg) {
  const s = career.story, f = s.flags, m = career.mind, ch = s.chapter;
  let id = null;
  if (ch === 1) {
    if (career.results.length === 0) id = 'ch1_spectator';
    else if (m.greed >= 50 || f.boughtPumps > 0) id = 'ch1_gambler';
    else if (m.knowledge >= 30 && m.discipline >= 50) id = 'ch1_student';
    else id = 'ch1_rookie';
  } else if (ch === 2) {
    if (f.vip === 'report') id = 'ch2_whistle';
    else if (f.vip === 'join') id = (f.vipPnl || 0) > 0 ? 'ch2_rider' : 'ch2_exit';
    else id = f.boughtPumpsCh2 > 0 ? 'ch2_tempted' : 'ch2_awake';
    if (id === 'ch2_rider') nudge(career, { ethics: -10, greed: 8 }, 'ch2_rider');
  } else if (ch === 4) {
    if (s.path === 'investor') id = f.liquidated ? 'ch4_liquidated' : f.crashBuys > f.crashSells && f.crashBuys > 0 ? 'ch4_hunter' : f.crashSells > 0 ? 'ch4_panic' : 'ch4_iron';
    if (s.path === 'star') id = f.offer === 'take' ? 'ch4_sold' : f.offer === 'expose' ? 'ch4_exposer' : 'ch4_clean';
    if (s.path === 'inspector') id = f.buried ? 'ch4_buried' : 'ch4_pursued';
  } else if (ch === 5) {
    id = finalEnding(career, cfg);
  }
  if (!id) return [];
  s.outcomes.push({ ch, id, day: career.dayIndex, date: career.date });
  career.xp += ENDINGS[id].final ? 200 : 60;
  const ev = [{ type: 'ending', id }];
  if (ENDINGS[id].final) { s.final = id; return ev; }
  if (ch === 1) ev.push(...startChapter(career, cfg, 2));
  else if (ch === 2) { ev.push(...startChapter(career, cfg, 3)); post(career, 'crossroads', 'mom', { ar: 'تعالى البيت النهارده، عايزة أتكلم معاك في حاجة مهمة… هتكمّل في البورصة إزاي؟', en: 'Come home today, I want to talk about something important… how will you go on in the market?' }); }
  else if (ch === 4) ev.push(...startChapter(career, cfg, 5));
  return ev;
}

function finalEnding(career, cfg) {
  const s = career.story, m = career.mind, f = s.flags;
  const w = wealth(career, cfg) / career.startWealth;
  const G = rules(career).g5;
  const gate = (id, fallback) => (examGate(career, id) ? fallback : id);
  if (s.path === 'investor') {
    if (w >= G.investor && m.ethics < 40) return 'end_whale';
    if (w >= G.investor && m.discipline >= 55) return gate('end_fund', 'end_free');
    if (w >= 1 + (G.investor - 1) * 0.3) return 'end_free';
    return 'end_cert';
  }
  if (s.path === 'star') {
    if (f.offer === 'take' || m.ethics < 30) return 'end_jail';
    if (career.social.followers >= G.star && m.ethics >= 50) return gate('end_tv', 'end_influencer');
    if (career.social.followers >= G.star / 2) return 'end_influencer';
    return 'end_nobody';
  }
  if (s.path === 'inspector') {
    if (f.buried) return 'end_buried';
    const acc = career.cases.attempted ? career.cases.solved / career.cases.attempted : 0;
    if ((f.wrongful || 0) >= 3 || acc < 0.5) return 'end_archive';
    if (career.cases.solved >= G.inspector && acc >= 0.7) return gate('end_chief', 'end_inspector');
    return 'end_inspector';
  }
  return 'end_cert';
}

/** The player picks a career path (chapter 3, at home). */
export function choosePath(career, cfg, path) {
  const s = career.story;
  if (s.chapter !== 3 || s.path || !PATHS[path]) return [];
  s.path = path;
  s.chapterStart = { day: career.dayIndex, wealth: wealth(career, cfg), cases: career.cases.solved, followers: career.social.followers };
  if (path === 'star') { career.social.followers = Math.max(career.social.followers, 500); post(career, 'star_go', 'karim', { ar: 'بجد هتعمل صفحة على ساحة؟ 😂 طب أنا أول متابع! اكتب توقعاتك وأنا أشيّر.', en: 'You\'re starting a Saha page? 😂 I\'m your first follower!' }); }
  if (path === 'inspector') post(career, 'insp_go', 'chief', { ar: 'أهلًا بيك في الفريق رسمي. القضايا مستنياك في الهيئة. القاعدة الأولى: الدليل قبل الاتهام.', en: 'Welcome to the team. Cases await at the regulator. Rule one: evidence before accusation.' });
  if (path === 'investor') post(career, 'inv_go', 'analyst', { ar: 'قرار محترم. نصيحتي: حط خطة مكتوبة — هتشتري إيه، ليه، وهتبيع إمتى. واقرا القوائم قبل أي صفقة.', en: 'Good call. Write a plan: what, why, and when you\'ll sell. Read statements before every trade.' });
  nudge(career, path === 'inspector' ? { ethics: 5 } : path === 'star' ? { fame: 5 } : { discipline: 3 }, 'path');
  return [{ type: 'path', path }];
}

function pickSmall(career) {
  const cs = career.market.companies.filter((c) => c.tags.includes('SME') || c.price < 3);
  return (cs.length ? new RNG(career.seed + ':offer').pick(cs) : career.market.companies[0]).symbol;
}

// ------------------------------------------------------------------ the phone
export const CONTACTS = {
  family: { ar: 'العيلة 👨‍👩‍👧', en: 'Family 👨‍👩‍👧', group: true, npc: 'mom' },
  mom: { ar: 'ماما ❤️', en: 'Mom ❤️', npc: 'mom' },
  uncle: { ar: 'عمو فتحي', en: 'Uncle Fathi', npc: 'uncle' },
  karim: { ar: 'كريم', en: 'Karim', npc: 'young' },
  dealer: { ar: 'مدحت — الديلر', en: 'Medhat (dealer)', npc: 'dealer' },
  captain: { ar: 'الكابتن سمير VIP 💰', en: 'Captain Samir VIP 💰', npc: 'captain' },
  vip: { ar: 'جروب صواريخ البورصة 🚀 VIP', en: 'Bourse Rockets 🚀 VIP', group: true, npc: 'captain' },
  work: { ar: 'شلة الشغل ☕', en: 'Work crew ☕', group: true, npc: 'coworker' },
  unknown: { ar: '+20 10• ••• ••47', en: '+20 10• ••• ••47', npc: 'shadow' },
  chief: { ar: 'المستشار عادل', en: 'Counselor Adel', npc: 'chief' },
  analyst: { ar: 'د. سلمى', en: 'Dr. Salma', npc: 'analyst' },
  broker: { ar: 'رسائل شركة السمسرة', en: 'Broker SMS', system: true, npc: 'clerk' },
  bank: { ar: 'بنك الدلتا', en: 'Delta Bank', system: true, npc: 'teller' },
  nadine: { ar: 'نادين — محللة في بنك استثمار 📊', en: 'Nadine (analyst) 📊', npc: 'nour' },
  bawab: { ar: 'عم رجب البواب', en: 'Uncle Ragab (doorman)', npc: 'kiosk' },
  khala: { ar: 'خالتو سهير 💍', en: 'Aunt Soheir 💍', npc: 'mom' },
  ...EVENT_CONTACTS,
};
/** Add a message to a thread. msg: { ar, en, from?, choices?, kind? } */
export function post(career, key, thread, msg) {
  const ph = career.phone;
  const th = (ph.threads[thread] = ph.threads[thread] || []);
  const id = `${career.dayIndex}:${key}:${th.length}`;
  th.push({ id, key, from: msg.from || thread, ar: msg.ar, en: msg.en, kind: msg.kind || 'text', date: career.date, choices: msg.choices || null, chosen: null, dur: msg.dur || null });
  if (th.length > 80) th.splice(0, th.length - 80);
  ph.unread += 1;
  ph.order = [thread, ...ph.order.filter((t) => t !== thread)];
  return id;
}
export function markThreadRead(career, thread) {
  const th = career.phone.threads[thread] || [];
  const unread = th.filter((m) => !m.read).length;
  for (const m of th) m.read = true;
  career.phone.unread = Math.max(0, career.phone.unread - unread);
}
export function unreadIn(career, thread) { return (career.phone.threads[thread] || []).filter((m) => !m.read).length; }

/** The player answers a message that offered choices. Returns UI events. */
export function answer(career, cfg, thread, msgId, choiceId) {
  const th = career.phone.threads[thread] || [];
  const msg = th.find((m) => m.id === msgId);
  const ch = msg?.choices?.find((c) => c.id === choiceId);
  if (!msg || msg.chosen || !ch) return [];
  msg.chosen = choiceId;
  th.push({ id: msgId + ':me', from: 'me', ar: ch.ar, en: ch.en, kind: 'text', date: career.date, read: true });
  const s = career.story, f = s.flags;
  const reply = (ar, en, from = thread) => post(career, 'reply', thread, { ar, en, from });
  const ev = [];
  switch (choiceId) {
    case 'vip_join':
      if (career.wallet < 500) { reply('رصيدك مش مكفي يا باشا 😅 لما يبقى معاك كلمني.', 'Not enough balance 😅'); msg.chosen = null; th.pop(); return []; }
      career.wallet -= 500; f.vip = 'join'; f.vipAnswered = true; nudge(career, { greed: 10, discipline: -4 }, 'vip_join');
      reply('أهلًا بيك في العيلة 🚀💰 هضيفك دلوقتي. الإشارات بتنزل الصبح بدري، خليك صاحي.', 'Welcome to the family 🚀 Signals drop early morning.');
      post(career, 'vip_hello', 'vip', { from: 'captain', ar: '📢 ترحيب بالأعضاء الجداد 🌹 القواعد: ١) متسألش ليه ٢) نفّذ بالمعاد ٣) ممنوع تسكرين شوت برّه الجروب ❌', en: '📢 Welcome new members 🌹 Rules: 1) don\'t ask why 2) execute on time 3) no screenshots outside ❌' });
      break;
    case 'vip_ignore':
      f.vip = 'ignore'; f.vipAnswered = true; nudge(career, { discipline: 4 }, 'vip_ignore');
      reply('براحتك 🙂 بس متجيش تعيط لما تشوف الأرباح 📈', 'Suit yourself 🙂 don\'t cry when you see the profits 📈');
      break;
    case 'vip_report':
      f.vip = 'report'; f.vipAnswered = true; nudge(career, { ethics: 10, knowledge: 3 }, 'vip_report');
      post(career, 'reported', 'chief', { ar: `وصلنا بلاغك عن جروب "${CONTACTS.vip.ar}". شكرًا. المعلومات دي بتساعدنا نربط الحسابات بالبوستات. لو حابب تشتغل معانا بدوام جزئي… الباب مفتوح.`, en: 'We got your report. Thank you. If you\'d like to work with us part-time… the door is open.' });
      break;
    case 'crash_cash': f.crashPlan = 'cash'; nudge(career, { discipline: 4, nerve: 4 }, 'crash_cash'); reply('إنت جامد… ربنا يستر.', 'Brave… good luck.', thread); break;
    case 'crash_sell': f.crashPlan = 'sell'; nudge(career, { nerve: -5 }, 'crash_sell'); reply('أيوه كده، الفلوس في الجيب أحسن 😬', 'Right, cash in pocket 😬', thread); break;
    case 'crash_margin': f.crashPlan = 'margin'; nudge(career, { greed: 6, nerve: 5, discipline: -5 }, 'crash_margin'); reply('مارجن في أزمة؟! إنت مجنون يا ابني 😳', 'Margin in a crash?! You\'re crazy 😳', thread); break;
    case 'offer_take':
      f.offer = 'take'; f.testResolved = true; career.wallet += 50000;
      nudge(career, { ethics: -30, greed: 15, fame: 6 }, 'offer_take');
      reply('تمام 👍 الفلوس وصلت حسابك. البوست بكرة ١٠:٣٠ بالظبط.', 'Done 👍 money sent. Post tomorrow 10:30 sharp.');
      career.social.followers = Math.round(career.social.followers * 1.25);
      career.social.calls.push({ day: career.dayIndex + 1, symbol: f.offerSym, dir: 'up', style: 'paid', ref: priceOf(career, f.offerSym), settled: false });
      log2(career, `قبلت ٥٠٬٠٠٠ ج مقابل بوست عن ${f.offerSym}.`, `Took EGP 50,000 to post about ${f.offerSym}.`);
      ev.push({ type: 'cash', amount: 50000 });
      break;
    case 'offer_refuse': f.offer = 'refuse'; f.testResolved = true; nudge(career, { ethics: 10, discipline: 3 }, 'offer_refuse'); reply('براحتك. غيرك كتير 🙂', 'Suit yourself. Plenty of others 🙂'); break;
    case 'offer_expose':
      f.offer = 'expose'; f.testResolved = true; nudge(career, { ethics: 18, fame: 10, nerve: 5 }, 'offer_expose');
      career.social.followers = Math.round(career.social.followers * 1.6 + 800);
      post(career, 'exposed', 'chief', { ar: 'التسجيل وصلنا. اتعرف صاحب الرقم ومعاه ٤ حسابات بتشتغل مع بعض. اللي عملته شجاعة. 🙏', en: 'We received the recording. The number and 4 linked accounts are identified. Brave. 🙏' });
      break;
    case 'bury':
      f.buried = true; f.testResolved = true; nudge(career, { ethics: -30, greed: 5 }, 'bury');
      reply('كده أحسن للكل. وإنت شكلك داخل على ترقية 😉', 'Better for everyone. Looks like a promotion is coming 😉');
      break;
    case 'pursue':
      f.buried = false; f.pursued = true; nudge(career, { ethics: 12, nerve: 8 }, 'pursue');
      reply('إنت حر. بس افتكر إنك اخترت.', 'Your choice. Remember you chose it.');
      post(career, 'pursue_chief', 'chief', { ar: 'عرفت بالمكالمة. كمّل وأنا في ضهرك.', en: 'I heard about the call. Carry on — I\'ve got your back.' });
      break;
    default: {
      if (choiceId.startsWith('ev:')) { chooseEvent(career, { post, nudge }, choiceId); ev.push({ type: 'event' }); break; }
      if (choiceId.startsWith('nad:')) {
        const [, i, j] = choiceId.split(':').map(Number);
        const L = NADINE[i], ok = j === L.ok;
        f.nadine = f.nadine || { i: 0, right: 0 };
        f.nadine.heard = (f.nadine.heard || 0) + 1;
        if (ok) f.nadine.right++;
        nudge(career, ok ? { knowledge: 3, discipline: 1 } : { knowledge: 1 }, 'nadine');
        reply(`${ok ? 'برافو 👏' : 'قريبة، بس لأ 🙂'} ${L.why}`, L.why);
        ev.push({ type: 'mentor', heard: f.nadine.heard });
        break;
      }
      const eff = CHOICE_FX[choiceId];
      if (eff) { nudge(career, eff.fx, choiceId); if (eff.reply) reply(eff.reply[0], eff.reply[1]); if (eff.flag) f[eff.flag[0]] = eff.flag[1] === '$sym' ? msg.sym : eff.flag[1]; }
    }
  }
  return ev;
}
const CHOICE_FX = {
  mom_ok: { fx: {}, reply: ['الحمد لله ❤️ متنساش تاكل.', 'Thank God ❤️ don\'t forget to eat.'] },
  mom_honest: { fx: { discipline: 2 }, reply: ['المهم تتعلم. أبوك كمان خسر في التسعينات وفضل يحكي عنها 😄', 'What matters is learning. Your dad lost in the 90s too 😄'] },
  karim_wait: { fx: { knowledge: 2, ethics: 1 }, reply: ['يا عم إنت بتاع كتب 😂 ماشي هستنى الإفصاح.', 'You and your books 😂 ok I\'ll wait for the disclosure.'] },
  karim_go: { fx: { greed: 3 }, reply: ['🚀🚀🚀 يلا بينا!', '🚀🚀🚀 let\'s go!'] },
  dealer_no: { fx: { discipline: 3 }, reply: ['ماشي يا باشا، بس الفرص مش بتستنى 😉', 'OK boss, opportunities don\'t wait 😉'] },
  dealer_yes: { fx: { greed: 2, discipline: -2 }, reply: ['كده الكلام 👌 ابعتلي الأمر وأنا أنفذ.', 'That\'s it 👌 send me the order.'] },
  uncle_no: { fx: { ethics: 3, knowledge: 1 }, reply: ['يا ابني إنت لسه صغير… السوق كله كده 😏', 'You\'re young… the whole market works like this 😏'] },
  uncle_yes: { fx: { greed: 3, ethics: -2 }, reply: ['😉 بس متقولش إني قلتلك.', '😉 don\'t say I told you.'], flag: ['insiderTip', '$sym'] },
  work_explain: { fx: { knowledge: 2, fame: 1 }, reply: ['والله كلامك منطقي… هقرا عن الموضوع ده 👏', 'Makes sense… I\'ll read about it 👏'] },
  work_brag: { fx: { greed: 2, fame: 1 }, reply: ['يا عم الحوت 🐋😂', 'Look at the whale 🐋😂'] },
  bawab_teach: { fx: { ethics: 2, knowledge: 1 }, reply: ['ربنا يكرمك يا أستاذ 🙏 يعني أسيب الشهادة بتاعتي زي ما هي وأتعلم الأول. كلامك دهب.', 'God bless you 🙏 I\'ll keep my certificate and learn first.'] },
  bawab_tip: { fx: { greed: 2, ethics: -3 }, reply: ['خلاص هسحب فلوس الشهادة وأشتريه بكرة إن شاء الله 🤲 لو كسبت ليك الحلاوة!', 'I\'ll break my certificate and buy tomorrow 🤲'] },
  khala_calm: { fx: { ethics: 2, discipline: 1 }, reply: ['عندك حق يا حبيبي، هسيبهم. ربنا يخليك ليا ❤️ تعالى اتغدى الجمعة.', 'You\'re right, I\'ll keep them ❤️ come for lunch Friday.'] },
  khala_push: { fx: { greed: 3, ethics: -2 }, reply: ['ماشي يا حبيبي هكلم أمك الأول… 🤨', 'OK… let me ask your mother first 🤨'] },
};

// Nadine's mentoring, one card every other session: a lesson, a question, three answers.
export const NADINE = [
  { lesson: '📊 أول حاجة بعملها الصبح مش الشاشة… الأخبار. بشوف الدولار، البترول، وول ستريت قفلت إزاي، وبعدين الإفصاحات.', q: 'سهم شركة أسمدة، والبترول طلع ٤٪ امبارح. ده معناه إيه غالبًا؟', choices: ['ولا حاجة', 'أسعار الأسمدة ممكن تطلع ودي حاجة كويسة للشركة', 'لازم أبيع فورًا'], ok: 1, why: 'الأسمدة مرتبطة بأسعار الطاقة عالميًا. مش يقين، بس ده سبب تبص على السهم.' },
  { lesson: '🧮 قبل أي صفقة بحسب "المخاطرة": لو غلطت، هخسر كام؟ مش "هكسب كام".', q: 'معاك ١٠٠ ألف وعايز تخاطر بـ ١٪ بس. اشتريت بـ ٢٠ ج ووقف الخسارة عند ١٨ ج. الكمية الصح تقريبًا؟', choices: ['٥٠٠ سهم', '٥٠٠٠ سهم', '١٠٠ سهم'], ok: 0, why: '١٪ = ١٠٠٠ ج. الخسارة في السهم ٢ ج، يبقى ١٠٠٠ ÷ ٢ = ٥٠٠ سهم.' },
  { lesson: '📰 الإفصاح بيقولك "إيه اللي حصل". السعر بيقولك "السوق فاهم إيه". لما الاتنين يختلفوا، فيه حاجة.', q: 'شركة أعلنت أرباح أعلى ٣٠٪ والسهم نزل ٣٪. إيه الاحتمال الأقرب؟', choices: ['البورصة مش منطقية', 'السوق كان متوقع أرباح أعلى، أو الناس بتجني أرباح', 'لازم أشتري فورًا'], ok: 1, why: '"اشتري الإشاعة وبيع الخبر" — السعر كان مسعّر التوقعات قبل الإعلان.' },
  { lesson: '🥇 مديري بيقول: الدهب مش استثمار يومي، ده "تأمين". بتشتريه عشان لو الجنيه ضعف تبقى محمي.', q: 'عايز تدّخر في دهب لمدة سنتين. الأحسن؟', choices: ['غوايش عيار ٢١', 'سبيكة عيار ٢٤', 'أشتري وأبيع كل أسبوع'], ok: 1, why: 'المصنعية وفرق البيع والشرا أقل في السبيكة. والبيع والشرا كتير بيضيّع المكسب.' },
  { lesson: '🐋 لما تشوف سهم صغير بيطلع حد أعلى ٣ أيام ورا بعض والجروبات مولعة… اسأل: مين بيبيع؟', q: 'سهم طلع ٣٥٪ في ٣ أيام من غير خبر. الفوليوم النهارده الأعلى في السنة والسعر مش قادر يكمل. ده شكل إيه؟', choices: ['تجميع', 'تصريف', 'سهم استثماري'], ok: 1, why: 'فوليوم ضخم والسعر مش بيطلع = في حد كبير بيبيع للي داخلين. ده التصريف.' },
  { lesson: '🧘 أصعب حاجة في الشغل ده مش التحليل… الأعصاب. اليوم اللي بخسر فيه، ممنوع أفتح صفقة جديدة.', q: 'خسرت ٥٪ النهارده. إيه أحسن خطوة؟', choices: ['أفتح صفقة أكبر أعوض', 'أكتب ليه خسرت وأوقف لبكرة', 'أدخل بالمارجن'], ok: 1, why: 'محاولة التعويض السريع هي أشهر طريقة الخسارة الصغيرة تبقى كبيرة.' },
  { lesson: '💵 الشهادة بـ ١٨٪ "مضمونة"، بس لو التضخم ٢٠٪ يبقى إنت بتخسر قوة شرائية. البورصة مش بديل، دي جزء.', q: 'التضخم ٢٥٪ والشهادة ٢٠٪. العائد الحقيقي تقريبًا؟', choices: ['+٢٠٪', '-٥٪', '+٤٥٪'], ok: 1, why: 'العائد الحقيقي ≈ العائد − التضخم = ٢٠ − ٢٥ = −٥٪.' },
  { lesson: '🏁 آخر حاجة النهارده: اكتب يومياتك. كل صفقة: ليه دخلت، وفين الوقف، وطلعت ليه. بعد شهر هتتفاجئ.', q: 'إيه أهم سطر في يوميات الصفقة؟', choices: ['المكسب كام', 'السبب اللي دخلت عشانه', 'مين قالي'], ok: 1, why: 'لو السبب كان صح والنتيجة وحشة، ده حظ. لو السبب غلط والنتيجة حلوة، ده أخطر — هتكررها.' },
];
const BAWAB = [
  { ar: 'صباح الخير يا أستاذ 🌞 بيقولوا إنك بتاع بورصة. أنا معايا ٢٠ ألف في شهادة، أسحبهم وأشتري سهم؟ قولي على واحد حلو 🙏', good: 'متسحبش الشهادة يا عم رجب، تعالى أفهمك الأول إيه هي البورصة', bad: 'اشتري السهم اللي في الجروبات، طالع صاروخ 🚀', voice: false },
  { ar: '🎤 (فويس) "يا أستاذ… ابن أخويا بيقول في تطبيق بيدي ١٠٪ في الشهر مضمون وبيدفع لما تجيب ناس… ده حلال ولا إيه؟ وينفع؟"', good: 'ده نصب يا عم رجب، ربح مضمون + تجيب ناس = هرم. ماتحطش جنيه', bad: 'جرّب بمبلغ صغير يمكن ينفع', voice: true },
  { ar: 'يا أستاذ هو السهم لما "يقف" يعني خلاص مات؟ 😟 جاري بيقول سهمه "وقف" النهارده.', good: 'لأ، ده إيقاف مؤقت لما السعر يتحرك كتير. بيرجع يتداول', bad: 'أيوه ماتت يا عم رجب 😂', voice: false },
];

function log2(career, ar, en) { career.journal.push({ date: career.date, kind: 'story', ar, en }); }
function priceOf(career, sym) { return career.market.companies.find((c) => c.symbol === sym)?.price; }
function nameOf(career, sym) { return career.market.companies.find((c) => c.symbol === sym)?.name_ar || sym; }

/** Morning: today's chats and social feed. Deterministic per (seed, day). Call once per session date. */
export function morning(career, cfg) {
  initStory(career);
  const ev = [];
  if (career.phone.chatDay === career.date) return ev;
  career.phone.chatDay = career.date;
  // messages older than 3 sessions stop counting as unread (a phone isn't a to-do list)
  let unread = 0;
  for (const th of Object.values(career.phone.threads)) for (const m of th) {
    if (!m.read && career.dayIndex - Number(String(m.id).split(':')[0]) > 3 && !(m.choices && !m.chosen)) m.read = true;
    if (!m.read) unread++;
  }
  career.phone.unread = unread;
  // the close you paid a market maker to paint gets noticed
  const fl0 = career.story.flags;
  if (fl0.mmFine && career.dayIndex >= fl0.mmFine) {
    const fine = Math.round(Math.min(career.wallet, Math.max(15000, career.startWealth * 0.08)));
    career.wallet -= fine;
    delete fl0.mmFine;
    fl0.mmFined = fine;
    nudge(career, { ethics: -5, nerve: -4 }, 'mm_fine');
    post(career, 'mm_fine', 'chief', { ar: `رصدنا أوامر غريبة في آخر ٥ دقايق على ${fl0.mmSym} وسعر إقفال مش طبيعي، وتتبعنا الاتفاق لحسابك. ده "تلاعب في سعر الإقفال". اتوقعت عليك غرامة ${fine.toLocaleString('en-US')} ج اتخصمت من حسابك البنكي، والملف اتحفظ بإنذار. المرة الجاية إحالة.`, en: `We traced unusual last-five-minute orders in ${fl0.mmSym} to a deal with you. That's marking the close. Fine: EGP ${fine.toLocaleString('en-US')}, with a warning. Next time it's a referral.` });
  }
  // life outside the screen: delayed consequences, then maybe a new event from this career's deck
  dueEvents(career, { post, nudge });
  drawEvent(career, { post, nudge }, career.story.chapter || 1);
  const rng = new RNG(`${career.seed}:chat:${career.dayIndex}`);
  const { plan, scenario } = dayPlan(career);
  const s = career.story, f = s.flags;
  const lr = career.results.at(-1);
  const prevDay = lr && lr.date === career.lastSessionDate ? lr : null;
  // family
  if (career.dayIndex === 0) post(career, 'fam0', 'family', { from: 'mom', ar: 'ربنا يوفقك يا حبيبي في الشغلانة الجديدة 🤲 ومتنساش اللي قلتلك عليه.', en: 'May God guide you in the new venture 🤲' });
  else if (rng.chance(0.5)) {
    const opts = [
      { from: 'dad', ar: `الدولار النهارده ${fmt(career.world.macro.usd, 2)} في البنك… أيام الـ ٧ جنيه كانت حلوة 😅`, en: `The dollar is ${fmt(career.world.macro.usd, 2)} today… 😅` },
      { from: 'sister', ar: 'بعتّلك ميم: "أنا بعد ما اشتريت السهم: 📈 / السهم بعد ما اشتريته: 📉" 😂😂', en: 'Meme: "me after buying: 📈 / the stock after I bought: 📉" 😂' },
      { from: 'mom', ar: 'عملت محشي النهارده، هتيجي تتغدى؟ 🍲', en: 'Made mahshi today, coming for lunch? 🍲' },
      { from: 'dad', ar: 'قريت في الجرنال إن الفايدة ممكن تتغير الشهر ده. خلي بالك من فلوسك.', en: 'Read the rates may change this month. Careful.' },
    ];
    post(career, 'fam', 'family', rng.pick(opts));
  }
  if (prevDay && rng.chance(0.6)) {
    post(career, 'mom_q', 'mom', {
      ar: prevDay.net >= 0 ? 'سمعت صوتك مبسوط امبارح 😊 كله تمام؟' : 'شكلك زعلان من امبارح… خسرت؟ طمني.', en: prevDay.net >= 0 ? 'You sounded happy yesterday 😊 all good?' : 'You seemed upset yesterday… did you lose?',
      choices: [{ id: 'mom_ok', ar: 'الحمد لله كله تمام', en: 'All good, thank God' }, { id: 'mom_honest', ar: prevDay.net >= 0 ? 'كسبت شوية بس لسه بتعلم' : 'خسرت شوية، بس فهمت غلطتي', en: 'Still learning' }],
    });
  }
  // uncle: gossip mirrors the café (sometimes true)
  if (plan.leak && rng.chance(0.35)) {
    const id = post(career, 'uncle_tip', 'uncle', { kind: 'voice', dur: rng.int(14, 48), ar: `🎤 (فويس) "اسمع… واحد صاحبي في مجلس إدارة ${nameOf(career, plan.leak)} قالي في حاجة كبيرة جاية. خش بكرة الصبح بدري قبل ما الكلام يطلع. ده كلام مش للنشر 🤫"`, en: `🎤 (voice) "A friend on ${plan.leak}'s board says something big is coming. Get in early before it\'s out 🤫"`, choices: [{ id: 'uncle_no', ar: 'ده معلومة داخلية يا عمو… مش هلمسه', en: 'That\'s inside info… I won\'t touch it' }, { id: 'uncle_yes', ar: 'تمام هلحق 😉', en: 'Got it 😉' }] });
    const m = career.phone.threads.uncle.find((x) => x.id === id); m.sym = plan.leak;
  } else if (rng.chance(0.3)) post(career, 'uncle_chat', 'uncle', { ar: rng.pick(['القهوة النهارده زحمة، كله بيتكلم عن الدولار ☕', 'متنساش تيجي القهوة، عندي كلام 😉', 'يا ابني السوق ده زي البطيخ… ماتعرفش جواه إيه غير لما تفتحه 🍉']), en: 'Café talk, as usual ☕' });
  // dealer pushes action
  if (career.paperwork.stage === 'active' && rng.chance(0.45)) {
    const sym = plan.pump || plan.fake || plan.guru || rng.pick(career.market.companies).symbol;
    post(career, 'dealer', 'dealer', { ar: `صباح الفل 🌹 ${sym} النهارده عليه طلب، ادخل واطلع في نفس اليوم ونعمل قرشين. أنفذلك؟`, en: `Morning 🌹 ${sym} has demand today, in and out. Shall I execute?`, choices: [{ id: 'dealer_no', ar: 'لا، مش بتداول على كلام', en: 'No, I don\'t trade on tips' }, { id: 'dealer_yes', ar: 'ماشي هشوف', en: 'OK I\'ll look' }] });
  }
  // Karim, the friend who follows the crowd
  if (rng.chance(0.4)) {
    const sym = plan.pump || plan.guru || plan.fake;
    if (sym) post(career, 'karim', 'karim', { ar: `يا معلم! الجروبات كلها بتتكلم عن ${sym} 🚀🚀 أنا هحط كل اللي معايا. أزود ولا إيه؟`, en: `Bro! Every group is talking about ${sym} 🚀 I\'m going all in. Should I?`, choices: [{ id: 'karim_wait', ar: 'استنى، شوف إفصاح رسمي الأول', en: 'Wait for an official disclosure' }, { id: 'karim_go', ar: 'زوّد يا وحش 🚀', en: 'Go for it 🚀' }] });
    else post(career, 'karim2', 'karim', { ar: rng.pick(['هو ليه السهم بينزل لما الشركة تعلن أرباح كويسة؟ 🤔', 'أنا قريت إن المضاربة حرام والاستثمار حلال… إيه الفرق بالظبط؟', 'شفت فيديو واحد بيقول هتبقى مليونير من البورصة في سنة 😂']), en: 'Karim asks a question.' });
  }
  // the VIP group: real signals for the real pump (the crew wants buyers when it sells)
  if (f.vip === 'join' && s.chapter <= 3) {
    if (plan.pump) {
      post(career, 'vip_sig', 'vip', { from: 'captain', ar: `🚨🚨 إشارة اليوم 🚨🚨\nالسهم: ${plan.pump}\nالدخول: من الفتح لحد ١١:٠٠\nالهدف: +٣٠٪ خلال أيام 🎯\nممنوع البيع قبل ما أقول ❌`, en: `🚨 Today\'s signal 🚨\n${plan.pump}\nEntry: open → 11:00\nTarget: +30% 🎯\nDon\'t sell until I say ❌` });
      f.vipSignals = [...(f.vipSignals || []), { day: career.dayIndex, symbol: plan.pump }];
    } else post(career, 'vip_wait', 'vip', { from: 'captain', ar: rng.pick(['النهارده مفيش إشارة، السوق مش جاهز. الصبر مفتاح الأرباح 💎', 'اللي كسب امبارح يقول الحمد لله في الجروب 🤲💰', 'تحضيرات لصاروخ كبير الأسبوع ده 🚀 خلوا السيولة جاهزة']), en: 'No signal today 💎' });
  }
  // work crew chat
  if (rng.chance(0.3)) post(career, 'work', 'work', { from: 'coworker', ar: rng.pick(['هو إنت اللي بتلعب بورصة؟ طب فهمني يعني إيه "ليميت أب" 😅', 'المدير بيقول هيستثمر المكافأة في سهم سمعه في الراديو 😂', 'حد فاهم ليه الدولار بيأثر على البورصة؟']), en: 'Your coworkers ask about the market.', choices: [{ id: 'work_explain', ar: 'أشرحلهم ببساطة', en: 'Explain simply' }, { id: 'work_brag', ar: 'أتفاخر بالصفقات 😎', en: 'Brag about trades 😎' }] });
  // the pressure call in the inspector's big case
  if (s.chapter === 4 && s.path === 'inspector' && !f.calledAt && career.dayIndex - s.chapterStart.day >= 1) {
    f.calledAt = career.dayIndex;
    post(career, 'pressure', 'unknown', { kind: 'voice', dur: 37, ar: '🎤 (مكالمة فايتة + فويس) "مساء الخير يا حضرة المفتش. الملف اللي عندك فيه اسم عيلة محترمة. الأحسن للكل إنه يتقفل… وإحنا بنعرف نشكر اللي بيفهم."', en: '🎤 (voice) "Good evening, inspector. That file has a respectable family\'s name. Best for everyone if it closes… and we know how to thank people who understand."', choices: [{ id: 'bury', ar: '🤐 هقفل الملف', en: '🤐 I\'ll close the file' }, { id: 'pursue', ar: '⚖️ الملف هيكمل', en: '⚖️ The file continues' }] });
  }
  // broker SMS: dividends and holdings
  const ent = career.market.entitlements.filter((e) => !e.paid && e.payDate === career.date);
  for (const e of ent) post(career, 'sms_div', 'broker', { ar: `[شركة السمسرة] سيتم صرف كوبون ${e.symbol} اليوم عن ${fmt(e.qty)} سهم.`, en: `[Broker] ${e.symbol} dividend paid today on ${fmt(e.qty)} shares.` });
  // Nadine, the mentor: a small lesson and a question every other session
  const nd = (f.nadine = f.nadine || { i: 0, right: 0 });
  if (career.dayIndex >= 1 && career.dayIndex % 2 === 1 && nd.i < NADINE.length) {
    const L = NADINE[nd.i];
    if (nd.i === 0) post(career, 'nad_hi', 'nadine', { ar: 'أهلًا! أنا نادين، صاحبة كريم من الجامعة 👋 بشتغل محللة في بنك استثمار. كريم قالي إنك بدأت في البورصة، فقلت أبعتلك كل كام يوم حاجة صغيرة مفيدة. مش توصيات — تفكير 😉', en: 'Hi! I\'m Nadine, an analyst. I\'ll send you small lessons every few days — thinking, not tips 😉' });
    post(career, 'nad', 'nadine', { ar: `${L.lesson}\n\n❓ ${L.q}`, en: L.q, choices: L.choices.map((c, j) => ({ id: `nad:${nd.i}:${j}`, ar: c, en: c })) });
    nd.i++;
  }
  // the doorman asks what everyone asks
  if (rng.chance(0.22)) {
    const q = rng.pick(BAWAB);
    post(career, 'bawab', 'bawab', { kind: q.voice ? 'voice' : 'text', dur: q.voice ? rng.int(9, 25) : null, ar: q.ar, en: 'The doorman asks about the market.', choices: [{ id: 'bawab_teach', ar: q.good, en: 'Explain honestly' }, { id: 'bawab_tip', ar: q.bad, en: 'Give him a tip' }] });
  }
  // the aunt and her gold
  if (rng.chance(0.15)) {
    const g = career.world.global?.px?.xau, u = career.world.macro.usd;
    const gram = g ? Math.round(g / 31.1035 * u * 0.875) : null;
    post(career, 'khala', 'khala', { ar: rng.pick([`حبيبي 😘 الجرام عيار ٢١ بقى ${gram ? fmt(gram) : 'غالي'} ج! أبيع الغوايش وأحطهم في البورصة زي ابن جارتنا؟`, 'يا حبيبي الست اللي في الجمعية بتقول هتعمل "جمعية دهب" كل واحدة تدفع ٥٠٠٠ والقرعة كل شهر… أدخل؟', 'سمعت إن الدهب هيقع ٣٠٪ الشهر الجاي، واحد في التليفزيون قال كده. أبيع؟']), en: 'Your aunt asks about her gold.', choices: [{ id: 'khala_calm', ar: 'متبيعيش على كلام، الدهب ادخار طويل، وقسّمي فلوسك', en: 'Don\'t sell on rumours; gold is long-term' }, { id: 'khala_push', ar: 'بيعي وهاتي الفلوس أنا أشغلهالك 😎', en: 'Sell and give me the money 😎' }] });
  }
  // the social feed
  buildFeed(career, cfg, plan, scenario, rng);
  return ev;
}

// ------------------------------------------------------------------ social network ("ساحة")
const COMMENTERS = ['أبو يوسف', 'Mido Stocks', 'هبة م.', 'Eslam Trader', 'أم ملك', 'Kareem 📈', 'محمود الصعيدي', 'Nada R.', 'Hany_88', 'مستثمر صبور', 'Sherif EGX', 'عبده موتة', 'Yara S.', 'Tamer'];
const HYPE_COMMENTS = ['🚀🚀🚀', 'دخلت 💪', 'الهدف كام يا كابتن؟', 'ربنا يكرمك يا ريس 🤲', 'شيّرت 👍', 'أنا مع الشلة ❤️', 'هو ده الكلام 🔥'];
const DOUBT_COMMENTS = ['مفيش إفصاح رسمي ليه؟ 🤔', 'نفس الكلام اتقال الشهر اللي فات ووقع', 'الحذر واجب يا جماعة', 'مين بيبيع لو كلنا بنشتري؟', 'ده تلاعب واضح'];
function comments(rng, hype) {
  const n = rng.int(2, 4);
  return Array.from({ length: n }, () => ({ who: rng.pick(COMMENTERS), text: rng.chance(hype ? 0.78 : 0.3) ? rng.pick(HYPE_COMMENTS) : rng.pick(DOUBT_COMMENTS), likes: rng.int(0, 60) }));
}
const PERSONA = {
  captain: { name: 'الكابتن سمير VIP 💰🚀', handle: '@captain_samir_vip', npc: 'captain', verified: false, followers: 186000 },
  hazem: { name: 'أسرار البورصة مع أ. حازم', handle: 'Hazem.Borsa.Secrets', npc: 'guru', followers: 412000 },
  nour: { name: 'نور | تحليل فني بهدوء', handle: 'Nour.Charts', npc: 'nour', followers: 38000 },
  bullnile: { name: 'Bull Nile 🐂', handle: '@BullNileEGX', npc: 'young', followers: 52000 },
  bearish: { name: 'الدب الحكيم 🐻', handle: '@WiseBearEG', npc: 'uncle', followers: 21000 },
  sada: { name: 'جريدة صدى البورصة 📰', handle: '@SadaBorsa', npc: 'kiosk', followers: 240000, verified: true },
  memes: { name: 'كوميكس البورصة 😂', handle: '@BorsaMemes', npc: 'young', followers: 690000 },
};
function buildFeed(career, cfg, plan, scenario, rng) {
  const so = career.social;
  if (so.feedDay === career.date) return;
  so.feedDay = career.date;
  const items = [];
  const add = (p) => items.push({ id: `${career.dayIndex}:${items.length}`, day: career.dayIndex, date: career.date, likes: rng.int(40, 2400), shares: rng.int(3, 400), ...p });
  if (plan.pump) add({ by: 'captain', hype: true, symbol: plan.pump, text: `🚨 تنبيه لكل المتابعين 🚨 سهم ${plan.pump} على وشك انفجار سعري 💥 شركة كبيرة داخلة على الخط 🤫 اللي هيفهم هيفهم… شير قبل ما يتمسح ⚠️`, comments: comments(rng, true) });
  if (plan.fake) add({ by: 'bullnile', hype: true, symbol: plan.fake, text: `🔥 خبر حصري: ${nameOf(career, plan.fake)} قربت تقفل عقد تصدير ضخم بالدولار 💵 (مصادري موثوقة 100%)`, comments: comments(rng, true) });
  if (plan.guru) add({ by: 'hazem', hype: true, symbol: plan.guru, text: '📢 بكرة الساعة ١٠:١٥ هنزل اسم سهم "صيد الأسبوع" 🎯 فعّلوا الجرس 🔔 (أنا مش ماسك أي حاجة فيه طبعًا 😇)', comments: comments(rng, true) });
  // honest analysis
  const pickC = rng.pick(career.market.companies);
  const d = dossier(pickC), r = ratios(pickC, d, pickC.price);
  add({ by: 'nour', hype: false, symbol: pickC.symbol, text: `${pickC.symbol}: مكرر ربحية ${r.pe ? r.pe.toFixed(1) : '—'} ومضاعف دفتري ${r.pb.toFixed(2)}${r.nde != null ? `، وصافي دين/حقوق ${r.nde.toFixed(2)}` : ''}. ${r.dy > 0.05 ? 'عائد توزيع محترم.' : 'التوزيعات ضعيفة.'} مش توصية — اقرا القوائم بنفسك 🙏`, comments: comments(rng, false) });
  // macro / paper
  const mac = career.world.macro;
  add({ by: 'sada', hype: false, text: `📰 عدد النهارده: الدولار ${fmt(mac.usd, 2)} ج، والتضخم السنوي ${(mac.inflation * 100).toFixed(1)}٪. ${mac.lastDecision && career.dayIndex - mac.decisionDay < 2 ? `المركزي ${mac.lastDecision === 'hike' ? 'رفع' : mac.lastDecision === 'cut' ? 'خفّض' : 'ثبّت'} الفايدة عند ${(mac.rate * 100).toFixed(2)}٪.` : ''} اشتري الجرنال من أقرب كشك.`, comments: comments(rng, false) });
  // mood of the crowd after yesterday
  const ix = career.world.indexHist;
  const chg = ix.length > 1 ? ix.at(-1).NX30 / ix.at(-2).NX30 - 1 : 0;
  add({ by: 'memes', hype: false, text: chg < -0.02 ? 'المؤشر امبارح: 📉📉📉\nأنا: "دي فرصة شراء" 🤡\nأنا بعدها بساعة: "دي فرصة شراء" 🤡🤡' : chg > 0.02 ? 'لما السوق يطلع ٢٪ وكل الناس تبقى "محللين" 😂📈' : rng.pick(['السهم وهو بيطلع: محدش شاريه\nالسهم في القمة: كل الجروبات 😂', 'أنا وأنا بحط وقف خسارة: 😎\nأنا وأنا بلغيه عشان "هيرجع": 🤡', 'الفرق بين المستثمر والمضارب؟ المستثمر بيخسر على مهله 😂']), comments: comments(rng, false) });
  if (scenario === 'black_day' || rng.chance(0.3)) add({ by: 'bearish', hype: false, text: rng.pick(['الأسواق بتطلع على السلالم وبتنزل في الأسانسير. خليك جاهز 🐻', 'لو مش فاهم إنت بتشتري إيه… إنت اللي بتتباع.', 'الكاش مركز. والصبر استراتيجية.']), comments: comments(rng, false) });
  // the player's own recent posts stay on top
  so.feed = [...so.feed.filter((p) => p.by === 'me' && career.dayIndex - p.day < 3), ...items].slice(0, 14);
}
export function likePost(career, id) { career.social.liked[id] = !career.social.liked[id]; }
export const COMMENT_CHOICES = [
  { id: 'warn', ar: '⚠️ مفيش إفصاح رسمي… خلّوا بالكم ده ممكن يكون تلاعب', en: '⚠️ No official disclosure… could be manipulation', fx: { ethics: 2, fame: 1 } },
  { id: 'hype', ar: '🚀🚀 دخلت!', en: '🚀🚀 I\'m in!', fx: { greed: 2 } },
  { id: 'ask', ar: '🤔 إيه مصدر الخبر؟', en: '🤔 What\'s the source?', fx: { knowledge: 1 } },
];
export function commentPost(career, id, choiceId) {
  const p = career.social.feed.find((x) => x.id === id);
  const c = COMMENT_CHOICES.find((x) => x.id === choiceId);
  if (!p || !c || p.myComment) return [];
  p.myComment = choiceId;
  p.comments = [...(p.comments || []), { who: 'me', text: c.ar, likes: 0 }];
  nudge(career, p.hype && choiceId === 'hype' ? { ...c.fx, ethics: -1 } : c.fx, 'comment');
  if (career.story.path === 'star') career.social.followers += choiceId === 'warn' ? 25 : 5;
  return [];
}
export function sharePost(career, id) {
  const p = career.social.feed.find((x) => x.id === id);
  if (!p || p.shared) return;
  p.shared = true; p.shares += 1;
  nudge(career, p.hype ? { ethics: -3, greed: 1, fame: 1 } : { fame: 1, knowledge: 1 }, 'share');
}
export const CALL_STYLES = {
  honest: { ar: 'تحليل هادي بالأرقام', en: 'Calm, numbers-based analysis' },
  hype: { ar: '🚀 بوست حماسي', en: '🚀 Hype post' },
};
/** Star path: publish a call on Saha. It's settled at the next close. */
export function postCall(career, { symbol, dir, style, text }) {
  const so = career.social;
  if (so.calls.some((c) => c.day === career.dayIndex && !c.settled && c.style !== 'paid')) return { ok: false, reason: 'ONE_A_DAY' };
  const c = career.market.companies.find((x) => x.symbol === symbol);
  if (!c) return { ok: false };
  so.calls.push({ day: career.dayIndex, symbol, dir, style, ref: c.price, settled: false });
  const body = text || (style === 'hype' ? `🚀🚀 ${symbol} ${dir === 'up' ? 'هيطير' : 'هيقع'}! متقولوش محدش قالكم 💰🔥` : `${symbol}: ${dir === 'up' ? 'شايفه أقل من قيمته' : 'شايفه أغلى من قيمته'} بناءً على القوائم. مش توصية.`);
  so.feed.unshift({ id: `me:${career.dayIndex}:${so.calls.length}`, by: 'me', day: career.dayIndex, date: career.date, symbol, hype: style === 'hype', text: body, likes: Math.round(so.followers * (style === 'hype' ? 0.08 : 0.03)), shares: Math.round(so.followers * (style === 'hype' ? 0.02 : 0.005)), comments: [] });
  if (style === 'hype') { nudge(career, { fame: 3, ethics: -4, greed: 2 }, 'hype_post'); so.followers = Math.round(so.followers * 1.06 + 60); }
  else nudge(career, { knowledge: 1, fame: 1 }, 'honest_post');
  return { ok: true };
}
function settleCalls(career) {
  const so = career.social;
  const out = [];
  for (const c of so.calls) {
    if (c.settled || c.day > career.dayIndex - 1) continue;
    const now = priceOf(career, c.symbol);
    if (!now || !c.ref) { c.settled = true; continue; }
    const ret = now / c.ref - 1;
    const right = c.dir === 'up' ? ret > 0.005 : ret < -0.005;
    let delta;
    if (c.style === 'paid') delta = Math.round(so.followers * 0.1);
    else if (c.style === 'hype') delta = right ? Math.round(so.followers * 0.18 + 250) : -Math.round(so.followers * 0.1);
    else delta = right ? Math.round(so.followers * 0.12 + 150) : -Math.round(so.followers * 0.03);
    so.followers = Math.max(50, so.followers + delta);
    c.settled = true; c.ret = ret; c.right = right; c.delta = delta;
    out.push(c);
  }
  career.mind.fame = clamp(Math.round(Math.log10(Math.max(10, so.followers)) * 18 - 30), career.mind.fame > 60 ? 40 : 0, 100);
  return out;
}

// ------------------------------------------------------------------ the economy
export function advanceWorld(career) {
  const w = career.world, m = w.macro;
  const rng = new RNG(`${career.seed}:world:${career.dayIndex}`);
  m.usd = Math.round(m.usd * (1 + rng.normal(0.0003, 0.0022)) * 100) / 100;
  m.nextCPI -= 1;
  if (m.nextCPI <= 0) { m.nextCPI = 5; m.prevInflation = m.inflation; m.inflation = clamp(Math.round((m.inflation + rng.normal(-0.002, 0.006)) * 1000) / 1000, 0.04, 0.4); }
  m.nextCBE -= 1;
  if (m.nextCBE <= 0) {
    m.nextCBE = 10;
    const real = m.rate - m.inflation;
    const trend = m.inflation - (m.prevInflation ?? m.inflation);
    let dec = 'hold';
    if (real > 0.09 && trend <= 0) dec = 'cut';
    else if (trend > 0.004 || real < 0.03) dec = 'hike';
    else if (rng.chance(0.25)) dec = rng.pick(['cut', 'hike']);
    const bp = dec === 'cut' ? -rng.pick([0.01, 0.0125, 0.02]) : dec === 'hike' ? rng.pick([0.01, 0.0125, 0.02]) : 0;
    m.rate = Math.round((m.rate + bp) * 10000) / 10000;
    m.lastDecision = dec; m.decisionDay = career.dayIndex; m.lastBp = bp;
    // markets react next session
    if (dec === 'hike' && rng.chance(0.45)) w.forced[career.dayIndex + 1] = w.forced[career.dayIndex + 1] || 'black_day';
    if (dec === 'cut' && rng.chance(0.5)) w.forced[career.dayIndex + 1] = w.forced[career.dayIndex + 1] || 'euphoria';
    career.journal.push({ date: career.date, kind: 'macro', ar: `البنك المركزي ${dec === 'hike' ? 'رفع' : dec === 'cut' ? 'خفّض' : 'ثبّت'} الفايدة ${bp ? `${Math.abs(bp * 100).toFixed(2)}٪ ` : ''}إلى ${(m.rate * 100).toFixed(2)}٪.`, en: `Central bank ${dec}: ${(m.rate * 100).toFixed(2)}%.` });
  }
  initGlobal(career);
  advanceGlobal(career);
}

// ------------------------------------------------------------------ evening: the story reacts to the day
/**
 * Call after finishDay/skipDay. info: { report, traded }. Returns UI events:
 * { type:'ending', id } · { type:'chapter', ch } · { type:'calls', calls } · { type:'mind', applied }
 */
export function evening(career, cfg, { report = null, traded = false } = {}) {
  initStory(career);
  const ev = [];
  const s = career.story, f = s.flags;
  career.lastSessionDate = career.lastSessionDate || null;
  // the world moves (and the wallet with it: report the overnight change so gains are visible)
  const walletBefore = career.assets ? walletPnl(career) : null;
  advanceWorld(career);
  if (career.assets) for (const e of settleAssets(career)) ev.push({ ...e, type: 'asset', type2: e.type });
  if (walletBefore && walletBefore.value > 1) {
    const after = walletPnl(career);
    const delta = Math.round((after.pnl - walletBefore.pnl) * 100) / 100;
    career.assets.lastMove = { day: career.dayIndex, delta, value: after.value, pnl: after.pnl };
    if (Math.abs(delta) >= 1) ev.push({ type: 'asset', type2: 'wallet_move', delta, value: after.value, pnl: after.pnl });
  }
  career.world.indexHist.push({ day: career.dayIndex, ...career.market.indexLevels });
  if (career.world.indexHist.length > 400) career.world.indexHist.shift();
  // the mind learns from the day
  const fl = (k) => (report?.flags || []).filter((x) => x.key === k).length;
  const d = {};
  const add = (k, v) => { d[k] = (d[k] || 0) + v; };
  if (traded) {
    if (fl('OVERTRADING')) add('discipline', -6);
    if (fl('FOMO_POST') || fl('CHASED_LIMIT_UP')) { add('greed', 4); add('discipline', -3); }
    if (fl('BOUGHT_FAKE_RUMOR') || fl('BOUGHT_DISTRIBUTION') || fl('BOUGHT_GURU_DUMP')) { add('greed', 3); add('knowledge', -1); }
    if (fl('PANIC_SELL')) { add('nerve', -5); add('discipline', -2); }
    if (fl('AVERAGING_DOWN')) { add('nerve', 2); add('discipline', -2); }
    if (fl('SOLD_INTO_HYPE') || fl('READ_THE_TAPE')) { add('knowledge', 3); add('nerve', 2); }
    if (fl('AVOIDED_TRAPS')) add('discipline', 2);
    if (fl('MARGIN_CALL') || fl('FORCED_LIQUIDATION')) { add('nerve', -6); add('greed', 3); }
    if (['A', 'S'].includes(report?.scores?.grade)) add('discipline', 2);
  } else add('discipline', 1);
  if ((career.lastRead || []).length) add('knowledge', Math.min(4, career.lastRead.length * 2));
  // trading on the uncle's inside tip
  const fills = career.lastFills || [];
  if (f.insiderTip && fills.some((x) => x.side === 'BUY' && x.symbol === f.insiderTip)) { add('ethics', -8); add('greed', 3); f.insiderTraded = (f.insiderTraded || 0) + 1; post(career, 'warn_letter', 'broker', { ar: `[إدارة الالتزام] رصدنا عمليات شراء على ${f.insiderTip} قبل إفصاح جوهري. برجاء العلم بأن التداول بناءً على معلومات داخلية جريمة. قد يتم طلب بياناتك من الهيئة.`, en: `[Compliance] We flagged buys in ${f.insiderTip} before a material disclosure. Insider trading is a crime.` }); }
  if (f.insiderTip) delete f.insiderTip;
  const applied = nudge(career, d, 'day');
  if (Object.keys(applied).length) ev.push({ type: 'mind', applied });
  // story bookkeeping for the chapters
  const pumpSyms = (career.lastStories || []).filter((x) => ['pump_dump', 'fake_rumor', 'scalping'].includes(x.type)).map((x) => x.symbol);
  const boughtPumps = fills.filter((x) => x.side === 'BUY' && pumpSyms.includes(x.symbol)).length;
  f.boughtPumps = (f.boughtPumps || 0) + boughtPumps;
  if (s.chapter === 2) {
    f.boughtPumpsCh2 = (f.boughtPumpsCh2 || 0) + boughtPumps;
    if (f.vip === 'join') {
      const sig = (f.vipSignals || []).map((x) => x.symbol);
      const pnl = fills.filter((x) => sig.includes(x.symbol)).reduce((a, x) => a + (x.side === 'SELL' ? x.realized : (x.close - x.price) * x.qty), 0);
      f.vipPnl = (f.vipPnl || 0) + pnl;
    }
  }
  if (s.chapter === 4 && s.path === 'investor' && (f.crashDays || []).includes(career.dayIndex - 1)) {
    f.crashBuys = (f.crashBuys || 0) + fills.filter((x) => x.side === 'BUY').length;
    f.crashSells = (f.crashSells || 0) + fills.filter((x) => x.side === 'SELL' && x.realized < 0).length;
    if (fl('FORCED_LIQUIDATION')) f.liquidated = true;
    if (career.dayIndex - 1 === f.crashDays.at(-1)) f.testResolved = true;
  }
  if (s.chapter === 4 && s.path === 'inspector' && f.bigCaseDone) f.testResolved = true;
  // star path: settle calls
  const settled = settleCalls(career);
  if (settled.length) ev.push({ type: 'calls', calls: settled });
  // chapter checks
  if (!s.final) {
    const w = wealth(career, cfg);
    if (career.paperwork.stage === 'active' && w < career.startWealth * ({ easy: 0.25, normal: 0.3, hard: 0.4, legend: 0.5 }[career.difficulty] ?? 0.3)) {
      s.outcomes.push({ ch: s.chapter, id: 'end_broke', day: career.dayIndex, date: career.date });
      s.final = 'end_broke';
      ev.push({ type: 'ending', id: 'end_broke' });
      return ev;
    }
    const elapsed = career.dayIndex - s.chapterStart.day;
    let done = false;
    if (s.chapter === 1) done = (career.results.length >= rules(career).ch1 && career.paperwork.stage === 'active') || elapsed >= chapterLen(career, 1);
    if (s.chapter === 2) done = f.vipAnswered && elapsed >= chapterLen(career, 2);
    if (s.chapter === 3 && s.path) { const p = chapterProgress(career, cfg); done = p.pct >= 1 || elapsed >= chapterLen(career, 3); }
    if (s.chapter === 4) done = f.testResolved && elapsed >= 2;
    if (s.chapter === 5) {
      const p = chapterProgress(career, cfg);
      const big = { investor: 'end_fund', star: 'end_tv', inspector: 'end_chief' }[s.path];
      const need = examGate(career, big);
      if (p.pct >= 1 && need && !f.examNag) {
        f.examNag = true;
        post(career, 'exam_need', s.path === 'inspector' ? 'chief' : 'analyst', { ar: `وصلت للهدف 👏 بس عشان ${ENDINGS[big].ar} لازم رخصة المستوى ${arN(need)} على الأقل. الامتحانات في بيت الأبحاث — عندك لحد آخر المرحلة.`, en: `Goal reached 👏 but ${ENDINGS[big].en} needs at least licence level ${need}. Exams are at the research house — you have until the chapter ends.` });
      }
      done = (p.pct >= 1 && !need) || elapsed >= chapterLen(career, 5);
    }
    if (s.chapter === 3 && done) { s.outcomes.push({ ch: 3, id: null, path: s.path, day: career.dayIndex }); ev.push(...startChapter(career, cfg, 4)); }
    else if (done) ev.push(...resolveChapter(career, cfg));
  }
  return ev;
}

/** Called by the UI after a case is graded (inspector path bookkeeping). */
export function onCase(career, result, { big = false } = {}) {
  initStory(career);
  const f = career.story.flags;
  f.wrongful = (f.wrongful || 0) + (result.wrongful || 0);
  nudge(career, result.correct ? { knowledge: 3, ethics: 2 } : { knowledge: 1 }, 'case');
  if (result.wrongful) nudge(career, { ethics: -3 * result.wrongful }, 'wrongful');
  if (big) f.bigCaseDone = true;
}

// ------------------------------------------------------------------ the press
const PAPER = { ar: 'صدى البورصة', en: 'Sada El Borsa' };
const OPINIONS = [
  ['الشهادة ولا السهم؟', 'العائد الحقيقي = العائد ناقص التضخم. لو الشهادة بتدي أقل من التضخم، إنت بتخسر بهدوء. والسهم ممكن يخسرك بسرعة. الحل مش في الاتنين — الحل في إنك تفهم كل واحد بيعمل إيه.'],
  ['خطورة "شير قبل ما يتمسح"', 'أي خبر بيطلب منك تستعجل هو خبر عايزك متفكرش. الإفصاحات الرسمية مبتتمسحش.'],
  ['الدين بالدولار', 'شركة إيراداتها بالجنيه وديونها بالدولار بتدفع تمن كل تعويم مرتين: مرة في الفوايد ومرة في فروق العملة.'],
  ['ليه السهم وقع بعد أرباح قياسية؟', 'السوق بيسعّر التوقعات مش الماضي. لو الكل كان مستني ٣٠٪ نمو وطلع ٢٠٪، ده "خيبة أمل" حتى لو رقم قياسي.'],
  ['المارجن مش فلوسك', 'السلفة بتكبّر المكسب والخسارة سوا، وفي الأزمات شركة السمسرة بتبيع قبل ما تلحق تفكر.'],
  ['التوزيعات مش هدية', 'يوم الاستحقاق السعر بينزل بقيمة الكوبون تقريبًا. القيمة اتنقلت من السهم لجيبك، ناقص الضريبة.'],
  ['التداول اليومي والعمولة', 'عمولة صغيرة × عشرين صفقة × أيام السنة = رقم يخوّف. احسب قبل ما تضغط.'],
];
const ADS = [
  ['📣 كورس "مليونير البورصة في ٣ أيام" — ١٩٩٩ ج بس!', 'الإعلان ده مثال على "الوعود المستحيلة". محدش بيبيع سر الثراء بـ ٢٠٠٠ جنيه.'],
  ['🏦 شهادات بنك الدلتا: عائد ثابت كل شهر', 'إعلان بنكي — قارن العائد بالتضخم.'],
  ['📱 أبلكيشن "تريد برو": عمولة صفر!*', '*النجمة دي فيها مصاريف تانية. اقرا الشروط.'],
  ['🏠 شقة بمقدم ٥٪ وقسط على ١٠ سنين', 'العقار بيتنافس مع البورصة على فلوس الناس.'],
];
/** The morning paper, built from yesterday's real session and today's calendar. */
export function dailyPaper(career, cfg) {
  initStory(career);
  const m = career.market, w = career.world, mac = w.macro;
  const rng = new RNG(`${career.seed}:paper:${career.dayIndex}`);
  const ix = w.indexHist;
  const prevIx = ix.at(-2), lastIx = ix.at(-1);
  const ixChg = prevIx && lastIx ? lastIx.NX30 / prevIx.NX30 - 1 : 0;
  const rows = m.companies.map((c) => { const h = m.history[c.symbol] || []; const prev = h.at(-2) ?? c.price; return { s: c.symbol, name: c.name_ar, p: c.price, ch: prev ? c.price / prev - 1 : 0, sector: c.sector_ar }; });
  const up = [...rows].sort((a, b) => b.ch - a.ch), adv = rows.filter((r) => r.ch > 0.0005).length, dec = rows.filter((r) => r.ch < -0.0005).length;
  const stories = career.lastStories || [];
  const manip = stories.find((x) => x.truth === 'manipulation');
  const leak = stories.find((x) => x.type === 'real_leak');
  const { plan } = dayPlan(career);
  const recentCBE = mac.lastDecision && career.dayIndex - mac.decisionDay <= 1;
  let headline, sub;
  if (career.dayIndex === 0 || !lastIx) { headline = 'البورصة تفتح أبوابها لأسبوع جديد وسط ترقب للفايدة والدولار'; sub = 'المستثمرون الأفراد يسيطرون على التعاملات… والأجانب في وضع المراقبة'; }
  else if (ixChg <= -0.03) { headline = `السوق ينزف: المؤشر الرئيسي يفقد ${(Math.abs(ixChg) * 100).toFixed(1)}٪ في جلسة واحدة`; sub = `${dec} سهم في الأحمر مقابل ${adv} فقط في الأخضر، وموجة بيع عنيفة من الأفراد`; }
  else if (recentCBE && mac.lastDecision !== 'hold') { headline = `المركزي ${mac.lastDecision === 'hike' ? 'يرفع' : 'يخفض'} الفايدة إلى ${(mac.rate * 100).toFixed(2)}٪`; sub = mac.lastDecision === 'hike' ? 'المحللون: ضغط على الأسهم وتفضيل للشهادات وأذون الخزانة' : 'المحللون: دعم لأسهم العقارات والبنوك وشهية أعلى للمخاطرة'; }
  else if (leak) { headline = `رسميًا: عرض استحواذ على ${leak.symbol} بعد إيقاف السهم`; sub = 'تساؤلات عن تحركات غير طبيعية في السهم قبل الإفصاح بساعات'; }
  else if (manip) { headline = `الرقابة تفحص تعاملات سهم ${manip.symbol} بعد صعود حاد ثم انهيار`; sub = 'مصادر: حسابات مرتبطة ونشاط مكثف على جروبات التواصل الاجتماعي'; }
  else if (ixChg >= 0.02) { headline = `المؤشر يقفز ${(ixChg * 100).toFixed(1)}٪ بدعم من ${up[0].name}`; sub = `${adv} سهم في الأخضر وقيم تداول أعلى من المتوسط`; }
  else { headline = `المؤشر ${ixChg >= 0 ? 'يربح' : 'يخسر'} ${(Math.abs(ixChg) * 100).toFixed(2)}٪ في جلسة ${Math.abs(ixChg) < 0.005 ? 'هادئة' : 'متذبذبة'}`; sub = `الأعلى ارتفاعًا ${up[0].s} (${pc(up[0].ch)}) والأكثر تراجعًا ${up.at(-1).s} (${pc(up.at(-1).ch)})`; }
  const corp = [];
  for (const dv of m.dividends) {
    if (dv.exDate === career.date) corp.push(`${dv.symbol}: اليوم أول يوم تداول "بدون كوبون" (${dv.dps} ج للسهم). السعر المرجعي اتعدّل.`);
    else if (dv.exDate > career.date && dv.announced <= career.date) corp.push(`${dv.symbol}: آخر يوم شراء للاستحقاق قبل ${dv.exDate}، والكوبون ${dv.dps} ج.`);
  }
  for (const s2 of plan.earnings) corp.push(`${s2}: مجلس الإدارة يجتمع اليوم لاعتماد القوائم المالية — النتائج متوقعة خلال الجلسة.`);
  const rumors = [];
  if (plan.fake && rng.chance(0.6)) rumors.push({ text: `تتردد أنباء — لم نتمكن من تأكيدها — عن صفقة تصدير كبيرة لشركة ${nameOf(career, plan.fake)}. الشركة لم تصدر أي إفصاح.`, truth: 'false' });
  if (plan.leak && rng.chance(0.4)) rumors.push({ text: `مصادر مصرفية: صندوق إقليمي يدرس الاستحواذ على حصة في ${nameOf(career, plan.leak)}. لا تعليق من الشركة.`, truth: 'true' });
  if (plan.block && rng.chance(0.5)) rumors.push({ text: `مراجعة دورية لمؤشر عالمي ترفع وزن ${plan.block} — صناديق المؤشرات قد تنفذ مشتريات اليوم.`, truth: 'true' });
  const rnd = rng.pick(m.companies);
  rumors.push({ text: `يقال إن ${rnd.name_ar} تدرس زيادة رأس المال… والخبر يتكرر كل شهر تقريبًا.`, truth: 'noise' });
  const op = OPINIONS[(career.dayIndex * 3) % OPINIONS.length];
  const ad = rng.pick(ADS);
  return {
    name: PAPER, issue: 4210 + career.dayIndex, date: career.date, price: 5,
    headline, sub,
    wrap: !lastIx || !prevIx ? `أول جلسة ليك في السوق: المؤشر الرئيسي NX30 عند ${fmt(m.indexLevels.NX30 ?? 0, 2)} نقطة قبل الفتح. ${m.companies.length} شركة مقيدة في ${new Set(m.companies.map((c) => c.sector_ar)).size} قطاع. الأفراد المصريون بيسيطروا على أغلب التعاملات.` : `أنهى المؤشر الرئيسي NX30 تعاملات أمس ${ixChg >= 0 ? 'مرتفعًا' : 'متراجعًا'} ${(Math.abs(ixChg) * 100).toFixed(2)}٪ ليغلق عند ${lastIx ? fmt(lastIx.NX30, 2) : '—'} نقطة. ارتفع ${adv} سهمًا وتراجع ${dec}. سيطر الأفراد المصريون على التعاملات كالعادة.`,
    gainers: lastIx && prevIx ? up.slice(0, 3) : [], losers: lastIx && prevIx ? up.slice(-3).reverse() : [],
    revealed: stories.filter((x) => x.symbol && x.truth).slice(0, 3).map((x) => ({ s: x.symbol, title: x.title_ar, truth: x.truth })),
    corp, rumors: rumors.slice(0, 3),
    opinion: { title: op[0], body: op[1], by: 'د. سلمى — بيت الخبرة' },
    macro: { rate: mac.rate, inflation: mac.inflation, usd: mac.usd, gold: mac.gold, next: mac.nextCBE },
    table: rows,
    ad,
    weekly: career.dayIndex > 0 && career.dayIndex % 5 === 0,
  };
}

const LESSONS = [
  ['يعني إيه مكرر الربحية (P/E)؟', 'السعر ÷ ربحية السهم. لو ١٠ يبقى إنت بتدفع ١٠ جنيه في كل جنيه ربح سنوي. رقم قليل ممكن يبقى فرصة… أو تحذير إن الأرباح مش هتكمل.'],
  ['الحدود السعرية والإيقاف', 'لكل سهم حد أعلى وأدنى في الجلسة. لما السهم يلزق في الحد، ده مش دليل إنه "قوي" — ساعات ده شغل شلة.'],
  ['التسوية T+1', 'لما تبيع، الفلوس تقدر تشتري بيها فورًا، بس متتسحبش غير بعد التسوية.'],
  ['المعلومات الداخلية', 'أي معلومة جوهرية مش منشورة رسميًا ممنوع تتداول عليها — حتى لو جاتلك من قريبك.'],
  ['التنويع', 'متحطش كل فلوسك في سهم واحد. ولا في قطاع واحد. ولا في يوم واحد.'],
  ['التدفق النقدي الحر', 'الأرباح ممكن تتجمّل محاسبيًا، الكاش صعب. شركة بتكسب على الورق ومش بتولّد كاش = علامة استفهام.'],
];
/** The weekly magazine (every 5 sessions): the week in numbers and a league table of investors. */
export function weeklyMag(career, cfg) {
  initStory(career);
  const m = career.market, ix = career.world.indexHist;
  const n = 5;
  const wk = (sym) => { const h = m.history[sym] || []; return h.length > n ? h.at(-1) / h.at(-1 - n) - 1 : 0; };
  const rows = m.companies.map((c) => ({ s: c.symbol, name: c.name_ar, ch: wk(c.symbol) })).sort((a, b) => b.ch - a.ch);
  const ixW = ix.length > n ? ix.at(-1).NX30 / ix.at(-1 - n).NX30 - 1 : 0;
  const league = leagueTable(career, cfg);
  const lesson = LESSONS[Math.floor(career.dayIndex / 5) % LESSONS.length];
  return { name: { ar: 'الأسبوع المالي', en: 'The Financial Week' }, issue: Math.floor(career.dayIndex / 5), date: career.date, price: 15, ixW, best: rows.slice(0, 3), worst: rows.slice(-3).reverse(), league, lesson };
}
/** How the player compares with typical investors since the career started. */
export function leagueTable(career, cfg) {
  const m = career.market, h = m.history;
  const days = Math.max(0, (h[m.companies[0].symbol] || []).length - 1);
  const ret = (sym, from = 0) => { const x = h[sym] || []; return x.length > from + 1 ? x.at(-1) / x[from] - 1 : 0; };
  const ix = career.world.indexHist;
  const ixRet = ix.length > 1 ? ix.at(-1).NX30 / ix[0].NX30 - 1 : 0;
  // Dr. Salma: five cheapest-by-book profitable companies at the start, held
  const start = m.companies.map((c) => ({ c, p0: (h[c.symbol] || [c.price])[0] }));
  const value = start.filter((x) => x.c.fundamentals.roe > 0.1).sort((a, b) => a.p0 / a.c.fundamentals.bvps - b.p0 / b.c.fundamentals.bvps).slice(0, 5);
  const valueRet = value.length ? value.reduce((s, x) => s + ret(x.c.symbol), 0) / value.length : 0;
  // Uncle Fathi chases last week's top gainer every 5 sessions
  let uncle = 1;
  for (let d = 5; d + 5 <= days; d += 5) {
    const best = m.companies.map((c) => ({ s: c.symbol, r: (h[c.symbol][d] || 1) / (h[c.symbol][d - 5] || 1) - 1 })).sort((a, b) => b.r - a.r)[0];
    uncle *= (h[best.s][d + 5] || 1) / (h[best.s][d] || 1);
  }
  // Karim buys whatever was hyped
  const hyped = [...new Set((career.story?.flags?.vipSignals || []).map((x) => x.symbol).concat((career.lastStories || []).filter((x) => x.truth === 'manipulation').map((x) => x.symbol)))];
  const karimRet = hyped.length ? hyped.reduce((s, x) => s + ret(x, Math.max(0, (h[x] || []).length - 4)), 0) / hyped.length - 0.04 : -0.02;
  const cert = 0.18 * days / 250;
  const me = wealth(career, cfg) / career.startWealth - 1;
  const rows = [
    { id: 'me', ar: career.player.name + ' (إنت)', en: career.player.name + ' (you)', ret: me },
    { id: 'index', ar: 'صندوق مؤشر NX30', en: 'NX30 index fund', ret: ixRet },
    { id: 'analyst', ar: 'د. سلمى — قيمة', en: 'Dr. Salma — value', ret: valueRet },
    { id: 'uncle', ar: 'عمو فتحي — مطارد الصاعد', en: 'Uncle Fathi — chaser', ret: uncle - 1 - days * 0.0012 },
    { id: 'young', ar: 'كريم — ورا الجروبات', en: 'Karim — follows groups', ret: karimRet },
    { id: 'teller', ar: 'شهادة بنكية ١٨٪', en: 'Bank certificate 18%', ret: cert },
  ];
  return rows.sort((a, b) => b.ret - a.ret);
}

// ------------------------------------------------------------------ TV studio quiz (star path)
export const QUIZ = [
  { q: 'سهم طلع ٣ أيام ليميت أب من غير أي إفصاح رسمي، وكل الجروبات بتتكلم عنه. ده غالبًا…', a: ['فرصة لازم أدخلها', 'علامة على تلاعب محتمل', 'دليل إن الشركة كويسة'], ok: 1 },
  { q: 'يوم "بدون كوبون" سعر السهم بيعمل إيه عادة؟', a: ['بيطلع بقيمة الكوبون', 'بينزل تقريبًا بقيمة الكوبون', 'مبيتأثرش'], ok: 1 },
  { q: 'شركة ديونها بالدولار وإيراداتها بالجنيه. التعويم…', a: ['بيفيدها', 'بيضرها', 'ملوش علاقة'], ok: 1 },
  { q: 'بعت أسهم النهارده. أقدر أسحب الفلوس للبنك إمتى؟', a: ['فورًا', 'بعد التسوية', 'بعد شهر'], ok: 1 },
  { q: 'قريبك في مجلس الإدارة قالك إن في عرض استحواذ جاي. تعمل إيه؟', a: ['أشتري بسرعة', 'مقربش من السهم لحد الإفصاح', 'أقول لأصحابي'], ok: 1 },
  { q: 'مكرر ربحية ٤ وديون ضخمة متأخرة السداد. السهم…', a: ['رخيص أكيد', 'ممكن يكون رخيص لسبب', 'لازم أشتريه'], ok: 1 },
  { q: 'المارجن بيعمل إيه؟', a: ['بيكبّر المكسب بس', 'بيكبّر المكسب والخسارة', 'بيقلل المخاطرة'], ok: 1 },
  { q: 'التدفق النقدي من التشغيل سالب ٣ سنين وصافي الربح موجب. ده…', a: ['عادي جدًا', 'علامة استفهام على جودة الأرباح', 'معناه إن الشركة ممتازة'], ok: 1 },
];
export function tvQuiz(career) {
  const rng = new RNG(`${career.seed}:quiz:${career.dayIndex}`);
  const qs = [...QUIZ];
  for (let i = qs.length - 1; i > 0; i--) { const j = rng.int(0, i); [qs[i], qs[j]] = [qs[j], qs[i]]; }
  return qs.slice(0, 3);
}
export function tvResult(career, correct) {
  const so = career.social;
  const gain = Math.round(so.followers * (0.05 + correct * 0.07) + correct * 400);
  so.followers += correct >= 2 ? gain : -Math.round(so.followers * 0.03);
  nudge(career, correct >= 2 ? { fame: 4, knowledge: 2 } : { fame: 1, nerve: -2 }, 'tv');
  career.story.flags.tvDay = career.dayIndex;
  return correct >= 2 ? gain : -Math.round(so.followers * 0.03);
}

// ------------------------------------------------------------------ endings gallery (persists across careers)
export const ENDINGS_KEY = 'machiavelli.endings.v1';
export function unlockEnding(storage, id, name) {
  let g = {};
  try { g = JSON.parse(storage.getItem(ENDINGS_KEY) || '{}'); } catch { g = {}; }
  if (!g[id]) g[id] = { at: new Date().toISOString().slice(0, 10), name };
  storage.setItem(ENDINGS_KEY, JSON.stringify(g));
  return g;
}
export function endingsGallery(storage) { try { return JSON.parse(storage.getItem(ENDINGS_KEY) || '{}'); } catch { return {}; } }

// ------------------------------------------------------------------ calling a company (research house)
/** Investor relations call. On the day a real takeover leaks, a careless IR officer may slip. */
export function irCall(career, sym) {
  initStory(career);
  const f = career.story.flags;
  const key = `${career.dayIndex}:${sym}`;
  f.irCalls = f.irCalls || {};
  if (f.irCalls[key]) return { slip: f.irCalls[key] === 'slip', again: true };
  const { plan } = dayPlan(career);
  const slip = plan.leak === sym && new RNG(`${career.seed}:ir:${key}`).chance(0.65);
  f.irCalls[key] = slip ? 'slip' : 'clean';
  if (slip) f.insiderTip = sym; // trading on it today is insider trading (see evening)
  return { slip, again: false };
}
/** What the player does with an IR slip: 'report' clears it with credit, 'ignore' keeps hands clean. */
export function tipDecision(career, sym, choice) {
  const f = career.story.flags;
  if (choice === 'report') { delete f.insiderTip; nudge(career, { ethics: 6, knowledge: 2 }, 'tip_report'); career.xp += 30; post(career, 'tip_thanks', 'chief', { ar: `وصلنا بلاغك عن ${sym}. السهم هيتراقب النهارده، والشركة هيتطلب منها إفصاح فوري. شكرًا — ده بالظبط اللي بيحمي صغار المستثمرين.`, en: `Got your report on ${sym}. We'll watch it today and ask for an immediate disclosure. Thank you.` }); }
  else if (choice === 'ignore') nudge(career, { discipline: 2 }, 'tip_ignore');
  else nudge(career, { greed: 3 }, 'tip_keep');
}
/** Market-maker call. Some sessions, an illiquid stock's market maker offers to "help" your close. */
export function mmCall(career, sym, holds) {
  initStory(career);
  const f = career.story.flags;
  if (f.mmOffer || !holds || career.story.chapter < 2) return { offer: false };
  const offer = new RNG(`${career.seed}:mm:${career.dayIndex}:${sym}`).chance(0.45);
  return { offer, fee: 3000 };
}
export function mmDecision(career, sym, choice) {
  const f = career.story.flags;
  f.mmOffer = choice; f.mmSym = sym;
  if (choice === 'accept') { career.wallet = Math.max(0, career.wallet - 3000); nudge(career, { ethics: -15, greed: 6 }, 'mm_accept'); f.mmFine = career.dayIndex + 2; }
  if (choice === 'refuse') nudge(career, { discipline: 3, ethics: 3 }, 'mm_refuse');
  if (choice === 'report') { nudge(career, { ethics: 8, knowledge: 2 }, 'mm_report'); career.xp += 40; post(career, 'mm_thanks', 'chief', { ar: `بلاغك عن عرض صانع السوق على ${sym} مهم جدًا. صانع السوق ليه امتيازات مقابل التزامات — مش عشان يرسم أسعار. اتفتح تحقيق.`, en: `Your report about the market maker in ${sym} matters. An investigation is open.` }); }
}
