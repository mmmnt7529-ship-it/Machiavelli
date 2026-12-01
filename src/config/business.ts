/**
 * Single source of truth for every business value on the site.
 * Prices, transfer numbers, the WhatsApp number and the prepared messages
 * MUST only be edited here. Tests in tests/business.test.ts lock them down.
 */

export type PlanId = 'monthly' | 'twoMonths';

export interface Plan {
  id: PlanId;
  /** Short label for the sticky bar */
  short: string;
  /** Display name */
  name: string;
  price: number;
  /** Full price before the offer, if any */
  compareAt?: number;
  /** Amount saved (always compareAt − price) */
  saving?: number;
  days: number;
  description: string;
  whatsappMessage: string;
}

export const CURRENCY = 'جنيه';
export const CURRENCY_SHORT = 'ج';

const MONTHLY_PRICE = 535;
const TWO_MONTH_PRICE = 900;
const TWO_MONTH_COMPARE = MONTHLY_PRICE * 2; // 1070

export const PLANS: Record<PlanId, Plan> = {
  monthly: {
    id: 'monthly',
    short: 'شهر',
    name: 'شهر واحد',
    price: MONTHLY_PRICE,
    days: 30,
    description: 'مناسب لو عاوز تبدأ لمدة شهر.',
    whatsappMessage:
      'مساء الخير يا ميكافيلي، أنا اخترت اشتراك شهر في جروب البرايفت بقيمة 535 جنيه. اسمي: ______، ورقم التحويل: ______، وهبعت صورة إيصال التحويل حالًا.',
  },
  twoMonths: {
    id: 'twoMonths',
    short: 'شهران',
    name: 'شهرين',
    price: TWO_MONTH_PRICE,
    compareAt: TWO_MONTH_COMPARE,
    saving: TWO_MONTH_COMPARE - TWO_MONTH_PRICE, // 170
    days: 60,
    description: 'شهران كاملان من المتابعة من غير تجديد بعد أول شهر.',
    whatsappMessage:
      'مساء الخير يا ميكافيلي، أنا اخترت عرض الشهرين في جروب البرايفت بقيمة 900 جنيه بدل 1070 جنيه. اسمي: ______، ورقم التحويل: ______، وهبعت صورة إيصال التحويل حالًا.',
  },
};

export const PLAN_ORDER: PlanId[] = ['monthly', 'twoMonths'];

/** 900 / 60 days = 15 EGP per day */
export const TWO_MONTH_PER_DAY = Math.round(TWO_MONTH_PRICE / PLANS.twoMonths.days);

/** Transfer numbers, in display order. */
export const TRANSFER_NUMBERS = ['01029229932', '01041492082'] as const;

/** WhatsApp number for receipts and questions (E.164 without the plus for wa.me). */
export const WHATSAPP_E164 = '+201029229932';
export const WHATSAPP_WA_ID = '201029229932';
export const WHATSAPP_BASE = `https://wa.me/${WHATSAPP_WA_ID}`;

export const QUESTION_MESSAGE =
  'مساء الخير يا ميكافيلي، عندي استفسار قبل الاشتراك في جروب البرايفت.';

/**
 * Optional real end date for the two-month offer (ISO 8601, e.g. "2027-01-31T23:59:59+02:00").
 * Leave null when there is no real deadline — the site never invents urgency.
 */
export const OFFER_ENDS_AT: string | null = null;

export function whatsappLink(message: string): string {
  return `${WHATSAPP_BASE}?text=${encodeURIComponent(message)}`;
}

export function checkoutWhatsappLink(plan: PlanId): string {
  return whatsappLink(PLANS[plan].whatsappMessage);
}

export const QUESTION_LINK = whatsappLink(QUESTION_MESSAGE);

export function offerState(now: Date = new Date()): { endsAt: Date | null; expired: boolean } {
  if (!OFFER_ENDS_AT) return { endsAt: null, expired: false };
  const endsAt = new Date(OFFER_ENDS_AT);
  if (Number.isNaN(endsAt.getTime())) return { endsAt: null, expired: false };
  return { endsAt, expired: now.getTime() > endsAt.getTime() };
}

/** Sticky-bar summary text. */
export function planSummary(plan: PlanId | null): string {
  if (!plan) return 'اختار المدة';
  if (plan === 'monthly') return `شهر — ${PLANS.monthly.price}${CURRENCY_SHORT}`;
  return `شهران — ${PLANS.twoMonths.price}${CURRENCY_SHORT} • وفر ${PLANS.twoMonths.saving}${CURRENCY_SHORT}`;
}
