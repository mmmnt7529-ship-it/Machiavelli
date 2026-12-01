import { gsap } from 'gsap';
import type { PlanId } from '../config/business';
import { catchNumber, flyTo, wink } from '../character/director';
import { say } from '../speech/engine';
import { getState, reducedMotion, setState } from './store';

let savingShown = false;

/** Explicit plan choice from the pricing scene, with Sham'a's reaction. */
export async function choosePlanInScene(plan: PlanId, savingEl: HTMLElement | null): Promise<void> {
  setState({ plan });
  if (getState().activeSeat !== 'pricing') await flyTo('pricing', { speak: false });
  if (plan === 'monthly') {
    void say('monthly', 'pricing');
    return;
  }
  if (!savingShown && savingEl) {
    savingShown = true;
    if (!reducedMotion()) {
      const num = savingEl.querySelector<HTMLElement>('.num');
      if (num) {
        const o = { v: 0 };
        await new Promise<void>((resolve) =>
          gsap.to(o, {
            v: 170,
            duration: 0.6,
            ease: 'power2.out',
            onUpdate: () => (num.textContent = String(Math.round(o.v))),
            onComplete: () => resolve(),
          }),
        );
      }
      await catchNumber(savingEl);
    }
    wink();
  }
  void say('twoMonths', 'pricing');
}

export function openCheckout(): void {
  setState({ checkoutOpen: true });
}
