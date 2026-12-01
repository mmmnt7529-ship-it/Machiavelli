export function isCoarse(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}

export function isSmallScreen(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

/** Rough capability tier for the 3D renderer. */
export function deviceTier(): 'high' | 'low' {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  if (cores <= 4 || mem <= 3) return 'low';
  return 'high';
}
