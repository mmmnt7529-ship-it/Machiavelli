# Sham'a voice files

No audio ever autoplays. Visitors opt in with **«اسمع شمعة»**.

| File | Line |
| --- | --- |
| `intro.mp3` | قبل ما تنزل… أنا مش مجرد شمعة. |
| `problem.mp3` | ناس كتير بتستناني بعد ما أتحرك… تعال أوريك الفرق بين متابعة وخطة. |
| `system.mp3` | الخطة اللي بتتعمل بعد الحركة… مش خطة. |
| `price.mp3` | دي مش خصومة متخيلة… 535 في اتنين يساوي 1070. العرض 900. |
| `checkout.mp3` | المبلغ اللي اخترته، رقم التحويل، والإيصال… تلات خطوات بس. |
| `final.mp3` | أنا وريتك النظام… القرار قرارك. |

The source of truth for the text is `src/content/lines.ts`.

## Voice direction
Egyptian Arabic, male or androgynous young adult. Calm, intelligent, with slight dry
humour, at a medium-fast pace. Not a radio announcer, not theatrical, no shouting and
no celebrity imitation. Leave a natural beat at every «…».

## Adding a recording
1. Export mono MP3 (64–96 kbps, 44.1 kHz, about −16 LUFS) as `<name>.mp3` in this folder.
2. Align it to get real word and viseme timings. For example, run WhisperX or the Montreal
   Forced Aligner, then write `<name>.json` in the same shape as the current files:
   `words[{text,start,end}]` and `visemes[{t,v}]`, where `v ∈ rest|A|O|E|M`. The `text`
   field must match the line exactly, or the runtime falls back to estimated timing.
3. Until then, `npm run timings` regenerates the estimated JSON.

While a file is missing, subtitles, mouth shapes and the waveform still run, and a visible
**DEV** placeholder says the recording is missing. The site never falls back to browser
text-to-speech.
