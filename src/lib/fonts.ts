/** Font SYSTEM — each family has one job. Loaded via @remotion/google-fonts. */
import {loadFont as loadLalezar} from '@remotion/google-fonts/Lalezar';
import {loadFont as loadBlaka} from '@remotion/google-fonts/Blaka';
import {loadFont as loadMarhey} from '@remotion/google-fonts/Marhey';
import {loadFont as loadArefRuqaa} from '@remotion/google-fonts/ArefRuqaa';
import {loadFont as loadHandjet} from '@remotion/google-fonts/Handjet';

type Sub = ('arabic' | 'latin')[];
const subsets: Sub = ['arabic', 'latin'];
const lalezar = loadLalezar('normal', {subsets, weights: ['400']});
const blaka = loadBlaka('normal', {subsets, weights: ['400']});
const marhey = loadMarhey('normal', {subsets, weights: ['400', '700']});
const ruqaa = loadArefRuqaa('normal', {subsets, weights: ['400', '700']});
const handjet = loadHandjet('normal', {subsets, weights: ['400', '700']});

export const FONT = {
	/** Hook / title words — heavy street poster */
	hook: lalezar.fontFamily,
	/** Drop punch words — sharp gothic-Arabic */
	punch: blaka.fontFamily,
	/** Verses — modern rounded */
	verse: marhey.fontFamily,
	/** Break / emotional lines — calligraphic */
	ruqaa: ruqaa.fontFamily,
	/** Credits / labels — pixel mono */
	label: handjet.fontFamily,
};

/** Resolves when every family is ready — text is only measured after this. */
export const fontsReady = Promise.all([lalezar, blaka, marhey, ruqaa, handjet].map((f) => f.waitUntilDone()));
