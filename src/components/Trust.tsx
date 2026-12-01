import { useLayoutEffect, useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { reducedMotion } from '../lib/store';

const STATEMENTS = [
  'مفيش أرباح مضمونة.',
  'التحليل ممكن ينجح أو يفشل.',
  'السوق فيه مكسب وخسارة.',
  'إدارة رأس المال أهم من مطاردة أي سهم.',
  'قرار التنفيذ النهائي مسؤولية صاحب المحفظة.',
];

export function Trust() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (reducedMotion()) return;
    el.classList.add('is-sequenced');
    const items = el.querySelectorAll<HTMLElement>('.trust__list li');
    const sts = Array.from(items).map((li) =>
      ScrollTrigger.create({
        trigger: li,
        start: 'top 62%',
        end: 'bottom 38%',
        toggleClass: { targets: li, className: 'is-current' },
        onEnter: () => li.classList.add('is-seen'),
      }),
    );
    return () => {
      sts.forEach((s) => s.kill());
      el.classList.remove('is-sequenced');
    };
  }, []);
  return (
    <section ref={ref} className="scene trust theme-ink" data-scene="trust" id="trust" aria-labelledby="trust-title">
      <div className="grid trust__grid">
        <div className="trust__head">
          <p className="kicker">
            <bdi className="num">05</bdi> بصراحة
          </p>
          <h2 id="trust-title" className="section-title display">قبل ما تدفع، خلينا واضحين.</h2>
        </div>
        <div className="trust__side shama-row">
          <ShamaLine seat="trust" />
          <Seat id="trust" />
        </div>
        <ol className="trust__list">
          {STATEMENTS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}

