import { useRef } from 'react';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { CURRENCY, OFFER_ENDS_AT, offerState, PLANS, QUESTION_LINK, TWO_MONTH_PER_DAY, type PlanId } from '../config/business';
import { useApp } from '../lib/store';
import { choosePlanInScene, openCheckout } from '../lib/plan';
import { IconArrow } from './Icons';
import { WhatsAppMark } from './BrandIcons';

function Price({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`price ${className}`}>
      <bdi className="num">{n}</bdi> {CURRENCY}
    </span>
  );
}

export function Pricing() {
  const plan = useApp((s) => s.plan);
  const savingRef = useRef<HTMLSpanElement>(null);
  const offer = offerState();
  const two = PLANS.twoMonths;
  const one = PLANS.monthly;

  const onPick = (id: PlanId) => void choosePlanInScene(id, savingRef.current);

  return (
    <section className="scene pricing theme-paper" data-scene="pricing" id="pricing" aria-labelledby="pricing-title">
      <div className="grid pricing__grid">
        <p className="kicker">
          <bdi className="num">06</bdi> القرار
        </p>
        <h2 id="pricing-title" className="section-title display pricing__title">اختار مدة المتابعة.</h2>

        <div className="plans" role="radiogroup" aria-labelledby="pricing-title">
          <label className={`plan plan--one ${plan === 'monthly' ? 'is-selected' : ''}`}>
            <input type="radio" name="plan" value="monthly" checked={plan === 'monthly'} onChange={() => onPick('monthly')} />
            <span className="plan__name">{one.name}</span>
            <Price n={one.price} className="plan__price" />
            <span className="plan__desc">{one.description}</span>
            <span className="plan__mark" aria-hidden="true">
              <span className="plan__dot" />
              {plan === 'monthly' ? 'اخترت ده' : 'اختار'}
            </span>
          </label>

          <label className={`plan plan--two ${plan === 'twoMonths' ? 'is-selected' : ''} ${offer.expired ? 'is-expired' : ''}`}>
            <input
              type="radio"
              name="plan"
              value="twoMonths"
              checked={plan === 'twoMonths'}
              disabled={offer.expired}
              onChange={() => onPick('twoMonths')}
            />
            <span className="plan__tag">الأوفر</span>
            <span className="plan__name">{two.name}</span>
            <span className="plan__compare">
              <s aria-label={`بدل ${two.compareAt} ${CURRENCY}`}>
                <bdi className="num">{two.compareAt}</bdi> {CURRENCY}
              </s>
            </span>
            <Price n={two.price} className="plan__price" />
            <span className="plan__saving" ref={savingRef}>
              وفرت <bdi className="num">{two.saving}</bdi> {CURRENCY}
            </span>
            <span className="plan__perday">
              حوالي <bdi className="num">{TWO_MONTH_PER_DAY}</bdi> {CURRENCY} في اليوم.
            </span>
            <span className="plan__desc">{two.description}</span>
            {OFFER_ENDS_AT && offer.endsAt && (
              <span className="plan__expiry fine">
                {offer.expired ? 'العرض انتهى.' : <>العرض متاح لحد <time dateTime={OFFER_ENDS_AT}>{offer.endsAt.toLocaleDateString('ar-EG')}</time>.</>}
              </span>
            )}
            <span className="plan__mark" aria-hidden="true">
              <span className="plan__dot" />
              {plan === 'twoMonths' ? 'اخترت ده' : 'اختار'}
            </span>
          </label>
        </div>

        <div className="pricing__side shama-row">
          <ShamaLine seat="pricing" live />
          <Seat id="pricing" />
        </div>

        <div className="pricing__actions">
          <button type="button" className="btn btn--ink" onClick={openCheckout}>
            {plan ? 'كمّل الاشتراك' : 'اختار المدة وكمّل'}
            <IconArrow />
          </button>
          <a href={QUESTION_LINK} className="link-quiet" target="_blank" rel="noopener noreferrer">
            <WhatsAppMark size={18} />
            عندك سؤال؟ اسأل قبل ما تدفع
          </a>
        </div>
      </div>
    </section>
  );
}
