# Machiavelli

Production pipeline for the YouTube channel **ميكافيلي البورصة** — global events, tech and the Egyptian stock market, explained by an animated Machiavelli.

## Pipeline (per episode)
1. `episodes/epNN/script.json` — script split into segments (scene type + voice-over + on-screen data).
2. `python3 pipeline/tts.py episodes/epNN <work>` — ElevenLabs voice-over + transcript timings.
   `python3 pipeline/retake.py episodes/epNN <work> s01,s03 2` — re-voice segments that drifted out of Egyptian dialect.
3. Sound effects / music beds in `<work>/sfx/` (ElevenLabs sound generation).
4. `python3 pipeline/build_timeline.py episodes/epNN <work>` — timeline, lip-sync envelope, mixed audio (`mix.m4a`).
5. `node pipeline/render.js <work> 4` — renders `pipeline/stage.html` (animated character + scenes) to `final.mp4`.
6. `node pipeline/thumb.js <work> episodes/epNN/thumb.json` — thumbnail.
7. `episodes/epNN/youtube.json` — title, description (with chapters), tags; uploaded through Zapier → YouTube.

## v3 engine (episode 3+)
- `pipeline/stage.html` — new engine: themes (blue/sea/dark/warm), camera punch + shake + glitch + flash driven by SFX cues, speed lines, wipe transitions, grain/vignette, word-pill captions. Cast: Machiavelli (`char.js`), the whale and the small fish. `stage_v2.html` is the episode-2 engine (`STAGE=stage_v2.html node render.js ...`).
- Fonts: Baloo Bhaijaan 2 (captions/UI), Rakkas (titles, stamps), Aref Ruqaa (signature, quotes), Lalezar (numbers).
- `music.py` — original copyright-free soundtrack (D Hijaz, maqsum darbuka + trap, 808, Karplus-Strong plucks) arranged per scene energy; enabled with `"music": "synth"` in script.json.
- `sfx_synth.py` — synthesized SFX library (pop, notif, bubbles, glitch, heart, gavel, whale, stamp, kaching, beeps...).
- Script segments can carry word-synced cues: `"sfx": [["stamp", "regex-on-word", gainDb, offset]]`.
- `"captions": "script"` shows the script's own spelling timed from STT. `align.py` gives timings without STT.
- `thumb_v3.js` — thumbnail from the v3 engine (cast + ≤4 words).
