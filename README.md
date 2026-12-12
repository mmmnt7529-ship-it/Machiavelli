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
