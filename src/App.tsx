import { useEffect, useLayoutEffect } from 'react';
import { Header } from './components/Header';
import { Intro } from './components/Intro';
import { Hero } from './components/Hero';
import { Assessment } from './components/Assessment';
import { Room } from './components/Room';
import { Demo } from './components/Demo';
import { Trust } from './components/Trust';
import { Proof } from './components/Proof';
import { Pricing } from './components/Pricing';
import { StickyBar } from './components/StickyBar';
import { Checkout } from './components/Checkout';
import { Final } from './components/Final';
import { Footer } from './components/Footer';
import { ShamaLayer } from './character/ShamaLayer';
import { flyTo, settleAt } from './character/director';
import { INTRO_KEY, getState, reducedMotion, setState, useApp } from './lib/store';
import { readLocal } from './lib/storage';
import type { SeatId } from './content/lines';

export function App() {
  const intro = useApp((s) => s.intro);
  const rm = useApp(reducedMotion);

  // first visit → cinematic intro; returning visitors (or reduced motion) skip it
  useLayoutEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const seen = readLocal(INTRO_KEY) === 'done';
    if (seen || reducedMotion() || /[?&]nointro\b/.test(location.search)) {
      setState({ intro: 'done' });
      requestAnimationFrame(() => settleAt('hero'));
    } else {
      setState({ intro: 'playing' });
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('rm', rm);
  }, [rm]);

  // the scene crossing the middle of the viewport owns Sham'a
  useEffect(() => {
    if (intro !== 'done') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const id = (e.target as HTMLElement).dataset.scene as SeatId;
          setState({ activeSeat: id });
          if (!getState().checkoutOpen) void flyTo(id);
        }
      },
      { rootMargin: '-46% 0px -46% 0px' },
    );
    document.querySelectorAll('[data-scene]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [intro]);

  return (
    <>
      <a href="#assess" className="skip-link">
        تخطى للمحتوى
      </a>
      <Header />
      <main id="main">
        <Hero />
        <Assessment />
        <Room />
        <Demo />
        <Trust />
        <Proof />
        <Pricing />
        <Final />
      </main>
      <Footer />
      <StickyBar />
      <Checkout />
      <ShamaLayer />
      {intro === 'playing' && <Intro />}
    </>
  );
}
