import { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { say } from '../speech/engine';
import { reducedMotion } from '../lib/store';
import type { LineId } from '../content/lines';

const FIELDS: { label: string; value: string; line: LineId; mono?: boolean }[] = [
  { label: 'اسم السهم', value: 'سهم تجريبي', line: 'demoName' },
  { label: 'الكود', value: 'DEMO', line: 'demoName', mono: true },
  { label: 'سبب المتابعة', value: 'مثال: تماسك فوق منطقة دعم مع تحسن تدريجي في التداول', line: 'demoReason' },
  { label: 'منطقة المتابعة', value: '00.00 – 00.00', line: 'demoZone', mono: true },
  { label: 'نسبة المخاطرة', value: '1% من المحفظة كحد أقصى (مثال)', line: 'demoRisk' },
  { label: 'حالة السيولة', value: 'متوسطة — بتتحسن (مثال)', line: 'demoLiquidity' },
  { label: 'عدد الجلسات', value: '3 جلسات متابعة', line: 'demoSessions' },
  { label: 'وقت آخر تحديث', value: '00:00 — DEMO', line: 'demoUpdated', mono: true },
  { label: 'تغير السيناريو', value: 'لو المعطيات اتغيرت، بتنزل رسالة تحديث بالسيناريو الجديد', line: 'demoScenario' },
];

function Value({ v, mono }: { v: string; mono?: boolean }) {
  if (mono) return <bdi className="num" dir="ltr">{v}</bdi>;
  // isolate digits/Latin runs inside Arabic values
  const parts = v.split(/([0-9][0-9%.]*|DEMO)/);
  return (
    <>
      {parts.map((p, i) => (/^([0-9]|DEMO)/.test(p) ? <bdi key={i} className="num">{p}</bdi> : p))}
    </>
  );
}

export function Demo() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (reducedMotion()) return;
    const el = ref.current!;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: el.querySelector('.demo__stage'), start: 'top 72%', once: true } });
      tl.fromTo('.demo__chart path', { strokeDashoffset: 900 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.out' })
        .fromTo(
          '.wa',
          { xPercent: -18, y: 60, scale: 0.72, rotate: -3, opacity: 0, transformOrigin: '0% 100%' },
          { xPercent: 0, y: 0, scale: 1, rotate: 0, opacity: 1, duration: 0.85, ease: 'power3.out' },
          0.45,
        )
        .from('.wa__row', { opacity: 0, y: 8, stagger: 0.05, duration: 0.3 }, 0.9);
    }, el);
    return () => ctx.revert();
  }, []);

  const pick = (i: number) => {
    setActive(i);
    void say(FIELDS[i].line, 'demo');
  };

  return (
    <section ref={ref} className="scene demo theme-paper" data-scene="demo" id="demo" aria-labelledby="demo-title">
      <div className="grid demo__grid">
        <p className="kicker">
          <bdi className="num">04</bdi> شكل الرسالة
        </p>
        <h2 id="demo-title" className="section-title display">شكل المتابعة، مش توصية فعلية.</h2>
        <p className="demo__label">
          <span className="tag num">DEMO</span>
          مثال توضيحي فقط — لا يمثل سهمًا أو توصية حقيقية.
        </p>

        <div className="demo__stage">
          <svg className="demo__chart" viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 160 L70 140 L120 150 L190 110 L250 122 L320 84 L380 96 L450 60 L520 70 L600 40" pathLength={900} strokeDasharray="900" />
          </svg>

          <article className="wa" aria-label="مثال رسالة متابعة — تجريبي">
            <header className="wa__head">
              <span className="wa__avatar" aria-hidden="true" />
              <span>
                <strong className="wa__name">غرفة ميكافيلي • متابعة</strong>
                <span className="wa__meta">رسالة تجريبية</span>
              </span>
              <span className="tag tag--dark num">DEMO</span>
            </header>
            <div className="wa__bubble">
              <p className="wa__intro">اضغط على أي سطر عشان تعرف هو موجود ليه:</p>
              <dl className="wa__fields">
                {FIELDS.map((f, i) => (
                  <div key={f.label} className={`wa__row ${active === i ? 'is-active' : ''}`}>
                    <dt>
                      <button type="button" className="wa__btn" onClick={() => pick(i)} aria-pressed={active === i}>
                        {f.label}
                      </button>
                    </dt>
                    <dd>
                      <Value v={f.value} mono={f.mono} />
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="wa__time num" aria-hidden="true">00:00 ✓✓</p>
            </div>
            <p className="wa__watermark num" aria-hidden="true">DEMO</p>
          </article>

          <div className="demo__side shama-row">
            <ShamaLine seat="demo" live />
            <Seat id="demo" />
          </div>
        </div>
      </div>
    </section>
  );
}
