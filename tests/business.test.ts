import { describe, expect, it } from 'vitest';
import {
  PLANS,
  TRANSFER_NUMBERS,
  WHATSAPP_E164,
  WHATSAPP_BASE,
  QUESTION_LINK,
  TWO_MONTH_PER_DAY,
  checkoutWhatsappLink,
  planSummary,
  offerState,
} from '../src/config/business';
import { presentableProof, PROOF_ITEMS } from '../src/config/proof';
import { LINES } from '../src/content/lines';
import { estimateTiming, wordIndexAt } from '../src/speech/timing';

describe('business values (never change)', () => {
  it('prices', () => {
    expect(PLANS.monthly.price).toBe(535);
    expect(PLANS.twoMonths.price).toBe(900);
    expect(PLANS.twoMonths.compareAt).toBe(1070);
    expect(PLANS.twoMonths.saving).toBe(170);
    expect(PLANS.monthly.price * 2).toBe(PLANS.twoMonths.compareAt);
    expect(TWO_MONTH_PER_DAY).toBe(15);
  });

  it('transfer and WhatsApp numbers', () => {
    expect([...TRANSFER_NUMBERS]).toEqual(['01029229932', '01041492082']);
    expect(WHATSAPP_E164).toBe('+201029229932');
    expect(WHATSAPP_BASE).toBe('https://wa.me/201029229932');
  });

  it('prepared messages, exactly', () => {
    expect(PLANS.monthly.whatsappMessage).toBe(
      'مساء الخير يا ميكافيلي، أنا اخترت اشتراك شهر في جروب البرايفت بقيمة 535 جنيه. اسمي: ______، ورقم التحويل: ______، وهبعت صورة إيصال التحويل حالًا.',
    );
    expect(PLANS.twoMonths.whatsappMessage).toBe(
      'مساء الخير يا ميكافيلي، أنا اخترت عرض الشهرين في جروب البرايفت بقيمة 900 جنيه بدل 1070 جنيه. اسمي: ______، ورقم التحويل: ______، وهبعت صورة إيصال التحويل حالًا.',
    );
  });

  it('WhatsApp links are URL-encoded and round-trip', () => {
    for (const id of ['monthly', 'twoMonths'] as const) {
      const url = new URL(checkoutWhatsappLink(id));
      expect(url.origin + url.pathname).toBe('https://wa.me/201029229932');
      expect(url.searchParams.get('text')).toBe(PLANS[id].whatsappMessage);
      expect(checkoutWhatsappLink(id)).not.toMatch(/[\s؀-ۿ]/);
    }
    expect(new URL(QUESTION_LINK).searchParams.get('text')).toBe(
      'مساء الخير يا ميكافيلي، عندي استفسار قبل الاشتراك في جروب البرايفت.',
    );
  });

  it('sticky summaries', () => {
    expect(planSummary(null)).toBe('اختار المدة');
    expect(planSummary('monthly')).toBe('شهر — 535ج');
    expect(planSummary('twoMonths')).toBe('شهران — 900ج • وفر 170ج');
  });

  it('no invented urgency by default', () => {
    expect(offerState()).toEqual({ endsAt: null, expired: false });
  });

  it('Sham’a states the honest maths', () => {
    expect(LINES.twoMonths.text).toBe('دي مش خصومة متخيلة… 535 في اتنين يساوي 1070. العرض 900.');
  });
});

describe('proof', () => {
  it('is hidden without verified evidence', () => {
    expect(PROOF_ITEMS).toHaveLength(0);
    expect(presentableProof()).toHaveLength(0);
  });
  it('rejects items without date/context', () => {
    expect(presentableProof([{ kind: 'review', date: 'x', title: 't', context: 'short', verified: true }])).toHaveLength(0);
  });
});

describe('speech timing', () => {
  it('produces monotonic word timings', () => {
    const t = estimateTiming('x', LINES.hero.text);
    expect(t.words.length).toBe(LINES.hero.text.split(/\s+/).length);
    for (let i = 1; i < t.words.length; i++) expect(t.words[i].start).toBeGreaterThan(t.words[i - 1].start);
    expect(wordIndexAt(t, 0)).toBe(-1);
    expect(wordIndexAt(t, t.duration)).toBe(t.words.length - 1);
  });
});
