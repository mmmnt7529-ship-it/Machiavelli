/** Strict palette — "Cairo at 3 AM". */
export const C = {
	night0: '#07091A',
	night1: '#0E1440',
	magenta: '#FF2E88',
	lime: '#C6FF00',
	sodium: '#FF8A00',
	text: '#F4F1EA',
} as const;

export const rgba = (hex: string, a: number) => {
	const n = parseInt(hex.slice(1), 16);
	return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};
