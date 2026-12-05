/** Squarified treemap (Bruls et al.). Returns rects in a 0..w × 0..h box. */
export interface Rect { x: number; y: number; w: number; h: number }

export function squarify<T>(items: T[], weight: (t: T) => number, w: number, h: number): (Rect & { item: T })[] {
  const total = items.reduce((a, t) => a + Math.max(0, weight(t)), 0);
  if (!total) return [];
  const scale = (w * h) / total;
  const nodes = items
    .map((item) => ({ item, area: Math.max(0, weight(item)) * scale }))
    .filter((n) => n.area > 0)
    .sort((a, b) => b.area - a.area);
  const out: (Rect & { item: T })[] = [];
  let box: Rect = { x: 0, y: 0, w, h };
  let row: typeof nodes = [];
  const worst = (r: typeof nodes, side: number) => {
    const s = r.reduce((a, n) => a + n.area, 0);
    const max = Math.max(...r.map((n) => n.area)), min = Math.min(...r.map((n) => n.area));
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
  };
  const layout = (r: typeof nodes) => {
    const s = r.reduce((a, n) => a + n.area, 0);
    if (box.w >= box.h) {
      const cw = s / box.h;
      let y = box.y;
      for (const n of r) { const nh = n.area / cw; out.push({ x: box.x, y, w: cw, h: nh, item: n.item }); y += nh; }
      box = { x: box.x + cw, y: box.y, w: box.w - cw, h: box.h };
    } else {
      const rh = s / box.w;
      let x = box.x;
      for (const n of r) { const nw = n.area / rh; out.push({ x, y: box.y, w: nw, h: rh, item: n.item }); x += nw; }
      box = { x: box.x, y: box.y + rh, w: box.w, h: box.h - rh };
    }
  };
  for (const n of nodes) {
    const side = Math.min(box.w, box.h);
    if (!row.length || worst([...row, n], side) <= worst(row, side)) row.push(n);
    else { layout(row); row = [n]; }
  }
  if (row.length) layout(row);
  return out;
}
