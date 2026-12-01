import { useEffect, useRef, useState } from 'react';
import { CURRENCY, checkoutWhatsappLink, offerState, PLANS, PLAN_ORDER, TRANSFER_NUMBERS, WHATSAPP_E164, type PlanId } from '../config/business';
import { getState, reducedMotion, setState, useApp } from '../lib/store';
import { copyText } from '../lib/clipboard';
import { say } from '../speech/engine';
import { ShamaLine } from './ShamaLine';
import { BrandMark } from './Brand';
import { IconCheck, IconClose, IconCopy } from './Icons';
import { VodafoneMark, WhatsAppMark } from './BrandIcons';

const TRUST = ['تحويل مباشر', 'تفعيل بعد مراجعة الإيصال', 'لا يوجد تجديد تلقائي', 'دعم مباشر على واتساب'];

const ORDINAL = ['الأول', 'التاني'];

export function Checkout() {
  const open = useApp((s) => s.checkoutOpen);
  const plan = useApp((s) => s.plan);
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const greeted = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const offer = offerState();

  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) {
      returnFocus.current = document.activeElement as HTMLElement;
      d.classList.remove('is-closing');
      d.showModal();
      document.documentElement.classList.add('sheet-lock');
      d.querySelector<HTMLElement>(getState().plan ? '.pay-num__copy' : '.choice input')?.focus();
      if (!greeted.current) {
        greeted.current = true;
        void say('checkout', 'checkout');
      }
    } else if (!open && d.open) {
      const done = () => {
        d.close();
        d.classList.remove('is-closing');
      };
      if (reducedMotion()) done();
      else {
        d.classList.add('is-closing');
        window.setTimeout(done, 260);
      }
    }
  }, [open]);

  useEffect(() => {
    const d = ref.current!;
    const onClose = () => {
      document.documentElement.classList.remove('sheet-lock');
      setState({ checkoutOpen: false });
      returnFocus.current?.focus?.();
    };
    const onCancel = (e: Event) => {
      e.preventDefault();
      setState({ checkoutOpen: false });
    };
    d.addEventListener('close', onClose);
    d.addEventListener('cancel', onCancel);
    return () => {
      d.removeEventListener('close', onClose);
      d.removeEventListener('cancel', onCancel);
    };
  }, []);

  const close = () => setState({ checkoutOpen: false });

  const copy = async (n: string) => {
    const ok = await copyText(n);
    window.clearTimeout(timer.current);
    if (ok) {
      setCopied(n);
      setCopyFailed(null);
      setAnnounce(`تم نسخ الرقم ${n.split('').join(' ')}`);
    } else {
      setCopyFailed(n);
      setAnnounce('النسخ مش متاح على الجهاز ده — حدد الرقم وانسخه يدويًا.');
    }
    timer.current = window.setTimeout(() => {
      setCopied(null);
      setCopyFailed(null);
    }, 2600);
  };

  const p = plan ? PLANS[plan] : null;

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="sheet-title"
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet__panel">
        <div className="sheet__grab" aria-hidden="true" />
        <header className="sheet__head">
          <h2 id="sheet-title" className="sheet__title">الاشتراك في الغرفة</h2>
          <button type="button" className="chip chip--icon" onClick={close} aria-label="اقفل">
            <IconClose />
          </button>
        </header>

        <div className="sheet__total" aria-live="polite">
          {p ? (
            <>
              <span className="sheet__total-label">المبلغ المطلوب — {p.name}</span>
              <span className="sheet__total-value">
                <bdi className="num">{p.price}</bdi> {CURRENCY}
              </span>
              {p.compareAt && (
                <span className="sheet__total-note">
                  بدل <s><bdi className="num">{p.compareAt}</bdi></s> — وفرت <bdi className="num">{p.saving}</bdi> {CURRENCY}
                </span>
              )}
            </>
          ) : (
            <span className="sheet__total-label">اختار العرض الأول عشان يظهر المبلغ.</span>
          )}
        </div>

        <ul className="pay-trust" aria-label="طريقة الاشتراك">
          {TRUST.map((t) => (
            <li key={t}>
              <IconCheck width={16} height={16} />
              {t}
            </li>
          ))}
        </ul>

        <div className="sheet__shama">
          <BrandMark size={28} />
          <ShamaLine seat="checkout" />
        </div>

        <ol className="steps">
          <li className={`step ${plan ? 'is-done' : 'is-current'}`}>
            <h3 className="step__title">
              <span className="step__n num">1</span> اختار العرض
            </h3>
            <div className="choices" role="radiogroup" aria-label="العرض">
              {PLAN_ORDER.map((id: PlanId) => {
                const pl = PLANS[id];
                const disabled = id === 'twoMonths' && offer.expired;
                return (
                  <label key={id} className={`choice ${plan === id ? 'is-selected' : ''}`}>
                    <input type="radio" name="sheet-plan" checked={plan === id} disabled={disabled} onChange={() => setState({ plan: id })} />
                    <span className="choice__name">{pl.name}</span>
                    <span className="choice__price">
                      <bdi className="num">{pl.price}</bdi> {CURRENCY}
                    </span>
                    {pl.saving ? (
                      <span className="choice__note">
                        وفر <bdi className="num">{pl.saving}</bdi> {CURRENCY}
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </li>

          <li className={`step ${plan ? (copied ? 'is-done' : 'is-current') : ''}`}>
            <h3 className="step__title">
              <span className="step__n num">2</span> حوّل المبلغ
            </h3>
            <p className="pay-method">
              <VodafoneMark size={24} title="شعار فودافون" />
              <span>
                الدفع عبر <bdi lang="en" dir="ltr">Vodafone Cash</bdi>
              </span>
            </p>
            <ul className="pay-nums">
              {TRANSFER_NUMBERS.map((n, i) => (
                <li key={n} className={`pay-num ${copied === n ? 'is-copied' : ''}`}>
                  <span className="pay-num__label">
                    <VodafoneMark size={14} title="Vodafone Cash" />
                    رقم <bdi lang="en" dir="ltr">Vodafone Cash</bdi> {ORDINAL[i]}
                  </span>
                  <bdi className="num pay-num__value" dir="ltr">
                    {n}
                  </bdi>
                  <button type="button" className="pay-num__copy" onClick={() => void copy(n)} aria-label={`انسخ الرقم ${n}`}>
                    {copied === n ? <IconCheck /> : <IconCopy />}
                    <span>{copied === n ? 'تم نسخ الرقم' : copyFailed === n ? 'انسخه يدويًا' : 'انسخ'}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="step__note">حوّل المبلغ المحدد، ثم اضغط «تم التحويل» وابعت صورة الإيصال على واتساب.</p>
            <p className="fine pay-disclaimer">
              <bdi lang="en" dir="ltr">Vodafone Cash</bdi> هي طريقة الدفع فقط؛ الموقع غير تابع لفودافون ولا برعايتها.
            </p>
          </li>

          <li className={`step ${copied ? 'is-current' : ''}`}>
            <h3 className="step__title">
              <span className="step__n num">3</span> ابعت الإيصال
            </h3>
            <p className="step__note">
              واتساب هيفتح برسالة جاهزة: اكتب اسمك ورقم التحويل مكان الخطوط، و<strong>أرفق صورة الإيصال بنفسك</strong> بعد ما المحادثة تفتح — الصورة مش بتترفق تلقائي.
            </p>
            {p && (
              <blockquote className="msg-preview" aria-label="الرسالة الجاهزة">
                {p.whatsappMessage.split(/([0-9]+)/).map((t, i) => (/^[0-9]+$/.test(t) ? <bdi key={i} className="num">{t}</bdi> : t))}
              </blockquote>
            )}
            {plan ? (
              <a className="btn btn--ink btn--block" href={checkoutWhatsappLink(plan)} target="_blank" rel="noopener noreferrer">
                <WhatsAppMark size={22} />
                تم التحويل — افتح واتساب
              </a>
            ) : (
              <button type="button" className="btn btn--ink btn--block" disabled>
                اختار العرض الأول
              </button>
            )}
            <p className="fine step__wa">
              واتساب: <bdi className="num" dir="ltr">{WHATSAPP_E164}</bdi>
            </p>
          </li>
        </ol>
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
      </div>
    </dialog>
  );
}
