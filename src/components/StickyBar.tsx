import { useEffect, useRef, useState } from 'react';
import { planSummary } from '../config/business';
import { useApp } from '../lib/store';
import { openCheckout } from '../lib/plan';

/**
 * Sticky conversion control. The page reserves space for it at the bottom
 * (see .site-footer padding), so it never covers content.
 */
export function StickyBar() {
  const plan = useApp((s) => s.plan);
  const open = useApp((s) => s.checkoutOpen);
  const intro = useApp((s) => s.intro);
  // the pricing and final scenes have their own CTAs — don't double up or cover them
  const seat = useApp((s) => s.activeSeat);
  const [shown, setShown] = useState(false);
  const [compact, setCompact] = useState(false);
  const lastY = useRef(0);
  const acc = useRef(0);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        const dy = y - lastY.current;
        lastY.current = y;
        setShown(y > window.innerHeight * 0.55);
        // hysteresis so it never flickers
        acc.current = Math.sign(dy) === Math.sign(acc.current) ? acc.current + dy : dy;
        if (acc.current > 48) setCompact(true);
        else if (acc.current < -24) setCompact(false);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const visible = shown && !open && intro === 'done' && seat !== 'pricing' && seat !== 'final';
  return (
    <div className={`sticky ${visible ? 'is-visible' : ''} ${compact ? 'is-compact' : ''}`} aria-hidden={!visible}>
      <div className="sticky__inner">
        <p className="sticky__summary">
          <span className="sticky__label">{plan ? 'اختيارك' : 'الاشتراك'}</span>
          <span className={`sticky__plan ${plan ? '' : 'is-empty'}`}>
            {plan ? <SummaryText text={planSummary(plan)} /> : planSummary(null)}
          </span>
        </p>
        <button type="button" className="btn btn--ink sticky__cta" onClick={openCheckout} tabIndex={visible ? 0 : -1}>
          كمّل الاشتراك
        </button>
      </div>
    </div>
  );
}

function SummaryText({ text }: { text: string }) {
  // isolate each number so "900ج" never reorders in RTL
  const parts = text.split(/([0-9]+)/);
  return <>{parts.map((p, i) => (/^[0-9]+$/.test(p) ? <bdi key={i} className="num">{p}</bdi> : p))}</>;
}
