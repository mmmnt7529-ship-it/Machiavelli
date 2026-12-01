/**
 * Everything Sham'a says. `audio` names a recorded file in
 * /public/audio/shamaa/<audio>.mp3 with timings in <audio>.json.
 * Lines without `audio` are subtitle-only (timing is estimated at runtime).
 */
export type Mood = 'neutral' | 'bull' | 'bear' | 'warn' | 'serious';

export interface Line {
  text: string;
  audio?: 'intro' | 'problem' | 'system' | 'price' | 'checkout' | 'final';
  mood?: Mood;
}

export const LINES = {
  introWait: { text: 'استنى…' },
  intro: { text: 'قبل ما تنزل… أنا مش مجرد شمعة.', audio: 'intro' },
  hero: {
    text: 'ناس كتير بتستناني بعد ما أتحرك… تعال أوريك الفرق بين متابعة وخطة.',
    audio: 'problem',
  },

  assessIdle: { text: 'اختار بصراحة… الإجابة مش بتتسجل ولا بتتبعت لأي حد.' },
  assess1: { text: 'يبقى مش ناقصك سهم… ناقصك توقيت وخطة قبل الحركة.', mood: 'bull' },
  assess2: { text: 'يبقى محتاج فلتر ينظم المعلومة، مش جروب زيادة يزود الزحمة.', mood: 'neutral' },
  assess3: { text: 'أول رقم لازم تعرفه مش الهدف… هو مقدار المخاطرة.', mood: 'warn' },
  assess4: { text: 'الخطة اللي مش هتلتزم بيها، مجرد كلام حلو على الشاشة.', mood: 'bear' },

  before: { text: 'الخطة اللي بتتعمل بعد الحركة… مش خطة.', audio: 'system' },
  during: { text: 'مش كل حركة فرصة… وساعات أقوى قرار إنك متجريش.' },
  after: { text: 'السوق مش بيديك شهادة نجاح… لكن كل جلسة بتديك معلومة.' },

  demo: { text: 'سحبت لك رسالة من الشارت… دوس على أي سطر وأقولك هو موجود ليه.' },
  demoReason: { text: 'من غير سبب واضح، السهم مجرد اسم.' },
  demoZone: { text: 'منطقة متابعة، مش رقم سحري.' },
  demoRisk: { text: 'ده أول رقم تبص عليه… قبل أي هدف.', mood: 'warn' },
  demoLiquidity: { text: 'السعر بيتكلم… والسيولة هي اللي بتأكد.' },
  demoSessions: { text: 'المتابعة ليها مدة… مش وعد مفتوح.' },
  demoUpdated: { text: 'المعلومة القديمة في السوق بتبقى رأي.' },
  demoScenario: { text: 'لما المعطيات تتغير، الخطة تتغير… من غير مكابرة.', mood: 'bear' },
  demoName: { text: 'الاسم هنا تجريبي عن قصد… ده شكل الرسالة، مش توصية.' },

  trust: { text: 'لو حد ضمن لك السوق… اسأله هو ليه لسه بيبيع كلام.', mood: 'serious' },

  pricingIdle: { text: 'مدتين بس… والحساب كله قدامك.' },
  monthly: { text: 'شهر واحد… بداية بسيطة وواضحة.' },
  twoMonths: {
    text: 'دي مش خصومة متخيلة… 535 في اتنين يساوي 1070. العرض 900.',
    audio: 'price',
    mood: 'bull',
  },

  checkout: {
    text: 'المبلغ اللي اخترته، رقم التحويل، والإيصال… تلات خطوات بس.',
    audio: 'checkout',
  },

  final: { text: 'أنا وريتك النظام… القرار قرارك.', audio: 'final' },

  tap1: { text: 'متجريش ورايا… أنا اتحركت خلاص.' },
  tap2: { text: 'الاستوب مش إهانة شخصية.', mood: 'warn' },
  tap3: { text: 'مش كل أخضر معناه إنك اتأخرت.', mood: 'bull' },
  tap4: { text: 'السوق مش امتحان شجاعة.' },
  tapEgg: { text: 'كفاية لعب… كمل الصفحة.' },
} satisfies Record<string, Line>;

export type LineId = keyof typeof LINES;

export const TAP_LINES: LineId[] = ['tap1', 'tap2', 'tap3', 'tap4'];

export type SeatId =
  | 'intro'
  | 'hero'
  | 'assess'
  | 'before'
  | 'during'
  | 'after'
  | 'demo'
  | 'trust'
  | 'pricing'
  | 'final';

/** The line Sham'a says when she first arrives at each seat. */
export const SEAT_LINES: Record<SeatId, LineId> = {
  intro: 'intro',
  hero: 'hero',
  assess: 'assessIdle',
  before: 'before',
  during: 'during',
  after: 'after',
  demo: 'demo',
  trust: 'trust',
  pricing: 'pricingIdle',
  final: 'final',
};

export const SEAT_MOOD: Partial<Record<SeatId, Mood>> = {
  trust: 'serious',
  during: 'neutral',
};
