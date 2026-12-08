# Machiavelli Bourse — ميكافيلي البورصة
## Game Design Document (v0.1 — vertical slice)

> «السوق لعبة قوة ومعلومات ونفسية. اللي يفهم لعبة غيره يكسب.»
> *The market is a game of power, information and psychology. Whoever understands the game of others wins.*

---

### 1. Vision

A premium, hyper-realistic training simulator of an Egyptian-style stock exchange. The player sits in front of a broker app at 9:55 on a Sunday: the pre-open auction is filling, a Telegram "VIP" channel is screaming about a penny stock, an uncle sends a voice note, the dollar rumor is on the ticker, and somewhere a syndicate is quietly accumulating. The game teaches the player to **see the hidden hands**: manipulation, herding, insider flow and their own emotional traps, so that they are never the victim again.

**Quality bar:** a professional EGX trader should say «ده هو ده السوق بالظبط». Every fee, band, tick, session and post must feel authentic.

**Ethical frame:** educational. The player learns to *detect and defend against* manipulation. Manipulative actions the player takes (layering, marking the close, wash trading, concentration) are surveilled and punished with realistic regulatory and reputational consequences. The world is fictional (companies, brokers, channels, people). Real-company data only exists in an optional, clearly labeled *Real Data Mode* (§10).

### 2. Design pillars

| Pillar | Meaning | How the slice delivers it |
|---|---|---|
| **Authenticity** | Rules, numbers, vocabulary and screens match the real market | Config-driven rules (`config/market-rules.json`), real order book with auctions and bands, Egyptian-dialect social feed, MSA disclosures |
| **Emergence** | Prices come from participants, never from a painted chart | Ten agent classes hitting a real CLOB (`src/engine/agents.js`) |
| **The hidden hand** | Every day has a secret script the player can learn to read | The Director (`scenario.js`) writes rumor lifecycles, pump-and-dumps and insider windows. The after-action report reveals them |
| **Consequence** | Costs, settlement, T+0, margin calls and suspensions bite | Fee engine, settlement ledger, margin engine with forced liquidation, suspension risk, surveillance |
| **Teach, don't preach** | Lessons come from the player's own trades | Behavioral flags with personal evidence (time, symbol, stage of the rumor when they bought) |

### 3. Core loop

```
 ┌── Morning brief (dealer msg, macro, yesterday's flows)
 │      ↓
 │   Pre-open auction (09:30–10:00): place orders, watch the indicative price
 │      ↓
 │   Continuous session (10:00–14:30): read tape + book + social + disclosures → trade
 │      ↓ (halts, suspensions, circuit breakers, outages interrupt)
 │   Closing-price session (14:30–14:45): at-close orders
 │      ↓
 │   After-action report: P&L, fees, behavior flags, grade, THE REVEAL
 │      ↓
 └── Next day (career) / replay same seed (training)
```

**Session length:** a full day is 315 simulated minutes. At 20× that is about 16 real minutes, at 60× about 5, and "run to close" takes seconds. Every day is **seeded and replayable**: replaying the same seed with hindsight is a core teaching tool.

### 4. Game modes

| Mode | Status | Description |
|---|---|---|
| **Training day** (slice) | ✅ playable | One full day, 15 stocks, three scenarios (normal / black day / Gulf mega-deal), four brokers |
| **Career** | designed (§06) | Multi-day campaign from a 50k EGP retail account to fund manager; calendar, holidays, Ramadan, corporate actions, dividends, settlement across days |
| **Missions** | designed (§06) | Scripted historical-style scenarios: "The float day", "The rights issue trap", "Tender-offer leak", "Margin Thursday" |
| **Detective** | designed | Watch a replay and tag the manipulation phases (accumulate → squeeze → hype → distribute) before the reveal |
| **Real Data Mode** | designed (§10) | Optional historical EGX data replay, clearly labeled, no fabricated statements about real entities |

### 5. Player fantasy and progression

The player starts as a retail account at a fictional broker and can rise to independent trader, then portfolio manager, then fund manager. Each rank unlocks tools the real market gates behind capital or licensing: margin, more brokers, T+0 lists, short selling (off by default, as in the real market), larger tickets that move prices and trigger surveillance. Titles follow Machiavelli's cast:

| Grade | Title | Meaning |
|---|---|---|
| S | الأمير 👑 The Prince | Read every hidden hand and profited without manipulating |
| A | المستشار 🦉 The Counselor | Saw the game early; timing can improve |
| B | التاجر ⚖️ The Merchant | Survived; still played by the game sometimes |
| C | الفريسة 🐟 The Prey | The syndicate needed a buyer and chose you |
| D | سيولة الخروج 💸 Exit Liquidity | You were the plan |

### 6. Systems overview (detail in the linked docs)

| System | Doc | Slice status |
|---|---|---|
| Market rules config (sessions, bands, ticks, fees, taxes, settlement, margin, CB) | `config/market-rules.json` | ✅ |
| Matching engine: CLOB, price-time priority, auctions, halts, closing session, STP, amend | 03 | ✅ |
| Agent ecosystem (10 classes) | 03 | ✅ |
| Director: macro, company news, rumor lifecycle, syndicate phases, insider windows, outages | 03 | ✅ |
| Indices: free-float cap-weighted, capped, equal-weight, divisor continuity | 03 | ✅ (TR index and rebalancing designed) |
| Broker layer: buying power, reservations, T+0, stops broker-side, outages | 02/03 | ✅ |
| Fee & tax engine with switchable tax regimes, break-even | 03 | ✅ |
| Corporate actions math (dividend, bonus, split, rights/TERP, tender pro-rata) | 03 | ✅ math + tests. Calendar wiring in career |
| Margin: initial / maintenance / liquidation, interest, forced liquidation | 03 | ✅ |
| Surveillance & regulator: concentration, layering, OTR, marking the close | 03 | ✅ |
| Investor-type flows (EG/AR/FR × IND/INST) | 03 | ✅ |
| After-action report: flags, scores, reveal | 06 | ✅ |
| Bilingual RTL UI, Eastern/Western numerals | 05 | ✅ |

### 7. The Machiavelli layer: what the player learns to see

| Hidden hand | What the data shows (and the game lets you see) | Where the slice teaches it |
|---|---|---|
| **Accumulation (تجميع)** | Volume above average, price barely moves, sells absorbed in small lots, bids refilled | OBEN 10:00–11:25 |
| **Squeeze (تعطيش)** | Offers lifted level by level, thin ask side, big bait bids, wash prints painting the tape | OBEN ~11:25 |
| **Hype (التوصيات)** | WhatsApp whisper → Telegram VIP with "targets" → amplifiers → Facebook guru | OBEN, RMTX |
| **Distribution (تصريف)** | Locked or near-limit price with huge prints, sells into every bid, "it's just profit-taking, average down" posts | OBEN after Telegram |
| **The inquiry and the denial** | Exchange inquiry, then the company's boilerplate «لا توجد أحداث جوهرية» → collapse | OBEN, RMTX |
| **Real leak / insider** | Unusual volume with no news and quiet drift, then suspension, then a tender-offer disclosure | WAHA |
| **Earnings leak** | Small directional flow 45 minutes before the official result | DCBK |
| **Liquidity drain** | High-yield bank CD rumor → retail sells to "go to the bank" | macro (normal day) |
| **Panic cascade** | Tax-law draft → foreign selling → margin calls → circuit breaker | Black day |

### 8. Failure states and tension

Failure is never "game over". It shows up as a loss the player can trace. Examples: buying at limit-up and never getting filled (locked queue), being filled exactly when the syndicate distributes, a stop that did not fire because the broker app was down, a forced liquidation at the worst print, money frozen in a suspended stock, a sale above your average price that still lost money to fees, and a regulator fine for marking the close.

### 9. Scope of the vertical slice (delivered)

- 1 full trading day, 15 fictional stocks across 13 sectors, 6 live indices.
- Real order book (7 levels shown, order counts), time and sales with big-print highlight, 1-minute candles, VWAP, reference and band lines.
- Order types: limit, market, broker-side stop, stop-limit, at-close. DAY and GTC. Cancel and amend (engine).
- Full fee breakdown on every ticket and fill, break-even, round-trip cost.
- Three scenarios, four brokers with different fees, outage odds, stop and margin support.
- Social feed (Telegram, Facebook, WhatsApp, "Chirp") and disclosures/news feed.
- After-action report with grade, three scores, behavior flags and lessons, the reveal, fee breakdown and surveillance notices.

### 10. Real Data Mode (design)

- Separate data adapter (`DataSource` interface) that feeds historical OHLCV, corporate actions and disclosures into the same engine as **replay**. No synthetic statements are ever attributed to real companies or people.
- Every screen shows a permanent "REAL DATA — historical replay" ribbon, with source and licensing attribution.
- The agent layer is disabled or restricted to a liquidity model that reproduces the historical tape. Social feeds stay fictional and are labeled as such.

### 11. Out of scope for v0.1 (tracked for career mode)

Multi-day career loop (calendar, settlement and corporate actions across days), short selling and securities lending, rights trading, index rebalancing events, GDR arbitrage agent, Ramadan evening social cycle, audio (voice notes), cloud saves and leaderboards.
