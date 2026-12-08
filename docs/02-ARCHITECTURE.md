# System Architecture

## 1. Principles

1. **One engine, many hosts.** The market engine is plain ES modules with zero dependencies. The same code runs in the browser (single-player slice), in Node for tests and calibration, and later inside a server-authoritative service.
2. **Config over code.** Every regulatory number lives in `config/market-rules.json`. The engine reads it and never hard-codes a fee, band, tick, session time, settlement cycle or tax rate.
3. **Deterministic and replayable.** All randomness comes from a seeded RNG (`rng.js`). The director and the agents get forked streams, so "replay this day" is exact.
4. **Exact money.** Prices are integers in milli-EGP, so tick checks and priority comparisons are exact. Each fee line is rounded to the piaster, the way a broker confirmation does it.

## 2. Repository layout

```
config/market-rules.json      every regulatory parameter (verify flags)
src/engine/
  rng.js                      seeded RNG (mulberry32, normal, lognormal, poisson, fork)
  price.js                    milli-EGP, tick bands, rounding, price bands
  orderbook.js                CLOB + matching, auctions, halts, closing session, STP, amend
  fees.js                     fee/tax engine, break-even, CGT, dividend WHT, margin interest
  account.js                  broker account: cash ledger, settlement, T+0, reservations, margin
  corporate-actions.js        dividend, bonus, split, rights/TERP, tender pro-rata
  indices.js                  cap-weighted (+capping), equal-weight, divisor continuity
  calendar.js                 Sun–Thu week, holidays, Ramadan sessions, T+n
  agents.js                   agent order-flow generators
  scenario.js                 the Director: stories, rumor lifecycles, macro, outages
  market.js                   MarketSim: day loop, broker layer, events, CB, margin, surveillance
  report.js                   after-action report, behavior flags, scores, reveal
src/content/                  fictional companies, personas, Arabic/English texts, i18n
web/                          RTL bilingual UI (index.html, styles.css, app.js)
scripts/                      serve.js, sim-day.js, calibrate.js
test/                         node:test unit and integration tests
docs/                         design documents and calibration report
```

## 3. Runtime model (slice)

```
            ┌────────────────────────── MarketSim (one trading day) ──────────────────────────┐
 config ──▶ │  Calendar/session times   Director script (events[])     Indices (6)             │
            │        │                        │                            ▲                  │
            │        ▼                        ▼                            │ prices           │
            │  step() every 15 sim-sec ─▶ apply events ─▶ for each stock:  │                  │
            │                               agents → orders → OrderBook ──┴─▶ trades ──┐      │
            │                                                                          ▼      │
            │  broker layer: placeOrder → checks (outage, BP, T+0, type) → book        Flows  │
            │  stops (broker-side) · at-close queue · margin check · CB check  ◀── Account ◀──┘│
            │  emit(tick|fill|reject|news|post|alert|phase|close)                              │
            └──────────────────────────────────────────────────────────────────────────────────┘
                     ▲ placeOrder / cancel / amend             │ events
                     │                                         ▼
                 Browser UI (web/app.js)  ── requestAnimationFrame: N steps per frame by speed
```

- **Clock:** `now` counts minutes since midnight, Cairo time, in 0.25-minute steps (`STEPS_PER_MINUTE = 4`). Speeds: 1× (real time), 5×, 20×, 60×, 300×, plus "run to close".
- **Performance:** a full 15-stock day (about 40k agent orders, about 8k trades) simulates in about 160 ms in Node. The browser renders at about 7 fps, independent of simulation speed.

## 4. Data model

```ts
Company   { symbol, name_ar, name_en, sector, price(ref), fairValue(hidden), shares, freeFloat,
            tags[NX30|NX70|SME|SHARIAH], t0, margin, regime, liquidity, vol, fx, mix{retail,value,foreign,arab},
            fundamentals{eps,bvps,dps,netDebtToEquity,revenueUsdPct,roe} }
Order     { id, owner, tag{cls,nat:EG|AR|FR,kind:IND|INST}, side, type:LIMIT|MARKET, price(milli|null),
            qty, remaining, filled, ts(seq), tif:DAY|GTD|GTC, expireAt?, stp, status }
Trade     { id, symbol, price, qty, value, time, aggressor:BUY|SELL|AUCTION, buy/sell OrderId, Owner, Tag }
Bar       { t(minute), o,h,l,c, v, val, n }
Position  { symbol, qty, pendingQty(bonus), boughtToday, costBasis(incl. fees), priceCost, realized }
Account   { cash, unsettled[{amount,settleDay}], reservedCash{orderId}, reservedQty{orderId}, positions,
            fees{key}, realizedPnl, dividends, interestPaid, fines }
Story     { id, type:pump_dump|real_leak|fake_rumor|earnings|macro, symbol, truth, stages[{t,key,label_ar}] }
Event     { t, kind:post|news|syndicate|insider|fv|suspend|outage, symbol?, effect{hype,panic,follow,fvPublicPct,mood,foreign,fxPct,…} }
```

## 5. Engine loop (per 15-second step)

1. Phase transitions: `PRE_DAY → PRE_OPEN (09:30) → uncross all books (10:00) → CONTINUOUS → closing-price determination + CLOSING (14:30) → EOD (14:45)`.
2. Apply director events due at `now`: posts, news, suspensions, syndicate phase changes, insider windows, fair-value shocks, broker outages.
3. Resume the market after a halt (auction uncross), and each stock after its own halt (widened band and auction).
4. On whole minutes, expire short-lived agent quotes.
5. For each stock, generate agent flow for its book phase (auction, continuous or closing flow) and submit it to the book. Trade listeners update investor flows, MM inventory, the syndicate's books and player fills.
6. Fire broker-side stops (skipped during a broker outage).
7. Recompute indices, then check the market-wide circuit breaker on NX100EW.
8. Check margin: call at maintenance, forced market liquidation below the liquidation ratio.
9. EOD: closing prices, DAY orders expire, surveillance, interest, settlement roll, investor-flows bulletin, report.

## 6. Production target architecture (career and multiplayer)

| Layer | Technology | Notes |
|---|---|---|
| Client | TypeScript + React (or Svelte) + Canvas/WebGL charts, i18n with ICU messages, RTL-first CSS logical properties | The slice's vanilla UI ports component by component |
| Simulation service | Node/TS worker, or a Rust port of `orderbook.js` for >100 stocks | Server-authoritative in multiplayer. Deterministic seeds allow cheap replays |
| Persistence | PostgreSQL (accounts, career saves, ledgers), object storage (day replays as event logs) | The event-sourced trade log *is* the replay |
| Content pipeline | YAML/JSON content packs (companies, personas, templates), validated by JSON Schema | Writers edit content without touching code |
| Config | `market-rules.json` versioned per "rulebook era" (e.g. 2016 float era, 2024 rules) | Missions pin a rulebook version |
| Analytics | Event stream of player decisions for teaching-efficacy studies | Opt-in, anonymized |

## 7. Extension points

- **New rule regime:** add an entry to `price_limits.regimes`, `taxes.regimes` or `brokers`. No code change.
- **New agent class:** add a generator in `agents.js` and register it in `continuousFlow`. Tag its orders for flow statistics.
- **New story type:** add a builder in `scenario.js` (stages and events), texts in `content/texts.js`, report hooks in `report.js`.
- **Real Data Mode:** implement a `DataSource` that emits historical trades as `MARKET` crosses into the same `OrderBook`, with agents disabled.
