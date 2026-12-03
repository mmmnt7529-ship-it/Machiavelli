# ميكافيلي البورصة — Machiavelli Rescue (20 s vertical short)

Remotion + React + TypeScript + SVG. 1080×1920, 30 fps, 600 frames, H.264.
Final render: `out/machiavelli-rescue.mp4`.

## Structure
- `src/MachiavelliRescue.tsx` — 24 shots on the storyboard timeline + audio tracks
- `src/components/Rig.tsx` — shared 2-bone IK skeleton; `Victim` and `Machiavelli` characters
- `src/components/Room.tsx`, `Chart.tsx` — trading room, screen, buttons, illustrative candles
- `src/components/Infographics.tsx` — heart, x-ray, vessel squeeze, calendar, brain, shield, logo
- `src/components/Overlay.tsx` — captions (safe zone), HUD, notification, flashes, camera, grain
- `src/shots/Act1–3.tsx` — shots 1–8, 9–18, 19–24
- `src/audio/timeline.json` + `cues.ts` — voice-over slots and every SFX cue
- `scripts/build_audio.py` — ElevenLabs Egyptian-Arabic VO (best take chosen by speech-to-text match) and procedurally synthesised SFX + music (all original)

## Commands
```
npm install
python3 scripts/build_audio.py        # regenerate audio (needs ElevenLabs access)
npm run render                        # remotion render + scripts/finalize.sh (loudness -14 LUFS, yuv420p)
node scripts/render-stills.mjs --ref  # reference stills, then:
npm run verify                        # compares every video frame with the stills
```
Rendering uses one browser tab with SwiftShader: parallel tabs corrupted raster tiles in headless Chromium here.

Market data shown is illustrative only. محتوى توعوي — ليس توصية شراء أو بيع.
