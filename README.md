# غرفة ميكافيلي الخاصة

The landing page for the Machiavelli private WhatsApp room (Egyptian stock market). It is
built around **شمعة (Sham'a)**, a living 3D market candlestick who guides visitors from the
first visit to the subscription.

## Commands
```bash
npm install
npm run dev        # http://localhost:5173  (add ?nointro to skip the intro)
npm run build      # type-check + production build → dist/
npm run preview    # serve dist/ on :4173
npm test           # unit tests that lock the prices, numbers and messages
node scripts/flow-test.mjs http://127.0.0.1:4173 /tmp/flow   # end-to-end journey (Playwright)
node scripts/screenshots.mjs http://127.0.0.1:4173 /tmp/shots  # 390/412/768/1440 screenshots
node scripts/vitals.mjs http://127.0.0.1:4173                # lab LCP / CLS / tap latency
```

## Where things live
| What | File |
| --- | --- |
| **Prices, transfer numbers, WhatsApp number, prepared messages, optional offer end date** | `src/config/business.ts` (the only place to edit them) |
| Verified proof (the section is hidden while this is empty) | `src/config/proof.ts` |
| Everything Sham'a says | `src/content/lines.ts` |
| Voice files and timings (generated with `scripts/generate_voice.py`) | `public/audio/shamaa/` (see its README) |
| 3D character (procedural Three.js, lazy-loaded) | `src/character/webgl.ts` |
| SVG fallback character | `src/character/ShamaSvg.tsx` |
| Seats, flights, taps, wink, "catch" | `src/character/director.ts` |
| Subtitles, mouth sync, audio | `src/speech/` |
| Checkout sheet (copy + WhatsApp) | `src/components/Checkout.tsx` |

## Architecture notes
- **Stack:** Vite, React 19 and TypeScript. GSAP and ScrollTrigger run the timelines.
  Three.js (raw, not R3F) renders the character. Fonts are self-hosted: Alexandria Variable,
  IBM Plex Sans Arabic and IBM Plex Mono, at three weights (400/500/700).
- **Character positioning:** the character layer is `position:absolute` in document
  coordinates. It only moves when flying between the empty seats reserved in each scene, so
  the browser scrolls it natively and it never jitters on Android. Seats are never shared
  with content.
- **Performance:** the hero HTML renders immediately. Three.js (~136 KB gz) loads on idle
  after first paint. Device pixel ratio is capped at 1.5 on desktop and 1.25 on mobile, and
  mobile renders at 30 fps. Rendering pauses when the character is offscreen or the tab is
  hidden, and weaker devices get lower reflection quality. If WebGL is unavailable or the
  context is lost, the SVG character takes over.
- **Lenis is deliberately not used.** Native scrolling keeps accessibility and Android
  behaviour intact.
- **Intro:** about 7.5 s, skippable, stored in `localStorage` (`shama:intro:v1`), and
  replayable from the menu. It is skipped automatically for returning visitors and when
  reduced motion is on.
- **Reduced motion:** follows the system setting, and the menu has a **تقليل الحركة**
  toggle. Sham'a crossfades between seats instead of flying, and every animation is reduced
  to an instant state change.
- **Voice:** on by default. It starts with the visitor's first touch, click or key press,
  because browsers block sound before that. The mute button stays available.
- **Privacy:** the self-assessment answer is never stored or sent. The chosen plan is kept
  in `sessionStorage` only, so it survives closing and reopening the checkout.

## Screenshots
`docs/screenshots/` holds the reviewed renders at 390×844, 412×915, 768×1024 and 1440×900.
