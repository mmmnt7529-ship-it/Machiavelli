import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {C, rgba} from '../lib/palette';
import {rng} from '../lib/layout';
import {musicClock, section, smoothed, kickEnvelope, hash, tOf, sectionByName, isDrop} from '../lib/audio';

/**
 * Procedural Cairo skyline: three parallax layers of blocks with minarets, domes,
 * satellite dishes, water tanks and antennas. Geometry is generated ONCE per (layer, size)
 * and cached; per-frame work is only transforms + opacities.
 */
type LayerGeo = {
	silhouette: string; // filled path, ground at y=0, up is negative
	windowsA: string; windowsB: string; windowsC: string; // lit windows in 3 flicker groups
	lamps: {x: number; h: number}[];
	roofs: {x: number; y: number; w: number}[]; // roof anchors for neon signs
	width: number;
};

const cache = new Map<string, LayerGeo>();

const rect = (x: number, y: number, w: number, h: number) => `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
	`M${(cx - rx).toFixed(1)} ${cy.toFixed(1)}a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(2 * rx).toFixed(1)} 0a${rx.toFixed(1)} ${ry.toFixed(1)} 0 1 0 ${(-2 * rx).toFixed(1)} 0z`;

function minaret(x: number, base: number, h: number, u: number) {
	const w = 18 * u;
	let d = rect(x - w / 2, base - h * 0.62, w, h * 0.62);
	d += rect(x - w * 0.85, base - h * 0.62 - 6 * u, w * 1.7, 6 * u); // balcony 1
	d += rect(x - w * 0.36, base - h * 0.86, w * 0.72, h * 0.24);
	d += rect(x - w * 0.62, base - h * 0.86 - 5 * u, w * 1.24, 5 * u); // balcony 2
	d += rect(x - w * 0.24, base - h * 0.94, w * 0.48, h * 0.08);
	// cone
	const ct = base - h * 0.94;
	d += `M${(x - w * 0.3).toFixed(1)} ${ct.toFixed(1)}L${x.toFixed(1)} ${(ct - h * 0.07).toFixed(1)}L${(x + w * 0.3).toFixed(1)} ${ct.toFixed(1)}z`;
	// finial + crescent
	const ft = ct - h * 0.07;
	d += rect(x - 1.2 * u, ft - 12 * u, 2.4 * u, 12 * u);
	const cr = 5 * u, cy = ft - 16 * u;
	d += `M${(x + cr).toFixed(1)} ${cy.toFixed(1)}A${cr} ${cr} 0 1 1 ${(x - cr * 0.2).toFixed(1)} ${(cy - cr * 0.98).toFixed(1)}A${(cr * 0.8).toFixed(1)} ${(cr * 0.8).toFixed(1)} 0 1 0 ${(x + cr).toFixed(1)} ${cy.toFixed(1)}z`;
	return d;
}

function buildLayer(layer: 0 | 1 | 2, W: number, H: number): LayerGeo {
	const key = `${layer}:${W}:${H}`;
	const hit = cache.get(key);
	if (hit) return hit;
	const r = rng(1337 + layer * 101);
	const u = Math.max(W, H) / 1920;
	const width = W + 1600 * u + 400;
	const [hMin, hMax] = layer === 0 ? [0.16, 0.36] : layer === 1 ? [0.1, 0.26] : [0.05, 0.14];
	const scaleH = H > W ? 1 : 1.25;
	let d = '';
	let wa = '', wb = '', wc = '';
	const lamps: {x: number; h: number}[] = [];
	const roofs: {x: number; y: number; w: number}[] = [];
	let x = -200;
	let minaretCooldown = 2;
	while (x < width) {
		const bw = (layer === 2 ? 90 + r() * 170 : 60 + r() * 140) * u;
		const bh = (hMin + r() * (hMax - hMin)) * H * scaleH;
		d += rect(x, -bh, bw + 1, bh + 2);
		// stepped top / parapet
		if (r() < 0.45) d += rect(x + bw * 0.15, -bh - 10 * u, bw * 0.5, 10 * u + 1);
		// rooftop clutter
		const roofY = -bh;
		if (r() < 0.32) {
			// water tank on legs
			const tx = x + bw * (0.2 + r() * 0.5), tw = 22 * u, th = 20 * u;
			d += rect(tx, roofY - th - 10 * u, tw, th);
			d += ellipse(tx + tw / 2, roofY - th - 10 * u, tw / 2, 4 * u);
			d += rect(tx + 2 * u, roofY - 10 * u, 2 * u, 10 * u) + rect(tx + tw - 4 * u, roofY - 10 * u, 2 * u, 10 * u);
		}
		const dishes = r() < 0.55 ? 1 + Math.floor(r() * 3) : 0;
		for (let i = 0; i < dishes; i++) {
			const dx = x + bw * (0.1 + r() * 0.8), rr = (6 + r() * 6) * u;
			d += rect(dx - 1 * u, roofY - rr * 1.3, 2 * u, rr * 1.3);
			d += `M${(dx - rr).toFixed(1)} ${(roofY - rr * 1.3).toFixed(1)}a${rr.toFixed(1)} ${(rr * 0.55).toFixed(1)} -25 0 0 ${(2 * rr).toFixed(1)} ${(-rr * 0.6).toFixed(1)}z`;
		}
		if (r() < 0.25) d += rect(x + bw * r(), roofY - 40 * u, 2 * u, 40 * u); // antenna
		roofs.push({x: x + bw / 2, y: roofY, w: bw});
		// minarets & domes (more on back layers)
		minaretCooldown--;
		if (layer < 2 && minaretCooldown <= 0 && r() < (layer === 0 ? 0.35 : 0.18)) {
			const mh = bh * (1.5 + r() * 0.7);
			d += minaret(x + bw * (0.3 + r() * 0.4), 0, mh, u * (layer === 0 ? 0.9 : 1.1));
			if (r() < 0.6) {
				const dr = bw * 0.35;
				d += `M${(x + bw / 2 - dr).toFixed(1)} ${(-bh).toFixed(1)}a${dr.toFixed(1)} ${(dr * 0.9).toFixed(1)} 0 0 1 ${(2 * dr).toFixed(1)} 0z`;
				d += rect(x + bw / 2 - 1 * u, -bh - dr * 0.9 - 14 * u, 2 * u, 14 * u);
			}
			minaretCooldown = 3;
		}
		// windows
		const wx = 16 * u, wy = 24 * u;
		const ww = 6 * u, wh = 10 * u;
		for (let yy = -bh + 16 * u; yy < -12 * u; yy += wy) {
			for (let xx = x + 8 * u; xx < x + bw - 10 * u; xx += wx) {
				const p = r();
				if (p > (layer === 2 ? 0.22 : 0.3)) continue;
				const s = rect(xx, yy, ww, wh);
				const g = r();
				if (g < 0.4) wa += s; else if (g < 0.75) wb += s; else wc += s;
			}
		}
		if (layer === 2 && r() < 0.5) lamps.push({x: x + bw + 6 * u, h: (90 + r() * 30) * u});
		x += bw + (r() < 0.2 ? r() * 30 * u : 0);
	}
	const geo = {silhouette: d, windowsA: wa, windowsB: wb, windowsC: wc, lamps, roofs, width};
	cache.set(key, geo);
	return geo;
}

export const getLayer = buildLayer;

/** Horizontal camera drift of a layer (px), tied to the music clock. */
export const layerOffset = (layer: number, frame: number, W: number, H: number) => {
	const u = Math.max(W, H) / 1920;
	const speed = [5, 9, 15][layer] * u;
	return -musicClock(frame) * speed;
};
export const groundY = (layer: number, W: number, H: number) => {
	const v = H > W;
	return H * (v ? [0.8, 0.88, 0.97] : [0.78, 0.88, 1.0])[layer];
};

export const Skyline: React.FC<{layer: 0 | 1 | 2}> = ({layer}) => {
	const frame = useCurrentFrame();
	const {width: W, height: H} = useVideoConfig();
	const geo = buildLayer(layer, W, H);
	const sec = section(frame).name;
	const t = tOf(frame);
	const u = Math.max(W, H) / 1920;

	// Windows: dark in the intro (only sodium lamps), switch on through the pre-build.
	const pre = sectionByName('prebuild');
	const on = t < pre.start ? 0.04 : t < pre.end ? 0.04 + 0.96 * ((t - pre.start) / (pre.end - pre.start)) : sec === 'outro' ? 0.6 : 1;
	const m = smoothed('mid', frame, 0.3, 0.06);
	const k = isDrop(frame) ? kickEnvelope(frame) : 0;
	const winBase = [0.35, 0.55, 0.7][layer] * on;
	const gA = winBase * (0.7 + 0.3 * m);
	const gB = winBase * (0.5 + 0.5 * smoothed('high', frame, 0.4, 0.1));
	const gC = winBase * (0.6 + 0.4 * k);

	const fill = layer === 0 ? C.night1 : layer === 1 ? '#0a0f30' : C.night0;
	const ox = layerOffset(layer, frame, W, H);
	const gy = groundY(layer, W, H);
	const bump = k * [2, 4, 7][layer] * u; // kick nudges the city

	return (
		<svg width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
			<defs>
				<radialGradient id={`lamp${layer}`}>
					<stop offset="0%" stopColor={C.sodium} stopOpacity={0.9} />
					<stop offset="35%" stopColor={C.sodium} stopOpacity={0.25} />
					<stop offset="100%" stopColor={C.sodium} stopOpacity={0} />
				</radialGradient>
				<linearGradient id={`haze${layer}`} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stopColor={C.magenta} stopOpacity={0.0} />
					<stop offset="100%" stopColor={C.night0} stopOpacity={layer === 0 ? 0.35 : 0.15} />
				</linearGradient>
			</defs>
			<g transform={`translate(${ox.toFixed(2)} ${(gy + bump).toFixed(2)})`}>
				<path d={geo.silhouette} fill={fill} />
				{layer === 0 ? <path d={geo.silhouette} fill={`url(#haze${layer})`} /> : null}
				<path d={geo.windowsA} fill={C.sodium} opacity={gA} />
				<path d={geo.windowsB} fill={C.text} opacity={gB * 0.55} />
				<path d={geo.windowsC} fill={C.sodium} opacity={gC} />
				{geo.lamps.map((l, i) => {
					// Sodium lamps always glow; they breathe with the low end.
					const glow = 0.75 + 0.25 * smoothed('low', frame, 0.4, 0.05) + 0.1 * Math.sin(musicClock(frame) * 2 + hash(i) * 6);
					return (
						<g key={i}>
							<rect x={l.x} y={-l.h} width={3 * u} height={l.h} fill={C.night0} />
							<rect x={l.x - 14 * u} y={-l.h} width={18 * u} height={3 * u} fill={C.night0} />
							<circle cx={l.x - 12 * u} cy={-l.h + 6 * u} r={70 * u} fill={`url(#lamp${layer})`} opacity={glow} />
							<ellipse cx={l.x - 12 * u} cy={-2} rx={90 * u} ry={12 * u} fill={C.sodium} opacity={0.12 * glow} />
						</g>
					);
				})}
			</g>
		</svg>
	);
};
