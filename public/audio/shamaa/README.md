# Sham'a voice files

The voice is **on by default**. Browsers don't allow sound until the visitor's first touch,
click or key press, so Sham'a starts speaking with her voice from that first interaction.
Until then, the voice button reads «المس عشان تسمع». Visitors can mute at any time with
«كتم الصوت».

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

## How these files were made
`scripts/generate_voice.py` generates all six lines with ElevenLabs (`eleven_v3`, premade voice
"Chris", fixed seed), using the exact text from `src/content/lines.ts`. Numbers are spelled out
in Egyptian Arabic for speech only; the subtitles keep the digits.

For each file the script also:
- writes `<name>.json` with real word timings and visemes from ElevenLabs' character
  timestamps, plus a measured loudness envelope (`env`, 25 Hz) that drives the body waveform;
- transcribes the MP3 with ElevenLabs speech-to-text and fails unless it matches the dialogue.

```bash
ELEVENLABS_API_KEY=... python3 scripts/generate_voice.py        # all lines
ELEVENLABS_API_KEY=... python3 scripts/generate_voice.py price  # one line
```

To swap in a human recording, keep the same file name, then write the JSON in the same
shape: `words[{text,start,end}]`, `visemes[{t,v}]` and optionally `env`. Its `text` must match
the line exactly. If a file is ever missing, subtitles and motion keep running and a visible
**DEV** note says the recording is missing. The site never falls back to browser
text-to-speech.
