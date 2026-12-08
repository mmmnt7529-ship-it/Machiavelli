# ميكافيلي البورصة — Machiavelli Bourse

> «السوق لعبة قوة ومعلومات ونفسية. اللي يفهم لعبة غيره يكسب.»

A realistic **Egyptian-style stock exchange trading simulator and training game**. You sit in front of a broker app at 9:55 on a Sunday: the pre-open auction is filling, a Telegram "VIP" channel is screaming about a penny stock, your uncle sends a voice note, the dollar rumor is on the ticker, and a syndicate is quietly accumulating. Learn to see the hidden hands (manipulation, herding, insider flow, your own biases) and stop being their exit liquidity.

**Educational and fully fictional.** All companies, brokers, channels and people are invented. Every regulatory number is an illustrative default in an editable config and must be verified against current EGX/FRA rules and Egyptian tax law. Not investment advice.

## Play the vertical slice

```bash
npm start            # → http://localhost:8080/web/   (Node ≥ 20, no dependencies)
```

You play one full trading day with 15 stocks, a live order book with auctions, price bands, halts and circuit breakers, an Egyptian-dialect social feed and disclosures, four brokers with different fees and outages, margin, and an after-action report that grades you and reveals the day's hidden script.

```bash
npm test                         # 46 unit + integration tests (fees, P&L, corporate actions, matching, auctions, halts, CB, indices…)
npm run sim -- demo black_day    # headless day summary (scenarios: normal | black_day | euphoria)
npm run calibrate -- 30          # stylized-facts calibration report → stdout (see docs/CALIBRATION.md)
```

## What's inside

| Path | Contents |
|---|---|
| `config/market-rules.json` | **Every** regulatory parameter: sessions (incl. Ramadan), bands and halt regimes, circuit breakers, ticks, order types, settlement, T+0, margin, short selling, fees, switchable tax regimes, corporate-action rules, index methodology, brokers, surveillance, holidays. All flagged `verify_against_current_EGX_FRA_rules` |
| `src/engine/` | Matching engine, fees and taxes, account and margin, corporate actions, indices, calendar, agents, the Director (stories and rumor lifecycles), day loop, after-action report |
| `src/content/` | Fictional companies, personas, Egyptian-dialect posts, MSA news templates, bilingual UI strings |
| `web/` | RTL Arabic-first terminal UI with English and numeral toggles |
| `test/` | `node:test` suite |
| `docs/` | GDD, architecture, market-engine spec, content bible, UI/UX, progression, test plan, calibration report |

## Documents

1. [Game Design Document](docs/01-GDD.md)
2. [System Architecture](docs/02-ARCHITECTURE.md)
3. [Market Engine Specification](docs/03-MARKET-ENGINE.md), with formulas for bands, auctions, closing price, fees, break-even, margin, corporate actions, indices and agents
4. [Content Bible](docs/04-CONTENT-BIBLE.md)
5. [UI/UX Specification](docs/05-UI-UX.md)
6. [Progression, Scoring and Teaching](docs/06-PROGRESSION.md)
7. [Test Plan](docs/07-TEST-PLAN.md)
8. [Calibration Report](docs/CALIBRATION.md)
