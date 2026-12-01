import { useEffect, useRef } from 'react';
import { measure, registerLayer, relayout, startIdle, tap } from './director';
import { ch, MOOD_RIM } from './state';
import { ShamaSvg } from './ShamaSvg';
import type { ShamaRenderer } from './webgl';
import { getState, reducedMotion, setState, useApp } from '../lib/store';
import { deviceTier, isCoarse, isSmallScreen } from '../lib/device';

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export function ShamaLayer() {
  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const webgl = useApp((s) => s.webgl);
  const intro = useApp((s) => s.intro);

  useEffect(() => {
    const layer = layerRef.current!;
    let renderer: ShamaRenderer | null = null;
    let visible = true;
    let size = { w: 240, h: 343 };
    let disposed = false;

    const updateRunning = () => {
      const on = visible && !document.hidden;
      renderer?.setRunning(on);
      svgLoop(on && getState().webgl !== 'ready');
    };

    registerLayer(layer, (w, h) => {
      size = { w, h };
      renderer?.setSize(w, h);
    });

    /* ---- SVG fallback animation (cheap attribute updates) ---- */
    let svgRaf = 0;
    const svg = svgRef.current!;
    const q = <T extends Element>(s: string) => svg.querySelector<T>(s)!;
    const rootG = q<SVGGElement>('.sh-root');
    const eye0 = q<SVGGElement>('.sh-eye-0');
    const eye1 = q<SVGGElement>('.sh-eye-1');
    const mouth = q<SVGRectElement>('.sh-mouth');
    const rim = q<SVGRectElement>('.sh-rim');
    const brow = q<SVGGElement>('.sh-brow');
    const line = q<SVGPathElement>('.sh-line');
    const face = q<SVGGElement>('.sh-face');
    const glassesG = q<SVGGElement>('.sh-glasses');
    const calm = line.getAttribute('d')!;
    let t = 0;
    const svgFrame = () => {
      t += 1 / 60;
      const sq = Math.max(-1, Math.min(1, ch.squash));
      const yaw = Math.cos(ch.rotY);
      rootG.setAttribute(
        'transform',
        `translate(70 160) rotate(${((ch.lean * 180) / Math.PI).toFixed(2)}) scale(${(yaw * (1 - sq * 0.025)).toFixed(3)} ${(1 + sq * 0.05).toFixed(3)}) translate(-70 ${(-160 - ch.lift * 40).toFixed(2)})`,
      );
      face.style.opacity = String(ch.awake);
      const gx = ch.gazeX * 2.5;
      const gy = ch.gazeY * 2;
      eye0.style.transform = `translate(${gx}px, ${gy}px) scaleY(${Math.max(0.08, ch.eyes)})`;
      eye1.style.transform = `translate(${gx}px, ${gy}px) scaleY(${Math.max(0.08, ch.eyes * (1 - ch.wink * 0.94))})`;
      mouth.style.transform = `scale(${0.55 + ch.mouthWide * 0.6}, ${1 + ch.mouthOpen * 3})`;
      const r = MOOD_RIM[ch.mood];
      rim.setAttribute('stroke', r.color);
      rim.setAttribute('stroke-opacity', String(Math.min(1, r.strength * 0.8)));
      brow.style.transform = `translateY(${-Math.max(0, ch.brow) * 3}px) rotate(${Math.max(0, ch.brow) * 8}deg)`;
      brow.style.transformOrigin = '70px 40px';
      glassesG.setAttribute('opacity', String(ch.glasses));
      glassesG.setAttribute('transform', `translate(0 ${((1 - ch.glasses) * -30).toFixed(1)})`);
      if (ch.speak > 0.05) {
        let d = '';
        for (let i = 0; i <= 14; i++) {
          const x = 42 + i * 4;
          const env = Math.sin((i / 14) * Math.PI);
          const y = 128 + Math.sin(i * 1.3 + t * 20) * 9 * ch.speak * env;
          d += `${i ? 'L' : 'M'}${x} ${y.toFixed(1)} `;
        }
        line.setAttribute('d', d);
      } else if (line.getAttribute('d') !== calm) line.setAttribute('d', calm);
      svgRaf = requestAnimationFrame(svgFrame);
    };
    let svgOn = false;
    function svgLoop(on: boolean) {
      if (on === svgOn) return;
      svgOn = on;
      if (on) svgRaf = requestAnimationFrame(svgFrame);
      else cancelAnimationFrame(svgRaf);
    }
    svgLoop(true);

    /* ---- visibility ---- */
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        updateRunning();
      },
      { rootMargin: '120px' },
    );
    io.observe(layer);
    const onVis = () => updateRunning();
    document.addEventListener('visibilitychange', onVis);

    /* ---- layout ---- */
    const ro = new ResizeObserver(() => relayout());
    ro.observe(document.body);
    const onResize = () => relayout();
    window.addEventListener('resize', onResize);
    document.fonts?.ready.then(() => relayout());

    /* ---- lazy-load the 3D runtime after essential HTML ---- */
    const load = async () => {
      if (disposed) return;
      if (!webglAvailable()) {
        setState({ webgl: 'failed' });
        return;
      }
      try {
        const mod = await import('./webgl');
        if (disposed) return;
        measure();
        renderer = mod.createShama(canvasRef.current!, {
          mobile: isCoarse() || isSmallScreen(),
          tier: deviceTier(),
          reduced: () => reducedMotion(),
          onLost: () => {
            renderer?.setRunning(false);
            setState({ webgl: 'failed' });
            svgLoop(visible);
          },
        });
        renderer.setSize(size.w, size.h);
        setState({ webgl: 'ready' });
        updateRunning();
      } catch (err) {
        console.warn('[shama] WebGL unavailable, using SVG fallback', err);
        setState({ webgl: 'failed' });
      }
    };
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) ric(() => void load(), { timeout: 900 });
    else window.setTimeout(() => void load(), 200);

    startIdle();

    return () => {
      disposed = true;
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      cancelAnimationFrame(svgRaf);
      renderer?.dispose();
      registerLayer(null);
    };
  }, []);

  return (
    <div ref={layerRef} className={`shama-layer${intro === 'playing' ? ' is-intro' : ''}`} data-renderer={webgl}>
      <button
        type="button"
        className="shama-hit"
        onClick={tap}
        aria-label="شمعة — اضغط عليها عشان تقول تعليق"
      >
        <ShamaSvg ref={svgRef} />
        <canvas ref={canvasRef} className="shama-canvas" aria-hidden="true" />
      </button>
    </div>
  );
}
