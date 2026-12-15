// بولاقجي — delivery inside Bulaq El Dakrour only.
// One small Node server: JSON store on a volume, live updates (SSE), map-based pricing,
// automatic courier assignment, WhatsApp Cloud API notifications.
'use strict';
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(path.join(DATA_DIR, 'photos'), { recursive: true });
const FILE = path.join(DATA_DIR, 'db.json');
const UA = 'bolaqgy-delivery/1.0 (local delivery service)';

/* ---------------- store ---------------- */
const DEFAULT_SETTINGS = {
  base: 15,        // يشمل أول كيلو
  perKm: 5,        // لكل كيلو بعد الأول
  buy: 5,          // المندوب بيشتري بفلوسه
  size_m: 5, size_l: 15,
  stop: 10,        // كل محل زيادة
  night: 5,        // بعد ١١ بالليل
  share: 70,       // نصيب المندوب ٪ من التوصيل
  com: 5,          // عمولة المحل ٪ من الفاتورة
  owedMax: 200,    // أقصى مديونية للمندوب قبل ما الطلبات تقف
  speedKmh: 18,    // متوسط سرعة الموتوسيكل جوه الحي
  offerSec: 180,   // المندوب عنده ٣ دقايق يقبل، وبعدها الطلب يروح للي بعده
  maxCod: 500,     // فوق كده: لازم دفع مقدم
};
function load() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return null; }
}
let db = load() || { settings: {}, couriers: [], shops: [], orders: [], settle: [], seq: 1000, area: null, admin: null, secret: null };
db.settings = { ...DEFAULT_SETTINGS, ...db.settings };
db.couriers ||= []; db.shops ||= []; db.orders ||= []; db.settle ||= []; db.seq ||= 1000;
if (!db.secret) db.secret = crypto.randomBytes(32).toString('hex');
const SECRET = process.env.SECRET || db.secret;
let saveT = null;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  }, 150);
}
save();
function flush() { try { clearTimeout(saveT); const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); } catch (e) { console.error('flush', e.message); } }
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { flush(); process.exit(0); });

/* ---------------- crypto helpers ---------------- */
const b64u = (b) => Buffer.from(b).toString('base64url');
function sign(obj, ttlSec) {
  const body = b64u(JSON.stringify({ ...obj, exp: Date.now() + ttlSec * 1000 }));
  const mac = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return body + '.' + mac;
}
function verifyTok(tok) {
  if (!tok || typeof tok !== 'string' || !tok.includes('.')) return null;
  const [body, mac] = tok.split('.');
  const want = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  try { const o = JSON.parse(Buffer.from(body, 'base64url').toString()); return o.exp > Date.now() ? o : null; } catch (e) { return null; }
}
function hashPin(pin, salt = crypto.randomBytes(12).toString('hex')) {
  return salt + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex');
}
function checkPin(pin, stored) {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  const got = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(h));
}
if (!db.admin) {
  const pin = process.env.ADMIN_PIN || '1234';
  db.admin = { pinH: hashPin(pin), mustChange: true, fails: 0, lockUntil: 0 };
  save();
}
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function log(o, text) {
  const prev = o.log.length ? o.log[o.log.length - 1].h : 'GENESIS-' + o.id;
  const t = Date.now();
  o.log.push({ t, text, h: sha(prev + '|' + t + '|' + text) });
}
function verifyLog(o) {
  let prev = 'GENESIS-' + o.id;
  for (const l of o.log) { if (sha(prev + '|' + l.t + '|' + l.text) !== l.h) return false; prev = l.h; }
  return true;
}
const fingerprint = (o) => sha([o.id, o.fee, o.bill ?? '', o.max, o.phone, o.code, SECRET].join('|')).slice(0, 6).toUpperCase().replace(/(...)/, '$1-');
const digits = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]/g, '');
const phoneOk = (p) => /^01[0125]\d{8}$/.test(p);

/* ---------------- geography ---------------- */
// Fallback box around Bulaq El Dakrour until the real boundary is loaded from OpenStreetMap.
const FALLBACK = { type: 'Polygon', coordinates: [[[31.150, 30.015], [31.205, 30.015], [31.205, 30.065], [31.150, 30.065], [31.150, 30.015]]] };
const CENTER = { lat: 30.0395, lng: 31.1795 };
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt.lat) !== (yj > pt.lat) && pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function inArea(pt) {
  const g = db.area?.geojson || FALLBACK;
  const polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
  return polys.some((p) => inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h)));
}
function hav(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
async function getJSON(url, opt = {}, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { ...opt, signal: ac.signal, headers: { 'User-Agent': UA, ...(opt.headers || {}) } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
// Road distance by motorbike route (OSRM); falls back to straight line × 1.35.
async function roadKm(a, b) {
  if (hav(a, b) < 0.05) return 0.2;
  try {
    const j = await getJSON(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`, {}, 4000);
    if (j.routes?.[0]) return j.routes[0].distance / 1000;
  } catch (e) { /* fall back */ }
  return hav(a, b) * 1.35;
}
async function loadArea(force) {
  if (!force && db.area?.fetchedAt > Date.now() - 7 * 864e5 && db.area.streets?.length) return;
  try {
    const res = await getJSON('https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&limit=5&accept-language=ar&q=' + encodeURIComponent('بولاق الدكرور، الجيزة، مصر'), {}, 15000);
    const hit = res.find((r) => r.geojson && /Polygon/.test(r.geojson.type) && r.osm_type === 'relation') || res.find((r) => r.geojson && /Polygon/.test(r.geojson.type));
    if (!hit) throw new Error('no boundary');
    const area = { geojson: hit.geojson, name: hit.display_name, osm: hit.osm_type + '/' + hit.osm_id, fetchedAt: Date.now(), streets: db.area?.streets || [] };
    const [s, n, w, e] = hit.boundingbox.map(Number);
    const q = `[out:json][timeout:60];way["highway"]["name"](${s},${w},${n},${e});out tags center;`;
    const ov = await getJSON('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q), {}, 70000);
    const by = new Map();
    for (const el of ov.elements || []) {
      const name = el.tags['name:ar'] || el.tags.name;
      if (!name || !el.center) continue;
      const pt = { lat: el.center.lat, lng: el.center.lon };
      db.area = area; // needed by inArea
      if (!inArea(pt)) continue;
      const cur = by.get(name);
      if (cur) { cur.n++; cur.lat += (pt.lat - cur.lat) / cur.n; cur.lng += (pt.lng - cur.lng) / cur.n; }
      else by.set(name, { name, lat: pt.lat, lng: pt.lng, n: 1, kind: el.tags.highway });
    }
    area.streets = [...by.values()].map(({ name, lat, lng, kind }) => ({ name, lat: +lat.toFixed(6), lng: +lng.toFixed(6), kind })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    db.area = area; save();
    console.log('area loaded:', area.name, area.streets.length, 'streets');
  } catch (e) {
    console.log('area load failed:', e.message);
  }
}

/* ---------------- pricing & time ---------------- */
const cairoHour = (d = new Date()) => +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Cairo' }).format(d) % 24;
const isNight = (d) => { const h = cairoHour(d); return h >= 23 || h < 7; };
const rush = (d) => { const h = cairoHour(d); return (h >= 13 && h < 16) || (h >= 19 && h < 23) ? 1.25 : 1; };
const PREP = { super: 8, pharm: 5, bake: 6, dairy: 5, food: 20, veg: 8, any: 10 };
const SIZES = { s: 'صغير', m: 'متوسط', l: 'تقيل' };
const isCash = (p) => p === 'cash';
function fare({ km, pay, size, stops, at = new Date() }) {
  const S = db.settings, L = [['أساسي (يشمل أول كيلو)', S.base]];
  const extra = Math.max(0, Math.ceil((km - 1) * 2) / 2); // nearest half-km above
  if (extra > 0) L.push([`مسافة زيادة ${extra.toLocaleString('ar-EG')} كم × ${S.perKm} ج`, Math.round(extra * S.perKm)]);
  if (isCash(pay)) L.push(['المندوب بيشتري بفلوسه', S.buy]);
  if (size === 'm') L.push(['حجم متوسط', S.size_m]);
  if (size === 'l') L.push(['حجم تقيل', S.size_l]);
  if (stops > 0) L.push([`محل زيادة × ${stops}`, stops * S.stop]);
  if (isNight(at)) L.push(['بعد ١١ بالليل', S.night]);
  const raw = L.reduce((a, l) => a + l[1], 0), total = Math.ceil(raw / 5) * 5;
  if (total > raw) L.push(['تقريب لأقرب ٥ ج', total - raw]);
  const cour = Math.round(total * S.share / 100);
  return { lines: L, total, cour, owner: total - cour };
}
const travelMin = (km) => (km / db.settings.speedKmh) * 60;

/* ---------------- couriers & assignment ---------------- */
const pub = (c) => ({ id: c.id, name: c.name, rating: rating(c) });
const rating = (c) => (c.rates?.length ? c.rates.reduce((a, b) => a + b, 0) / c.rates.length : 5);
const active = (c) => db.orders.filter((o) => o.cour === c.id && !['done', 'cancel'].includes(o.st));
const today = (t) => new Date(t).toDateString() === new Date().toDateString();
const blocked = (c) => c.owed > db.settings.owedMax;
const pickup = (o) => (o.shop ? db.shops.find((s) => s.id === o.shop) : null) || o.to;
function candidates(o) {
  const on = db.couriers.filter((c) => c.on && !c.disabled);
  const avg = on.reduce((a, c) => a + db.orders.filter((x) => x.cour === c.id && today(x.t0)).length, 0) / (on.length || 1);
  return on
    .filter((c) => !blocked(c) && active(c).length < 2 && !(o.skip || []).includes(c.id) && (!isCash(o.pay) || (c.cash || 0) >= o.max))
    .map((c) => {
      const fresh = c.loc && c.loc.t > Date.now() - 15 * 60e3;
      const km = fresh ? hav(c.loc, pickup(o)) * 1.35 : 2.5;
      const n = db.orders.filter((x) => x.cour === c.id && today(x.t0)).length;
      return { c, km, s: travelMin(km) + 8 * active(c).length + 2 * (n - avg) - 3 * (rating(c) - 4) + (fresh ? 0 : 6) };
    })
    .sort((a, b) => a.s - b.s);
}
function etaMin(o, km) {
  const prep = PREP[o.type] ?? 10;
  return Math.round((prep + travelMin(km ?? 1.5) + travelMin(o.km) + 3 + 5 * (o.stops || 0)) * rush());
}
function assign(o, why) {
  const best = candidates(o)[0];
  if (!best) { o.cour = null; o.st = 'new'; o.offerAt = null; log(o, 'مفيش مندوب متاح دلوقتي — الطلب مستني'); notifyAdmins('مفيش مندوب متاح لطلب #' + o.id); return null; }
  o.cour = best.c.id; o.st = 'offered'; o.offerAt = Date.now();
  o.eta = Math.round(etaMin(o, best.km) * 1.25);
  o.etaAt = Date.now() + o.eta * 60e3;
  log(o, `اتعرض على ${best.c.name}${why ? ' (' + why + ')' : ''} — الوقت المتوقع ${o.eta} د`);
  waOffer(o, best.c);
  return best.c;
}
// Offers not accepted in time move to the next courier, automatically.
setInterval(() => {
  let changed = false;
  for (const o of db.orders) {
    if (o.st === 'offered' && Date.now() - o.offerAt > db.settings.offerSec * 1000) {
      o.skip = [...(o.skip || []), o.cour];
      log(o, 'المندوب ماردش في الوقت — اتنقل للي بعده');
      assign(o, 'تلقائي'); changed = true; emit(o);
    } else if (o.st === 'new' && (!o.retryAt || Date.now() - o.retryAt > 60e3)) {
      o.retryAt = Date.now();
      if (candidates(o).length) { assign(o, 'إعادة محاولة'); changed = true; emit(o); }
    }
  }
  if (changed) save();
}, 15000);

/* ---------------- WhatsApp Cloud API ---------------- */
const WA = { token: process.env.WA_TOKEN, phoneId: process.env.WA_PHONE_ID, template: process.env.WA_TEMPLATE || 'bolaqgy_new_order', lang: process.env.WA_LANG || 'ar', verify: process.env.WA_VERIFY_TOKEN };
const waOn = () => !!(WA.token && WA.phoneId);
const BASE_URL = () => process.env.PUBLIC_URL || '';
const intl = (p) => '2' + p; // 01xxxxxxxxx -> 201xxxxxxxxx
async function waSend(body) {
  if (!waOn()) return { skipped: true };
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${WA.phoneId}/messages`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + WA.token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...body }),
    });
    const j = await r.json();
    if (!r.ok) console.log('WA error', JSON.stringify(j).slice(0, 300));
    return j;
  } catch (e) { console.log('WA failed', e.message); return { error: e.message }; }
}
function waOffer(o, c) {
  const from = o.shop ? db.shops.find((s) => s.id === o.shop)?.name : 'أي محل قريب';
  // Template body must have 5 variables: {{1}} order no, {{2}} from, {{3}} to, {{4}} delivery fee, {{5}} courier share.
  // Buttons: two quick replies (قبول / اعتذار). Payloads carry the order id.
  waSend({
    to: intl(c.phone), type: 'template',
    template: {
      name: WA.template, language: { code: WA.lang },
      components: [
        { type: 'body', parameters: [String(o.id), from, o.street || 'بولاق الدكرور', String(o.fee), String(o.split.cour)].map((t) => ({ type: 'text', text: t })) },
        { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: 'ACCEPT:' + o.id }] },
        { type: 'button', sub_type: 'quick_reply', index: '1', parameters: [{ type: 'payload', payload: 'REJECT:' + o.id }] },
      ],
    },
  }).then((j) => { if (j?.messages) { log(o, 'اتبعتت رسالة واتساب للمندوب'); save(); } });
}
function waText(phone, text) { return waSend({ to: intl(phone), type: 'text', text: { body: text } }); }
function notifyAdmins(text) {
  const p = digits(process.env.ADMIN_WHATSAPP || '');
  if (phoneOk(p)) waText(p, 'بولاقجي: ' + text);
  emitAdmin({ type: 'alert', text });
}

/* ---------------- live updates (SSE) ---------------- */
const clients = new Set();
function sse(req, res, who) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  const c = { res, who };
  clients.add(c);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(c); });
}
function send(c, data) { c.res.write('data: ' + JSON.stringify(data) + '\n\n'); }
function emit(o) {
  for (const c of clients) {
    if (c.who.r === 'a') send(c, { type: 'order', order: adminView(o) });
    else if (c.who.r === 'c' && (o.cour === c.who.id || (o.prevCour === c.who.id))) send(c, { type: 'order', order: courierView(o) });
    else if (c.who.r === 'u' && c.who.phone === o.phone) send(c, { type: 'order', order: customerView(o) });
  }
}
function emitAdmin(data) { for (const c of clients) if (c.who.r === 'a') send(c, data); }

/* ---------------- views ---------------- */
const shopName = (o) => (o.shop ? db.shops.find((s) => s.id === o.shop)?.name : null) || 'أي محل قريب';
function base(o) {
  return {
    id: o.id, st: o.st, t0: o.t0, items: o.items, size: o.size, stops: o.stops, max: o.max, pay: o.pay, type: o.type,
    shop: shopName(o), to: o.to, street: o.street, addr: o.addr, fee: o.fee, lines: o.lines, bill: o.bill, pend: o.pend,
    eta: o.eta, etaAt: o.etaAt, tD: o.tD, fp: fingerprint(o), hasPhoto: !!o.photo, km: o.km, rated: o.rated,
    pickup: pickup(o),
  };
}
function customerView(o) {
  const c = db.couriers.find((x) => x.id === o.cour);
  return { ...base(o), code: ['done', 'cancel'].includes(o.st) ? null : o.code, courier: c && !['done', 'cancel'].includes(o.st) ? { ...pub(c), phone: c.phone } : c ? pub(c) : null };
}
function courierView(o) {
  const mine = ['offered', 'accepted', 'approve', 'picked', 'arrived'].includes(o.st);
  return { ...base(o), name: o.name, phone: mine ? o.phone : null, landmark: o.landmark, split: o.split, lock: o.lock, mine: o.cour };
}
function adminView(o) {
  return { ...courierView(o), phone: o.phone, code: o.code, cour: o.cour, split: o.split, log: o.log.map((l) => ({ t: l.t, text: l.text })), logOk: verifyLog(o), bad: o.bad, lock: o.lock, offerAt: o.offerAt };
}
const courierSelf = (c) => ({ id: c.id, name: c.name, phone: c.phone, on: c.on, owed: c.owed || 0, dep: c.dep || 0, cash: c.cash || 0, rating: rating(c), blocked: blocked(c), disabled: !!c.disabled });

/* ---------------- app ---------------- */
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));
app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin'); next(); });
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: '1h' }));

// tiny rate limiter
const hits = new Map();
function limit(key, n, ms) {
  const now = Date.now(), arr = (hits.get(key) || []).filter((t) => now - t < ms);
  arr.push(now); hits.set(key, arr);
  return arr.length > n;
}
const auth = (role) => (req, res, next) => {
  const t = verifyTok(req.get('x-token') || req.query.t);
  if (!t || (role && t.r !== role)) return res.status(401).json({ error: 'سجّل دخول تاني' });
  if (t.r === 'c') { const c = db.couriers.find((x) => x.id === t.id); if (!c || c.disabled || c.pinV !== t.v) return res.status(401).json({ error: 'سجّل دخول تاني' }); req.courier = c; }
  if (t.r === 'a' && t.v !== db.admin.v) return res.status(401).json({ error: 'سجّل دخول تاني' });
  req.who = t; next();
};
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const pt = (p) => (p && Number.isFinite(+p.lat) && Number.isFinite(+p.lng) ? { lat: +p.lat, lng: +p.lng } : null);
const clean = (s, n = 300) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);

app.get('/api/config', (req, res) => {
  const S = db.settings;
  res.json({
    settings: { base: S.base, perKm: S.perKm, buy: S.buy, size_m: S.size_m, size_l: S.size_l, stop: S.stop, night: S.night, maxCod: S.maxCod },
    area: db.area?.geojson || FALLBACK, areaReal: !!db.area?.geojson, center: CENTER,
    shops: db.shops.filter((s) => !s.hidden).map((s) => ({ id: s.id, name: s.name, type: s.type, lat: s.lat, lng: s.lng, street: s.street })),
    online: db.couriers.filter((c) => c.on && !c.disabled && !blocked(c)).length,
    rushNow: rush() > 1, nightNow: isNight(),
  });
});
app.get('/api/streets', (req, res) => res.json(db.area?.streets || []));

// Price quote: the server is the only one that computes the price; the quote is signed and locked.
app.post('/api/quote', async (req, res) => {
  const to = pt(req.body.to);
  if (!to) return bad(res, 'حدد مكانك على الخريطة');
  if (!inArea(to)) return bad(res, 'المكان ده برّه بولاق الدكرور. إحنا بنوصّل جوه بولاق بس.');
  const shop = db.shops.find((s) => s.id === req.body.shop && !s.hidden);
  const type = shop?.type || (PREP[req.body.type] ? req.body.type : 'any');
  const from = shop ? { lat: shop.lat, lng: shop.lng } : to;
  const km = shop ? await roadKm(from, to) : 0.8;
  const size = SIZES[req.body.size] ? req.body.size : 's';
  const pay = req.body.pay === 'pre' ? 'pre' : 'cash';
  const stops = Math.min(3, Math.max(0, Math.round(num(req.body.stops))));
  const f = fare({ km, pay, size, stops });
  const best = candidates({ to, shop: shop?.id, pay, max: num(req.body.max), skip: [] })[0];
  const eta = etaMin({ type, km, stops }, best?.km);
  const q = { shop: shop?.id || null, type, to, km: +km.toFixed(2), size, pay, stops, fee: f.total, lines: f.lines, split: { cour: f.cour, owner: f.owner } };
  res.json({ ...q, eta: [eta, Math.round(eta * 1.25)], available: !!best, token: sign({ q }, 20 * 60) });
});

app.post('/api/orders', (req, res) => {
  const ip = req.ip;
  if (limit('order:' + ip, 6, 10 * 60e3)) return bad(res, 'طلبات كتير من نفس الجهاز. استنى شوية.', 429);
  const t = verifyTok(req.body.quote);
  if (!t?.q) return bad(res, 'السعر انتهى. ارجع خطوة وشوف السعر تاني.');
  const q = t.q;
  const phone = digits(req.body.phone);
  if (!phoneOk(phone)) return bad(res, 'رقم الموبايل لازم ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015');
  const name = clean(req.body.name, 60), items = clean(req.body.items, 600), addr = clean(req.body.addr, 200);
  if (!name || !items || !addr) return bad(res, 'كمّل الاسم والطلب والعنوان');
  const max = Math.max(0, Math.round(num(req.body.max)));
  if (q.pay === 'cash' && max > db.settings.maxCod) return bad(res, `الطلبات الكاش لحد ${db.settings.maxCod} ج. أكتر من كده اختار الدفع مقدم.`);
  const o = {
    id: ++db.seq, t0: Date.now(), st: 'new', name, phone, items, addr, street: clean(req.body.street, 120), landmark: clean(req.body.landmark, 120),
    max, ...q, code: String(crypto.randomInt(1000, 10000)), log: [], skip: [], bad: 0, bill: null, cour: null,
  };
  log(o, `الطلب اتعمل — التوصيل ${o.fee} ج ثابت (${o.km} كم)`);
  db.orders.push(o);
  assign(o);
  save(); emit(o);
  res.json({ order: customerView(o), token: sign({ r: 'u', phone }, 60 * 86400) });
});

/* customer */
app.get('/api/my', auth('u'), (req, res) => {
  res.json(db.orders.filter((o) => o.phone === req.who.phone).slice(-20).reverse().map(customerView));
});
app.get('/api/my/stream', auth('u'), (req, res) => sse(req, res, req.who));
const myOrder = (req, res) => { const o = db.orders.find((x) => x.id === +req.params.id && x.phone === req.who.phone); if (!o) bad(res, 'الطلب مش موجود', 404); return o; };
app.post('/api/my/:id/:act', auth('u'), (req, res) => {
  const o = myOrder(req, res); if (!o) return;
  const a = req.params.act;
  if (a === 'approve' && o.st === 'approve') { o.st = 'accepted'; o.max = o.pend; log(o, `الزبون وافق على الحساب ${o.pend} ج`); }
  else if (a === 'reject' && o.st === 'approve') { o.st = 'cancel'; log(o, `الزبون رفض الحساب ${o.pend} ج — اتلغى من غير شراء`); }
  else if (a === 'cancel' && ['new', 'offered', 'accepted', 'approve'].includes(o.st)) { o.st = 'cancel'; log(o, 'الزبون لغى قبل الشراء'); }
  else if (a === 'rate' && o.st === 'done' && !o.rated) {
    const n = Math.min(5, Math.max(1, Math.round(num(req.body.n, 5))));
    o.rated = n; const c = db.couriers.find((x) => x.id === o.cour); if (c) (c.rates ||= []).push(n); log(o, `الزبون قيّم ${n}★`);
  } else return bad(res, 'مينفعش دلوقتي');
  save(); emit(o); res.json(customerView(o));
});
app.get('/api/photo/:id', auth(), (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  const w = req.who;
  if (!o || !o.photo || !(w.r === 'a' || (w.r === 'c' && o.cour === w.id) || (w.r === 'u' && o.phone === w.phone))) return res.sendStatus(404);
  res.sendFile(path.join(DATA_DIR, 'photos', o.photo));
});

/* courier */
app.post('/api/courier/login', (req, res) => {
  const phone = digits(req.body.phone);
  if (limit('cl:' + req.ip, 10, 5 * 60e3)) return bad(res, 'محاولات كتير. استنى ٥ دقايق.', 429);
  const c = db.couriers.find((x) => x.phone === phone && !x.disabled);
  if (!c) return bad(res, 'الرقم ده مش متسجل كمندوب');
  if (c.lockUntil > Date.now()) return bad(res, 'الدخول مقفول شوية بعد محاولات غلط');
  if (!checkPin(digits(req.body.pin), c.pinH)) { c.fails = (c.fails || 0) + 1; if (c.fails >= 5) { c.lockUntil = Date.now() + 10 * 60e3; c.fails = 0; } save(); return bad(res, 'الرمز غلط'); }
  c.fails = 0; save();
  res.json({ token: sign({ r: 'c', id: c.id, v: c.pinV }, 30 * 86400), me: courierSelf(c) });
});
app.get('/api/courier/me', auth('c'), (req, res) => {
  const c = req.courier;
  const mine = db.orders.filter((o) => o.cour === c.id);
  res.json({
    me: courierSelf(c),
    open: mine.filter((o) => !['done', 'cancel'].includes(o.st)).map(courierView),
    today: mine.filter((o) => o.st === 'done' && today(o.tD)).map(courierView),
    settle: db.settle.filter((s) => s.c === c.id).slice(-15).reverse(),
    settings: { share: db.settings.share, owedMax: db.settings.owedMax },
  });
});
app.get('/api/courier/stream', auth('c'), (req, res) => sse(req, res, req.who));
app.post('/api/courier/status', auth('c'), (req, res) => {
  const c = req.courier;
  if (typeof req.body.on === 'boolean') c.on = req.body.on;
  const p = pt(req.body.loc); if (p) c.loc = { ...p, t: Date.now() };
  save(); emitAdmin({ type: 'courier', courier: { ...courierSelf(c), loc: c.loc } });
  res.json(courierSelf(c));
});
app.post('/api/courier/orders/:id/:act', auth('c'), (req, res) => {
  const c = req.courier;
  const o = db.orders.find((x) => x.id === +req.params.id && x.cour === c.id);
  if (!o) return bad(res, 'الطلب مش معاك', 404);
  const r = courierAct(o, c, req.params.act, req.body);
  if (r) return bad(res, r);
  save(); emit(o); res.json(courierView(o));
});
function courierAct(o, c, a, body = {}) {
  if (a === 'accept' && o.st === 'offered') { o.st = 'accepted'; log(o, c.name + ' قبل الطلب'); return; }
  if (a === 'reject' && o.st === 'offered') { o.skip.push(c.id); o.prevCour = c.id; log(o, c.name + ' اعتذر'); assign(o, 'بعد اعتذار'); return; }
  if (a === 'bill' && o.st === 'accepted') {
    const v = Math.round(num(digits(body.amount)));
    if (!v) return 'اكتب الحساب في المحل';
    if (!o.photo && !body.photo) return 'صوّر فاتورة المحل الأول';
    if (body.photo) {
      const m = /^data:image\/jpeg;base64,(.+)$/.exec(body.photo || '');
      if (!m) return 'الصورة مش مظبوطة';
      const buf = Buffer.from(m[1], 'base64'); if (buf.length > 2.5e6) return 'الصورة كبيرة';
      o.photo = o.id + '-' + crypto.randomBytes(6).toString('hex') + '.jpg';
      fs.writeFileSync(path.join(DATA_DIR, 'photos', o.photo), buf);
      log(o, 'المندوب رفع صورة فاتورة المحل');
    }
    if (v > o.max) { o.pend = v; o.st = 'approve'; log(o, `الحساب ${v} ج أكتر من الحد ${o.max} ج — مستني موافقة الزبون`); return; }
    o.bill = v; o.st = 'picked'; log(o, `اشترى — فاتورة المحل ${v} ج (مصوّرة)`); return;
  }
  if (a === 'arrive' && o.st === 'picked') { o.st = 'arrived'; log(o, 'المندوب وصل عند الزبون'); return; }
  if (a === 'deliver' && o.st === 'arrived') {
    if (o.lock) return 'الطلب مقفول. كلّم الإدارة.';
    if (digits(body.code) !== o.code) {
      o.bad = (o.bad || 0) + 1; log(o, `كود غلط (محاولة ${o.bad})`);
      if (o.bad >= 3) { o.lock = true; log(o, 'الطلب اتقفل بعد ٣ محاولات كود غلط'); notifyAdmins(`طلب #${o.id} اتقفل: ٣ محاولات كود غلط`); }
      save(); emit(o); return o.lock ? 'الطلب اتقفل بعد ٣ محاولات. كلّم الإدارة.' : 'الكود غلط. اطلبه من الزبون.';
    }
    o.st = 'done'; o.tD = Date.now(); log(o, 'اتسلّم بكود الزبون');
    if (isCash(o.pay)) { c.owed = (c.owed || 0) + o.split.owner; log(o, `على المندوب للإدارة ${o.split.owner} ج`); }
    else { c.owed = (c.owed || 0) - o.split.cour; log(o, `على الإدارة للمندوب ${o.split.cour} ج`); }
    if (o.to) c.loc = { ...o.to, t: Date.now() };
    return;
  }
  return 'مينفعش الخطوة دي دلوقتي';
}

/* WhatsApp webhook: courier taps قبول / اعتذار in WhatsApp */
app.get('/webhook', (req, res) => {
  if (WA.verify && req.query['hub.verify_token'] === WA.verify) return res.send(req.query['hub.challenge']);
  res.sendStatus(403);
});
app.post('/webhook', (req, res) => {
  res.sendStatus(200);
  const sig = req.get('x-hub-signature-256');
  if (process.env.WA_APP_SECRET) {
    const want = 'sha256=' + crypto.createHmac('sha256', process.env.WA_APP_SECRET).update(JSON.stringify(req.body)).digest('hex');
    if (sig !== want) return;
  }
  for (const e of req.body?.entry || []) for (const ch of e.changes || []) for (const m of ch.value?.messages || []) {
    const payload = m.button?.payload || m.interactive?.button_reply?.id;
    if (!payload) continue;
    const [act, id] = payload.split(':');
    const phone = '0' + String(m.from).replace(/^20/, '');
    const c = db.couriers.find((x) => x.phone === phone);
    const o = db.orders.find((x) => x.id === +id && x.cour === c?.id);
    if (!c || !o) continue;
    const err = courierAct(o, c, act === 'ACCEPT' ? 'accept' : 'reject');
    if (!err) { save(); emit(o); waText(c.phone, act === 'ACCEPT' ? `تمام، الطلب #${o.id} معاك. افتح صفحة المندوب: ${BASE_URL()}/courier` : `تمام، الطلب #${o.id} اتنقل لمندوب تاني.`); }
  }
});

/* admin */
app.post('/api/admin/login', (req, res) => {
  const A = db.admin;
  if (limit('al:' + req.ip, 10, 5 * 60e3)) return bad(res, 'محاولات كتير. استنى ٥ دقايق.', 429);
  if (A.lockUntil > Date.now()) return bad(res, 'الدخول مقفول ١٠ دقايق بعد ٥ محاولات غلط');
  if (!checkPin(digits(req.body.pin), A.pinH)) { A.fails++; if (A.fails >= 5) { A.lockUntil = Date.now() + 10 * 60e3; A.fails = 0; } save(); return bad(res, 'الرمز غلط'); }
  A.fails = 0; A.v ||= 1; save();
  res.json({ token: sign({ r: 'a', v: A.v }, 7 * 86400), mustChange: A.mustChange });
});
app.get('/api/admin/state', auth('a'), (req, res) => {
  const since = Date.now() - 14 * 864e5;
  res.json({
    settings: db.settings, mustChange: db.admin.mustChange,
    couriers: db.couriers.map((c) => ({ ...courierSelf(c), loc: c.loc })),
    shops: db.shops, settle: db.settle.slice(-50).reverse(),
    orders: db.orders.filter((o) => o.t0 > since || !['done', 'cancel'].includes(o.st)).slice(-400).reverse().map(adminView),
    area: { real: !!db.area?.geojson, name: db.area?.name, streets: db.area?.streets?.length || 0, fetchedAt: db.area?.fetchedAt },
    wa: { on: waOn(), template: WA.template, webhook: !!WA.verify },
  });
});
app.get('/api/admin/stream', auth('a'), (req, res) => sse(req, res, req.who));
app.post('/api/admin/pin', auth('a'), (req, res) => {
  const p = digits(req.body.pin);
  if (p.length < 6) return bad(res, 'الرمز لازم ٦ أرقام على الأقل');
  db.admin.pinH = hashPin(p); db.admin.mustChange = false; db.admin.v = (db.admin.v || 1) + 1; save();
  res.json({ token: sign({ r: 'a', v: db.admin.v }, 7 * 86400) });
});
app.post('/api/admin/settings', auth('a'), (req, res) => {
  for (const k of Object.keys(DEFAULT_SETTINGS)) if (req.body[k] !== undefined && Number.isFinite(+req.body[k]) && +req.body[k] >= 0) db.settings[k] = +req.body[k];
  save(); res.json(db.settings);
});
app.post('/api/admin/couriers', auth('a'), (req, res) => {
  const b = req.body, phone = digits(b.phone);
  if (!phoneOk(phone)) return bad(res, 'رقم الموبايل مش مظبوط');
  let c = db.couriers.find((x) => x.id === b.id);
  if (!c) {
    if (db.couriers.some((x) => x.phone === phone)) return bad(res, 'الرقم ده متسجل قبل كده');
    if (digits(b.pin).length < 4) return bad(res, 'الرمز ٤ أرقام على الأقل');
    c = { id: 'c' + Date.now().toString(36), on: false, owed: 0, rates: [], pinV: 1 }; db.couriers.push(c);
  }
  c.name = clean(b.name, 40) || c.name; c.phone = phone; c.dep = num(b.dep, c.dep || 0); c.cash = num(b.cash, c.cash || 0);
  if (typeof b.disabled === 'boolean') { c.disabled = b.disabled; if (b.disabled) c.on = false; }
  if (digits(b.pin).length >= 4) { c.pinH = hashPin(digits(b.pin)); c.pinV = (c.pinV || 0) + 1; }
  save(); res.json(courierSelf(c));
});
app.post('/api/admin/settle', auth('a'), (req, res) => {
  const c = db.couriers.find((x) => x.id === req.body.id);
  if (!c || !c.owed) return bad(res, 'مفيش حساب');
  db.settle.push({ t: Date.now(), c: c.id, name: c.name, a: c.owed });
  c.owed = 0; save(); res.json(courierSelf(c));
});
app.post('/api/admin/shops', auth('a'), (req, res) => {
  const b = req.body, p = pt(b);
  if (!p || !inArea(p)) return bad(res, 'حدد مكان المحل على الخريطة جوه بولاق');
  let s = db.shops.find((x) => x.id === b.id);
  if (!s) { s = { id: 's' + Date.now().toString(36) }; db.shops.push(s); }
  Object.assign(s, { name: clean(b.name, 60), type: PREP[b.type] ? b.type : 'super', lat: p.lat, lng: p.lng, street: clean(b.street, 120), hidden: !!b.hidden });
  save(); res.json(s);
});
app.post('/api/admin/orders/:id/:act', auth('a'), (req, res) => {
  const o = db.orders.find((x) => x.id === +req.params.id);
  if (!o) return bad(res, 'مش موجود', 404);
  const a = req.params.act;
  if (a === 'cancel' && !['done', 'cancel'].includes(o.st)) { o.st = 'cancel'; log(o, 'الإدارة لغت الطلب'); }
  else if (a === 'unlock') { o.lock = false; o.bad = 0; log(o, 'الإدارة فتحت الطلب'); }
  else if (a === 'reassign' && !['done', 'cancel'].includes(o.st)) {
    const c = db.couriers.find((x) => x.id === req.body.cour);
    if (req.body.cour && c) { o.prevCour = o.cour; o.cour = c.id; o.st = 'offered'; o.offerAt = Date.now(); log(o, 'الإدارة حوّلت الطلب لـ ' + c.name); waOffer(o, c); }
    else { if (o.cour) o.skip.push(o.cour); o.prevCour = o.cour; assign(o, 'الإدارة'); }
  } else return bad(res, 'مينفعش');
  save(); emit(o); res.json(adminView(o));
});
app.post('/api/admin/area/refresh', auth('a'), async (req, res) => { await loadArea(true); res.json({ streets: db.area?.streets?.length || 0, real: !!db.area?.geojson }); });
app.post('/api/admin/wa-test', auth('a'), async (req, res) => {
  const p = digits(req.body.phone);
  if (!waOn()) return bad(res, 'واتساب لسه مش متوصل: محتاج WA_TOKEN و WA_PHONE_ID في إعدادات السيرفر');
  if (!phoneOk(p)) return bad(res, 'رقم غلط');
  res.json(await waSend({ to: intl(p), type: 'template', template: { name: 'hello_world', language: { code: 'en_US' } } }));
});

app.get('/healthz', (req, res) => res.send('ok'));
app.listen(PORT, () => { console.log('bolaqgy on', PORT); loadArea(); setInterval(() => loadArea(), 864e5); });
