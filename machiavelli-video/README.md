# ميكافيلي البورصة: EGX short (Remotion)

## Pipeline
```bash
npm install
python3 scripts/tts.py          # ElevenLabs VO + char timestamps -> public/vo_raw.mp3, alignment_raw.json
python3 scripts/tighten.py 0.24 # caps pauses at 0.24s (no word touched) -> public/vo.wav/mp3 + remapped alignment.json
python3 scripts/build_words.py  # -> public/words.json, sentences.json, captions.json, timeline.json (scene starts + cues)
python3 scripts/mix.py          # VO + generated SFX/pad, sidechain, loudnorm -14 LUFS / -1 dBTP -> public/mix.wav
npx remotion studio             # preview
npx remotion render Main out/machiavelli_egx_2026-12-06.mp4 --crf=18 --audio-codec=aac
```

## Timing files (edit by hand if needed, then re-run build_words.py's consumers)
- `public/words.json`: every spoken word with start/end in seconds.
- `public/sentences.json`: start of each of the 8 sentences, which starts each scene.
- `public/captions.json`: caption chunks; numbers shown as digits but timed on the spoken words.
- `public/timeline.json`: scene start frames + animation cues (frames). Changing a cue here moves that animation.
