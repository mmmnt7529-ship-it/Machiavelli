import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import { tickFor, isOnTick, roundToTick, bandFor, stepTicks, toMilli } from '../src/engine/price.js';

test('tick sizes follow config price bands', () => {
  assert.equal(tickFor(toMilli(0.684), cfg), 1);
  assert.equal(tickFor(toMilli(9.84), cfg), 10);
  assert.equal(tickFor(toMilli(84.6), cfg), 10);
  assert.equal(tickFor(toMilli(150), cfg), 50);
});

test('tick validation and rounding', () => {
  assert.ok(isOnTick(toMilli(9.84), cfg));
  assert.ok(!isOnTick(9845, cfg));
  assert.equal(roundToTick(9845, cfg, 'down'), 9840);
  assert.equal(roundToTick(9845, cfg, 'up'), 9850);
  assert.ok(isOnTick(toMilli(0.413), cfg));
});

test('stepping ticks across a band boundary', () => {
  assert.equal(stepTicks(999, 1, cfg), 1000);
  assert.equal(stepTicks(1000, -1, cfg), 999);
  assert.equal(stepTicks(1000, 1, cfg), 1010);
});

test('price bands around reference', () => {
  assert.deepEqual(bandFor(toMilli(10), 0.10, cfg), { lower: 9000, upper: 11000 });
  assert.deepEqual(bandFor(toMilli(0.684), 0.10, cfg), { lower: 616, upper: 752 });
  // upper rounds DOWN, lower rounds UP so the band never exceeds the % limit
  const b = bandFor(toMilli(84.65), 0.10, cfg);
  assert.ok(b.upper <= 84.65 * 1.1 * 1000 && b.lower >= 84.65 * 0.9 * 1000);
});
