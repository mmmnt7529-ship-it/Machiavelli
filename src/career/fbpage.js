// The official Facebook-style *page* of the game, "ميكافيلي البورصة", on the in-game phone (📘 tab).
// Unlike the groups (where anyone posts), the page is run by the game's own team: a morning brief built
// from the real overnight world, yesterday's session wrap with the real movers, a rumour fact-check on
// the stock the day's script is planting a story in (the verdict is revealed the next day), a lesson
// card, a poll, a daily quiz, a follower's story and a meme. Every post has reactions, comment threads
// from fictional followers with the page's replies, and the player can react, comment, vote, answer and
// share. The page also has a Messenger inbox with quick answers.
// All people and numbers are fictional; posts are deterministic per (career seed, session).

import { RNG, hashSeed } from '../engine/rng.js';
import { dayPlan } from './career.js';

const fmt = (x, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const pc = (x, d = 1) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}٪`;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const PAGE = {
  name: 'ميكافيلي البورصة', handle: '@Machiavelli.Bourse', category: 'تعليم مالي · لعبة تداول',
  about: 'صفحة اللعبة الرسمية. بنعلّمك تقرا السوق: الإفصاحات، القوائم، الفوليوم، والنفسية. مفيش توصيات مدفوعة، مفيش "قنوات VIP"، مفيش إدارة محافظ. أي حد بيكلمك باسمنا ويطلب فلوس = نصاب.',
  motto: '«السوق لعبة قوة ومعلومات ونفسية. اللي يفهم لعبة غيره يكسب.»',
  founded: '٢٠٢٤', responseTime: 'بيرد عادةً خلال ساعة',
  baseFollowers: 248000, baseLikes: 231000,
};

export const REACTIONS = { like: '👍', love: '❤️', haha: '😂', wow: '😮', sad: '😢', angry: '😡' };
export const REACTION_AR = { like: 'أعجبني', love: 'أحببته', haha: 'هههه', wow: 'واو', sad: 'أحزنني', angry: 'أغضبني' };

const FOLLOWERS = ['محمد السيد', 'آية عبد الرحمن', 'Ahmed Fathy', 'كريم الشافعي', 'منة الله حسن', 'Omar Stocks', 'حاج عبد الستار', 'نرمين سامي', 'Mostafa Elgendy', 'أبو مريم', 'ريهام فاروق', 'Youssef Trader', 'سيد البحيري', 'Nada Khaled', 'خالد أبو النجا', 'إسراء محمود', 'Mahmoud Ragab', 'أم عمر', 'زياد التوني', 'Salma Adel', 'عم صابر', 'Hossam Eldin', 'مريم جمال', 'تامر شوقي', 'Basma Ali', 'أحمد البلتاجي', 'Fady Nabil', 'شريف الدسوقي', 'هالة يسري', 'عبده المنياوي'];

// ------------------------------------------------------------------ content pools
export const PAGE_LESSONS = [
  { title: 'الفرق بين الإفصاح والإشاعة', icon: '📢', points: ['الإفصاح بيتنشر على شاشة البورصة وموقع الشركة، فيه توقيع ومسؤولية قانونية.', 'الإشاعة بتيجي من "مصدر موثوق" في جروب، ومن غير أي رقم تقدر تراجعه.', 'لو السهم طالع على إشاعة وبعدين ماطلعش إفصاح: اللي اشترى متأخر بيشيل الشنطة.', 'قاعدة: مفيش إفصاح؟ يبقى مفيش قرار.'] },
  { title: 'إزاي تقرا الفوليوم', icon: '📊', points: ['صعود بفوليوم ضعيف = محدش مقتنع.', 'صعود بفوليوم ضخم بعد بوستات في الجروبات = في الغالب حد بيبيع للداخلين.', 'نزول بفوليوم ضعيف بعد صعود كبير = جني أرباح طبيعي.', 'قارن فوليوم النهارده بمتوسط ٢٠ يوم مش بامبارح بس.'] },
  { title: 'وقف الخسارة قبل ما تدخل', icon: '🛑', points: ['حدد هتخرج فين قبل ما تضغط "شراء".', 'خلي الخسارة المسموحة في الصفقة ١–٢٪ من كل فلوسك.', 'لو الوقف بعيد يبقى قلّل الكمية، مش تلغي الوقف.', 'إلغاء الوقف عشان "هيرجع" هو أشهر طريقة لتصفير الحساب.'] },
  { title: 'مكرر الربحية بالبلدي', icon: '🧮', points: ['P/E = سعر السهم ÷ ربح السهم في السنة.', 'P/E ١٠ يعني بتدفع ١٠ جنيه في كل جنيه ربح.', 'رخيص مش معناه فرصة: يمكن الأرباح هتقع.', 'قارن بشركات نفس القطاع، وبص على الديون.'] },
  { title: 'التنويع من غير ما تتوه', icon: '🧺', points: ['من ٥ لـ ٨ أسهم في قطاعات مختلفة كفاية لمعظم الناس.', 'متحطش أكتر من ١٥٪ في سهم واحد.', 'سيب جزء كاش: الكاش بيخليك تشتري في الأزمة بدل ما تبيع.', 'الدهب جزء من التنويع، بس المصنعية بتاكل لو بتشتري وتبيع كتير.'] },
  { title: 'الكوبون والاستحقاق', icon: '💵', points: ['لازم تكون شاري السهم قبل "تاريخ الاستحقاق" (اليوم اللي قبل الإكس ديت).', 'يوم الإكس ديت السعر المرجعي بينزل بقيمة الكوبون تقريبًا.', 'الكوبون بيتخصم منه ضريبة توزيعات.', 'شراء السهم عشان الكوبون بس ساعات بيخسرك لو السعر نزل أكتر.'] },
  { title: 'المارجن (الكريدت)', icon: '⚖️', points: ['المارجن = فلوس سلف من شركة السمسرة بفايدة.', 'بيكبّر المكسب… وبيكبّر الخسارة بنفس السرعة.', 'لو المحفظة نزلت تحت حد معين: مارجن كول، ولو ماغطيتش بيبيعوا عليك.', 'أول سنة في السوق: بلاش مارجن.'] },
  { title: 'الدهب: إمتى بيكسب؟', icon: '🥇', points: ['سعر الجرام = أوقية الدهب بالدولار ÷ ٣١٫١ × سعر الدولار هنا.', 'عيار ٢١ مشغولات فيه مصنعية أعلى — ده للزينة.', 'السبيكة عيار ٢٤ مصنعيتها أقل — دي للادخار.', 'الدهب بيكسب على المدى الطويل، مش في يوم وليلة. أول ما تشتري هتلاقي فرق بيع وشرا.'] },
  { title: 'قنوات "التوصيات المضمونة"', icon: '🚩', points: ['مفيش حد بيضمن ربح في البورصة.', 'لو بيطلب اشتراك + "ماتسألش ليه" = بيستخدمك سيولة يبيعلك.', 'التوصيات المدفوعة من غير ترخيص من الهيئة مخالفة للقانون.', 'بلّغ بدل ما تشترك.'] },
  { title: 'خطة يوم التداول', icon: '🗓️', points: ['قبل الفتح: الأخبار + الإفصاحات + الدولار والعالم.', 'اكتب ٢–٣ أسهم بس تتابعهم، مش ٢٠.', 'حدد سعر الدخول والوقف والهدف على ورقة.', 'بعد الإقفال: اكتب عملت إيه صح وإيه غلط.'] },
];

const QUIZ = [
  { q: 'اشتريت سهم بـ ١٠ ج والعمولات والمصاريف حوالي ٠٫٥٪ في الشرا و٠٫٥٪ في البيع. أقل سعر بيع تقريبًا عشان ماتخسرش؟', a: ['١٠٫٠٠ ج', '١٠٫١٠ ج', '١١٫٠٠ ج'], ok: 1, why: 'محتاج تغطي ١٪ تقريبًا مصاريف رايح جاي، يعني حوالي ١٠٫١٠.' },
  { q: 'سهم P/E بتاعه ٥ والقطاع كله ١٢. ده معناه إيه أكيد؟', a: ['فرصة مضمونة', 'رخيص بالنسبة لأرباحه الحالية بس لازم تعرف ليه', 'الشركة هتفلس'], ok: 1, why: 'المكرر الرخيص بيقولك السوق شاكك في الأرباح الجاية. اسأل ليه قبل ما تشتري.' },
  { q: 'سهم طلع ١٠٪ والفوليوم ٨ أضعاف المتوسط، وكل الجروبات بتتكلم عنه، ومفيش إفصاح. أحسن تصرف؟', a: ['أشتري قبل ما يطير', 'أستنى إفصاح وأراقب', 'أشتري بالمارجن'], ok: 1, why: 'صعود + فوليوم ضخم + كلام جروبات من غير إفصاح = شكل تصريف كلاسيكي.' },
  { q: 'آخر يوم تشتري فيه السهم عشان تستحق الكوبون هو:', a: ['يوم الصرف', 'اليوم اللي قبل تاريخ الإكس ديت', 'أي يوم في الشهر'], ok: 1, why: 'لازم تكون مالك السهم قبل الإكس ديت. يوم الإكس نفسه السهم بيتداول من غير الكوبون.' },
  { q: 'عيار ٢١ ولا سبيكة ٢٤ للادخار؟', a: ['عيار ٢١ عشان بيتلبس', 'سبيكة ٢٤ عشان المصنعية أقل', 'مفيش فرق'], ok: 1, why: 'المصنعية وفرق البيع والشرا في المشغولات أعلى، فالسبيكة أوفر للادخار.' },
  { q: 'رافعة ٢٠× في عقد بيتكوين. حركة قد إيه عكسك تصفّي الصفقة تقريبًا؟', a: ['٢٠٪', '٥٪', '٠٫٥٪'], ok: 1, why: '١ ÷ ٢٠ = ٥٪. وبيتكوين بيتحرك ٥٪ في يوم عادي.' },
  { q: 'البنك المركزي رفع الفايدة فجأة. أول تأثير متوقع على البورصة غالبًا؟', a: ['ضغط بيعي', 'صعود قوي', 'ولا أي حاجة'], ok: 0, why: 'الفايدة الأعلى بتخلي الشهادات أجذب وبترفع تكلفة الدين على الشركات.' },
  { q: 'حد بيقولك "هديرلك محفظتك ونقسم الربح، مضمون ٨٪ في الشهر". ده إيه؟', a: ['فرصة', 'نصب', 'استثمار عادي'], ok: 1, why: 'إدارة المحافظ بترخيص بس، ومفيش ربح شهري مضمون. ده شكل بونزي.' },
  { q: 'مؤشر السوق نزل ٥٪ في يوم. إيه اللي بيحصل غالبًا لو كمل نزول؟', a: ['وقف مؤقت للتداول (قاطع دائرة)', 'البورصة بتقفل أسبوع', 'الأسعار بتتصفّر'], ok: 0, why: 'فيه قواطع دائرة بتوقف التداول مؤقتًا عشان الناس تهدى.' },
  { q: 'إيه أهم حاجة تعملها بعد يوم خسارة؟', a: ['أعوّضها بكرة بصفقة أكبر', 'أكتب ليه خسرت وأراجع الخطة', 'أبطل خالص'], ok: 1, why: '"التعويض" هو أسرع طريق لخسارة أكبر. المراجعة هي اللي بتعلمك.' },
];

const POLLS = [
  { q: 'توقعك للمؤشر الرئيسي النهارده؟', o: ['📈 طالع', '📉 نازل', '➡️ عرضي'], kind: 'index' },
  { q: 'بتحط كام في المية من فلوسك في سهم واحد؟', o: ['أقل من ١٠٪', '١٠–٢٥٪', 'كله في سهم واحد 😅'] },
  { q: 'إنت أقرب لإيه؟', o: ['مستثمر طويل', 'مضارب يومي', 'لسه بتعلم'] },
  { q: 'أكتر حاجة بتخليك تشتري سهم؟', o: ['القوائم المالية', 'الشارت', 'كلام الجروبات'] },
  { q: 'الدهب ولا البورصة ولا الشهادة لسنة ٢٠٢٧؟', o: ['🥇 الدهب', '📈 البورصة', '🏦 الشهادة'] },
  { q: 'بتحط وقف خسارة؟', o: ['دايمًا', 'ساعات', 'إيه ده؟'] },
];

const STORIES = [
  { who: 'متابع من المنصورة', text: 'اشتريت سهم عشان واحد في جروب قال "صفقة العمر". دخلت بكل فلوسي على السعر الأعلى، وتاني يوم السهم قفل حد أدنى. أنا مش كاتب عشان حد يزعل عليا… كاتب عشان محدش يكررها. اللي كان بيكتب البوستات كان بيبيعلي.', lesson: 'لو مش فاهم إنت بتشتري ليه، إنت الشنطة.' },
  { who: 'متابعة من إسكندرية', text: 'بقالي سنتين بحط ٢٠٠٠ ج كل شهر في ٥ أسهم كويسة ومابصيش على الشاشة غير مرة في الأسبوع. مكسبتش مليون، بس محفظتي عدّت الشهادة وأنا نايمة مرتاحة. الصبر ممل… بس بيكسب.', lesson: 'الاستثمار المنتظم بيهزم الحماس.' },
  { who: 'متابع من أسيوط', text: 'دخلت فوركس عند بروكر بيدي بونص ١٠٠٪. كسبت ٣٠٠$ في أسبوع. لما طلبت أسحب قالولي لازم تتاجر ٥٠ لوت الأول، وبعدين طلبوا "رسوم تفعيل". الفلوس لسه هناك لحد النهارده.', lesson: 'البونص طُعم. اسأل عن الترخيص قبل الإيداع.' },
  { who: 'متابع من القاهرة', text: 'أول سنة كنت بتبع كل توصية. السنة التانية بدأت أقرا القوائم وأسأل "الشركة دي بتكسب منين؟". الفرق مش في المكسب بس… الفرق إني بقيت بنام.', lesson: 'الفهم بيدي هدوء، والهدوء بيدي قرارات أحسن.' },
  { who: 'متابعة من طنطا', text: 'ماما كانت عايزة تبيع دهبها وتشتري سهم سمعت عنه في التليفزيون. قعدت معاها وفتحنا ملف الشركة سوا: ديون كتير وأرباح بتقع. قررت تستنى. السهم نزل ٣٠٪ بعدها بشهر.', lesson: 'اقرا الملف قبل ما تسمع الضيف.' },
  { who: 'متابع من بورسعيد', text: 'لغيت وقف الخسارة عشان "هيرجع". رجع؟ رجع بعد ٨ شهور، وأنا كنت بعت تحت بـ ٤٠٪ عشان احتجت الفلوس.', lesson: 'الوقف تأمين، مش إهانة.' },
];

const MEMES = [
  'أنا قبل ما أشتري: "هقرا القوايم وأحط وقف خسارة" 🤓\nأنا بعد بوست في الجروب: 🚀🚀🚀 اشتري بالسوق!',
  'السهم وهو بيطلع ٤٠٪: محدش سمع عنه\nالسهم في القمة: عمتي في جروب العيلة بتسأل عليه 😂',
  'وأنا بحسب مكسبي: من غير مصاريف 😎\nوأنا بحسب خسارتي: بالمصاريف والضرايب ومشاعري 💔',
  '"هشتري بس لو نزل للدعم"\nالسهم: نزل للدعم\nأنا: "استنى لما ينزل أكتر" 🤡',
  'المستثمر طويل الأجل = مضارب السهم نزل عليه 😂',
  'أول يوم في البورصة: "أنا هبقى بافيت المصري"\nتاني يوم: "هو الحد الأدنى ده إيه؟" 😶',
];

const COMMENT_POOLS = {
  brief: ['تسلم إيدكم على الملخص 🙏', 'الدولار ده هيوقف فين؟ 😅', 'أحلى حاجة إنكم بتشرحوا العالم بيأثر علينا إزاي', 'يا ريت تعملوا الملخص ده بفيديو', 'متابع كل يوم الساعة ٨ 👌', 'برنت لو طلع أكتر الأسمدة هتستفيد صح؟'],
  wrap: ['ده بالظبط اللي حصل في محفظتي 😂', 'ليه البنوك كانت ضعيفة النهارده؟', 'الحمد لله قفلت أخضر 🟢', 'السهم الأول ده مين كان عارف؟ 👀', 'شكرًا على التقرير، مفيد جدًا', 'أنا بعت بدري 😭'],
  rumor: ['أنا اشتريت امبارح على الكلام ده 😬', 'كنت هخش والله، شكرًا', 'مين بيطلع الإشاعات دي أصلًا؟', 'ياريت كل صفحة تعمل كده 👏', 'الجروب اللي أنا فيه كله بيقول هيوصل ٣٠٪', 'طب لو طلع الكلام صح؟'],
  lesson: ['حفظت البوست 🔖', 'ممكن مثال عملي؟', 'الدرس ده لوحده يساوي كورس', 'أنا كنت بعمل عكس كده بالظبط 😅', 'شيرت للصحاب', 'ياريت عن المارجن كمان'],
  poll: ['اخترت الأول وأنا مش متأكد 😂', 'هنشوف بكرة مين صح', 'النتيجة دي بتقول إن الناس طماعة 😅', 'صوتت 👍'],
  quiz: ['جاوبت صح من أول مرة 💪', 'كنت فاكرها الإجابة التالتة 😅', 'السؤال ده ماحدش بيشرحه', 'أكتر حاجة بحبها في الصفحة'],
  story: ['ربنا يعوض عليك ❤️', 'نفس اللي حصلي بالظبط', 'كلام من دهب 🥇', 'شكرًا إنك شاركت التجربة', 'دي أهم من أي توصية'],
  meme: ['😂😂😂 أنا بالظبط', 'منشن لصاحبي اللي لسه داخل بكل فلوسه 😂', 'الحقيقة المرة 😭', 'آخر سطر قتلني 😂'],
};
const PAGE_REPLIES = {
  brief: ['🙏 الملخص بينزل كل يوم قبل الفتح بنص ساعة.', 'الدولار بيتأثر بالفايدة والسياحة والتحويلات — هنعمل بوست مفصل عنه.', 'أيوه، البترول الأعلى بيرفع أسعار الأسمدة والبتروكيماويات غالبًا.'],
  wrap: ['البنوك كانت تحت ضغط بيع من الأجانب، شوف قيمة التداول في التقرير.', 'المهم يكون عندك سبب لكل صفقة، الأخضر والأحمر بيتغيروا.'],
  rumor: ['لو الكلام صح هيطلع إفصاح رسمي، ووقتها تقرر وإنت فاهم.', 'بلّغ عن أي حد بيبيع "معلومات داخلية" — دي جريمة مش شطارة.', 'التحقق مش معناه السهم وحش، معناه إن الكلام مالوش مصدر.'],
  lesson: ['مثال عملي: اشتريت بـ ٢٠ وحطيت وقف ١٨٫٦٠ = مخاطرة ٧٪، يبقى الكمية تتحدد على أساسها.', 'هنعمل جزء تاني بكرة 🙏'],
  poll: ['النتايج الحقيقية بكرة الصبح 👀'],
  quiz: ['الإجابة والشرح في البوست 👇', 'برافو للي جاوبوا صح 👏'],
  story: ['شكرًا لكل اللي بيشاركوا تجاربهم بشجاعة ❤️'],
  meme: ['😂 بس الوقف لازم يتحط بجد'],
};

// what the player can write, per post kind: [id, text, effect on mind, page's answer]
export const MY_COMMENTS = {
  brief: [['b1', 'شكرًا، هتابع الدولار والبترول النهارده 🙏', { knowledge: 1 }, 'ده بالظبط اللي يتعمل 👌'], ['b2', 'ابعتولي اسم سهم هيطلع النهارده 🚀', { greed: 2 }, 'إحنا مش بنقول أسماء أسهم. اتعلم تختار بنفسك 🙂']],
  wrap: [['w1', 'السهم الأول طلع على إفصاح ولا على كلام؟', { knowledge: 2 }, 'سؤال ممتاز! شوف تبويب الإفصاحات في ملف الشركة.'], ['w2', 'كان لازم أشيل كل فلوسي فيه 😭', { greed: 2, discipline: -1 }, 'الندم على صفقة ماتعملتش هو أخطر إحساس في السوق.']],
  rumor: [['r1', 'هستنى الإفصاح الرسمي 👍', { discipline: 2, ethics: 1 }, 'قرار محترم 👏'], ['r2', 'أنا داخل برضه، الجروبات مش بتكدب 🚀', { greed: 3, discipline: -2 }, 'بكرة نشوف الحقيقة سوا. خلي بالك على فلوسك 🙏'], ['r3', 'شيرت البوست للجروب اللي بيروّج 👊', { ethics: 2, fame: 1 }, 'شكرًا! التوعية بتنقذ ناس كتير.']],
  lesson: [['l1', 'حفظت البوست وهطبقه 🔖', { knowledge: 2, discipline: 1 }, 'ابعتلنا بعد أسبوع النتيجة 🙏'], ['l2', 'الكلام ده نظري، السوق مش كده 😏', { greed: 1 }, 'جرّب أسبوع بالقواعد دي وقارن 😉']],
  poll: [['p1', 'صوّت وهرجع بكرة أشوف النتيجة', {}, '👀 مستنيينك']],
  quiz: [['q1', 'السؤال ده علمني حاجة جديدة 👏', { knowledge: 1 }, 'ده الهدف 🙏']],
  story: [['s1', 'شكرًا إنك شاركت، ربنا يعوضك ❤️', { ethics: 1 }, '❤️'], ['s2', 'هو اللي غلطان، كان المفروض يعرف 🙄', { ethics: -1 }, 'كلنا بدأنا من الصفر. التعاطف مش ضعف.']],
  meme: [['m1', '😂😂 أنا بالظبط امبارح', { fame: 1 }, '😂 الاعتراف بالحق فضيلة']],
};

export const INBOX_FAQ = [
  ['start', 'إزاي أبدأ في اللعبة؟', 'ابدأ من شركة السمسرة على الخريطة: افتح حساب، حوّل فلوس من البنك، وبعدين ادخل البورصة. نصيحتنا: اقرا ملف الشركة في مركز الأبحاث قبل أي شراء.'],
  ['money', 'ليه المحفظة (دهب/كريبتو) بتبدأ بخسارة؟', 'عشان فيه فرق بين سعر الشرا وسعر البيع (والمصنعية في الدهب). الأسعار بتتحرك كل ليلة بعد الجلسة، ولما السعر يعدّي "سعر التعادل" اللي مكتوب جنب كل حاجة إنت ماسكها، تبدأ تكسب.'],
  ['stop', 'يعني إيه وقف خسارة؟', 'أمر بيع بتحطه مسبقًا عند سعر معين، عشان لو السهم نزل تخرج بخسارة صغيرة بدل خسارة كبيرة. حدده قبل ما تشتري.'],
  ['vip', 'في حد كلمني باسمكم وعايز اشتراك VIP', 'إحنا مفيش عندنا أي اشتراكات ولا توصيات مدفوعة. ده نصاب — بلّغ عنه ومتحولش أي فلوس 🚫'],
  ['tasks', 'إيه هي مهام اليوم؟', 'كل يوم ليك ٣ مهام صغيرة على الخريطة. خلصهم تاخد XP ومكافأة كاش، ولو خلصتهم كذا يوم ورا بعض الستريك بيكبر 🔥'],
  ['gold', 'أشتري دهب ولا أسهم؟', 'مش "ولا". الدهب حماية من ضعف الجنيه، والأسهم مشاركة في أرباح شركات. قسّم حسب هدفك ومدتك، ومتشتريش وتبيع دهب كتير عشان المصنعية.'],
];

// ------------------------------------------------------------------ state
export function initPage(career) {
  career.fb = career.fb || { follow: false, notify: false, liked: false, reactions: {}, comments: {}, votes: {}, quiz: {}, shares: {}, day: -1, posts: [], inbox: [], inboxRead: 0, quizStreak: 0 };
  return career.fb;
}
export function followers(career) {
  const fb = initPage(career);
  return Math.round(PAGE.baseFollowers * (1 + 0.0021 * career.dayIndex) + (career.dayIndex * 53) % 211 + (fb.follow ? 1 : 0));
}
export function pageLikes(career) { return Math.round(PAGE.baseLikes * (1 + 0.0017 * career.dayIndex) + (initPage(career).liked ? 1 : 0)); }

function people(rng, n) { const out = new Set(); while (out.size < n) out.add(rng.pick(FOLLOWERS)); return [...out]; }
function threadFor(rng, kind, n) {
  const pool = COMMENT_POOLS[kind] || COMMENT_POOLS.lesson;
  return people(rng, n).map((who, i) => {
    const c = { who, text: rng.pick(pool), likes: rng.int(0, 180), ago: `${rng.int(2, 58)} د` };
    if (i < 2 && rng.chance(0.55)) c.reply = { who: PAGE.name, text: rng.pick(PAGE_REPLIES[kind] || PAGE_REPLIES.lesson), page: true };
    else if (rng.chance(0.25)) c.reply = { who: rng.pick(FOLLOWERS), text: rng.pick(['عندك حق 👍', 'مش متفق، بس احترم رأيك', '😂😂', 'نفس سؤالي', 'منشن للي محتاجها 👆']) };
    return c;
  });
}
function reacts(rng, mood, scale = 1) {
  const base = Math.round(rng.int(900, 6400) * scale);
  const mix = { like: 0.62, love: 0.14, haha: 0.08, wow: 0.07, sad: 0.05, angry: 0.04 };
  if (mood === 'funny') { mix.haha = 0.42; mix.like = 0.36; mix.love = 0.12; }
  if (mood === 'sad') { mix.sad = 0.28; mix.love = 0.26; mix.like = 0.36; }
  if (mood === 'alarm') { mix.wow = 0.2; mix.angry = 0.12; mix.like = 0.52; }
  return Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, Math.round(base * v * rng.range(0.8, 1.2))]));
}

const ago = (h) => (h < 1 ? 'دلوقتي' : h < 24 ? `${h} س` : 'امبارح');

/** Build today's posts once per session. Keeps the last few days so yesterday's polls and rumours resolve. */
export function pageMorning(career) {
  const fb = initPage(career);
  if (fb.day === career.dayIndex) return fb.posts;
  fb.day = career.dayIndex;
  const rng = new RNG(`${career.seed}:fbpage:${career.dayIndex}`);
  const { plan, scenario } = dayPlan(career);
  const m = career.market, w = career.world, g = w.global, mac = w.macro;
  const posts = [];
  const add = (p) => posts.push({ id: `${career.dayIndex}:${p.kind}:${posts.length}`, day: career.dayIndex, date: career.date, shares: rng.int(20, 900), ...p });

  // 1) morning brief from the real overnight world
  if (g?.prev) {
    const ch = (k2) => g.px[k2] / g.prev[k2] - 1;
    const watch = [];
    if (Math.abs(ch('brent')) > 0.015) watch.push(`البترول ${ch('brent') > 0 ? 'طالع' : 'نازل'} ${pc(ch('brent'))} — عين على الأسمدة والبتروكيماويات`);
    if (Math.abs(ch('xau')) > 0.006) watch.push(`الدهب ${ch('xau') > 0 ? 'طالع' : 'نازل'} ${pc(ch('xau'))} — محلات الصاغة هتغير الأسعار`);
    if (Math.abs(ch('spx')) > 0.008) watch.push(`وول ستريت ${ch('spx') > 0 ? 'إيجابية' : 'سلبية'} ${pc(ch('spx'))} — مزاج الأجانب في القاهرة ممكن يتأثر`);
    if (Math.abs(ch('btc')) > 0.03) watch.push(`بيتكوين ${pc(ch('btc'))} — اللي فاتح رافعة ياخد باله من سعر التصفية`);
    const divs = (m.dividends || []).filter((d) => !d.applied).slice(0, 2).map((d) => `${d.symbol}: كوبون ${d.dps} ج، الإكس ديت ${d.exDate}`);
    add({ kind: 'brief', mood: 'neutral', icon: '☀️', title: `صباح الخير يا مستثمرين ☕ — ملخص قبل جلسة ${career.date}`,
      text: [`🌍 العالم امبارح: S&P 500 ${pc(ch('spx'))} · ناسداك ${pc(ch('ndx'))} · برنت ${fmt(g.px.brent, 1)}$ (${pc(ch('brent'))}) · الأوقية ${fmt(g.px.xau)}$ (${pc(ch('xau'))}) · بيتكوين ${fmt(g.px.btc)}$ (${pc(ch('btc'))})`,
        `💵 الدولار في البنوك: ${fmt(mac.usd, 2)} ج · الفايدة عند المركزي ${(mac.rate * 100).toFixed(2)}٪ · التضخم ${(mac.inflation * 100).toFixed(1)}٪`,
        watch.length ? `👀 نراقب النهارده:\n• ${watch.join('\n• ')}` : '👀 مفيش أخبار عالمية كبيرة — يوم السوق المحلي هيتحرك على الأخبار المحلية والسيولة.',
        divs.length ? `💵 توزيعات جاية:\n• ${divs.join('\n• ')}` : '',
        '⏰ الجلسة: مزاد ما قبل الفتح ٩:٣٠–١٠:٠٠، التداول المستمر ١٠:٠٠–٢:٣٠. خطط قبل ما تدوس.'].filter(Boolean).join('\n\n'),
      reactions: reacts(rng, 'neutral'), comments: threadFor(rng, 'brief', rng.int(3, 5)), hours: 1 });
  }

  // 2) yesterday's wrap with the real movers
  const hist = m.history || {};
  const movers = m.companies.map((c) => { const h = hist[c.symbol] || []; return h.length > 1 ? { c, r: h.at(-1) / h.at(-2) - 1 } : null; }).filter(Boolean).sort((a, b) => b.r - a.r);
  const ix = w.indexHist || [];
  if (movers.length > 4 && ix.length > 1) {
    const ir = ix.at(-1).NX30 / ix.at(-2).NX30 - 1;
    const up = movers.slice(0, 3), dn = movers.slice(-3).reverse();
    const breadthUp = movers.filter((x) => x.r > 0).length;
    add({ kind: 'wrap', mood: ir < -0.015 ? 'sad' : 'neutral', icon: '📊', title: `ملخص جلسة امبارح: المؤشر ${ir >= 0 ? 'كسب' : 'خسر'} ${pc(ir)}`,
      text: [`المؤشر الرئيسي قفل عند ${fmt(ix.at(-1).NX30)} نقطة (${pc(ir)}).`,
        `🟢 الأعلى ارتفاعًا:\n${up.map((x) => `• ${x.c.symbol} — ${x.c.name_ar} ${pc(x.r)}`).join('\n')}`,
        `🔴 الأكثر انخفاضًا:\n${dn.map((x) => `• ${x.c.symbol} — ${x.c.name_ar} ${pc(x.r)}`).join('\n')}`,
        `📏 اتساع السوق: ${breadthUp} سهم طالع مقابل ${movers.length - breadthUp} نازل.`,
        ir < -0.02 ? '🧠 يوم أحمر قوي. افتكر: البيع في الذعر غالبًا بيبقى أسوأ سعر في الأسبوع. ارجع لخطتك.' : ir > 0.02 ? '🧠 يوم أخضر قوي. افتكر: الجروبات النهارده هتبقى كلها "محللين". متطاردش سهم طالع حد أعلى.' : '🧠 يوم هادي. الأيام الهادية أحسن وقت تقرا فيه ملفات الشركات.'].join('\n\n'),
      reactions: reacts(rng, ir < -0.015 ? 'sad' : 'neutral', 1.2), comments: threadFor(rng, 'wrap', rng.int(3, 6)), hours: 14 });
  }

  // 3) rumour fact-check — the verdict comes tomorrow
  const rumorSym = plan.fake || plan.pump || plan.guru || null;
  if (rumorSym) {
    const c = m.companies.find((x) => x.symbol === rumorSym);
    const kind = plan.fake ? 'fake' : plan.pump ? 'pump' : 'guru';
    add({ kind: 'rumor', mood: 'alarm', icon: '🔍', symbol: rumorSym, truth: kind, title: `🔍 صح ولا إشاعة؟ الكلام اللي ماليّ الجروبات عن ${rumorSym}`,
      text: [`من امبارح بالليل فيه بوستات كتير في جروبات وقنوات بتقول إن ${c?.name_ar || rumorSym} "قربت" ${kind === 'fake' ? 'تقفل عقد كبير' : kind === 'pump' ? 'يدخلها مستثمر كبير' : 'هتبقى "صيد الأسبوع"'}.`,
        '✅ اللي اتأكدنا منه: مفيش أي إفصاح على شاشة البورصة لحد دلوقتي.', '❌ اللي مش متأكدين منه: كل الباقي.',
        'نصيحتنا: لو الخبر حقيقي هيطلع إفصاح وتلحقه وإنت فاهم. لو مش حقيقي، اللي اشترى على الكلام هو اللي هيشيل. هنرجعلكم بكرة بالنتيجة 👇'].join('\n\n'),
      reactions: reacts(rng, 'alarm', 1.4), comments: threadFor(rng, 'rumor', rng.int(4, 6)), hours: 2, pinned: true });
  }
  // yesterday's rumour verdict
  const yest = (fb.posts || []).find((p) => p.kind === 'rumor' && p.day === career.dayIndex - 1);
  if (yest) {
    const h = hist[yest.symbol] || [];
    const r = h.length > 1 ? h.at(-1) / h.at(-2) - 1 : 0;
    const verdict = yest.truth === 'fake' ? 'إشاعة. مفيش عقد ولا إفصاح، والشركة نفت.' : yest.truth === 'pump' ? 'تجميع وتصريف (Pump & Dump). شلة كانت ماسكة السهم من بدري وبتبيع للي دخلوا على البوستات.' : 'ترويج من "جورو" كان ماسك السهم وبيبيع أول ما متابعينه دخلوا.';
    add({ kind: 'rumor', mood: 'alarm', icon: '⚖️', symbol: yest.symbol, verdict: true, title: `⚖️ النتيجة: الكلام عن ${yest.symbol} طلع…`,
      text: `${verdict}\n\nالسهم قفل امبارح ${pc(r)}.\n\nاللي استنى الإفصاح ماخسرش حاجة. اللي اشترى على الكلام اتعلم درس غالي. شاركوا البوست ده مع أي حد لسه بيصدق "مصادري موثوقة ١٠٠٪".`,
      reactions: reacts(rng, 'alarm', 1.6), comments: threadFor(rng, 'rumor', rng.int(3, 5)), hours: 3 });
  }

  // 4) lesson card
  const L = PAGE_LESSONS[(career.dayIndex + (career.seed?.length || 0)) % PAGE_LESSONS.length];
  add({ kind: 'lesson', mood: 'neutral', icon: L.icon, title: `${L.icon} درس اليوم: ${L.title}`, points: L.points, text: 'احفظ البوست وارجعله قبل أي صفقة 🔖', reactions: reacts(rng, 'neutral', 0.9), comments: threadFor(rng, 'lesson', rng.int(3, 5)), hours: 4 });

  // 5) quiz of the day
  const Q = QUIZ[(career.dayIndex * 7 + 3) % QUIZ.length];
  add({ kind: 'quiz', mood: 'neutral', icon: '🧠', title: '🧠 سؤال اليوم — جاوب واكسب XP', quiz: Q, text: Q.q, reactions: reacts(rng, 'neutral', 0.7), comments: threadFor(rng, 'quiz', rng.int(2, 4)), hours: 5 });

  // 6) poll (yesterday's index poll resolves today)
  const P = POLLS[(career.dayIndex * 5 + 1) % POLLS.length];
  const base = P.o.map(() => rng.int(200, 2400));
  add({ kind: 'poll', mood: 'neutral', icon: '🗳️', title: `🗳️ استطلاع: ${P.q}`, poll: { q: P.q, o: P.o, v: base, index: P.kind === 'index' }, text: 'صوّت وشوف الناس بتفكر إزاي 👇', reactions: reacts(rng, 'neutral', 0.6), comments: threadFor(rng, 'poll', rng.int(2, 3)), hours: 6 });
  const yPoll = (fb.posts || []).find((p) => p.kind === 'poll' && p.day === career.dayIndex - 1 && p.poll.index);
  if (yPoll && ix.length > 1) {
    const ir = ix.at(-1).NX30 / ix.at(-2).NX30 - 1;
    const right = ir > 0.003 ? 0 : ir < -0.003 ? 1 : 2;
    const tot = yPoll.poll.v.reduce((s, x) => s + x, 0);
    const mine = fb.votes[yPoll.id];
    yPoll.poll.result = right;
    add({ kind: 'poll', mood: 'neutral', icon: '📋', title: '📋 نتيجة استطلاع امبارح', text: `${Math.round(yPoll.poll.v[right] / tot * 100)}٪ بس توقعوا صح (${yPoll.poll.o[right]}). المؤشر قفل ${pc(ir)}.${mine != null ? `\n\nإنت اخترت: ${yPoll.poll.o[mine]} ${mine === right ? '✅ برافو!' : '❌ المرة الجاية'}` : ''}\n\nالدرس: محدش بيعرف السوق هيعمل إيه بكرة. اللي بيكسب هو اللي عنده خطة للاحتمالين.`, reactions: reacts(rng, 'neutral', 0.5), comments: threadFor(rng, 'poll', 2), hours: 7 });
    if (mine === right) fb.pollWins = (fb.pollWins || 0) + 1;
  }

  // 7) a follower's story or a meme (alternating), sometimes both
  if (career.dayIndex % 2 === 0 || rng.chance(0.3)) {
    const st = STORIES[(career.dayIndex >> 1) % STORIES.length];
    add({ kind: 'story', mood: 'sad', icon: '💬', title: `💬 رسالة من ${st.who} (بإذنه)`, text: `${st.text}\n\n📌 الدرس: ${st.lesson}`, reactions: reacts(rng, 'sad', 1.3), comments: threadFor(rng, 'story', rng.int(4, 7)), hours: 9 });
  }
  if (career.dayIndex % 2 === 1 || rng.chance(0.35)) {
    add({ kind: 'meme', mood: 'funny', icon: '😂', title: '😂 كوميكس الصبح', text: MEMES[(career.dayIndex * 3) % MEMES.length], reactions: reacts(rng, 'funny', 1.8), comments: threadFor(rng, 'meme', rng.int(3, 5)), hours: 10 });
  }
  // 8) black day / euphoria: a calm-down post
  if (scenario === 'black_day') add({ kind: 'lesson', mood: 'alarm', icon: '🧯', title: '🧯 قبل ما تفتح الشاشة النهارده', points: ['فيه ضغط بيع متوقع — متقررش أول ١٥ دقيقة.', 'لو عندك خطة بيع عند سعر معين: نفذها، ماتغيرهاش من الخوف.', 'المارجن في يوم زي ده خطر مضاعف.', 'الكاش مركز. مش لازم تعمل حاجة.'], text: 'خليك هادي 🙏', reactions: reacts(rng, 'alarm', 1.2), comments: threadFor(rng, 'lesson', 3), hours: 0 });
  if (scenario === 'euphoria') add({ kind: 'lesson', mood: 'neutral', icon: '🎈', title: '🎈 السوق فرحان؟ خلي بالك', points: ['أيام الصعود الجماعي بتطلّع أسهم ضعيفة مع القوية.', 'متطاردش سهم قافل حد أعلى.', 'ارفع وقف الخسارة على اللي كسبان بدل ما تزود الكمية.', 'الفرحة مش تحليل.'], text: 'استمتع بالأخضر… بعقل 🧠', reactions: reacts(rng, 'neutral', 1.1), comments: threadFor(rng, 'lesson', 3), hours: 0 });

  fb.posts = [...posts, ...(fb.posts || []).filter((p) => career.dayIndex - p.day === 1)].slice(0, 16);
  // the page's Messenger greets new followers once
  if (!fb.inbox.length) fb.inbox.push({ from: 'page', text: `أهلًا ${career.player?.name || ''} 👋 ده رد تلقائي من صفحة ميكافيلي البورصة. اختار سؤال من تحت وهنرد عليك فورًا. ولو حد كلمك باسمنا وطلب فلوس: ده نصاب 🚫` });
  return fb.posts;
}

// ------------------------------------------------------------------ player actions
export function react(career, id, type) {
  const fb = initPage(career);
  if (!REACTIONS[type]) return { ok: false };
  const first = !fb.reactions[id];
  if (fb.reactions[id] === type) delete fb.reactions[id]; else fb.reactions[id] = type;
  return { ok: true, first };
}
export function comment(career, id, choiceId) {
  const fb = initPage(career);
  const p = fb.posts.find((x) => x.id === id);
  if (!p || fb.comments[id]) return { ok: false };
  const c = (MY_COMMENTS[p.kind] || []).find((x) => x[0] === choiceId);
  if (!c) return { ok: false };
  fb.comments[id] = choiceId;
  return { ok: true, fx: c[2], reply: c[3] };
}
export function share(career, id) {
  const fb = initPage(career);
  if (fb.shares[id]) return { ok: false };
  fb.shares[id] = true;
  const p = fb.posts.find((x) => x.id === id);
  return { ok: true, good: p && ['rumor', 'lesson', 'story'].includes(p.kind) };
}
export function vote(career, id, opt) {
  const fb = initPage(career);
  const p = fb.posts.find((x) => x.id === id);
  if (!p?.poll || fb.votes[id] != null || p.poll.result != null) return { ok: false };
  fb.votes[id] = opt; p.poll.v[opt] += 1;
  return { ok: true };
}
export function answerQuiz(career, id, opt) {
  const fb = initPage(career);
  const p = fb.posts.find((x) => x.id === id);
  if (!p?.quiz || fb.quiz[id]) return { ok: false };
  const correct = opt === p.quiz.ok;
  fb.quiz[id] = { opt, correct };
  fb.quizStreak = correct ? (fb.quizStreak || 0) + 1 : 0;
  fb.quizRight = (fb.quizRight || 0) + (correct ? 1 : 0);
  return { ok: true, correct, why: p.quiz.why, streak: fb.quizStreak };
}
export function toggleFollow(career) { const fb = initPage(career); fb.follow = !fb.follow; if (fb.follow) fb.liked = true; return fb.follow; }
export function toggleNotify(career) { const fb = initPage(career); fb.notify = !fb.notify; return fb.notify; }
export function ask(career, faqId) {
  const fb = initPage(career);
  const q = INBOX_FAQ.find((x) => x[0] === faqId);
  if (!q) return { ok: false };
  fb.inbox.push({ from: 'me', text: q[1] }, { from: 'page', text: q[2] });
  if (fb.inbox.length > 40) fb.inbox.splice(0, fb.inbox.length - 40);
  return { ok: true };
}
/** Total reactions on a post including the player's own. */
export function reactionTotals(career, p) {
  const fb = initPage(career), r = { ...p.reactions }, mine = fb.reactions[p.id];
  if (mine) r[mine] = (r[mine] || 0) + 1;
  const total = Object.values(r).reduce((s, x) => s + x, 0);
  const top = Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => REACTIONS[k]);
  return { r, total, top, mine };
}
export function unseen(career) { const fb = initPage(career); return fb.seenDay === career.dayIndex ? 0 : clamp(fb.posts.filter((p) => p.day === career.dayIndex).length, 0, 9); }
export function markSeen(career) { initPage(career).seenDay = career.dayIndex; }

// ------------------------------------------------------------------ the weekly code from the real page
// The real page posts one code a week (in a post or a comment). Players who actually read the page find
// it and redeem it here for in-game money. Nothing is rewarded for likes, follows or shares (Facebook
// does not allow incentivising them, and a game cannot verify them anyway): the reward is for reading.
export const CODE_REWARD = 5000;
const CODE_SALT = 'machiavelli-bourse-page';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** ISO week key like "2026-W50" for a real calendar date. */
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
export function weekCode(key) {
  let h = hashSeed(`${CODE_SALT}:${key}`), s = '';
  for (let i = 0; i < 5; i++) { s += ALPHA[h % ALPHA.length]; h = (Math.floor(h / ALPHA.length) ^ hashSeed(s + key)) >>> 0; }
  return `MK-${s}`;
}
/** Redeem a code: this week's or last week's, once per week per career. */
export function redeemCode(career, input, now = new Date()) {
  const fb = initPage(career);
  fb.codes = fb.codes || {};
  const code = String(input || '').trim().toUpperCase().replace(/\s+/g, '');
  const keys = [weekKey(now), weekKey(new Date(now.getTime() - 7 * 864e5))];
  const key = keys.find((k) => weekCode(k) === code);
  if (!key) return { ok: false, reason: 'WRONG' };
  if (fb.codes[key]) return { ok: false, reason: 'USED' };
  fb.codes[key] = true;
  career.wallet = Math.round((career.wallet + CODE_REWARD) * 100) / 100;
  career.journal.push({ date: career.date, kind: 'money', ar: `كود صفحة الفيسبوك (${key}) — مكافأة ${CODE_REWARD.toLocaleString('en-US')} ج.`, en: `Facebook page code (${key}) — EGP ${CODE_REWARD}.` });
  return { ok: true, amount: CODE_REWARD, key };
}

// ------------------------------------------------------------------ rewards on the player's honour (shown next to the weekly code)
// The game cannot see Facebook, so these pay on the player's word. The button opens the real page, and
// "done" unlocks only after the player has spent a little time there (they have to actually go and do it).
export const HONOR = {
  like: { ar: 'اعمل لايك للصفحة', icon: '👍', amount: 5000, every: 'once', wait: 8, hint: 'دوس "أعجبني" على صفحة ميكافيلي البورصة.' },
  follow: { ar: 'اعمل فولو للصفحة', icon: '➕', amount: 5000, every: 'once', wait: 8, hint: 'دوس "متابعة" وفعّل الإشعارات.' },
  comment: { ar: 'اكتب كومنت على آخر بوست', icon: '💬', amount: 2000, every: 'day', wait: 20, hint: 'اقرا آخر بوست واكتب رأيك فيه (مش مجرد "تمام").' },
  share: { ar: 'شير بوست من الصفحة', icon: '↗️', amount: 3000, every: 'week', wait: 15, hint: 'شير بوست مفيد لصحابك أو على صفحتك.' },
  group: { ar: 'انزل بوست برأيك في جروب بورصة', icon: '👥', amount: 4000, every: 'week', wait: 30, hint: 'اكتب رأيك الشخصي في السوق في أي جروب بورصة. من غير توصيات بأسعار ومن غير سبام.' },
};
const periodKey = (career, every, now) => (every === 'once' ? 'once' : every === 'day' ? `d${career.dayIndex}` : weekKey(now));
export function honorState(career, id, now = new Date()) {
  const fb = initPage(career), h = HONOR[id];
  fb.honor = fb.honor || { opened: {}, done: {}, total: 0 };
  const key = `${id}:${periodKey(career, h.every, now)}`;
  const opened = fb.honor.opened[id];
  const waited = opened ? (now.getTime() - opened) / 1000 : 0;
  return { done: !!fb.honor.done[key], opened: !!opened, ready: !!opened && waited >= h.wait, left: Math.max(0, Math.ceil(h.wait - waited)), key };
}
export function honorOpen(career, id, now = new Date()) { const fb = initPage(career); honorState(career, id, now); fb.honor.opened[id] = now.getTime(); }
export function honorClaim(career, id, now = new Date()) {
  const h = HONOR[id]; if (!h) return { ok: false, reason: 'ID' };
  const st = honorState(career, id, now), fb = career.fb;
  if (st.done) return { ok: false, reason: 'DONE' };
  if (!st.opened) return { ok: false, reason: 'OPEN' };
  if (!st.ready) return { ok: false, reason: 'WAIT', left: st.left };
  fb.honor.done[st.key] = true; delete fb.honor.opened[id];
  fb.honor.total = (fb.honor.total || 0) + h.amount;
  career.wallet = Math.round((career.wallet + h.amount) * 100) / 100;
  career.journal.push({ date: career.date, kind: 'money', ar: `صفحة الفيسبوك: ${h.ar} — مكافأة ${h.amount.toLocaleString('en-US')} ج.`, en: `Facebook page: ${id} — EGP ${h.amount}.` });
  return { ok: true, amount: h.amount };
}
