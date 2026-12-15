(() => {
const TINT = { super: '#fff1d6', pharm: '#dcf7ec', bake: '#ffe6d1', dairy: '#e3edff', food: '#ffe3dc', veg: '#e8f8d9', any: '#fbf1d8' };
const SUB = { super: 'بقالة وحاجات البيت', pharm: 'دوا ومستلزمات', bake: 'عيش وفينو', dairy: 'لبن وجبنة وزبادي', food: 'فطار وغدا', veg: 'من السوق', any: 'أي مشوار جوه الحي' };
let CFG = null, streets = [];
const F = { type: 'any', shop: '', size: 's', pay: 'cash', stops: 0, to: null, street: '', quote: null };
let step = 0, map = null, moveT = null, revT = null;

muteBtn($('#mute'));
$('#cats').innerHTML = Object.entries(TYPES).map(([k, [n, ic]]) => `<button class="cat" data-order="${k}"><div class="ic" style="--t:${TINT[k]}"><img src="/i/${ic}.webp" alt=""></div>${n}<small>${SUB[k]}</small></button>`).join('');
$('#sizes').innerHTML = Object.entries(SIZES).map(([k, v]) => `<button type="button" class="opt${k === 's' ? ' on' : ''}" data-size="${k}"><img src="/i/${{ s: 'gift', m: 'box', l: 'moto' }[k]}.webp" alt=""><span>${v}</span></button>`).join('');

async function boot() {
  try { CFG = await api('/api/config'); } catch (e) { toast(e.message, 1); return; }
  window.COM = 5;
  $('#onl').textContent = CFG.online ? `${ar(CFG.online)} مندوب متاح دلوقتي` : 'المناديب مشغولين، طلبك هيستنى أول واحد يفضى';
  const S = CFG.settings;
  $('#formula').innerHTML = [['أساسي، ويشمل أول كيلو', S.base], ['كل كيلو بعد كده', S.perKm], ['لو المندوب بيشتري بفلوسه', S.buy], ['حجم متوسط / تقيل', S.size_m + ' / ' + S.size_l], ['كل محل زيادة في نفس المشوار', S.stop], ['بعد ١١ بالليل', S.night]]
    .map(([t, v]) => `<div><span>${t}</span><b>${typeof v === 'number' ? egp(v) : esc(v.split(' / ').map((x) => ar(x)).join(' / ')) + ' ج'}</b></div>`).join('') + '<p class="mute sm" style="margin:4px 0 0">والمجموع يتقرّب لأقرب ٥ ج عشان الفكّة.</p>';
  const ex = S.base + 2 * S.perKm + S.buy, exT = Math.ceil(ex / 5) * 5;
  $('#example').textContent = `طلب صغير من محل على بعد ٣ كيلو، كاش: ${ar(S.base)} + (٢ كيلو × ${ar(S.perKm)}) + ${ar(S.buy)} = ${ar(ex)}${exT > ex ? '، يتقرّب لـ ' + ar(exT) : ''} ج.`;
  api('/api/streets').then((s) => (streets = s)).catch(() => {});
  refreshMine();
}

/* ---------- flow ---------- */
function openFlow(type) {
  F.type = type || 'any'; F.shop = ''; F.quote = null; step = 0;
  $('#fTitle').textContent = type && type !== 'any' ? 'طلب من ' + TYPES[type][0] : 'طلب جديد';
  for (const k of ['name', 'phone', 'addr', 'landmark']) { const v = store.get('bq-' + k); if (v && !$('#' + k).value) $('#' + k).value = v; }
  renderShops(); show(); $('#flow').classList.add('on'); document.body.style.overflow = 'hidden'; play('tap');
}
function closeFlow() { $('#flow').classList.remove('on'); document.body.style.overflow = ''; }
function renderShops() {
  const list = CFG.shops.filter((s) => F.type === 'any' || s.type === F.type);
  const any = `<button type="button" class="opt${!F.shop ? ' on' : ''}" data-shop=""><img src="/i/${TYPES[F.type][1]}.webp" alt=""><span><b>أي محل قريب من بيتي</b><br><span class="mute sm">المندوب يختار أقرب وأحسن محل</span></span></button>`;
  $('#shopList').innerHTML = any + list.map((s) => `<button type="button" class="opt${F.shop === s.id ? ' on' : ''}" data-shop="${esc(s.id)}"><img src="/i/${TYPES[s.type][1]}.webp" alt=""><span><b>${esc(s.name)}</b><br><span class="mute sm">${esc(TYPES[s.type][0])}${s.street ? ' · ' + esc(s.street) : ''}</span></span></button>`).join('');
}
function show() {
  $$('.st').forEach((s) => (s.hidden = +s.dataset.s !== step));
  $$('.prog i').forEach((i, k) => i.classList.toggle('on', k <= step));
  $('#fBack').style.visibility = step ? 'visible' : 'hidden';
  $('#fNext').textContent = step === 2 ? 'تأكيد الطلب' : 'التالي';
  $('#qbar').innerHTML = F.quote && step === 2 ? `<div><span class="mute sm">التوصيل</span><br><b>${egp(F.quote.fee)}</b></div><div><span class="mute sm">يوصلك خلال</span><br><b>${ar(F.quote.eta[0])}–${ar(F.quote.eta[1])} د</b></div>` : `<div><span class="mute sm">التوصيل يبدأ من</span><br><b>${egp(CFG.settings.base)}</b></div>`;
  if (step === 1) setTimeout(initMap, 60);
  $('.appbody', $('#flow')).scrollTop = 0;
}
$('#flow').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shop],[data-size],#pay button'); if (!b) return;
  if (b.dataset.shop !== undefined) { F.shop = b.dataset.shop; $$('[data-shop]').forEach((x) => x.classList.toggle('on', x === b)); }
  if (b.dataset.size) { F.size = b.dataset.size; $$('[data-size]').forEach((x) => x.classList.toggle('on', x === b)); }
  if (b.dataset.v) { F.pay = b.dataset.v; $$('#pay button').forEach((x) => x.classList.toggle('on', x === b)); }
  play('tap');
});
$('#fBack').addEventListener('click', () => { if (step) { step--; show(); play('tap'); } });
$('#fClose').addEventListener('click', closeFlow);
$('#fNext').addEventListener('click', async () => {
  const btn = $('#fNext');
  if (step === 0) {
    if (!$('#items').value.trim()) return fail('اكتب طلبك الأول', '#items');
    if ($('#max').value === '' || +$('#max').value < 0) return fail('اكتب أقصى تمن للحاجة', '#max');
    if (F.pay === 'cash' && +$('#max').value > CFG.settings.maxCod) return fail(`الكاش لحد ${ar(CFG.settings.maxCod)} ج. أكتر من كده اختار مدفوع مقدم.`, '#max');
    step = 1; show(); play('tap'); return;
  }
  if (step === 1) {
    if (!F.to) return fail('حدد بيتك على الخريطة');
    if (!inArea(F.to)) return fail('المكان ده برّه بولاق الدكرور. إحنا بنوصّل جوه بولاق بس.');
    for (const [id, m] of [['addr', 'اكتب العمارة والدور'], ['name', 'اكتب اسمك'], ['phone', 'اكتب موبايلك']]) if (!$('#' + id).value.trim()) return fail(m, '#' + id);
    if (!/^01[0125]\d{8}$/.test(digits($('#phone').value))) return fail('رقم الموبايل لازم ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015', '#phone');
    btn.disabled = true; btn.textContent = 'بنحسب السعر…';
    try {
      F.quote = await api('/api/quote', { shop: F.shop, type: F.type, to: F.to, size: F.size, pay: F.pay, stops: +$('#stops').value, max: +$('#max').value });
      step = 2; renderReview(); show(); play('ok');
    } catch (e) { fail(e.message); } finally { btn.disabled = false; if (step !== 2) btn.textContent = 'التالي'; }
    return;
  }
  btn.disabled = true; btn.textContent = 'بنبعت الطلب…';
  try {
    const r = await api('/api/orders', { quote: F.quote.token, name: $('#name').value, phone: $('#phone').value, items: $('#items').value, max: +$('#max').value, addr: $('#addr').value, landmark: $('#landmark').value, street: F.street });
    store.set('bq-u', r.token);
    for (const k of ['name', 'phone', 'addr', 'landmark']) store.set('bq-' + k, $('#' + k).value);
    store.set('bq-loc', JSON.stringify(F.to));
    $('#items').value = '';
    closeFlow(); play('done'); toast('طلبك اتبعت! رقمه #' + ar(r.order.id));
    await refreshMine(); openTrack();
  } catch (e) { fail(e.message); if (e.message.includes('السعر')) { step = 1; show(); } }
  finally { btn.disabled = false; btn.textContent = step === 2 ? 'تأكيد الطلب' : 'التالي'; }
});
function fail(m, sel) { play('bad'); toast(m, 1); if (sel) $(sel).focus(); }
const digits = (s) => String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
function renderReview() {
  const q = F.quote, shop = CFG.shops.find((s) => s.id === F.shop);
  $('#review').innerHTML = `<div class="card fade"><div class="col" style="gap:4px">
   <div><span class="mute">من:</span> <b>${esc(shop ? shop.name : 'أي محل قريب')}</b></div>
   <div><span class="mute">الطلب:</span> ${esc($('#items').value)}</div>
   <div><span class="mute">لحد:</span> ${esc(F.street || 'المكان اللي حددته')} — ${esc($('#addr').value)}</div>
   <div><span class="mute">المسافة:</span> ${ar(q.km.toFixed(1))} كم · <span class="mute">الحجم:</span> ${esc(SIZES[q.size])}</div></div></div>
  <div style="margin-top:12px">${q.lines.map((l) => `<div class="row sp" style="padding:6px 2px"><span>${esc(l[0])}</span><b>${egp(l[1])}</b></div>`).join('')}
  <div class="row sp" style="padding:12px 2px;border-top:2px dashed var(--line);margin-top:6px;font-size:19px"><b>التوصيل (ثابت)</b><b style="color:var(--goldd)">${egp(q.fee)}</b></div>
  <div class="row sp mute" style="padding:0 2px"><span>تمن الحاجة</span><span>حسب فاتورة المحل، بحد أقصى ${egp(+$('#max').value)}</span></div></div>
  <div class="note" style="margin-top:14px">${q.available ? 'فيه مندوب متاح قريب منك.' : 'المناديب مشغولين دلوقتي: طلبك هيروح لأول واحد يفضى.'} لو الحساب في المحل أكتر من ${egp(+$('#max').value)}، المندوب هيستنى موافقتك قبل ما يشتري.${CFG.rushNow ? ' دلوقتي وقت زحمة، فالوقت محسوب أطول (السعر زي ما هو).' : ''}</div>`;
}

/* ---------- map ---------- */
function inArea(p) {
  const g = CFG.area, polys = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
  const inR = (r) => { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > p.lat) !== (yj > p.lat) && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) ins = !ins; } return ins; };
  return polys.some((pl) => inR(pl[0]) && !pl.slice(1).some(inR));
}
function initMap() {
  if (map) { map.invalidateSize(); return; }
  let start = CFG.center; try { start = JSON.parse(store.get('bq-loc')) || start; } catch (e) {}
  map = L.map('map', { zoomControl: false, attributionControl: true }).setView([start.lat, start.lng], 16);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19, subdomains: 'abcd', attribution: '© OpenStreetMap · © CARTO' }).addTo(map);
  L.geoJSON(CFG.area, { style: { color: '#d4a640', weight: 3, fillColor: '#0b3d2a', fillOpacity: 0.04, dashArray: '6 6' }, interactive: false }).addTo(map);
  if (!store.get('bq-loc')) map.fitBounds(L.geoJSON(CFG.area).getBounds(), { padding: [10, 10] });
  map.on('movestart', () => $('#map').classList.add('moving'));
  map.on('moveend', () => { $('#map').classList.remove('moving'); setPoint(map.getCenter()); });
  setPoint(map.getCenter());
}
function setPoint(c) {
  F.to = { lat: +c.lat.toFixed(6), lng: +c.lng.toFixed(6) };
  const ok = inArea(F.to);
  $('#addrNote').textContent = ok ? 'جوه بولاق الدكرور ✓' : 'برّه بولاق الدكرور: حرّك الدبوس جوه الخط الدهبي';
  $('#addrNote').style.color = ok ? 'var(--ok)' : 'var(--red)';
  clearTimeout(revT); revT = setTimeout(() => reverse(F.to), 700);
}
async function reverse(p) {
  // nearest known street from our list first (instant), then OpenStreetMap's own answer
  let best = null, bd = 1e9;
  for (const s of streets) { const d = (s.lat - p.lat) ** 2 + (s.lng - p.lng) ** 2; if (d < bd) { bd = d; best = s; } }
  if (best && bd < 2e-6) { F.street = best.name; $('#addrName').textContent = best.name; }
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=18&accept-language=ar&lat=${p.lat}&lon=${p.lng}`).then((x) => x.json());
    const a = r.address || {}, nm = a.road || a.pedestrian || a.footway || a.neighbourhood || a.suburb;
    if (nm && F.to === p) { F.street = nm; $('#addrName').textContent = nm + (a.neighbourhood && a.neighbourhood !== nm ? '، ' + a.neighbourhood : ''); }
  } catch (e) { if (!best) $('#addrName').textContent = 'المكان اللي حددته'; }
}
$('#street').addEventListener('input', () => {
  const q = $('#street').value.trim(); const box = $('#sugg');
  if (q.length < 2) { box.hidden = true; return; }
  const n = q.replace(/^شارع\s*/, '');
  const hit = streets.filter((s) => s.name.includes(n)).slice(0, 12);
  box.innerHTML = hit.length ? hit.map((s, i) => `<button type="button" data-i="${streets.indexOf(s)}">${esc(s.name)}</button>`).join('') : '<div class="mute sm" style="padding:12px">مش لاقيين الاسم ده. حرّك الخريطة على بيتك على طول.</div>';
  box.hidden = false;
});
$('#sugg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const s = streets[+b.dataset.i]; $('#sugg').hidden = true; $('#street').value = s.name; map.flyTo([s.lat, s.lng], 18, { duration: 0.8 }); play('tap'); });
$('#locate').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('موبايلك مش بيدّي المكان', 1);
  navigator.geolocation.getCurrentPosition((p) => { map.flyTo([p.coords.latitude, p.coords.longitude], 18, { duration: 0.8 }); play('ok'); }, () => toast('اسمح للموقع بمعرفة مكانك، أو حرّك الخريطة بإيدك', 1), { enableHighAccuracy: true, timeout: 10000 });
});

/* ---------- tracking ---------- */
let mine = [], stopLive = null;
async function refreshMine() {
  if (!store.get('bq-u')) { renderMine(); return; }
  try { mine = await api('/api/my', undefined, 'bq-u'); } catch (e) { if (e.status === 401) store.set('bq-u', null); }
  renderMine();
  if (!stopLive && store.get('bq-u')) stopLive = live('/api/my/stream?t=' + encodeURIComponent(store.get('bq-u')), (m) => {
    if (m.type !== 'order') return;
    const i = mine.findIndex((o) => o.id === m.order.id), old = mine[i];
    if (i >= 0) mine[i] = m.order; else mine.unshift(m.order);
    if (old && old.st !== m.order.st) { play(m.order.st === 'done' ? 'done' : m.order.st === 'approve' ? 'ring' : 'ok'); toast('طلب #' + ar(m.order.id) + ': ' + STAT[m.order.st]); }
    renderMine();
  });
}
const POS = { new: 0, offered: 0, accepted: 1, approve: 1, picked: 2, arrived: 3, done: 4 };
const ICS = ['ph-clock', 'ph-storefront', 'ph-moped', 'ph-map-pin', 'ph-check-circle'], LBL = ['اتطلب', 'في المحل', 'جايلك', 'عند الباب', 'اتسلّم'];
function renderMine() {
  const open = mine.filter((o) => !['done', 'cancel'].includes(o.st)).length;
  $('#badge').hidden = !open; $('#badge').textContent = ar(open);
  if (!mine.length) { $('#mine').innerHTML = `<div class="card" style="text-align:center;padding:36px"><img src="/i/box.webp" alt="" style="width:110px;margin:auto"><h3>لسه ماطلبتش حاجة</h3><button class="btn gold" data-order="any">اطلب أول طلب</button></div>`; return; }
  const tok = encodeURIComponent(store.get('bq-u') || '');
  $('#mine').innerHTML = mine.map((o) => {
    const p = POS[o.st] ?? 0, live = !['done', 'cancel'].includes(o.st), left = o.etaAt ? o.etaAt - Date.now() : null, C = 2 * Math.PI * 96;
    const pct = left == null ? 0 : Math.min(1, Math.max(0, 1 - left / (o.eta * 6e4)));
    return `<div class="card fade" style="margin-bottom:16px">
    <div class="row sp"><h3 style="margin:0">طلب #${ar(o.id)}</h3><span class="pill ${o.st === 'done' ? 'ok' : o.st === 'cancel' ? 'red' : 'gold'}">${esc(STAT[o.st])}</span></div>
    ${o.st !== 'cancel' ? `<div class="steps">${LBL.map((l, k) => `<div class="${k <= p ? 'on' : ''} ${k === p && live ? 'now' : ''}"><i class="ph-duotone ${ICS[k]}"></i>${l}</div>`).join('')}</div>` : ''}
    ${o.st === 'approve' ? `<div class="alert">المندوب في المحل والحساب <b>${egp(o.pend)}</b>، وده أكتر من الحد اللي حددته (${egp(o.max)}). مش هيشتري غير لو وافقت.<div class="row" style="margin-top:10px"><button class="btn gold small" data-act="approve" data-id="${o.id}">موافق</button><button class="btn red small" data-act="reject" data-id="${o.id}">لأ، الغي</button></div></div>` : ''}
    ${live && left != null ? `<div class="ring"><svg viewBox="0 0 220 220" width="220" height="220"><circle cx="110" cy="110" r="96" stroke="#e4e8e2"/><circle cx="110" cy="110" r="96" stroke="${left < 0 ? '#d64545' : '#d4a640'}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}" data-ring="${o.id}" style="transition:stroke-dashoffset 1s linear"/></svg><div class="in"><div><b data-left="${o.id}">${mmss(left)}</b><div class="mute sm">${left < 0 ? 'اتأخرنا عليك، الإدارة بتتابع' : 'الوقت الفاضل تقريبًا'}</div></div></div></div>` : ''}
    ${o.code ? `<div class="ticket"><div class="mute sm">كود الاستلام: ماتديهوش للمندوب غير والحاجة في إيدك</div><b>${esc(o.code)}</b></div>` : ''}
    ${o.courier && live ? `<div class="row" style="margin-top:14px"><img src="/i/scooter.webp" alt="" style="width:48px"><div style="flex:1"><b>${esc(o.courier.name)}</b><div class="mute sm">${ar(o.courier.rating.toFixed(1))} ★</div></div><a class="btn green small" href="tel:${esc(o.courier.phone)}"><i class="ph-duotone ph-phone"></i>${esc(o.courier.phone)}</a></div>` : ''}
    <div style="margin-top:14px">${receipt(o, 'u')}</div>
    ${o.hasPhoto ? `<img src="/api/photo/${o.id}?t=${tok}" alt="صورة فاتورة المحل" loading="lazy" style="max-width:220px;border-radius:14px;margin-top:10px">` : ''}
    ${o.st === 'done' && !o.rated ? `<p class="b" style="margin:14px 0 6px">قيّم المندوب</p><div class="row">${[5, 4, 3, 2, 1].map((n) => `<button class="btn line small" data-act="rate" data-n="${n}" data-id="${o.id}">${ar(n)} ★</button>`).join('')}</div>` : ''}
    ${['new', 'offered', 'accepted', 'approve'].includes(o.st) ? `<button class="btn red small" style="margin-top:12px" data-act="cancel" data-id="${o.id}">إلغاء الطلب (مجاني قبل الشراء)</button>` : ''}
    </div>`;
  }).join('');
}
$('#mine').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  try { const o = await api(`/api/my/${b.dataset.id}/${b.dataset.act}`, { n: +b.dataset.n || 0 }, 'bq-u'); const i = mine.findIndex((x) => x.id === o.id); mine[i] = o; renderMine(); play('ok'); }
  catch (er) { toast(er.message, 1); play('bad'); }
});
setInterval(() => {
  for (const el of $$('[data-left]')) { const o = mine.find((x) => x.id === +el.dataset.left); if (!o?.etaAt) continue; const left = o.etaAt - Date.now(); el.textContent = mmss(left); }
  for (const el of $$('[data-ring]')) { const o = mine.find((x) => x.id === +el.dataset.ring); if (!o?.etaAt) continue; const left = o.etaAt - Date.now(), C = 2 * Math.PI * 96; el.style.strokeDashoffset = C * (1 - Math.min(1, Math.max(0, 1 - left / (o.eta * 6e4)))); if (left < 0) el.setAttribute('stroke', '#d64545'); }
}, 1000);
function openTrack() { $('#track').classList.add('on'); document.body.style.overflow = 'hidden'; }
$('#openTrack').addEventListener('click', () => { refreshMine(); openTrack(); play('tap'); });
$('#tClose').addEventListener('click', () => { $('#track').classList.remove('on'); document.body.style.overflow = ''; });
document.addEventListener('click', (e) => { const b = e.target.closest('[data-order]'); if (!b || !CFG) return; $('#track').classList.remove('on'); openFlow(b.dataset.order); });
boot();
})();
