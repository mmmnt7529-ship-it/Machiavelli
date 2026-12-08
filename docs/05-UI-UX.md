# UI/UX Specification

**Principles:** Arabic-first RTL using CSS logical properties. English is a full toggle that flips layout direction. Eastern (٠١٢٣) or Western (0123) numerals are a separate setting. Numbers are always isolated LTR runs, and Arabic unit words inside them are wrapped in RTL isolates. The look is a dark "luxury terminal": black/graphite panels, gold accents, green/red only for price direction.

## 1. Screen map

| # | Screen | Slice | Purpose |
|---|---|---|---|
| 1 | Start / day setup | ✅ | Scenario, broker (fees, personality, stops/margin), capital, seed, margin toggle, legal disclaimer |
| 2 | Trading terminal | ✅ | Main game screen (below) |
| 3 | After-action report | ✅ | Grade, KPIs, scores, behavior flags + lessons, the reveal, fees, executions, surveillance |
| 4 | Company profile | partial (header) | Fundamentals, financial statements, disclosures history, shareholders (career) |
| 5 | Career map / calendar | designed | Days, holidays, Ramadan, events, missions |
| 6 | Persona dossier | designed | Each channel's track record, rumor history |
| 7 | Settings | partial | Language, numerals, speed, rulebook era, tax regime (career) |

## 2. Trading terminal layout (desktop ≥ 1300 px, RTL)

```
┌──────────────────────────────── top bar ─────────────────────────────────────────────┐
│ ♞ brand · exchange │ clock + session phase pill │ 6 index tiles (value, %Δ) │ ▶/❚❚ speeds 1×…300× · close day · numerals · EN │
├──────────────┬──────────────────────────────────────────────────┬───────────────────┤
│ WATCHLIST    │ STOCK HEADER: symbol, name, sector, badges (T+0, │ SOCIAL | NEWS tabs│
│ symbol+name  │ margin, Shariah, index), OHLC, VWAP, ref, bands, │ platform chips    │
│ badges LU/LD │ trades, value, mkt cap, FF, fundamentals strip    │ posts (avatar,    │
│ halt/susp    ├──────────────────────────────────────────────────┤ handle, followers,│
│ last / %Δ /  │ CHART: 1-min candles, volume, VWAP, ref & bands, │ time, text, likes)│
│ value        │ closing price, my fills ▲▼, 💬📰 markers, now line│ news (outlet,     │
├──────────────┤──────────────────────────────────────────────────┤ official badge,   │
│ BREADTH      │ ORDER BOOK (7 lvls,  │ TIME & SALES │ ORDER TICKET  │ expandable body)  │
│ INVESTOR     │ #orders, qty, price, │ big prints   │ buy/sell, type│                   │
│ FLOWS EG/AR/ │ my orders outlined,  │ highlighted  │ price ± tick, │                   │
│ FR/IND/INST  │ locked-limit note)   │              │ qty, % BP, TIF│                   │
│              │                      │              │ fee preview,  │                   │
│              │                      │              │ break-even    │                   │
├──────────────┴──────────────────────────────────────────────────┴───────────────────┤
│ BALANCES: equity, P&L, cash, available, withdrawable (+settles on), reserved,        │
│ realized, fees, margin loan + ratio, broker      │ PORTFOLIO | ORDERS tabs            │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

## 3. Key interactions

- **Click a watchlist row, a symbol tag in a post, or a symbol in a news item** to select that stock.
- **Click an order-book level** to fill the ticket price. **± buttons** step by a valid tick, with cross-band ticks handled.
- **Quick quantity** buttons (25/50/75/100%) use buying power after fees for buys and sellable quantity for sells.
- **Ticket preview** updates live: value, total fees (line-by-line breakdown in a collapsible), total, buying power or sellable quantity, break-even after the order, round-trip %. A T+0 warning shows when buying a non-T+0 stock.
- **Rejections** show the exact reason in dialect: «القوة الشرائية مش كفاية (شاملة المصاريف)», «السهم مش مسموح فيه بالبيع في نفس الجلسة»…
- **Toasts:** fills (with fees), rejections, alerts (outage, margin call, forced liquidation, halt/resume, stop triggered), official news and big-channel posts.
- **Banners:** a red pulsing banner for a market-wide halt or the rest-of-day close, and an amber banner for a broker outage.
- **Portfolio:** "sell all" pre-fills a limit sell at the best bid for the sellable quantity.
- **Orders:** live status (Open / Partial / Waiting trigger / Queued for close / Filled / Cancelled / Expired / Rejected + reason), with a cancel button.

## 4. After-action report

1. Header: date, scenario.
2. Grade card (S–D with Machiavelli title and quote) and KPIs: net P&L (EGP, %), vs. NX30, fees and trade count, max drawdown and withdrawable cash.
3. Three score bars: Performance, Discipline, Game reading.
4. **Your behavior:** deduplicated flags sorted bad → warn → info → good, each with the symbols involved and a one-paragraph lesson.
5. **🎭 The hidden hands:** one card per story with a truth tag (manipulation / real / fake / earnings / macro), a stage timeline with times, and facts (syndicate average buy and sell, profit, wash volume, follower money; insider volume before disclosure; offer price and your theoretical gain; earnings surprise).
6. Surveillance notices.
7. Fee breakdown by line, and your executions with fees and realized P&L.
8. Actions: **Replay this day** (same seed: hindsight training), **New day**, Close.

## 5. Accessibility and localization

- All UI strings live in `src/content/i18n.js` (`STR`, `REJECT`, `ALERTS`, `FLAGS`, `GRADES`, `SURV`).
- Price direction is never shown by color alone: it also uses signs (+/−), LU/LD badges and arrows.
- Keyboard shortcuts (career backlog): B/S side, ↑/↓ tick, Enter send, Esc cancel last.
- Mobile layout (backlog): a single-column broker-app layout with bottom tabs (Market, Stock, Orders, Portfolio, Feed).
