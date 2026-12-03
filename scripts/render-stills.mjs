// Renders QC stills (and a contact sheet) for given frames, bundling only once.
// Usage: node scripts/render-stills.mjs [frame,frame,...]
import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(root, 'out/qc');
fs.mkdirSync(outDir, { recursive: true });
const defaults = [0, 16, 20, 30, 45, 66, 96, 120, 150, 176, 200, 216, 226, 234, 247, 265, 290, 312, 330, 352, 372, 380, 390, 400, 420, 440, 450, 456, 465, 475, 490, 518, 535, 560, 580, 590, 599];
const ref = process.argv[2] === '--ref';
const frames = ref ? Array.from({ length: 600 }, (_, i) => i) : process.argv[2] ? process.argv[2].split(',').map(Number) : defaults;
const dir = ref ? path.join(outDir, 'ref') : outDir;
fs.mkdirSync(dir, { recursive: true });
const browserExecutable = fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : null;

const serveUrl = await bundle({ entryPoint: path.join(root, 'src/index.ts') });
const composition = await selectComposition({ serveUrl, id: 'MachiavelliRescue', browserExecutable });
for (const frame of frames) {
  const output = path.join(dir, `f${String(frame).padStart(3, '0')}.png`);
  await renderStill({ composition, serveUrl, output, frame, browserExecutable, scale: ref ? 0.25 : 0.5 });
  if (!ref) console.log('rendered', output);
}
