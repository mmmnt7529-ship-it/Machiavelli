import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { QUESTION_LINK } from '../config/business';
import { reducedMotion } from '../lib/store';
import { WhatsAppMark } from './BrandIcons';

const CANDLES = [
  { o: 78, c: 46, h: 30, l: 90 },
  { o: 48, c: 64, h: 38, l: 80 },
  { o: 64, c: 34, h: 20, l: 74 },
  { o: 36, c: 52, h: 26, l: 66 },
  null, // Sham'a's place
  { o: 50, c: 28, h: 14, l: 60 },
  { o: 30, c: 44, h: 20, l: 56 },
  { o: 44, c: 16, h: 6, l: 52 },
];

export function Final() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from('.final__candle', {
        scaleY: 0,
        opacity: 0,
        transformOrigin: '50% 50%',
        duration: 0.5,
        stagger: { each: 0.07, from: 'center' },
        ease: 'power3.out',
        scrollTrigger: { trigger: '.final__chart', start: 'top 75%', once: true },
      });
    }, ref);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={ref} className="scene final theme-ink" data-scene="final" aria-labelledby="final-title">
      <div className="grid final__grid">
        <h2 id="final-title" className="sr-only">الخطوة الأخيرة</h2>
        <div className="final__chart" aria-hidden="true">
          {CANDLES.map((c, i) =>
            c ? (
              <svg key={i} className={`final__candle ${c.c < c.o ? 'is-up' : 'is-down'}`} viewBox="0 0 30 100" preserveAspectRatio="xMidYMid meet">
                <line x1="15" x2="15" y1={c.h} y2={c.l} />
                <rect x="5" y={Math.min(c.o, c.c)} width="20" height={Math.max(4, Math.abs(c.o - c.c))} rx="2" />
              </svg>
            ) : (
              <div key={i} className="final__slot">
                <Seat id="final" />
              </div>
            ),
          )}
        </div>
        <ShamaLine seat="final" className="final__line" />
        <div className="final__ctas">
          <a href="#pricing" className="btn btn--mint">
            اختار اشتراكك
          </a>
          <a href={QUESTION_LINK} className="btn btn--ghost-light" target="_blank" rel="noopener noreferrer">
            <WhatsAppMark />
            اسأل ميكافيلي
          </a>
        </div>
      </div>
    </section>
  );
}
