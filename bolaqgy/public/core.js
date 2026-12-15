// shared helpers for all three pages
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ar = (n) => Number(n).toLocaleString('ar-EG');
const egp = (n) => ar(n) + ' ج';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} },
};
async function api(path, body, tokenKey) {
  const h = { 'Content-Type': 'application/json' };
  const t = tokenKey && store.get(tokenKey); if (t) h['x-token'] = t;
  const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error(j?.error || 'حصلت مشكلة، جرّب تاني'); e.status = r.status; throw e; }
  return j;
}
function toast(msg, err) {
  const e = $('#toast'); if (!e) return;
  e.textContent = msg; e.classList.toggle('err', !!err); e.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3400);
}
// sound: short, pleasant tones; muted state remembered
let AC = null, muted = store.get('bq-mute') === '1';
function tone(seq) {
  if (muted) return;
  try {
    AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
    let t = AC.currentTime;
    for (const [f, d, type] of seq) {
      const o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.02); t += d * 0.85;
    }
  } catch (e) {}
}
const SND = { tap: [[880, .04]], ok: [[587, .1], [740, .1], [880, .18]], bad: [[220, .15, 'triangle'], [165, .22, 'triangle']], ring: [[988, .12, 'triangle'], [1319, .12, 'triangle'], [988, .12, 'triangle'], [1319, .22, 'triangle']], done: [[523, .09], [659, .09], [784, .09], [1047, .35]] };
const play = (k) => tone(SND[k]);
function muteBtn(btn) {
  const draw = () => { btn.innerHTML = `<i class="ph-duotone ph-${muted ? 'speaker-slash' : 'speaker-high'}"></i>`; btn.setAttribute('aria-label', muted ? 'شغّل الصوت' : 'اقفل الصوت'); };
  draw(); btn.addEventListener('click', () => { muted = !muted; store.set('bq-mute', muted ? '1' : '0'); draw(); play('ok'); });
}
// live stream with auto-reconnect
function live(url, onMsg) {
  let es;
  const open = () => { es = new EventSource(url); es.onmessage = (e) => { try { onMsg(JSON.parse(e.data)); } catch (x) {} }; es.onerror = () => { es.close(); setTimeout(open, 4000); }; };
  open(); return () => es && es.close();
}
const STAT = { new: 'بندوّر على مندوب', offered: 'اتبعت لمندوب', accepted: 'المندوب رايح المحل', approve: 'مستني موافقتك على الحساب', picked: 'اشترى وجايلك', arrived: 'المندوب عند الباب', done: 'اتسلّم', cancel: 'اتلغى' };
const TYPES = { super: ['سوبر ماركت', 'cart'], pharm: ['صيدلية', 'pill'], bake: ['فرن وعيش', 'bread'], dairy: ['لبان', 'milk'], food: ['فول وطعمية ووجبات', 'falafel'], veg: ['خضار وفاكهة', 'carrot'], any: ['أي حاجة', 'box'] };
const SIZES = { s: 'صغير (شنطة أو كيس)', m: 'متوسط (كرتونة أو أكتر من شنطة)', l: 'تقيل (أنبوبة، كرتونة مياه، شيكارة)' };
const fmtT = (t) => new Date(t).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
const fmtD = (t) => new Date(t).toLocaleString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const mmss = (ms) => { const neg = ms < 0; ms = Math.abs(ms); const m = Math.floor(ms / 6e4), s = Math.floor(ms % 6e4 / 1e3); return (neg ? '+' : '') + m + ':' + String(s).padStart(2, '0'); };
function receipt(o, who) {
  const L = (o.lines || []).map((l) => `<div class="ln"><span>${esc(l[0])}</span><span>${egp(l[1])}</span></div>`).join('');
  return `<div class="rc"><div class="row sp" style="margin-bottom:6px"><b>الفاتورة</b><span class="fp" title="بصمة الفاتورة">${esc(o.fp)}</span></div>${L}
  <div class="ln b"><span>التوصيل (ثابت)</span><span>${egp(o.fee)}</span></div>
  ${o.bill != null ? `<div class="ln"><span>تمن الحاجة (فاتورة المحل)</span><span>${egp(o.bill)}</span></div><div class="ln tot"><span>الإجمالي</span><span style="color:var(--goldd)">${egp(o.bill + o.fee)}</span></div>`
    : `<div class="ln mute"><span>تمن الحاجة</span><span>بعد الشراء، بحد أقصى ${egp(o.max)}</span></div>`}
  ${who === 'c' && o.split ? `<div class="ln b" style="color:var(--g2)"><span>نصيبك من التوصيل</span><span>${egp(o.split.cour)}</span></div>` : ''}
  ${who === 'a' && o.split ? `<div class="ln"><span>المندوب</span><span>${egp(o.split.cour)}</span></div><div class="ln b"><span>نصيبك + عمولة المحل</span><span>${egp(o.split.owner)}${o.bill ? ' + ' + egp(Math.round(o.bill * (window.COM || 5) / 100)) : ''}</span></div>` : ''}
  <p class="mute sm" style="margin:8px 0 0">${who === 'u' ? 'نفس الفاتورة بنفس البصمة عند المندوب. لو طلب منك رقم مختلف، ماتدفعش وكلّمنا.' : 'البصمة لازم تطابق اللي عند الزبون.'}</p></div>`;
}
const gmaps = (p) => p ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving` : '#';
