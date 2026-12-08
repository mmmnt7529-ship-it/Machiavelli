import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg, broker } from './helpers.js';
import { computeTradeFees, breakEvenPrice, roundTripCostPct, dividendNet, capitalGainsTax, marginInterest } from '../src/engine/fees.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

test('line-by-line fees on a 100,000 EGP buy', () => {
  const f = computeTradeFees({ side: 'BUY', value: 100000, broker, cfg });
  const by = Object.fromEntries(f.lines.map((l) => [l.key, l.amount]));
  assert.equal(by.commission, 150);
  assert.equal(by.exchange_fee, 27.5);
  assert.equal(by.regulator_fee, 10);
  assert.equal(by.clearing_fee, 10);
  assert.equal(by.investor_protection_fund, 5);
  assert.equal(by.stamp_duty, 125);
  assert.equal(f.total, 327.5);
});

test('minimum commission applies to small tickets', () => {
  const f = computeTradeFees({ side: 'BUY', value: 1000, broker, cfg });
  assert.equal(f.lines.find((l) => l.key === 'commission').amount, 3);
});

test('tax regime switch: no stamp duty under capital-gains regime', () => {
  const c = clone(cfg); c.taxes.active_regime = 'capital_gains_annual';
  const f = computeTradeFees({ side: 'SELL', value: 100000, broker, cfg: c });
  assert.equal(f.lines.find((l) => l.key === 'stamp_duty'), undefined);
  assert.deepEqual(capitalGainsTax({ netRealized: 50000, carriedLosses: 10000, cfg: c }), { taxable: 40000, tax: 4000, carryForward: 0 });
  assert.deepEqual(capitalGainsTax({ netRealized: -5000, cfg: c }), { taxable: 0, tax: 0, carryForward: 5000 });
  assert.equal(capitalGainsTax({ netRealized: 50000, cfg }).tax, 0); // stamp regime has no CGT
});

test('break-even: selling at BE recovers full cost, one tick lower does not', () => {
  const qty = 1000, price = 10.0;
  const value = qty * price;
  const costBasis = value + computeTradeFees({ side: 'BUY', value, broker, cfg }).total;
  const be = breakEvenPrice({ qty, costBasis, broker, cfg });
  const net = (p) => p * qty / 1000 - computeTradeFees({ side: 'SELL', value: p * qty / 1000, broker, cfg }).total;
  assert.ok(net(be.priceMilli) >= costBasis);
  assert.ok(net(be.priceMilli - 10) < costBasis);
  // closed form: P = cost / (Q(1 - R - c))
  const R = 0.000275 + 0.0001 + 0.0001 + 0.00005 + 0.00125;
  assert.ok(Math.abs(be.exact - costBasis / (qty * (1 - R - broker.commission_rate))) < 1e-9);
});

test('break-even with minimum commission binding (tiny position)', () => {
  const qty = 10, value = 10 * 5;
  const costBasis = value + computeTradeFees({ side: 'BUY', value, broker, cfg }).total;
  const be = breakEvenPrice({ qty, costBasis, broker, cfg });
  const R = 0.000275 + 0.0001 + 0.0001 + 0.00005 + 0.00125;
  assert.ok(Math.abs(be.exact - (costBasis + broker.commission_min) / (qty * (1 - R))) < 1e-9);
  assert.ok(be.priceMilli / 1000 > 5.5); // two minimum commissions on a 50 EGP trade ≈ +12%
});

test('round-trip cost, dividend withholding, margin interest', () => {
  assert.ok(Math.abs(roundTripCostPct({ value: 100000, broker, cfg }) - 0.00655) < 1e-9);
  assert.deepEqual(dividendNet({ qty: 1000, dps: 3, cfg }), { gross: 3000, tax: 300, net: 2700 });
  assert.equal(marginInterest({ loan: 100000, cfg }), 73.97);
});
