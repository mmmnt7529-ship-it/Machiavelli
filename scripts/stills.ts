/** Render still frames: npx tsx scripts/stills.ts <w>x<h> <frame> [frame...] [--debug] */
import path from 'node:path';
import fs from 'node:fs';
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';

(async () => {
	const args = process.argv.slice(2);
	const debug = args.includes('--debug');
	const [w, h] = args[0].split('x').map(Number);
	const frames = args.slice(1).filter((a) => !a.startsWith('--')).map(Number);
	const serveUrl = await bundle({entryPoint: path.resolve('src/index.ts')});
	const inputProps = {width: w, height: h, artist: 'ARTIST NAME', debug};
	const browserExecutable = '/opt/pw-browsers/chromium';
	const composition = await selectComposition({serveUrl, id: 'LaylWSahar', inputProps, browserExecutable});
	fs.mkdirSync('out/stills', {recursive: true});
	for (const frame of frames) {
		const output = `out/stills/${w}x${h}-${String(frame).padStart(4, '0')}${debug ? '-grid' : ''}.png`;
		await renderStill({serveUrl, composition, frame, output, inputProps, browserExecutable, chromiumOptions: {gl: 'swangle'}});
		console.log(output);
	}
})();
