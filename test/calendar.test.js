import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import { isTradingDay, nextTradingDay, addTradingDays, isRamadan, sessionTimes } from '../src/engine/calendar.js';

test('Sunday–Thursday week, Friday/Saturday weekend, holidays closed', () => {
  assert.equal(isTradingDay('2026-12-13', cfg), true);  // Sunday
  assert.equal(isTradingDay('2026-12-11', cfg), false); // Friday
  assert.equal(isTradingDay('2026-12-12', cfg), false); // Saturday
  assert.equal(isTradingDay('2026-10-06', cfg), false); // Armed Forces Day
  assert.equal(nextTradingDay('2026-12-10', cfg), '2026-12-13'); // Thu → Sun
});

test('T+1 settlement skips weekends and holidays', () => {
  assert.equal(addTradingDays('2026-12-10', 1, cfg), '2026-12-13');
  assert.equal(addTradingDays('2026-10-05', 1, cfg), '2026-10-07');
});

test('Ramadan schedule shortens the session', () => {
  assert.equal(isRamadan('2027-02-15', cfg), true);
  assert.equal(sessionTimes('2027-02-15', cfg).continuousEnd, 13 * 60 + 30);
  assert.equal(sessionTimes('2026-12-13', cfg).continuousEnd, 14 * 60 + 30);
});
