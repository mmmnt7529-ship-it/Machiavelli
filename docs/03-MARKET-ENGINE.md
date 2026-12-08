# Market Engine Specification

All parameters referenced as `cfg.*` live in `config/market-rules.json` and carry `verify_against_current_EGX_FRA_rules: true`. Default values are **illustrative**.

---

## 1. Prices, ticks, bands

- Internal price unit: integer milli-EGP, `P_m = round(P × 1000)`.
- **Tick:** `tick(P)` comes from the first band in `cfg.tick_sizes.bands` with `P < below` (default 0.001 below 1 EGP, then 0.01, then 0.05 from 100 EGP). Orders off-tick are rejected with `INVALID_TICK`.
- **Price band** around reference `R` (prior adjusted close) for a percentage `x`:
  `upper = roundDown_tick(R × (1 + x))`, `lower = roundUp_tick(R × (1 − x))`. Rounding inward means the band never exceeds the legal percentage.
- **Limit regimes** (per stock, `cfg.price_limits.regimes`):
  - `standard`: trading is capped at the trigger band (±10%). Touching it halts the stock for `halt_minutes` (30). It then resumes **through an auction** with the band widened to `hard_limit_pct` (±20%). Maximum halts per day comes from config.
  - `small_cap_strict`: a hard ±10% band with no halt. This produces locked limit-up/limit-down queues.
  - `no_limit_day`: a ±500% band, for the first day after major corporate actions or an IPO.
- **Locked limit** (`isLockedUp`): last price is at the upper band, there are no offers, and the bid queue is non-empty. The UI shows «طلبات بدون عروض» and the queue size. Mirror case at limit-down.

## 2. Order book and matching

- One CLOB per stock. Bids are levels sorted by price descending, asks ascending. Each level is a FIFO queue, giving **price-time priority**.
- **Incoming order (continuous):** match against the opposite best level while it crosses (any level for `MARKET`). The fill price is always the **resting** order's price. Partial fills are allowed. A limit remainder rests. A market remainder is cancelled (`cfg.order_types.market.remainder`).
- **Self-trade prevention** (player only, `stp: true`): a resting order from the same owner is cancelled (`cancel_resting`). Syndicate agents deliberately run without STP, so their wash prints can happen and can be detected.
- **Amend:** a quantity decrease keeps priority. A price change or quantity increase loses it (re-queued with a new sequence number, and it may match immediately).
- **Rejections:** `INVALID_QTY`, `INVALID_TICK`, `OUTSIDE_BAND`, `SESSION_CLOSED`, `STOCK_SUSPENDED`, `CLOSING_PRICE_ONLY`. The broker layer adds `BROKER_OUTAGE`, `INSUFFICIENT_FUNDS`, `INSUFFICIENT_SHARES`, `NOT_T0_ELIGIBLE`, `ORDER_TYPE_NOT_SUPPORTED`.

### 2.1 Opening / resumption auction (uncross)

The candidate prices are every limit price in the book, plus the reference price (if it is inside the band). For each candidate `p`:

```
BuyQty(p)  = Σ remaining of bids with price ≥ p
SellQty(p) = Σ remaining of asks with price ≤ p
Exec(p)    = min(BuyQty, SellQty)        Imb(p) = |BuyQty − SellQty|
```

Choose `p*` by: **max Exec → min Imb → min |p − R| → higher price**. All crossing orders execute at `p*` in price-time priority. At-open market orders are priced at the band edge (full price priority), and any unexecuted remainder is cancelled. The indicative price and volume are published live during pre-open.

### 2.2 Closing price and closing session

`cfg.sessions.closing_price.method`:

- `vwap_last_n_minutes` (default, N = 30): `Close = Σ value / Σ volume` over bars in `[end − N, end)`.
- `full_day_vwap`, or `last_trade`.

The fallback is last trade, then reference. The result is rounded to the nearest tick and clamped inside the hard band. During **CLOSING** (14:30–14:45), new orders must be at the close price and only match resting orders at exactly that price. Player at-close orders queued during the day are sent at 14:30.

### 2.3 Halts, suspensions, circuit breakers

- **Single-stock halt:** described in §1. Orders are accepted but not matched during the halt. Resumption is an auction.
- **Regulatory suspension** (director event): the stock goes to phase `SUSPENDED` and agent orders are pulled. Player orders stay frozen and new ones are rejected. In the slice the suspension lasts to the end of the day, with a disclosure in between.
- **Market-wide circuit breaker** on `NX100EW` versus the prior close: at −5% all books halt for 30 minutes. At −10% the market is halted for the rest of the day. No new halt is triggered within 15 minutes of the close. Resumption runs an auction in every book.

## 3. Broker layer (player)

- **Buying power:** `BP = cash − reserved (+ margin capacity if the stock is marginable and margin is on)`, where margin capacity is `equity × (1/IM − 1)`.
- **Reservation:** a buy reserves `value(worst price) + fees`, where the worst price is the limit price, or the upper band for market and stop orders. A sell reserves quantity. Reservations are released when the order reaches a terminal state.
- **Sellable quantity:** `qty − pendingBonus − (boughtToday if not T+0) − reservedQty`.
- **Stops are broker-side:** they trigger on last trade, then send a market order (stop) or a limit order (stop-limit). **They do not fire during a broker outage**, and they gap through at the open.
- **Outages:** each broker has `outage_probability_per_day`. The director schedules outages on busy minutes (the open, around the main posts). During an outage, order entry and cancel are rejected.

## 4. Fees, taxes, break-even

Per execution and per side, with each line rounded to the piaster:

```
Commission = max(c × V, cMin)                 (broker profile; cMin applied on an order's first fill)
Exchange   = rE × V   Regulator = rF × V   Clearing/Depository = rC × V   Investor-protection = rI × V
StampDuty  = rS × V   (only if the active tax regime has stamp duty on that side)
```

**Tax regimes** (`cfg.taxes.active_regime`): `none`, `stamp_duty`, `capital_gains_annual` (10% of net realized gains with loss carry-forward), `hybrid`. Dividend withholding is applied when the dividend is credited.

**Break-even** for a position with cost basis `C = Q × AvgPrice + BuyFees`, with `R = Σ proportional sell rates` (excluding commission):

```
P* = C / (Q × (1 − R − c))                    if c × Q × P* ≥ cMin
P* = (C + cMin) / (Q × (1 − R))               otherwise (minimum commission binds)
```

`P*` is then rounded **up** to a valid tick and verified with piaster-rounded fees, stepping up one tick at a time until net proceeds are at least `C`. The round-trip cost (buy + sell fees ÷ value) is shown on every ticket. Defaults give about 0.655% on 100k EGP.

**P&L:** weighted-average cost. A sale realizes `(V − SellFees) − C × q/Q`. Sale proceeds are tradable immediately but **withdrawable only after T+n settlement** (`cfg.settlement.cycle_days`, default T+1, skipping weekends and holidays).

**Margin:** `ratio = equity / MV(marginable positions)`. Below `maintenance_ratio` (35%) a margin call fires. Below `liquidation_ratio` (25%) the broker sells the largest marginable position **at market**. Interest is charged daily at `loan × rate / 365`.

## 5. Corporate actions (exact formulas, `corporate-actions.js`)

| Action | Price | Quantity / cash |
|---|---|---|
| Cash dividend D | `P_ex = P − D` (tick-rounded) | Net = `Q × D × (1 − WHT)`, paid `dividend_payment_delay_trading_days` later |
| Bonus r (1-for-4 → 0.25) | `P_adj = P / (1 + r)` | `floor(Q × r)` new shares, **pending** (not sellable) until credited. Fraction paid as cash at the ex price. Cost basis unchanged |
| Split n:m | `P' = P × m/n` | `Q' = floor(Q × n/m)`. The fraction is paid in cash and its share of basis removed |
| Rights N:M at S | `TERP = (N×P + M×S)/(N+M)` | Right value per old share = `P − TERP`. Not subscribing loses `Q × (P − TERP)` |
| Tender offer | premium over reference | If tendered > sought: `accepted = floor(q × sought / total)` |
| Index continuity | — | Cap-weighted: `D_new = D_old × MCap_new / MCap_old`. Equal-weight: `units /= priceFactor` |

Charts offer adjusted versus unadjusted history via `adjustHistory(bars, factor)`.

## 6. Indices

- Cap-weighted: `I_t = Σ(P_i × S_i × FFF_i × CF_i) / D_t`, with the divisor set so the index equals the prior close level at the open.
- **Capping** (NX30C at 15%, NX33SH at 20%): iterative. Each pass caps the weights above the cap and redistributes the excess pro-rata to the rest, then turns the results into cap factors (max factor = 1).
- Equal-weight (NX70EW, NX100EW, NXSME): at rebalance each member gets `units_i = I / (N × P_i)`. Then `I_t = Σ units_i × P_i,t`.
- Designed but not yet in the slice: the total-return index (dividends reinvested at ex-date), semi-annual rebalancing (`cfg.indices.rebalance_months`), and front-running agents before inclusion/exclusion.

## 7. Agent ecosystem (`agents.js`)

Every order carries `tag = {cls, nat: EG|AR|FR, kind: IND|INST}`, which feeds the exchange's investor-type bulletin. Rates are per minute and scaled by `dt` (0.25).

| Class | Arrival λ | Side / price logic | Notes |
|---|---|---|---|
| **Market maker** (EG INST) | refreshes every minute | 4 levels each side around `last + skew + newsShift`. Half-spread `= last × σ × (0.06 + 0.15·stress)`. Holes in thin books. Pulls the bid side under panic and the ask side under hype | Inventory skew. Re-prices toward the public target on disclosures (newsShift = 35% of the gap when the gap is >1.2%) |
| **Retail herd** (EG 90%, AR 7%, FR 3%, IND) | `0.55·L·vp·mix·(1 + 2.2·hype⁺ + 1.5·panic + 3·min(0.5,10|mom|))` | `pBuy = 0.5 + 0.18·tanh(40·mom) + 0.2·hype + 0.1·mood − 0.35·panic`, plus a limit-up chase bonus and a split dip-buy/capitulation response after −6%. 30–80% marketable. 15% anchor to round numbers. Some orders go straight to the band edge in hype or panic | Lognormal ticket size, about 16k EGP median (7k for penny stocks) |
| **Value / local institutions** (EG/AR INST) | `0.35·L·vp·mix·min(1.5, 25|gap|)` | Trade toward the public target `R × shockPublic × (1 + 0.1(FV/R − 1)) × (1 + 0.015·mood)`. Mostly passive | Close only ~10%/day of the long-run fundamental gap, so fundamentals work over weeks |
| **Foreign** (FR INST) | `0.25·L·vp·mix` | `pBuy = 0.5 + 0.35·foreignBias + 0.3·tanh(15·gap)` | Bias comes from macro (FX, rating, tax shock) |
| **Arab** (AR INST/IND) | `0.25·L·vp·mix` | bias `0.4·foreign + 0.3·mood` | Larger tickets in blue chips |
| **Signal followers** (EG IND) | `intensity × shape(age) × vp`. Intensity scales with persona followers | Marketable, 30% at the upper band ("اشتري على الليميت") | Delayed reaction: ramps up over the first 15% of the window, then decays exponentially |
| **Insiders** (EG IND) | `strength × vp` inside the insider window | Patient: join the bid, sometimes lift small offers, never chase past 90% of the true value | Window comes from the director (leak / earnings) |
| **Panic / forced sellers** (EG IND) | `0.5·L·max(panic, −4·dayChg, −0.6·mood)` | Hit bids, 8% at the lower band | Margin-call cascade proxy |
| **Pump syndicate «الشلة»** (EG IND, many accounts) | phase-dependent | *Accumulate:* absorb with small lots, cap at ref × 1.04. *Squeeze:* lift offers up to a 5–8% cap, bait bid wall, **wash prints** (no STP). *Distribute:* sell into every bid and into the limit-up queue, keep a fake bid below. *Done:* dump the rest | Position, cost, proceeds and wash volume are tracked for the reveal |
| **Player** (EG IND) | — | Via the broker layer | STP on, surveilled |

**State per stock:** hype (decays 0.996 per step), panic (0.993 per step), momentum `mom = 0.97·mom + r` (about an 8-minute memory), `shockTrue` / `shockPublic` (information asymmetry), follower bursts, insider window, syndicate phase, MM inventory.

**Volume profile (U-shape):** `vp(x) = floor + (open−floor)·e^(−9x) + (close−floor)·e^(−9(1−x))`, where `x` is the session fraction. Ramadan multiplies it by `volume_multiplier`.

## 8. News and macro engine (`scenario.js`, the Director)

Each event has a time, an optional pre-event rumor stage, a publication, an effect vector and implicit decay (through the hype and panic decay):

```
effect = { hype, panic, follow{intensity,duration,side}, fvPublicPct, mood, foreign, fxPct, fvAllPct, panicAll, hypeAll }
```

Effect magnitudes are jittered ±35% per day. FX shocks hit each stock in proportion to its `fx` exposure (exporters up, importers down on devaluation talk).

**Rumor lifecycle** (the core of the theme). A story's stages are scheduled, and each stage emits posts or news with different reach and credibility:

`insider leak → closed WhatsApp whisper → unusual volume / order-book change → Telegram VIP → Facebook guru → mainstream outlet → exchange inquiry → company reply / official disclosure → buy the rumor, sell the news`

| Story | Truth | Stages in the slice |
|---|---|---|
| Pump & dump (OBEN) | manipulation | accumulate → squeeze → whisper → Telegram → distribute → Facebook → honest analyst warning → exchange inquiry → "cover" post → «لا توجد أحداث جوهرية» → done |
| Real leak (WAHA) | real | insider buying + true-value shock → whisper → unusual-volume post → suspension → tender-offer disclosure (28–42% premium) → suspended to the end of the day |
| Fake rumor (RMTX) | fake | Facebook "Chinese acquisition" → Telegram amplification → inquiry → denial → collapse |
| Earnings (DCBK) | real | insider window 45 minutes before → disclosure (beat 55% / miss), 2–5% fair-value surprise |
| Macro | real | normal: parallel-FX gap / bank-CD liquidity drain / rating outlook. Black day: tax-law draft. Euphoria: Gulf mega-deal |
| Ambient | — | dealer morning message, uncle's voice-note tip, broker outage |

Designed for career mode (macro state machine): official and parallel USD/EGP with a spread and devaluation regime switches, monthly inflation prints, about 8 MPC meetings a year (with a surprise versus consensus), T-bill yields competing with equities, IMF reviews and tranches, rating actions, Suez revenue shocks, energy and power cuts, the state IPO pipeline (supply overhang), and tax-law changes.

## 9. Surveillance (regulator)

| Pattern | Rule (config) | Consequence |
|---|---|---|
| Concentration | player volume > 25% of a stock's daily volume | warning |
| Layering / spoofing | ≥ 5 cancels within 3 minutes | minor fine |
| Order-to-trade ratio | > 15 with ≥ 10 orders | warning |
| Marking the close | > 30% of a stock's volume in the last 10 minutes | minor fine |

The career design adds investigations that take days, account suspension, reputation loss with brokers (margin withdrawn), and a public sanction notice in the news feed.

## 10. Fundamental anchor

Each company has a hidden fair value (`fairValue`). News moves `shockTrue` (known to insiders) and `shockPublic` (after disclosure). Value agents pull prices toward the public target, but only about 10% of the long-run gap per day. Fundamental analysis using the financials shown in the stock header therefore pays off over weeks, while intraday flow is dominated by agents.

## 11. Calibration and validation

`node scripts/calibrate.js 30` runs 30 days and writes `docs/CALIBRATION.md`. It reports: excess kurtosis of 1-minute returns (fat tails), autocorrelation of |r| (volatility clustering), raw return autocorrelation (≈ 0), the U-shaped value profile, spreads of liquid versus thin names, penny-stock versus blue-chip volatility, limit-hit frequency, circuit-breaker frequency and single-stock halts. Known gaps are listed in the report.
