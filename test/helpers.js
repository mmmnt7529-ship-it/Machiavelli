import { loadConfig } from '../scripts/load-config.js';
export const cfg = loadConfig();
export const broker = cfg.brokers.find((b) => b.id === 'nile_sec');
export const std = cfg.price_limits.regimes.standard;
export const strict = cfg.price_limits.regimes.small_cap_strict;
let n = 0;
export function ord(owner, side, price, qty, extra = {}) {
  return { id: `${owner}-${++n}`, owner, tag: { cls: 'test', nat: 'EG', kind: 'IND' }, side, type: price == null ? 'MARKET' : 'LIMIT', price, qty, tif: 'DAY', ...extra };
}
