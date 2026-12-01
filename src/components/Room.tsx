import { useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { reducedMotion, useApp } from '../lib/store';

function Items({ items }: { items: string[] }) {
  return (
    <ol className="scene-list">
      {items.map((t, i) => (
        <li key={t}>
          <span className="scene-list__n num" aria-hidden="true">
            {String(i + 1).padStart(2, '0')}
          </span>
          {t}
        </li>
      ))}
    </ol>
  );
}

function Before() {
  const ref = useRef<HTMLElement>(null);
  const rm = useApp(reducedMotion);
  useLayoutEffect(() => {
    const el = ref.current!;
    const time = el.querySelector<HTMLElement>('.clock__time')!;
    const set = (p: number) => {
      el.style.setProperty('--clock', p.toFixed(4));
      const mins = Math.min(30, Math.round(p * 30));
      time.textContent = mins >= 30 ? '10:00' : `09:${String(30 + mins).padStart(2, '0')}`;
    };
    if (rm) {
      set(0.93);
      return;
    }
    set(0);
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top 70%',
      end: 'bottom 40%',
      scrub: 0.4,
      onUpdate: (self) => set(self.progress * 0.97),
    });
    return () => st.kill();
  }, [rm]);

  return (
    <section ref={ref} className="scene before theme-paper" data-scene="before" aria-labelledby="before-title">
      <div className="grid scene__grid">
        <p className="kicker">
          <bdi className="num">01</bdi> قبل الجلسة
        </p>
        <h2 id="before-title" className="section-title display">قبل ما السوق يفتح.</h2>
        <Items items={['قراءة حالة السوق.', 'تحديد القطاعات الموجودة تحت المراقبة.', 'تنظيم الأسهم والسيناريوهات.', 'تحديد المخاطرة قبل الانفعال.']} />
        <div className="scene__visual before__visual">
          <svg className="calm-lines" viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 90 C 80 86, 160 94, 240 88 S 360 92, 400 89" />
            <path d="M0 150 C 90 146, 170 153, 250 149 S 350 151, 400 148" />
            <path d="M0 210 C 70 213, 150 206, 230 210 S 340 207, 400 211" />
          </svg>
          <div className="gate" aria-hidden="true">
            <span />
            <span />
          </div>
          <Seat id="before" />
          <div className="clock">
            <div className="clock__track" aria-hidden="true">
              <span className="clock__marker" />
            </div>
            <p className="clock__labels">
              <span className="clock__time num" aria-hidden="true">09:30</span>
              <span>
                فتح الجلسة <bdi className="num">10:00</bdi>
              </span>
            </p>
          </div>
          <ShamaLine seat="before" className="scene__line" />
        </div>
      </div>
    </section>
  );
}

const TICKER = ['سيولة', 'مخاطرة', 'متابعة', 'خطة', 'تحديث'];

/** Generic labels only — no prices, symbols, logos or live data. Decorative. */
function Ticker() {
  const run = [...TICKER, ...TICKER, ...TICKER];
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker__track">
        {[0, 1].map((k) => (
          <ul key={k} className="ticker__run">
            {run.map((t, i) => (
              <li key={i}>
                <span className={`ticker__mark ticker__mark--${i % 3}`} />
                {t}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

function During() {
  return (
    <section className="scene during theme-dark" data-scene="during" aria-labelledby="during-title">
      <Ticker />
      <div className="grid scene__grid">
        <p className="kicker">
          <bdi className="num">02</bdi> أثناء الجلسة
        </p>
        <h2 id="during-title" className="section-title display">وقت الحركة، الكلام يقل.</h2>
        <Items items={['متابعة حركة السيولة.', 'تحديث السيناريو عند تغير المعطيات.', 'تنبيهات مختصرة.', 'إدارة مخاطرة واضحة.']} />
        <div className="scene__visual during__visual">
          <div className="volatility" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <svg key={i} className={`vol vol--${i}`} viewBox="0 0 800 100" preserveAspectRatio="none">
                <path d="M0 50 L40 30 L80 62 L120 20 L160 70 L200 38 L240 58 L280 18 L320 66 L360 34 L400 50 L440 30 L480 62 L520 20 L560 70 L600 38 L640 58 L680 18 L720 66 L760 34 L800 50" />
              </svg>
            ))}
          </div>
          <Seat id="during" />
          <ShamaLine seat="during" className="scene__line" />
        </div>
      </div>
    </section>
  );
}

function After() {
  return (
    <section className="scene after theme-return" data-scene="after" aria-labelledby="after-title">
      <div className="grid scene__grid">
        <p className="kicker">
          <bdi className="num">03</bdi> بعد الجلسة
        </p>
        <h2 id="after-title" className="section-title display">بعد الجلسة، نراجع مش نبرر.</h2>
        <Items items={['مراجعة ما حدث.', 'متابعة السيناريوهات المفتوحة.', 'التعلم من الاختلاف بين الخطة والتنفيذ.', 'الاستعداد للجلسة التالية.']} />
        <div className="scene__visual after__visual">
          <svg className="review" viewBox="0 0 400 220" aria-hidden="true">
            <path className="review__plan" d="M10 170 C 90 150, 170 110, 250 90 S 360 60, 390 50" />
            <path className="review__actual" d="M10 170 C 80 160, 140 140, 200 138 S 300 120, 390 104" />
            <line className="review__gap" x1="390" x2="390" y1="54" y2="100" />
          </svg>
          <ul className="review__legend" aria-hidden="true">
            <li><span className="key key--plan" />الخطة</li>
            <li><span className="key key--actual" />التنفيذ</li>
            <li><span className="key key--gap" />الفرق = الدرس</li>
          </ul>
          <Seat id="after" />
          <ShamaLine seat="after" className="scene__line" />
        </div>
      </div>
    </section>
  );
}

export function Room() {
  useLayoutEffect(() => {
    // the volatile lines only run while the scene is on screen
    const inview = ScrollTrigger.create({ trigger: '.during', start: 'top bottom', end: 'bottom top', toggleClass: 'is-inview' });
    if (reducedMotion()) return () => inview.kill();
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.room .scene-list li').forEach((li) => {
        gsap.from(li, { y: 28, opacity: 0, duration: 0.7, ease: 'power3.out', scrollTrigger: { trigger: li, start: 'top 88%', once: true } });
      });
    });
    return () => {
      ctx.revert();
      inview.kill();
    };
  }, []);
  return (
    <div className="room" id="room">
      <Before />
      <During />
      <After />
    </div>
  );
}
