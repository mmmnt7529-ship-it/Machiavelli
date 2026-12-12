// Print the weekly codes to post on the real Facebook page: `npm run codes` (next 12 weeks).
import { weekKey, weekCode } from '../src/career/fbpage.js';
const n = Number(process.argv[2]) || 12;
for (let i = 0; i < n; i++) {
  const d = new Date(Date.now() + i * 7 * 864e5);
  const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  console.log(`${weekKey(d)}  (من ${mon.toISOString().slice(0, 10)})  →  ${weekCode(weekKey(d))}`);
}
