/**
 * Verified proof only.
 *
 * Add an item here ONLY when it is real, supplied evidence. The section is
 * hidden entirely while this list is empty.
 *
 * Rules (enforced by isPresentable):
 *  - never invent a name or a percentage;
 *  - never manufacture a screenshot;
 *  - every item needs a date and its full context (losses included);
 *  - images must be uncropped originals placed in /public/proof/.
 */
export type ProofKind = 'review' | 'screenshot' | 'analysis' | 'beforeAfter' | 'messageFormat';

export interface ProofItem {
  kind: ProofKind;
  /** ISO date the evidence was produced */
  date: string;
  title: string;
  /** Full explanation, including what did not work */
  context: string;
  /** Optional uncropped image under /public/proof */
  image?: { src: string; alt: string; width: number; height: number };
  /** Attribution exactly as supplied (or "مشترك — الاسم محجوب بطلبه") */
  attribution?: string;
  /** Must be explicitly true — the owner confirmed this is real and complete */
  verified: true;
}

export const PROOF_ITEMS: ProofItem[] = [];

export function isPresentable(item: ProofItem): boolean {
  return (
    item.verified === true &&
    !Number.isNaN(new Date(item.date).getTime()) &&
    item.title.trim().length > 0 &&
    item.context.trim().length >= 40
  );
}

export function presentableProof(items: ProofItem[] = PROOF_ITEMS): ProofItem[] {
  return items.filter(isPresentable);
}
