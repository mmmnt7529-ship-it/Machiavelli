# Test Plan

Run everything with `npm test` (Node ≥ 20, zero dependencies, `node:test`). The current suite has **46 tests, all passing**.

## 1. Unit tests (implemented)

| File | Covers |
|---|---|
| `test/price.test.js` | tick bands from config, tick validation and rounding, stepping across band boundaries (0.999 ↔ 1.00), price bands rounding inward |
| `test/fees.test.js` | line-by-line fees on 100k EGP (commission 150, exchange 27.50, regulator 10, clearing 10, IPF 5, stamp 125 → 327.50), minimum commission, tax-regime switch (stamp vs CGT, loss carry-forward), break-even (selling at BE recovers cost and one tick lower does not, closed-form match, minimum-commission branch), round-trip %, dividend withholding, margin interest |
| `test/orderbook.test.js` | price-time priority with partial fills, market order walking the book and cancelling the remainder, every rejection reason, self-trade prevention, amend priority rules, opening auction (max volume → min imbalance → nearest reference), tie-break at the reference, halt at 10% then auction resumption with a 20% band, strict regime with a locked limit-up queue, VWAP-30 closing price and close-price-only session, EOD expiry (DAY vs GTC) |
| `test/corporate-actions.test.js` | ex-dividend price, 1-for-4 bonus (adjusted price, new shares, cash in lieu, average cost), 2:1 split and 1:10 reverse split with fraction cash, TERP / right value / dilution loss, tender pro-rata |
| `test/account.test.js` | exact P&L net of all fees, tradable vs withdrawable cash across T+1, T+0 sellability and sell reservations, margin buying power, call and liquidation states, interest |
| `test/indices.test.js` | cap-weighted formula, divisor continuity through a bonus, weight capping ≤ cap with weights summing to 1, equal-weight returns and action adjustment |
| `test/calendar.test.js` | Sun–Thu week, Fri/Sat weekend, fixed holidays, T+1 over a weekend and a holiday, Ramadan session times |

## 2. Integration tests (implemented, `test/market.test.js`)

- Determinism: the same seed gives identical closes and volumes, and a different seed gives a different day.
- Sanity: every stock trades, highs and lows stay inside the hard band, and the investor flows net to zero across nationalities and across IND/INST.
- Player flow: a market buy fills with fees, a same-day sell of a non-T+0 stock is rejected, an oversized order is rejected for insufficient funds, and a T+0 round trip works.
- Pre-open orders rest without trading. At-close orders execute exactly at the closing price.
- Suspension: the book is suspended and orders are rejected with `STOCK_SUSPENDED`.
- Black day: the market-wide circuit breaker fires on at least 2 of 3 seeds.
- Pump-and-dump: the syndicate sells and wash-trades, a player buying during distribution is flagged, and the reveal includes syndicate economics.
- Surveillance: aggressive buying in the last 10 minutes flags marking the close or concentration.

## 3. Calibration and regression

- `npm run calibrate` (`node scripts/calibrate.js N`) regenerates `docs/CALIBRATION.md`. Treat ⚠️ rows as calibration debt, and re-run after any change to `agents.js` or `scenario.js`.
- `npm run sim -- <seed> <scenario>` prints a one-day market summary for quick inspection.

## 4. UI smoke test (manual / Playwright)

1. `npm start` and open `http://localhost:8080/web/`.
2. Start a day and confirm the pre-open indicative price shows in the stock header and the uncross happens at 10:00.
3. Place limit, market, stop, stop-limit and at-close orders. Check the statuses and the fee breakdown.
4. Trigger a rejection (oversized buy, same-day sell of SACM). Check the dialect message.
5. Toggle English and the numerals. Check that the layout direction and number rendering flip.
6. Run to close. The report renders with grade, flags, reveal, fees and executions. Replay gives the identical day.

During development this was automated with a headless Chromium script (start → 300× → buy → run to close → report), which checked for page errors.

## 5. Backlog tests (career)

- Corporate-action calendar end to end: ex-date reference adjustment in the book, index divisor change, bonus credit delay blocking sells, dividend payment net of WHT.
- Multi-day settlement and withdrawals. Holiday gaps.
- Capital-gains tax year-end with loss carry-forward.
- Index semi-annual rebalance with capping and equal-weight reset.
- Short selling: borrow availability, fees, recall.
- Property tests (fast-check style): the book never crosses after continuous matching, conservation of shares and cash across all trades, auction volume equals the executed sum.
- Performance: 100 stocks at 60× must sustain 60 fps rendering with the engine in a Web Worker.
