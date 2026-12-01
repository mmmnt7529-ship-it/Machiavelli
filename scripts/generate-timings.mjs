// Generates estimated timing JSON for voice lines that have no recording yet.
// Run: npm run timings   (Node >= 22.18, uses built-in TypeScript stripping)
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { estimateTiming } from '../src/speech/timing.ts';
import { LINES } from '../src/content/lines.ts';

const outDir = new URL('../public/audio/shamaa/', import.meta.url);
mkdirSync(outDir, { recursive: true });
for (const [id, line] of Object.entries(LINES)) {
  if (!line.audio) continue;
  // never overwrite aligned timings of a real recording (see scripts/generate_voice.py)
  if (existsSync(new URL(`${line.audio}.mp3`, outDir))) {
    console.log(`${line.audio}.json  kept (recording present)`);
    continue;
  }
  const timing = estimateTiming(line.audio, line.text);
  const json = { ...timing, lineId: id, audio: `/audio/shamaa/${line.audio}.mp3` };
  writeFileSync(new URL(`${line.audio}.json`, outDir), JSON.stringify(json, null, 2) + '\n');
  console.log(`${line.audio}.json  ${timing.duration}s  ${timing.words.length} words`);
}
