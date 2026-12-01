import { useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { Seat } from './Seat';
import { ShamaLine } from './ShamaLine';
import { VoiceToggle } from './VoiceToggle';
import { ch } from '../character/state';
import { dock, flyTo, measure } from '../character/director';
import { say, stopSpeech } from '../speech/engine';
import { INTRO_KEY, setState } from '../lib/store';
import { writeLocal } from '../lib/storage';

const CANDLES = [
  // x, open, close, high, low (in viewBox units, y grows downward)
  { x: 90, o: 250, c: 222, h: 206, l: 266 },
  { x: 170, o: 224, c: 236, h: 212, l: 252 },
  { x: 250, o: 236, c: 196, h: 182, l: 246 },
  { x: 330, o: 198, c: 214, h: 186, l: 230 },
  { x: 410, o: 214, c: 180, h: 166, l: 226 },
  // 500 is Sham'a
  { x: 590, o: 176, c: 192, h: 160, l: 206 },
  { x: 670, o: 192, c: 160, h: 146, l: 204 },
  { x: 750, o: 160, c: 172, h: 150, l: 188 },
  { x: 830, o: 172, c: 140, h: 126, l: 182 },
  { x: 910, o: 140, c: 150, h: 128, l: 164 },
];
const LINE = 'M40 262 L90 236 L170 230 L250 216 L330 206 L410 197 L500 186 L590 184 L670 176 L750 166 L830 156 L910 145 L960 140';

export function Intro() {
  const root = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const finished = useRef(false);

  const finish = (skipped: boolean) => {
    if (finished.current) return;
    finished.current = true;
    tlRef.current?.kill();
    writeLocal(INTRO_KEY, 'done');
    document.documentElement.classList.remove('intro-lock');
    gsap.killTweensOf(ch);
    Object.assign(ch, { awake: 1, eyes: 1, rotY: 0, lift: 0, lean: 0, squash: 0, mood: 'neutral' });
    if (skipped) {
      stopSpeech();
      document.querySelectorAll('.hero .reveal-line').forEach((el) => ((el as HTMLElement).style.transform = ''));
      setState({ intro: 'done', activeSeat: 'hero' });
      requestAnimationFrame(() => {
        measure();
        dock('hero');
        void flyTo('hero', { duration: 0.01 });
      });
    } else {
      setState({ intro: 'done', activeSeat: 'hero' });
    }
  };

  useLayoutEffect(() => {
    document.documentElement.classList.add('intro-lock');
    window.scrollTo(0, 0);
    setState({ seatLine: {} });
    // pose: a plain candle in the chart, face asleep
    Object.assign(ch, { awake: 0, eyes: 0, rotY: 0, lift: 0, lean: 0, squash: 0, mood: 'neutral', gazeX: 0, gazeY: 0 });
    measure();
    dock('intro');
    const layer = document.querySelector<HTMLElement>('.shama-layer');
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const heroLines = document.querySelectorAll('.hero .reveal-line');

    const tl = gsap.timeline({ onComplete: () => finish(false) });
    tlRef.current = tl;
    gsap.set(layer, { opacity: 0 });
    gsap.set(q('.intro__candle'), { scaleY: 0, transformOrigin: '50% 50%' });
    gsap.set(heroLines, { y: 36 });

    // Beat 1 — silence: one thin price line
    tl.fromTo(q('.intro__price'), { strokeDashoffset: 1200 }, { strokeDashoffset: 0, duration: 1.2, ease: 'power1.inOut' }, 0.1)
      // Beat 2 — formation
      .to(q('.intro__candle'), { scaleY: 1, duration: 0.42, stagger: 0.09, ease: 'power3.out' }, 1.2)
      .to(layer, { opacity: 1, duration: 0.3 }, 1.62)
      .fromTo(ch, { squash: -1 }, { squash: 0, duration: 0.42, ease: 'power3.out' }, 1.62)
      .to(ch, { rotY: -0.55, duration: 0.32, ease: 'power2.inOut' }, 2.15)
      .to(ch, { rotY: 0.55, duration: 0.4, ease: 'power2.inOut' }, 2.5)
      .to(ch, { squash: -0.8, duration: 0.14, ease: 'power2.in' }, 2.85)
      .to(ch, { lift: 0.38, squash: 0.4, duration: 0.3, ease: 'power3.out' }, 2.99)
      .to(ch, { squash: 0, duration: 0.25 }, 3.25)
      .to(q('.intro__slot'), { opacity: 1, duration: 0.3 }, 3.0)
      // Beat 3 — awakening
      .to(ch, { rotY: 0, duration: 0.55, ease: 'power3.inOut' }, 3.0)
      .to(ch, { awake: 1, duration: 0.3 }, 3.2)
      .to(ch, { eyes: 1, duration: 0.18, ease: 'power2.out' }, 3.45)
      .fromTo(q('.intro__wait'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 3.3)
      .call(() => void say('intro', 'intro'), [], 3.75)
      .fromTo(q('.intro__sub'), { opacity: 0 }, { opacity: 1, duration: 0.3 }, 3.7)
      // Beat 4 — reveal: the dark chart folds outward into paper
      .to(q('.intro__chart, .intro__wait, .intro__sub, .intro__slot'), { opacity: 0, duration: 0.35 }, 5.7)
      .to(ch, { lift: 0, duration: 0.4, ease: 'power2.inOut' }, 5.75)
      .to(q('.intro__half--a'), { rotateY: 92, duration: 1.15, ease: 'power3.inOut' }, 5.85)
      .to(q('.intro__half--b'), { rotateY: -92, duration: 1.15, ease: 'power3.inOut' }, 5.85)
      .call(() => {
        void flyTo('hero', { duration: 0.9 });
      }, [], 6.0)
      .to(heroLines, { y: 0, duration: 0.8, stagger: 0.12, ease: 'power3.out' }, 6.35)
      .to(q('.intro__controls'), { opacity: 0, duration: 0.3 }, 6.7)
      .set({}, {}, 7.4);

    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root} className="intro" role="dialog" aria-modal="true" aria-label="مقدمة — شمعة">
      <div className="intro__half intro__half--a" />
      <div className="intro__half intro__half--b" />
      <svg className="intro__chart" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <path className="intro__price" d={LINE} pathLength={1200} strokeDasharray="1200" />
        {CANDLES.map((c) => {
          const up = c.c < c.o;
          return (
            <g key={c.x} className={`intro__candle ${up ? 'is-up' : 'is-down'}`}>
              <line x1={c.x} x2={c.x} y1={c.h} y2={c.l} />
              <rect x={c.x - 13} y={Math.min(c.o, c.c)} width="26" height={Math.abs(c.o - c.c)} rx="3" />
            </g>
          );
        })}
        <rect className="intro__slot" x="484" y="150" width="32" height="70" rx="4" opacity="0" />
      </svg>
      <div className="intro__stage">
        <Seat id="intro" />
      </div>
      <p className="intro__wait">استنى…</p>
      <div className="intro__sub">
        <ShamaLine seat="intro" />
      </div>
      <div className="intro__controls">
        <VoiceToggle className="chip--dark" />
        <button type="button" className="chip chip--dark" onClick={() => finish(true)}>
          تخطي المقدمة
        </button>
      </div>
    </div>
  );
}
