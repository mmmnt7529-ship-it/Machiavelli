# Progression, Scoring and Teaching System

## 1. After-action scoring (implemented, `src/engine/report.js`)

**Performance** `= clamp(50 + 1000 × (netPnL% − 0.5 × benchmark%), 0, 100)`. Net P&L is equity at the close minus starting cash, after every fee, interest charge and fine. The benchmark is NX30's change on the day.

**Discipline** starts at 100. Each distinct occurrence (by symbol, capped at 2) subtracts:

| Flag | Detection | Penalty |
|---|---|---|
| FOMO_POST | buy < 20 min after a post on that stock, while hype > 0.25 | 15 |
| CHASED_LIMIT_UP | buy at the upper band or when the stock is up ≥ 8% | 12 |
| PANIC_SELL | sell when the stock is down > 5% and it closes > 2% above the sale price | 15 |
| AVERAGING_DOWN | buy while holding, at < 97% of the average cost | 10 |
| OVERTRADING | > 25 fills, or fees > 40% of gross P&L with > 6 fills | 10 |
| SLIPPAGE | market order average fill > 1.2% worse than last price at placement | 6 |
| FEES_ATE_PROFIT | sold at or above the average price-only cost but realized a loss | 6 |
| MARGIN_CALL / FORCED_LIQUIDATION | from the margin engine | 20 / 25 |

**Game reading** starts at 50. Penalties: BOUGHT_DISTRIBUTION −20 (syndicate in distribute/done), BOUGHT_FAKE_RUMOR −20. Bonuses: SOLD_INTO_HYPE +15 (profitable sale of a pumped or rumored stock before the denial), READ_THE_TAPE +20 (bought the leak stock before the suspension), AVOIDED_TRAPS +15 (traded but never bought the trap stocks), RODE_WITH_WHALES +5.

**Overall** `= 0.4·Performance + 0.3·Discipline + 0.3·Game reading`. Grades: S ≥ 85, A ≥ 72, B ≥ 58, C ≥ 42, else D.

The weighting is deliberate: a lucky gamble cannot reach S without discipline and game reading, and a disciplined day with no trades can still score B.

## 2. Teaching loop

1. **Experience:** trade a live day with incomplete information.
2. **Evidence:** every flag cites your own fill (symbol and time) and the hidden context at that moment (rumor stage, syndicate phase, hype level).
3. **Reveal:** the director's script is shown with timestamps. The player sees that the "VIP" post came *after* accumulation and *at the start of* distribution.
4. **Replay:** the same seed gives the same day. The player tries again with hindsight and compares grades.
5. **Generalize:** career missions repeat each pattern with new tickers, timings and decoys (some unusual volume is real, some is bait).

## 3. Career mode (designed)

| Rank | Capital | Unlocks | Promotion criteria |
|---|---|---|---|
| مستثمر مبتدئ (Retail rookie) | 50k EGP | 1 broker, limit/market only, 15 stocks | 5 days, average grade ≥ B, no forced liquidation |
| مضارب (Active trader) | 250k | all brokers, stops, T+0 list, 40 stocks | beat NX30 over 20 days with max drawdown < 10% |
| مستثمر محترف (Pro) | 1m | margin, rights/tender actions, full universe | Sharpe > 1 over 60 days, zero surveillance fines |
| مدير محفظة (PM) | 10m client money | client mandates (Shariah-only, dividend income), reporting | meet mandates over a quarter |
| مدير صندوق (Fund manager) | 100m | your orders move prices and trigger surveillance, foreign-investor redemptions | survive a crisis arc (float, tax shock) |

**Persistent systems:** multi-day settlement and the corporate-action calendar (record/ex/payment dates, bonus credit delays), dividends, custody fees, capital-gains tax at year-end under the active regime, broker relationship (outages, margin withdrawn after fines), persona track records, reputation with the regulator.

## 4. Missions (designed)

| Mission | Lesson |
|---|---|
| «يوم التعويم» The float | Overnight devaluation gap: exporters vs importers, foreign inflows after the backlog clears |
| «فخ حق الاكتتاب» The rights trap | TERP and dilution: forgetting to subscribe or sell rights costs real money |
| «المنحة اللي مش هتتباع» Bonus shares you can't sell | Pending bonus shares and the ex-date price drop that is not a loss |
| «خميس المارجن» Margin Thursday | A leveraged position into a pre-weekend selloff, margin call, forced liquidation |
| «الشهادة اللي سحبت السيولة» The CD drain | A high-yield bank CD launch drains retail liquidity |
| «قبل الخبر» Before the news | Spot the real leak among three unusual-volume names (two are decoys) |
| «المحقق» Detective | Watch a replay, tag accumulate/squeeze/hype/distribute, then compare with the reveal |
| «جني الأرباح» Selling the news | Buy the rumor, sell the news on an earnings day |
| «الأمير» The Prince | Final exam: a black day with a hidden insider leak and two pumps |

## 5. Anti-exploit and ethics rules

- Player manipulation (layering, wash trading through STP-protected accounts, marking the close, concentration) is detected by surveillance. Fines are deducted from equity. In career mode, escalation leads to account suspension and loss of rank.
- The game never rewards manipulation. "Sold into hype" is rewarded only when the player did not create the hype.
- Every screen states that this is a fictional educational simulation and not investment advice.
