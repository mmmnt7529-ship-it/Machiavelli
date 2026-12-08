// Machiavelli Bourse — the game shell: title screen, character creation, the city, locations with
// characters and dialogue, the paperwork, research house, bank, café, home, and the inspector's
// investigation board. The trading terminal (app.js) is one screen inside this world.

import * as Term from './app.js';
import { avatarSVG, NPC, cityMapSVG, sceneBG, LOCATIONS, SKINS, HAIR_COLORS, OUTFITS, HAIR_M, HAIR_F, idCardSVG } from './art.js';
import * as C from '../src/career/career.js';
import { generateCase, gradeCase, CASE_TYPES, SANCTIONS, EVIDENCE } from '../src/career/detective.js';
import { dossier, ratios, flags as dossierFlags, RATIO_HELP, SCREENS, researchNote, FISCAL_YEARS } from '../src/content/financials.js';
import { Account } from '../src/engine/account.js';
import { computeTradeFees } from '../src/engine/fees.js';
import { nextTradingDay } from '../src/engine/calendar.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const G = { cfg: null, career: null, screen: 'menu', token: 0, caseFile: null, caseAns: null, caseTab: 'brief', resTab: 'overview', screenPreset: 'all', sortKey: 'symbol', fromCareer: false };
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const L = () => Term.getLang().lang;
const T = (ar, en) => (L() === 'ar' ? ar : en ?? ar);
/** Egyptian Arabic addresses men and women differently: pick by the player's gender. */
const GX = (m, f) => (G.career?.player.gender === 'f' ? f : m);
function digits(s) { if (Term.getLang().nums !== 'ar') return String(s); return String(s).replace(/[0-9]/g, (d) => AR_DIGITS[d]).replace(/\./g, '٫').replace(/,/g, '٬'); }
function n(x, d = 0) { if (x == null || !isFinite(x)) return '—'; return digits(Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })); }
function pct(x, d = 1) { if (x == null || !isFinite(x)) return '—'; return digits((x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%'); }
function pctPlain(x, d = 1) { if (x == null || !isFinite(x)) return '—'; return digits((x * 100).toFixed(d) + '%'); }
function mil(x) { if (x == null || !isFinite(x)) return '—'; return n(x / 1e6, Math.abs(x) < 1e7 ? 1 : 0); }
function egp(x, d = 0) { return `${n(x, d)} ${T('ج', 'EGP')}`; }
const cls = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const mult = (x, d = 1) => (x == null || !isFinite(x) ? '—' : digits(x.toFixed(d)) + '×');

// ------------------------------------------------------------------ boot
Term.ready.then((cfg) => {
  G.cfg = cfg;
  G.career = C.loadCareer(localStorage);
  Term.onLang(() => { if (!document.body.classList.contains('in-terminal')) rerender(); });
  menuScreen();
});

function save() { if (G.career) C.saveCareer(G.career, localStorage); }
function show() { $('game').classList.remove('hidden'); }
function stage() { return $('g-stage'); }
function rerender() { (G.rerender || menuScreen)(); }
function setScreen(name, fn) {
  G.screen = name; G.rerender = fn; G.token++; show();
  const st = stage(); st.onclick = st.onchange = st.oninput = st.onkeydown = null; st.scrollTop = 0;
}

// ------------------------------------------------------------------ HUD
function hud() {
  const k = G.career;
  const langBtn = `<button class="gbtn ghost small" data-act="lang">${L() === 'ar' ? 'English' : 'عربي'}</button><button class="gbtn ghost small" data-act="nums">${Term.getLang().nums === 'ar' ? '0123' : '٠١٢٣'}</button>`;
  if (!k || G.screen === 'menu' || G.screen === 'create' || G.screen === 'case-solo') {
    $('g-hud').innerHTML = `<div class="hud-brand"><span class="logo">♞</span> ${T('ميكافيلي البورصة', 'Machiavelli Bourse')}</div><div class="hud-r">${G.screen !== 'menu' ? `<button class="gbtn ghost small" data-act="menu">☰ ${T('القائمة', 'Menu')}</button>` : ''}${langBtn}</div>`;
  } else {
    const r = C.rankOf(k.xp);
    const prog = r.next ? (k.xp - r.xp) / (r.next.xp - r.xp) : 1;
    const w = C.wealth(k, G.cfg);
    $('g-hud').innerHTML = `
      <div class="hud-me" data-act="home">${avatarSVG(k.player.avatar, 44)}<div><div class="hud-name">${esc(k.player.name)}</div><div class="hud-rank">${esc(L() === 'ar' ? r.ar : r.en)} <span class="xpbar"><i style="width:${Math.round(prog * 100)}%"></i></span></div></div></div>
      <div class="hud-stats">
        <div><span>${T('الثروة', 'Wealth')}</span><b class="num ${cls(w - k.startWealth)}">${egp(w)}</b></div>
        <div><span>${T('البنك', 'Bank')}</span><b class="num">${egp(k.wallet)}</b></div>
        <div><span>${T('الجلسة الجاية', 'Next session')}</span><b class="num">${digits(k.date)} · ${weekday(k.date)}</b></div>
      </div>
      <div class="hud-r"><button class="gbtn ghost small" data-act="map">🗺️ ${T('المدينة', 'City')}</button><button class="gbtn ghost small" data-act="menu">☰</button>${langBtn}</div>`;
  }
  $('g-hud').onclick = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (a === 'lang') Term.setLang(L() === 'ar' ? 'en' : 'ar');
    if (a === 'nums') Term.setLang(null, Term.getLang().nums === 'ar' ? 'en' : 'ar');
    if (a === 'menu') menuScreen();
    if (a === 'map') mapScreen();
    if (a === 'home') location('home');
  };
}
function weekday(d) {
  const i = new Date(d + 'T12:00:00Z').getUTCDay();
  return (L() === 'ar' ? ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])[i];
}

// ------------------------------------------------------------------ title screen
function menuScreen() {
  setScreen('menu', menuScreen);
  hud();
  const k = G.career;
  stage().innerHTML = `
    <div class="title-screen">
      <div class="title-bg">${cityMapSVG({ lang: L(), night: true })}</div>
      <div class="title-card">
        <div class="title-logo">♞</div>
        <h1>${T('ميكافيلي البورصة', 'Machiavelli Bourse')}</h1>
        <p class="tagline">${T('السوق مش أرقام… السوق ناس. اتعلم تقرأهم قبل ما يقروك.', 'The market isn\'t numbers… it\'s people. Learn to read them before they read you.')}</p>
        <div class="menu-btns">
          ${k ? `<button class="mbtn gold" data-m="continue"><b>▶ ${T('كمّل المسيرة', 'Continue career')}</b><small>${esc(k.player.name)} · ${digits(k.date)} · ${egp(C.wealth(k, G.cfg))}</small></button>` : ''}
          <button class="mbtn ${k ? '' : 'gold'}" data-m="new"><b>✦ ${T('مسيرة جديدة', 'New career')}</b><small>${T('شخصيتك، فلوسك، ورقك، ومشوارك من الصفر', 'Your character, your money, your paperwork — from zero')}</small></button>
          <button class="mbtn" data-m="case"><b>🕵️ ${T('المحقق — قضية في الهيئة', 'The Inspector — a case')}</b><small>${T('اشتغل مفتش رقابة واكشف التلاعب حساب بحساب', 'Work surveillance and expose manipulation account by account')}</small></button>
          <button class="mbtn" data-m="quick"><b>⚡ ${T('يوم تداول سريع', 'Quick trading day')}</b><small>${T('الشاشة على طول من غير مسيرة', 'Straight to the screen')}</small></button>
        </div>
        <p class="disclaimer">${T('لعبة تعليمية. كل الشركات والأشخاص والسماسرة والبنوك والصفحات خيالية. الأرقام التنظيمية للتوضيح ولازم تتراجع على القواعد الحالية. مش نصيحة استثمار.', 'Educational game. All companies, people, brokers, banks and pages are fictional. Regulatory numbers are illustrative and must be verified. Not investment advice.')}</p>
      </div>
    </div>`;
  stage().onclick = (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'continue') mapScreen();
    if (m === 'new') { if (!k || confirm(T('هتمسح المسيرة الحالية. متأكد؟', 'This replaces your current career. Sure?'))) createScreen(); }
    if (m === 'case') { G.fromCareer = false; newCase(); }
    if (m === 'quick') { $('game').classList.add('hidden'); Term.openQuick({ onExit: () => menuScreen() }); }
  };
}

// ------------------------------------------------------------------ character creation
function createScreen() {
  const st = G.create || (G.create = { name: '', gender: 'm', skin: 1, hair: 'short', hairColor: 0, outfit: 0, glasses: false, hijab: false, beard: null, background: 'employee' });
  setScreen('create', createScreen);
  hud();
  const hairs = st.gender === 'm' ? HAIR_M : HAIR_F;
  if (!hairs.includes(st.hair)) st.hair = hairs[0];
  const sw = (key, arr, isColor = true) => arr.map((v, i) => `<button class="sw ${st[key] === i ? 'on' : ''}" data-k="${key}" data-v="${i}" ${isColor ? `style="background:${v}"` : ''}>${isColor ? '' : v}</button>`).join('');
  const av = { ...st, mood: 'happy' };
  stage().innerHTML = `
    <div class="create">
      <div class="create-preview">
        <div class="spot">${avatarSVG(av, 220, 'big')}</div>
        <div class="nameplate">${esc(st.name || T('اسمك', 'Your name'))}</div>
      </div>
      <div class="create-form paper">
        <h2>${T('مين إنت؟', 'Who are you?')}</h2>
        <label class="fld"><span>${T('الاسم', 'Name')}</span><input id="c-name" maxlength="28" value="${esc(st.name)}" placeholder="${T('مثلًا: يوسف', 'e.g. Youssef')}"/></label>
        <div class="row"><span class="lbl">${T('النوع', 'Gender')}</span><button class="chip ${st.gender === 'm' ? 'on' : ''}" data-g="m">${T('راجل', 'Man')}</button><button class="chip ${st.gender === 'f' ? 'on' : ''}" data-g="f">${T('ست', 'Woman')}</button></div>
        <div class="row"><span class="lbl">${T('لون البشرة', 'Skin')}</span>${sw('skin', SKINS)}</div>
        <div class="row"><span class="lbl">${T('الشعر', 'Hair')}</span>${hairs.map((h) => `<button class="chip ${st.hair === h ? 'on' : ''}" data-hair="${h}">${hairName(h)}</button>`).join('')}</div>
        <div class="row"><span class="lbl">${T('لون الشعر', 'Hair color')}</span>${sw('hairColor', HAIR_COLORS)}</div>
        <div class="row"><span class="lbl">${T('اللبس', 'Outfit')}</span>${sw('outfit', OUTFITS)}</div>
        <div class="row"><span class="lbl">${T('إضافات', 'Extras')}</span>
          <button class="chip ${st.glasses ? 'on' : ''}" data-t="glasses">👓 ${T('نضارة', 'Glasses')}</button>
          ${st.gender === 'f' ? `<button class="chip ${st.hijab ? 'on' : ''}" data-t="hijab">🧕 ${T('حجاب', 'Hijab')}</button>` : `<button class="chip ${st.beard === 'mustache' ? 'on' : ''}" data-beard="mustache">${T('شنب', 'Mustache')}</button><button class="chip ${st.beard === 'beard' ? 'on' : ''}" data-beard="beard">${T('دقن', 'Beard')}</button><button class="chip ${st.beard === 'stubble' ? 'on' : ''}" data-beard="stubble">${T('دقن خفيفة', 'Stubble')}</button>`}
        </div>
        <h3>${T('جاي منين بالفلوس؟', 'Where does your money come from?')}</h3>
        <div class="bg-cards">${Object.entries(C.BACKGROUNDS).map(([id, b]) => `<button class="bgc ${st.background === id ? 'on' : ''}" data-bg="${id}"><b>${esc(L() === 'ar' ? b.ar : b.en)}</b><span class="num">${egp(b.wallet)}</span></button>`).join('')}</div>
        <button class="gbtn gold wide" id="c-go">${T('يلا نبدأ ←', 'Let\'s go →')}</button>
      </div>
    </div>`;
  $('c-name').oninput = (e) => { st.name = e.target.value; stage().querySelector('.nameplate').textContent = st.name || T('اسمك', 'Your name'); };
  stage().onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.k) st[b.dataset.k] = Number(b.dataset.v);
    else if (b.dataset.g) { st.gender = b.dataset.g; st.hijab = false; st.beard = null; }
    else if (b.dataset.hair) st.hair = b.dataset.hair;
    else if (b.dataset.t) st[b.dataset.t] = !st[b.dataset.t];
    else if (b.dataset.beard) st.beard = st.beard === b.dataset.beard ? null : b.dataset.beard;
    else if (b.dataset.bg) st.background = b.dataset.bg;
    else if (b.id === 'c-go') {
      if (!st.name.trim()) { $('c-name').focus(); $('c-name').classList.add('err'); return; }
      const avatar = { gender: st.gender, skin: st.skin, hair: st.hair, hairColor: st.hairColor, outfit: st.outfit, glasses: st.glasses, hijab: st.hijab, beard: st.beard };
      G.career = C.newCareer({ cfg: G.cfg, name: st.name.trim(), gender: st.gender, avatar, background: st.background, startDate: new Date().toISOString().slice(0, 10) });
      save();
      introScene();
      return;
    } else return;
    createScreen();
  };
}
function hairName(h) { return { short: T('قصير', 'Short'), side: T('جنب', 'Side part'), curly: T('كيرلي', 'Curly'), bald: T('أصلع', 'Bald'), buzz: T('زيرو', 'Buzz'), long: T('طويل', 'Long'), bob: T('بوب', 'Bob'), bun: T('كعكة', 'Bun'), curly_long: T('كيرلي طويل', 'Long curly') }[h]; }

// ------------------------------------------------------------------ scenes & dialogue
function me(mood = 'neutral') { return { ...G.career.player.avatar, mood }; }
/** Render a location scene with an NPC; returns helpers bound to this scene. */
function scene(loc, npcKey, { title, night = false } = {}) {
  const tok = G.token;
  const npc = NPC[npcKey];
  stage().innerHTML = `
    <div class="scene loc-${loc}">
      ${sceneBG(loc, night)}
      <div class="scene-title">${LOCATIONS[loc]?.icon || ''} ${esc(title || (LOCATIONS[loc] ? LOCATIONS[loc][L() === 'ar' ? 'ar' : 'en'] : ''))}</div>
      <button class="gbtn ghost small scene-back" id="sc-back">🗺️ ${T('رجوع للمدينة', 'Back to city')}</button>
      <div class="actors">
        <div class="actor npc" id="sc-npc">${npc ? avatarSVG(npc.av, 190) : ''}</div>
        <div class="actor me" id="sc-me">${avatarSVG(me(), 170)}</div>
      </div>
      <div class="panel-area" id="sc-panel"></div>
      <div class="dlg hidden" id="sc-dlg"><div class="who" id="sc-who"></div><div class="txt" id="sc-txt"></div><div class="choices" id="sc-ch"></div><div class="next" id="sc-next">▼</div></div>
    </div>`;
  $('sc-back').onclick = () => mapScreen();
  const alive = () => tok === G.token;
  const setMood = (who, mood) => {
    if (who === 'me') $('sc-me').innerHTML = avatarSVG(me(mood), 170);
    else if (npc) $('sc-npc').innerHTML = avatarSVG({ ...npc.av, mood }, 190);
  };
  const say = (who, text, mood) => new Promise((resolve) => {
    if (!alive()) return;
    const pa = $('sc-panel'); if (pa) { pa.className = 'panel-area'; pa.innerHTML = ''; }
    const box = $('sc-dlg');
    box.classList.remove('hidden');
    $('sc-ch').innerHTML = '';
    const speaker = who === 'me' ? G.career.player.name : (NPC[who] ? NPC[who][L() === 'ar' ? 'name_ar' : 'name_en'] : who);
    $('sc-who').textContent = speaker;
    box.classList.toggle('mine', who === 'me');
    $('sc-npc').classList.toggle('talking', who !== 'me');
    $('sc-me').classList.toggle('talking', who === 'me');
    if (mood) setMood(who === 'me' ? 'me' : 'npc', mood);
    if (who !== 'me' && NPC[who] && who !== npcKey) $('sc-npc').innerHTML = avatarSVG({ ...NPC[who].av, mood: mood || NPC[who].av.mood }, 190);
    const el = $('sc-txt');
    let i = 0;
    const full = text;
    el.textContent = '';
    $('sc-next').classList.add('hidden');
    let timer = setInterval(() => {
      if (!alive()) { clearInterval(timer); return; }
      i += 2;
      el.textContent = full.slice(0, i);
      if (i >= full.length) { clearInterval(timer); timer = null; $('sc-next').classList.remove('hidden'); }
    }, 16);
    box.onclick = () => {
      if (timer) { clearInterval(timer); timer = null; el.textContent = full; $('sc-next').classList.remove('hidden'); return; }
      box.onclick = null;
      resolve();
    };
  });
  const ask = (options) => new Promise((resolve) => {
    if (!alive()) return;
    const box = $('sc-dlg');
    box.classList.remove('hidden');
    $('sc-next').classList.add('hidden');
    box.onclick = null;
    $('sc-ch').innerHTML = options.map((o, i) => `<button class="choice" data-i="${i}">${esc(o.label)}</button>`).join('');
    $('sc-ch').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; e.stopPropagation(); $('sc-ch').innerHTML = ''; resolve(options[Number(b.dataset.i)].value); };
  });
  const hideDlg = () => { $('sc-dlg')?.classList.add('hidden'); };
  const panel = (html, { wide = false } = {}) => { const p = $('sc-panel'); p.oninput = p.onclick = p.onchange = null; p.className = 'panel-area on' + (wide ? ' wide' : ''); p.innerHTML = html; hideDlg(); return p; };
  const closePanel = () => { const p = $('sc-panel'); p.className = 'panel-area'; p.innerHTML = ''; };
  return { say, ask, panel, closePanel, alive, setMood, hideDlg };
}

// ------------------------------------------------------------------ intro
async function introScene() {
  setScreen('intro', mapScreen);
  hud();
  const k = G.career;
  const s = scene('home', 'mom', { title: T('البيت — أول يوم', 'Home — day one') });
  const bg = C.BACKGROUNDS[k.player.background];
  await s.say('mom', T(`${k.player.name}… الـ${n(bg.wallet)} جنيه دول تعب سنين. ${GX('حطهم في شهادة في البنك وريّح دماغك', 'حطيهم في شهادة في البنك وريّحي دماغك')}، بتدّي ١٨٪ ومحدش بيخسر فيها.`, `${k.player.name}… that EGP ${n(bg.wallet)} took years. Put it in a bank certificate — 18%, nobody loses.`), 'worried');
  const c = await s.ask([{ label: T('يا ماما التضخم بياكل الشهادة… هتعلم البورصة صح.', 'Inflation eats the certificate, mom. I\'ll learn the market properly.'), value: 'learn' }, { label: T('صاحبي كسب الضعف في شهر من سهم!', 'My friend doubled his money in a month on one stock!'), value: 'greed' }]);
  if (c === 'greed') await s.say('mom', T('وصاحبك ده خسر كام قبلها؟ محدش بيحكي عن الخسارة يا حبيبي.', 'And how much did he lose before that? Nobody talks about the losses.'), 'worried');
  else await s.say('mom', T(GX('ماشي… بس على مهلك، وماتسمعش كلام القهاوي.', 'ماشي… بس على مهلك، وماتسمعيش كلام القهاوي.'), 'Fine… slowly, and don\'t listen to café talk.'), 'neutral');
  await s.say('me', T('📱 … رسالة واتساب من عمو فتحي: "تعالى القهوة اللي جنب البورصة، عندي ليك كلام مهم 😉"', '📱 WhatsApp from Uncle Fathi: "Come to the café next to the exchange, I have something for you 😉"'), 'happy');
  await s.say('mom', T(GX('أهو ابتدينا… أول حاجة تعملها: روح شركة سمسرة مرخّصة وافتح حساب باسمك. محدش يشغّلك فلوسك غير السمسار المرخّص، فاهم؟', 'أهو ابتدينا… أول حاجة تعمليها: روحي شركة سمسرة مرخّصة وافتحي حساب باسمك. محدش يشغّلك فلوسك غير السمسار المرخّص، فاهمة؟'), 'Here we go… First: go to a LICENSED broker and open an account in your name. Nobody else handles your money, understood?'), 'neutral');
  mapScreen({ hint: 'broker' });
}

// ------------------------------------------------------------------ the city
function badges() {
  const k = G.career;
  const p = k.paperwork;
  const b = {};
  if (p.stage !== 'active' && p.stage !== 'waiting_code') b.broker = 1;
  if (p.stage === 'active' && k.account && k.account.cash < 1 && !k.deposits.some((d) => !d.credited)) b.bank = 1;
  if (k.gossipSeen !== k.date) b.cafe = 1;
  if ((k.newMissions || []).length) b.home = 1;
  return b;
}
function mapScreen(opts = {}) {
  if (!G.career) return menuScreen();
  setScreen('map', () => mapScreen(opts));
  hud();
  const k = G.career;
  C.prepareMorning(k, G.cfg);
  save();
  const p = k.paperwork;
  const hint = opts.hint || (p.stage === 'none' ? 'broker' : p.stage === 'waiting_code' ? 'exchange' : p.stage === 'active' && k.account.cash < 1 && !k.account.positions.length ? 'bank' : null);
  const hintText = {
    broker: T('👈 ابدأ بشركة السمسرة: افتح حساب تداول.', '👉 Start at the brokerage: open an account.'),
    bank: T('👈 الحساب اتفعل — روح البنك وحوّل فلوس لحساب السمسرة.', '👉 Account active — go to the bank and fund it.'),
    exchange: T('الكود بيطلع يوم التداول الجاي. تقدر تروح البورصة تتفرج، أو تقعد في القهوة تسمع الكلام، أو تقرأ القوائم في مركز الأبحاث.', 'Your code arrives next session. Watch the market, listen at the café, or read statements at the research house.'),
  }[hint];
  const news = k.journal.slice(-4).reverse();
  stage().innerHTML = `
    <div class="city-wrap">
      <div class="city-map">${cityMapSVG({ lang: L(), badges: badges() })}</div>
      ${hintText ? `<div class="hint">${hintText}</div>` : ''}
      <div class="loc-list">${Object.entries(LOCATIONS).map(([id, l]) => `<button class="locbtn ${badges()[id] ? 'flag' : ''}" data-loc="${id}">${l.icon}<span>${L() === 'ar' ? l.ar : l.en}</span></button>`).join('')}</div>
      <div class="day-bar">
        <button class="gbtn gold" data-loc="exchange">🏛️ ${T('روح البورصة — جلسة', 'Go to the exchange — session')} ${digits(k.date)}</button>
        <button class="gbtn ghost" id="btn-skip">😴 ${T('فوّت الجلسة دي', 'Skip this session')}</button>
      </div>
      <div class="ticker-news">${news.map((j) => `<span>📌 ${esc(L() === 'ar' ? j.ar : j.en)}</span>`).join('')}</div>
    </div>`;
  stage().onclick = (e) => {
    const l = e.target.closest('[data-loc]')?.dataset.loc;
    if (l) return location(l);
    if (e.target.id === 'btn-skip') skipSession();
  };
  stage().onkeydown = (e) => { if (e.key === 'Enter') { const l = e.target.closest('[data-loc]')?.dataset.loc; if (l) location(l); } };
}

function location(id) {
  ({ broker: brokerScene, bank: bankScene, cafe: cafeScene, research: researchScene, regulator: regulatorScene, home: homeScene, exchange: exchangeScene })[id]?.();
}

// ------------------------------------------------------------------ exchange → terminal
async function exchangeScene() {
  const k = G.career;
  setScreen('exchange', exchangeScene);
  hud();
  const p = k.paperwork;
  if (p.stage !== 'active') {
    const s = scene('exchange', 'dealer', { title: T('البورصة', 'The Exchange') });
    await s.say('dealer', p.stage === 'waiting_code'
      ? T(GX('لسه الكود مطلعش يا باشا؟ هتتفرج بس النهارده. بص على الشاشة وشوف مين بيلعب في إيه… الفُرجة ببلاش.', 'لسه الكود مطلعش يا هانم؟ هتتفرجي بس النهارده. بصي على الشاشة وشوفي مين بيلعب في إيه… الفُرجة ببلاش.'), 'Code not issued yet? You can only watch today. Watch who plays what — watching is free.')
      : T(GX('إنت لسه معندكش حساب! تقدر تتفرج على الشاشة، بس مش هتقدر تبعت أوامر. روح شركة السمسرة الأول.', 'إنتي لسه معندكيش حساب! تقدري تتفرجي على الشاشة، بس مش هتقدري تبعتي أوامر. روحي شركة السمسرة الأول.'), 'No account yet! You can watch, but you can\'t place orders. Go to a broker first.'), 'smug');
    const c = await s.ask([{ label: T('ماشي، هتفرج', 'OK, I\'ll watch'), value: 'go' }, { label: T('لا، هرجع المدينة', 'No, back to the city'), value: 'back' }]);
    if (c === 'back') return mapScreen();
  }
  enterSession();
}

function enterSession() {
  const k = G.career;
  const before = C.wealth(k, G.cfg);
  const { sim } = C.startDay(k, G.cfg);
  save();
  $('game').classList.add('hidden');
  Term.openSession(sim, {
    title: T(`📅 جلسة ${digits(k.date)} — ${k.player.name}`, `📅 Session ${k.date} — ${k.player.name}`),
    onDone: (doneSim) => {
      const rep = C.finishDay(k, G.cfg, doneSim);
      save();
      eveningScreen({ report: rep, before, traded: doneSim.playerFills.length > 0 });
    },
  });
}

function skipSession() {
  const k = G.career;
  if (!confirm(T('السوق هيشتغل النهارده من غيرك (أسعار بتتحرك، تسويات، كوبونات). تفوّت الجلسة؟', 'The market will trade without you today. Skip?'))) return;
  const before = C.wealth(k, G.cfg);
  stage().insertAdjacentHTML('beforeend', `<div class="loading">⏳ ${T('السوق شغال…', 'Market is trading…')}</div>`);
  setTimeout(() => {
    const rep = C.skipDay(k, G.cfg);
    save();
    eveningScreen({ report: rep, before, traded: false });
  }, 30);
}

function eveningScreen({ report, before, traded }) {
  const k = G.career;
  setScreen('evening', mapScreen);
  hud();
  const after = C.wealth(k, G.cfg);
  const d = after - before;
  const newM = (k.newMissions || []).map((id) => C.MISSIONS.find((m) => m.id === id)).filter(Boolean);
  k.newMissions = [];
  save();
  const r = C.rankOf(k.xp);
  const momLine = !traded ? T('قعدت في البيت النهارده؟ ساعات أحسن قرار إنك ماتعملش حاجة.', 'Stayed home today? Sometimes doing nothing is the best trade.')
    : d > 0 ? T('شكلك مبسوط… بس افتكر: يوم حلو مش معناه إنك فهمت. اكتب عملت إيه صح.', 'You look happy… but one good day doesn\'t mean you understood. Write down what you did right.')
      : T('خسرت النهارده؟ مش مهم الخسارة، المهم تعرف ليه. اقرا التقرير تاني.', 'Lost today? What matters is knowing why. Read the report again.');
  const stories = (k.lastStories || []).filter((s) => s.symbol);
  stage().innerHTML = `
    <div class="scene loc-home night">
      ${sceneBG('home', true)}
      <div class="evening-card paper">
        <div class="ev-head">${avatarSVG(me(d >= 0 ? 'happy' : 'worried'), 90)}<div><h2>🌙 ${T('آخر اليوم', 'End of day')}</h2><div class="muted">${T('الجلسة الجاية', 'Next session')}: <b class="num">${digits(k.date)}</b> · ${weekday(k.date)}</div></div></div>
        <div class="ev-kpis">
          <div><span>${T('تغير ثروتك', 'Wealth change')}</span><b class="num ${cls(d)}">${egp(d, 2)}</b></div>
          <div><span>${T('الثروة', 'Wealth')}</span><b class="num">${egp(after)}</b></div>
          ${traded ? `<div><span>${T('تقييم اليوم', 'Day grade')}</span><b class="grade-s">${report.scores.grade}</b></div><div><span>${T('مصاريف دفعتها', 'Fees paid')}</span><b class="num down">${egp(report.summary.fees, 2)}</b></div>` : ''}
        </div>
        ${newM.length ? `<div class="ev-missions">${newM.map((m) => `<div class="mission-done">🏅 ${esc(L() === 'ar' ? m.ar : m.en)} <b>+${digits(m.xp)} XP</b></div>`).join('')}</div>` : ''}
        <div class="ev-rank">${T('الرتبة', 'Rank')}: <b>${esc(L() === 'ar' ? r.ar : r.en)}</b> · <span class="num">${digits(k.xp)} XP</span>${r.next ? ` · ${T('الجاية', 'next')} ${esc(L() === 'ar' ? r.next.ar : r.next.en)} ${T('عند', 'at')} ${digits(r.next.xp)}` : ''}</div>
        ${stories.length ? `<div class="ev-stories"><h4>📰 ${T('اللي اتعرف بعد الإقفال', 'What came out after the close')}</h4>${stories.map((s) => `<div class="evs ${s.truth}"><b>${s.symbol}</b> ${esc(s.title_ar)}</div>`).join('')}</div>` : ''}
        <div class="ev-mom">${avatarSVG(NPC.mom.av, 56)}<p>${esc(momLine)}</p></div>
        <button class="gbtn gold wide" id="ev-next">☀️ ${T('صباح يوم جديد', 'A new morning')}</button>
      </div>
    </div>`;
  $('ev-next').onclick = () => mapScreen();
}

// ------------------------------------------------------------------ BROKER
async function brokerScene() {
  const k = G.career;
  setScreen('broker', brokerScene);
  hud();
  const p = k.paperwork;
  const s = scene('broker', 'clerk', { title: p.brokerId ? brokerName(p.brokerId) : T('شارع شركات السمسرة', 'Brokerage row') });
  if (p.stage === 'none') {
    await s.say('clerk', T('أهلًا بحضرتك! قبل ما تختار شركة، قارن العمولة والحد الأدنى وجودة الأبلكيشن. الفرق الصغير ده بيتكرر في كل صفقة.', 'Welcome! Before choosing a broker compare commission, minimum fee and app quality. Small differences repeat on every trade.'), 'happy');
    return brokerCompare(s);
  }
  if (p.stage === 'form') return formSheet(s);
  if (p.stage === 'risk') return riskSheet(s);
  if (p.stage === 'contract') return contractSheet(s);
  if (p.stage === 'waiting_code') {
    const codeDay = k.date > p.submittedOn ? k.date : nextTradingDay(k.date, G.cfg);
    await s.say('clerk', T(`ورقك تمام وبعتناه لشركة الإيداع والقيد المركزي. كود المستثمر الموحد بيطلع يوم التداول الجاي (${codeDay}) إن شاء الله، وساعتها تقدر تحوّل فلوس وتتداول.`, `Your papers went to the central depository. The unified investor code is issued next trading day (${codeDay}).`), 'happy');
    await s.say('me', T('يعني النهارده مش هقدر أشتري؟', 'So I can\'t buy today?'), 'worried');
    await s.say('clerk', T('لا. ومحدش يقولك "هشتريلك على حسابي لحد ما حسابك يتفتح" — ده ممنوع ومخاطرة عليك. استنى الكود.', 'No. And if anyone offers to "buy on my account for you until yours opens" — that\'s prohibited and risky. Wait for the code.'), 'neutral');
    return brokerMenu(s);
  }
  await s.say('clerk', T(`أهلًا ${k.player.name}! كود المستثمر بتاعك ${k.paperwork.investorCode}. أقدر أساعدك في إيه؟`, `Hello ${k.player.name}! Your investor code is ${k.paperwork.investorCode}. How can I help?`), 'happy');
  brokerMenu(s);
}
function brokerName(id) { const b = G.cfg.brokers.find((x) => x.id === id); return b ? (L() === 'ar' ? b.name_ar : b.name_en) : id; }

function brokerCompare(s) {
  const bs = G.cfg.brokers;
  const ex = 25000;
  const row = (b) => {
    const f = computeTradeFees({ side: 'BUY', value: ex, broker: b, cfg: G.cfg });
    const small = computeTradeFees({ side: 'BUY', value: 1000, broker: b, cfg: G.cfg });
    return `<div class="brochure">
      <div class="b-top"><b>${esc(L() === 'ar' ? b.name_ar : b.name_en)}</b><span class="stars">${'★'.repeat(Math.round(b.app_quality * 5))}${'☆'.repeat(5 - Math.round(b.app_quality * 5))}</span></div>
      <p class="b-quote">"${esc(b.personality_ar)}"</p>
      <table class="mini">
        <tr><td>${T('العمولة', 'Commission')}</td><td class="num">${pctPlain(b.commission_rate, 2)}</td></tr>
        <tr><td>${T('الحد الأدنى', 'Minimum')}</td><td class="num">${egp(b.commission_min, 2)}</td></tr>
        <tr><td>${T('تكلفة شراء بـ ٢٥ ألف (شاملة)', 'All-in cost on EGP 25k buy')}</td><td class="num">${egp(f.total, 2)}</td></tr>
        <tr><td>${T('تكلفة شراء بألف جنيه', 'All-in cost on EGP 1k buy')}</td><td class="num">${egp(small.total, 2)} <small>(${pctPlain(small.total / 1000, 2)})</small></td></tr>
        <tr><td>${T('مارجن', 'Margin')}</td><td>${b.margin ? '✓' : '✗'}</td></tr>
        <tr><td>${T('أوامر وقف خسارة', 'Stop orders')}</td><td>${b.stop_orders ? '✓' : '✗'}</td></tr>
        <tr><td>${T('احتمال الأبلكيشن يقع في يوم زحمة', 'App outage risk')}</td><td class="num">${pctPlain(b.outage_probability_per_day, 0)}</td></tr>
      </table>
      <button class="gbtn gold wide" data-pick="${b.id}">${T('أفتح حساب هنا', 'Open an account here')}</button>
    </div>`;
  };
  const panel = s.panel(`<div class="sheet"><h2>📑 ${T('قارن شركات السمسرة', 'Compare brokers')}</h2><p class="muted">${T('العمولة بتتاخد على الشراء وعلى البيع. وفيه رسوم ثابتة للبورصة والرقابة والمقاصة وضريبة الدمغة في كل الشركات.', 'Commission applies on buy AND sell. Exchange, regulator, clearing fees and stamp duty are the same everywhere.')}</p><div class="brochures">${bs.map(row).join('')}</div></div>`, { wide: true });
  panel.onclick = async (e) => {
    const id = e.target.closest('[data-pick]')?.dataset.pick;
    if (!id) return;
    C.chooseBroker(G.career, id);
    save();
    s.closePanel();
    const b = G.cfg.brokers.find((x) => x.id === id);
    await s.say('clerk', T(`اختيار موفق! ${b.name_ar}. هنحتاج: صورة البطاقة، استمارة فتح حساب، استبيان المخاطر، وتوقيع العقد. ربع ساعة ونخلص.`, `Great choice: ${b.name_en}. We need your ID, the account form, a risk questionnaire and the contract.`), 'happy');
    formSheet(s);
  };
}

function formSheet(s) {
  const k = G.career;
  const f = k.paperwork.form || { fullName: k.player.name + ' ', nationalId: '', mobile: '', address: '', job: '', income: '', source: '' };
  const panel = s.panel(`<div class="sheet paper form-paper">
    <div class="paper-head"><b>${esc(brokerName(k.paperwork.brokerId))}</b><span>${T('استمارة فتح حساب عميل — فرد مصري', 'Account opening form — Egyptian individual')}</span><span class="num">${T('نموذج رقم', 'Form')} ١٠٢</span></div>
    <div class="form-grid2">
      <label class="fld"><span>${T('الاسم رباعي (زي البطاقة)', 'Full name (as on ID)')}</span><input name="fullName" value="${esc(f.fullName)}"/></label>
      <label class="fld"><span>${T('الرقم القومي (١٤ رقم)', 'National ID (14 digits)')}</span><input name="nationalId" inputmode="numeric" maxlength="14" value="${esc(f.nationalId)}" placeholder="29001011234567"/></label>
      <label class="fld"><span>${T('الموبايل', 'Mobile')}</span><input name="mobile" inputmode="tel" maxlength="11" value="${esc(f.mobile)}" placeholder="01012345678"/></label>
      <label class="fld"><span>${T('العنوان', 'Address')}</span><input name="address" value="${esc(f.address)}"/></label>
      <label class="fld"><span>${T('الوظيفة', 'Occupation')}</span><input name="job" value="${esc(f.job)}"/></label>
      <label class="fld"><span>${T('الدخل السنوي', 'Annual income')}</span><select name="income"><option value=""></option>${['< 120,000', '120,000 – 500,000', '500,000 – 2,000,000', '> 2,000,000'].map((x) => `<option ${f.income === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="fld"><span>${T('مصدر الأموال (مكافحة غسل الأموال)', 'Source of funds (AML)')}</span><select name="source"><option value=""></option>${[T('مرتب ومدخرات', 'Salary & savings'), T('ميراث', 'Inheritance'), T('نشاط تجاري', 'Business'), T('بيع عقار', 'Property sale')].map((x) => `<option ${f.source === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="fld check"><input type="checkbox" name="pep" ${f.pep ? 'checked' : ''}/> <span>${T('أقر بأنني لست شخصًا معرضًا سياسيًا ولا أتعامل لحساب الغير', 'I am not a PEP and I trade for my own account')}</span></label>
    </div>
    <div class="idcard-wrap"><div id="idprev">${idCardSVG({ name: f.fullName, nid: f.nationalId, av: me() })}</div><p class="muted small">${T('في اللعبة: أي رقم قومي ١٤ رقم يبدأ بـ ٢ أو ٣ ينفع (متخترعش رقم حد حقيقي).', 'In-game: any 14-digit number starting with 2 or 3 works.')}</p></div>
    <div class="err-line" id="f-err"></div>
    <button class="gbtn gold" id="f-submit">✍️ ${T('قدّم الاستمارة', 'Submit form')}</button>
  </div>`, { wide: true });
  panel.oninput = () => {
    const fd = Object.fromEntries([...panel.querySelectorAll('input,select')].map((el) => [el.name, el.type === 'checkbox' ? el.checked : el.value]));
    $('idprev').innerHTML = idCardSVG({ name: fd.fullName, nid: fd.nationalId, av: me() });
  };
  $('f-submit').onclick = async () => {
    const fd = Object.fromEntries([...panel.querySelectorAll('input,select')].map((el) => [el.name, el.type === 'checkbox' ? el.checked : el.value]));
    for (const el of panel.querySelectorAll('.err')) el.classList.remove('err');
    if (!fd.pep) { $('f-err').textContent = T('لازم الإقرار ده — مكافحة غسل الأموال.', 'This declaration is mandatory (AML).'); return; }
    const r = C.submitForm(G.career, fd);
    if (!r.ok) {
      for (const m of r.missing) panel.querySelector(`[name=${m}]`)?.classList.add('err');
      $('f-err').textContent = T('في خانات ناقصة أو غلط (الرقم القومي ١٤ رقم، الموبايل ١١ رقم يبدأ بـ 01).', 'Missing or invalid fields (ID 14 digits, mobile 11 digits starting 01).');
      return;
    }
    save();
    stamp(panel, T('مستلم', 'RECEIVED'));
    await wait(700);
    await s.say('clerk', T('تمام. دلوقتي استبيان تحديد المخاطر — القانون بيلزمنا نعرف إنت مستحمل قد إيه قبل ما نسمحلك بمنتجات معينة زي المارجن.', 'Now the risk questionnaire — we must know your tolerance before allowing products like margin.'), 'neutral');
    riskSheet(s);
  };
}

function riskSheet(s) {
  const ans = [];
  const panel = s.panel(`<div class="sheet paper"><div class="paper-head"><b>${T('استبيان الملاءمة وتحديد المخاطر', 'Suitability & risk questionnaire')}</b></div>
    ${C.RISK_QUESTIONS.map((q, i) => `<div class="q"><div class="qq">${digits(i + 1)}. ${esc(L() === 'ar' ? q.ar : q.en)}</div><div class="qa">${q.opts.map((o, j) => `<label><input type="radio" name="q${i}" value="${j}"/> ${esc(L() === 'ar' ? o[0] : o[1])}</label>`).join('')}</div></div>`).join('')}
    <div class="err-line" id="r-err"></div><button class="gbtn gold" id="r-go">${T('احسب ملفي', 'Compute my profile')}</button></div>`, { wide: true });
  $('r-go').onclick = async () => {
    for (let i = 0; i < C.RISK_QUESTIONS.length; i++) { const v = panel.querySelector(`input[name=q${i}]:checked`); if (!v) { $('r-err').textContent = T('جاوب على كل الأسئلة.', 'Answer all questions.'); return; } ans[i] = Number(v.value); }
    const r = C.submitRisk(G.career, ans);
    save();
    s.closePanel();
    const prof = { conservative: T('متحفظ', 'Conservative'), balanced: T('متوازن', 'Balanced'), aggressive: T('مغامر', 'Aggressive') }[r.profile];
    await s.say('clerk', T(`ملفك: "${prof}". ${r.profile === 'aggressive' ? 'مسموحلك بالمارجن بعد ما تاخد خبرة، بس خلي بالك: المارجن بيكبّر المكسب والخسارة سوا.' : r.profile === 'conservative' ? 'هننصحك بأسهم قيادية وتوزيعات، وبلاش مارجن.' : 'بداية معقولة. نوّع ومتحطش كل فلوسك في سهم واحد.'}`, `Profile: "${prof}".`), 'happy');
    contractSheet(s);
  };
}

function contractSheet(s) {
  const k = G.career;
  const b = G.cfg.brokers.find((x) => x.id === k.paperwork.brokerId);
  const f = G.cfg.fees;
  const line = (lbl, v) => `<tr><td>${esc(lbl)}</td><td class="num">${v}</td></tr>`;
  const panel = s.panel(`<div class="sheet paper contract">
    <div class="paper-head"><b>${T('عقد فتح حساب وتداول أوراق مالية', 'Securities account & trading agreement')}</b><span>${esc(L() === 'ar' ? b.name_ar : b.name_en)}</span></div>
    <ol class="clauses">
      <li>${T('يلتزم العميل بسداد العمولات والرسوم الموضحة بالجدول عن كل عملية شراء أو بيع منفذة.', 'Client pays the commissions and fees below on every executed buy or sell.')}</li>
      <li>${T('تتم التسوية خلال', 'Settlement occurs in')} <b>T+${digits(G.cfg.settlement.cycle_days)}</b> ${T('يوم عمل: حصيلة البيع تتاح للشراء فورًا ولا تُسحب إلا بعد التسوية.', 'business day(s): sale proceeds can be reused at once but withdrawn only after settlement.')}</li>
      <li>${T('الأسهم المشتراة لا تُباع في نفس الجلسة إلا إذا كانت مدرجة بقائمة التداول في ذات الجلسة (T+0).', 'Shares bought cannot be sold the same session unless the stock is T+0 eligible.')}</li>
      <li>${T('الشركة غير مسؤولة عن الأوامر غير المنفذة بسبب الحدود السعرية أو إيقاف التداول أو أعطال الأنظمة الخارجة عن إرادتها.', 'The broker is not liable for orders unexecuted due to price limits, halts or outages beyond its control.')}</li>
      <li>${T('أي توصيات من موظفي الشركة لا تمثل ضمانًا للربح، والعميل يتحمل مسؤولية قراراته الاستثمارية.', 'Staff recommendations are not guarantees; the client is responsible for investment decisions.')}</li>
      <li>${T('يحظر على العميل التداول بناء على معلومات داخلية أو نشر شائعات أو التلاعب بالأسعار ويعرضه ذلك للمساءلة الجنائية.', 'Insider trading, spreading rumors or manipulation is prohibited and criminally punishable.')}</li>
    </ol>
    <table class="mini fees">${line(T('عمولة السمسرة', 'Commission'), pctPlain(b.commission_rate, 2) + ' · ' + T('حد أدنى', 'min') + ' ' + n(b.commission_min, 2))}
      ${Object.entries(f).filter(([, v]) => v && v.rate != null).map(([kk, v]) => line(L() === 'ar' ? (v.label_ar || kk) : (v.label_en || kk), pctPlain(v.rate, 4))).join('')}
      ${line(T('ضريبة الدمغة (الحالية في اللعبة)', 'Stamp duty (current in-game)'), pctPlain(G.cfg.taxes.regimes?.stamp_duty?.stamp_duty?.rate_resident ?? 0.00125, 3))}</table>
    <p class="muted small">${T('⚠️ كل النسب للتوضيح ومعلّمة في ملف الإعدادات للمراجعة على القواعد الحالية.', '⚠️ All rates are illustrative and flagged for verification in the config.')}</p>
    <div class="sign-row"><div><div class="muted small">${T('وقّع هنا بصباعك أو بالماوس', 'Sign here')}</div><canvas id="sig" width="420" height="120"></canvas><button class="gbtn ghost small" id="sig-clear">${T('امسح', 'Clear')}</button></div>
    <div class="err-line" id="c-err"></div><button class="gbtn gold" id="c-sign">🖋️ ${T('وقّعت وموافق', 'Signed & agreed')}</button></div>
  </div>`, { wide: true });
  const cv = $('sig'); const ctx = cv.getContext('2d'); let drawing = false, ink = 0;
  ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.strokeStyle = '#1b2a5a';
  const pos = (e) => { const r = cv.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return [(p.clientX - r.left) * cv.width / r.width, (p.clientY - r.top) * cv.height / r.height]; };
  const down = (e) => { drawing = true; const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); e.preventDefault(); };
  const move = (e) => { if (!drawing) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); ink++; e.preventDefault(); };
  const up = () => { drawing = false; };
  cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  cv.addEventListener('touchstart', down, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up);
  $('sig-clear').onclick = () => { ctx.clearRect(0, 0, cv.width, cv.height); ink = 0; };
  $('c-sign').onclick = async () => {
    if (ink < 12) { $('c-err').textContent = T('محتاجين توقيعك الأول.', 'We need your signature.'); return; }
    C.signContract(G.career);
    save();
    stamp(panel, T('تم التعاقد', 'CONTRACTED'));
    await wait(800);
    s.closePanel();
    const codeDay = nextTradingDay(G.career.date, G.cfg);
    await s.say('clerk', T(`مبروك! الورق اتبعت. كود المستثمر الموحد هيوصلك رسالة يوم ${codeDay}. ساعتها روح البنك وحوّل فلوس — التحويل البنكي العادي بياخد يوم، اللحظي بيوصل فورًا بس برسوم صغيرة.`, `Done! Your investor code arrives on ${codeDay}. Then fund the account at the bank — normal transfer takes a day, instant arrives now for a small fee.`), 'happy');
    brokerMenu(s);
  };
}

async function brokerMenu(s) {
  const k = G.career;
  const p = k.paperwork;
  const b = G.cfg.brokers.find((x) => x.id === p.brokerId);
  const opts = [];
  if (p.stage === 'active') {
    opts.push({ label: T('📄 كشف حساب', '📄 Account statement'), value: 'statement' });
    if (b.margin && !p.marginSigned) opts.push({ label: T('📝 عقد الشراء بالهامش (مارجن)', '📝 Margin agreement'), value: 'margin' });
    opts.push({ label: T('📞 اسمع مدحت الديلر', '📞 Hear Medhat the dealer'), value: 'dealer' });
    opts.push({ label: T('🏛️ ادخل صالة التداول', '🏛️ Enter the trading floor'), value: 'trade' });
  }
  opts.push({ label: T('🗺️ رجوع للمدينة', '🗺️ Back to the city'), value: 'back' });
  const c = await s.ask(opts);
  if (c === 'back') return mapScreen();
  if (c === 'trade') return enterSession();
  if (c === 'statement') { statementPanel(s); return; }
  if (c === 'margin') {
    const r = C.rankOf(k.xp);
    if (r.index < 1 || k.paperwork.risk?.profile === 'conservative') {
      await s.say('clerk', T('آسفة، ملفك لسه ميسمحش بالمارجن (محتاج رتبة "متداول" على الأقل وملف مخاطر مش متحفظ). ده لمصلحتك.', 'Sorry, margin needs at least "Trader" rank and a non-conservative profile.'), 'neutral');
    } else {
      await s.say('clerk', T(`المارجن يعني الشركة تسلفك لحد ${Math.round((1 / G.cfg.margin.initial_margin_ratio - 1) * 100)}٪ من حقوقك بفايدة ${pctPlain(G.cfg.margin.annual_interest_rate ?? 0.27, 0)} في السنة. لو نسبة التغطية نزلت عن ${pctPlain(G.cfg.margin.maintenance_ratio, 0)} يجيلك "مارجن كول"، ولو نزلت عن ${pctPlain(G.cfg.margin.liquidation_ratio, 0)} بنسيّل (نبيع) من غير ما نستأذنك.`, 'Margin explained: we lend you money at interest; below maintenance you get a call, below liquidation we sell without asking.'), 'neutral');
      const y = await s.ask([{ label: T('موافق، هوقّع', 'Sign'), value: 1 }, { label: T('لا، مش محتاجه', 'No thanks'), value: 0 }]);
      if (y) { C.signMargin(k); save(); await s.say('clerk', T('تم. استخدمه بحذر.', 'Done. Use it carefully.'), 'neutral'); }
    }
    return brokerMenu(s);
  }
  if (c === 'dealer') {
    const { plan } = C.dayPlan(k);
    const pick = plan.pump || plan.fake || k.market.companies[0].symbol;
    await s.say('dealer', T(GX(`يا باشا اسمع مني… ${pick} النهارده فيه حركة. ادخل واطلع في نفس اليوم، ٣–٤ صفقات وهتعمل قرشين حلوين 😉`, `يا هانم اسمعي مني… ${pick} النهارده فيه حركة. ادخلي واطلعي في نفس اليوم، ٣–٤ صفقات وهتعملي قرشين حلوين 😉`), `Listen… ${pick} is moving today. In and out same day, 3–4 trades, easy money 😉`), 'smug');
    await s.say('me', T('(هو بياخد عمولة على كل صفقة… كل ما أتداول أكتر هو بيكسب أكتر، كسبت أنا أو خسرت.)', '(He earns commission on every trade — the more I trade, the more he earns, win or lose.)'), 'neutral');
    return brokerMenu(s);
  }
}

function statementPanel(s) {
  const k = G.career;
  const acc = Account.fromJSON(k.account, G.cfg);
  const px = C.prices(k);
  const rows = acc.toJSON().positions.filter((p) => p.qty).map((p) => {
    const c = k.market.companies.find((x) => x.symbol === p.symbol);
    const mv = p.qty * c.price;
    return `<tr><td><b>${p.symbol}</b> ${esc(L() === 'ar' ? c.name_ar : c.name_en)}</td><td class="num">${n(p.qty)}</td><td class="num">${n(p.costBasis / p.qty, 3)}</td><td class="num">${n(c.price, 3)}</td><td class="num">${n(mv)}</td><td class="num ${cls(mv - p.costBasis)}">${n(mv - p.costBasis, 2)}</td></tr>`;
  }).join('');
  const panel = s.panel(`<div class="sheet paper"><div class="paper-head"><b>${T('كشف حساب', 'Account statement')}</b><span class="num">${T('كود', 'Code')} ${digits(k.paperwork.investorCode)}</span></div>
    <div class="kv"><div><span>${T('النقدية', 'Cash')}</span><b class="num">${egp(acc.cash, 2)}</b></div><div><span>${T('قابل للسحب (بعد التسوية)', 'Withdrawable (settled)')}</span><b class="num">${egp(acc.withdrawable(), 2)}</b></div><div><span>${T('حقوق الملكية', 'Equity')}</span><b class="num">${egp(acc.equity(px), 2)}</b></div><div><span>${T('إجمالي المصاريف المدفوعة', 'Total fees paid')}</span><b class="num down">${egp(acc.feesTotal, 2)}</b></div><div><span>${T('كوبونات مقبوضة', 'Dividends received')}</span><b class="num up">${egp(acc.dividends, 2)}</b></div><div><span>${T('أرباح/خسائر محققة', 'Realized P&L')}</span><b class="num ${cls(acc.realizedPnl)}">${egp(acc.realizedPnl, 2)}</b></div></div>
    <table class="tbl2"><tr><th>${T('السهم', 'Stock')}</th><th>${T('الكمية', 'Qty')}</th><th>${T('متوسط التكلفة', 'Avg cost')}</th><th>${T('آخر سعر', 'Last')}</th><th>${T('القيمة', 'Value')}</th><th>${T('ربح/خسارة', 'P&L')}</th></tr>${rows || `<tr><td colspan="6" class="muted">${T('مفيش أسهم', 'No positions')}</td></tr>`}</table>
    <button class="gbtn" id="st-close">${T('تمام', 'OK')}</button></div>`, { wide: true });
  $('st-close').onclick = () => { s.closePanel(); brokerMenu(s); };
  void panel;
}

// ------------------------------------------------------------------ BANK
async function bankScene() {
  const k = G.career;
  setScreen('bank', bankScene);
  hud();
  const s = scene('bank', 'teller', { title: T('بنك الدلتا — الفرع الرئيسي', 'Delta Bank — main branch') });
  await s.say('teller', T(`أهلًا أستاذ${k.player.gender === 'f' ? 'ة' : ''} ${k.player.name}. رصيدك في حساب التوفير ${n(k.wallet, 2)} جنيه وبيكسب ${pctPlain(C.SAVINGS_RATE, 0)} في السنة. أخدمك في إيه؟`, `Welcome. Your savings balance is EGP ${n(k.wallet, 2)} earning ${pctPlain(C.SAVINGS_RATE, 0)} a year.`), 'neutral');
  bankPanel(s);
}
function bankPanel(s) {
  const k = G.career;
  const active = k.paperwork.stage === 'active';
  const acc = active ? Account.fromJSON(k.account, G.cfg) : null;
  const pend = k.deposits.filter((d) => !d.credited);
  const panel = s.panel(`<div class="sheet paper bank-sheet">
    <div class="paper-head"><b>${T('شباك التحويلات', 'Transfers desk')}</b><span class="num">${digits(k.date)}</span></div>
    <div class="kv"><div><span>${T('حساب التوفير', 'Savings')}</span><b class="num">${egp(k.wallet, 2)}</b></div><div><span>${T('فوايد اتضافت لحد دلوقتي', 'Interest so far')}</span><b class="num up">${egp(k.walletInterest || 0, 2)}</b></div>
    ${acc ? `<div><span>${T('نقدية في السمسرة', 'Cash at broker')}</span><b class="num">${egp(acc.cash, 2)}</b></div><div><span>${T('قابل للسحب', 'Withdrawable')}</span><b class="num">${egp(acc.withdrawable(), 2)}</b></div>` : ''}</div>
    ${!active ? `<p class="warn-line">${T('لازم حساب السمسرة يتفعل الأول (كود المستثمر) عشان تحوّل له.', 'Your brokerage account must be active first.')}</p>` : `
    <h3>${T('تحويل لحساب السمسرة', 'Transfer to broker')}</h3>
    <div class="row"><input id="b-amt" type="number" min="1" step="1000" value="${Math.min(Math.floor(k.wallet / 1000) * 1000, 50000)}"/>
      <label class="radio"><input type="radio" name="m" value="bank" checked/> ${T('تحويل بنكي — مجاني، يوصل يوم التداول الجاي', 'Bank transfer — free, next trading day')}</label>
      <label class="radio"><input type="radio" name="m" value="instant"/> ${T('تحويل لحظي — يوصل دلوقتي، رسوم', 'Instant — arrives now, fee')} ${pctPlain(C.INSTANT_FEE.rate, 1)} (${T('حد أقصى', 'max')} ${n(C.INSTANT_FEE.max)} ${T('ج', 'EGP')})، ${T('سقف يومي', 'daily cap')} ${n(C.INSTANT_FEE.dailyCap)}</label></div>
    <div class="row"><button class="gbtn gold" id="b-dep">💸 ${T('حوّل', 'Transfer')}</button><span class="muted" id="b-fee"></span></div>
    <h3>${T('سحب من السمسرة للبنك', 'Withdraw from broker')}</h3>
    <div class="row"><input id="w-amt" type="number" min="1" step="1000" value="0"/><button class="gbtn" id="b-wd">🏦 ${T('اسحب', 'Withdraw')}</button><span class="muted small">${T('حصيلة البيع مبتتسحبش غير بعد التسوية T+1.', 'Sale proceeds withdrawable only after T+1.')}</span></div>`}
    ${pend.length ? `<div class="pending">${pend.map((d) => `⏳ ${egp(d.amount)} — ${T('يوصل', 'arrives')} ${digits(d.availableOn)}`).join('<br>')}</div>` : ''}
    <div class="err-line" id="b-err"></div>
    <button class="gbtn ghost" id="b-back">🗺️ ${T('رجوع للمدينة', 'Back to city')}</button>
  </div>`, { wide: true });
  const feeShow = () => { const a = Number($('b-amt')?.value || 0); const m = panel.querySelector('input[name=m]:checked')?.value; if ($('b-fee')) $('b-fee').textContent = m === 'instant' ? T(`الرسوم: ${n(C.instantFee(a), 2)} ج`, `Fee: EGP ${n(C.instantFee(a), 2)}`) : T('بدون رسوم', 'No fee'); };
  panel.oninput = feeShow; feeShow();
  $('b-back').onclick = () => mapScreen();
  if (!active) return;
  $('b-dep').onclick = async () => {
    const m = panel.querySelector('input[name=m]:checked').value;
    const r = C.deposit(k, G.cfg, $('b-amt').value, m);
    if (!r.ok) { $('b-err').textContent = { FUNDS: T('رصيدك مش مكفي.', 'Insufficient balance.'), CAP: T('عديت السقف اليومي للتحويل اللحظي.', 'Instant daily cap exceeded.'), AMOUNT: T('اكتب مبلغ صحيح.', 'Enter a valid amount.') }[r.reason] || r.reason; return; }
    save(); hud();
    stamp(panel, T('تم', 'DONE'));
    await wait(600);
    await s.say('teller', m === 'instant' ? T('وصل حساب السمسرة دلوقتي حالًا. تقدر تشتري في الجلسة.', 'Arrived at your broker now.') : T(`اتسجل. هيوصل حساب السمسرة يوم ${r.deposit.availableOn}.`, `Booked. Arrives ${r.deposit.availableOn}.`), 'happy');
    bankPanel(s);
  };
  $('b-wd').onclick = async () => {
    const r = C.withdraw(k, G.cfg, $('w-amt').value);
    if (!r.ok) { $('b-err').textContent = T(`أقصى مبلغ قابل للسحب دلوقتي ${n(r.max ?? 0, 2)} ج (الباقي لسه متسواش أو محجوز لأوامر).`, `Max withdrawable now: EGP ${n(r.max ?? 0, 2)}.`); return; }
    save(); hud();
    await s.say('teller', T('طلب السحب اتسجل وهيوصل حساب التوفير يوم التداول الجاي.', 'Withdrawal booked; arrives next trading day.'), 'neutral');
    bankPanel(s);
  };
}

// ------------------------------------------------------------------ CAFÉ
const WISDOM = [
  ['اللي بيقولك "شير قبل ما يتمسح" عايزك تشتري قبل ما تفكر.', '"Share before it\'s deleted" means buy before you think.'],
  ['السهم اللي بيطلع ليميت أب ٣ أيام من غير خبر رسمي… اسأل مين بيبيع.', 'Three limit-ups with no disclosure — ask who is selling.'],
  ['الشلة بتلم وهي ساكتة، وبتبيع وهي بتزعق.', 'The crew buys in silence and sells while shouting.'],
  ['مكرر ربحية ٥ مش دايمًا رخيص — ساعات السوق شايف حاجة إنت مش شايفها في الديون.', 'P/E 5 isn\'t always cheap — sometimes the market sees the debt you don\'t.'],
  ['متوسطش نزول في سهم بيخسر عشان "رخص".', 'Don\'t average down a loss-maker because it got "cheaper".'],
  ['العمولة الصغيرة على ٢٠ صفقة في اليوم بتاكل أي مكسب.', 'A small commission times 20 trades a day eats any profit.'],
  ['الكوبون مش هدية: السعر بينزل بقيمته يوم الاستحقاق.', 'A dividend isn\'t free: the price drops by it on the ex-date.'],
];
async function cafeScene() {
  const k = G.career;
  setScreen('cafe', cafeScene);
  hud();
  const s = scene('cafe', 'uncle', { title: T('قهوة البورصة', 'The Bourse Café') });
  const first = !k.metUncle;
  if (first) {
    k.metUncle = true; save();
    await s.say('uncle', T(`أهلًا أهلًا! ده ${GX('إنت كبرت', 'إنتي كبرتي')} يا ${k.player.name}. أنا في البورصة من أيام ما كانت الأوامر بالتليفون الأرضي 😄 اقعد، شاي ولا قهوة؟`, `Welcome! I\'ve been in this market since orders went by landline 😄 Tea or coffee?`), 'happy');
    await s.say('uncle', T(GX('هقولك سر: القهوة دي فيها كل حاجة… الحقيقة والكدب. شغلتك تفرّق.', 'هقولك سر: القهوة دي فيها كل حاجة… الحقيقة والكدب. شغلتك تفرّقي.'), 'A secret: this café has everything — truth and lies. Your job is to tell them apart.'), 'smug');
  }
  const gossip = C.cafeGossip(k);
  k.gossipSeen = k.date; save();
  for (const g of gossip) {
    const who = { uncle: 'uncle', waiter: 'waiter', young: 'young', accountant: 'waiter', banker: 'teller' }[g.who] || 'uncle';
    await s.say(who, (L() === 'ar' ? g.ar : g.en), g.truth === 'noise' ? 'smug' : 'neutral');
  }
  const w = WISDOM[(k.dayIndex * 3 + 1) % WISDOM.length];
  await s.say('uncle', T('🫖 حكمة النهارده: ', '🫖 Today\'s wisdom: ') + (L() === 'ar' ? w[0] : w[1]), 'smug');
  await s.say('me', T('(كلام القهوة مش دليل. اللي يتأكد منه يا إفصاح رسمي، يا أرقام في القوائم، يا تحركات في الشاشة.)', '(Café talk isn\'t evidence. Verify with disclosures, statements, or the tape.)'), 'neutral');
  const c = await s.ask([{ label: T('🗺️ أقوم', '🗺️ Leave'), value: 'back' }, { label: T('📊 أروح أتأكد في مركز الأبحاث', '📊 Verify at the research house'), value: 'research' }]);
  if (c === 'research') return researchScene();
  mapScreen();
}

// ------------------------------------------------------------------ RESEARCH HOUSE
async function researchScene() {
  setScreen('research', researchScene);
  hud();
  const s = scene('research', 'analyst', { title: T('بيت الخبرة للأبحاث المالية', 'Expertise House Research') });
  if (!G.career.metAnalyst) {
    G.career.metAnalyst = true; save();
    await s.say('analyst', T('أهلًا. هنا مفيش "توصيات تليجرام". هنا قوائم مالية: دخل، ميزانية، تدفقات، ديون، مساهمين. السهم مش لون أخضر وأحمر — ده شركة بتكسب أو بتخسر.', 'Welcome. No "Telegram tips" here — just statements: income, balance sheet, cash flow, debt, owners. A stock is a business.'), 'neutral');
    await s.say('analyst', T('ابدأ بالفلتر. اختار سهم، افتح ملفه، واقرا الملاحظات الحمرا قبل الخضرا.', 'Start with the screener. Open a file and read the red notes before the green ones.'), 'happy');
  }
  screenerPanel(s);
}

function companiesNow() { return G.career ? G.career.market.companies : null; }
function screenerPanel(s) {
  const cs = companiesNow();
  const rows = cs.map((c) => { const d = dossier(c); const r = ratios(c, d, c.price); const fl = dossierFlags(c, d, c.price); return { c, r, red: fl.filter((x) => x.level === 'red').length, green: fl.filter((x) => x.level === 'green').length }; });
  const preset = G.screenPreset;
  const list = rows.filter((x) => preset === 'all' || SCREENS[preset].fn(x.c, x.r));
  const key = G.sortKey;
  const val = (x) => ({ symbol: x.c.symbol, price: x.c.price, pe: x.r.pe ?? 1e9, pb: x.r.pb, dy: -x.r.dy, nde: x.r.nde ?? -9, growth: -(x.r.growth ?? 0), red: -x.red })[key];
  list.sort((a, b) => (val(a) > val(b) ? 1 : -1));
  const hist = G.career.market.history;
  const th = (k2, lbl, help) => `<th data-sort="${k2}" ${help ? `title="${esc(RATIO_HELP[help][L()])}"` : ''} class="${key === k2 ? 'on' : ''}">${lbl}${help ? ' ⓘ' : ''}</th>`;
  const panel = s.panel(`<div class="sheet screener">
    <div class="sheet-h"><h2>🔎 ${T('فلتر الأسهم', 'Stock screener')}</h2><button class="gbtn ghost small" id="sc-x">✕</button></div>
    <div class="chips">${[['all', T('الكل', 'All')], ...Object.entries(SCREENS).map(([k2, v]) => [k2, L() === 'ar' ? v.ar : v.en])].map(([k2, l]) => `<button class="chip ${preset === k2 ? 'on' : ''}" data-preset="${k2}">${esc(l)}</button>`).join('')}</div>
    <div class="tbl-wrap"><table class="tbl2 hover">
      <tr>${th('symbol', T('السهم', 'Stock'))}${th('price', T('السعر', 'Price'))}<th>${T('٥ جلسات', '5d')}</th>${th('pe', 'P/E', 'pe')}${th('pb', 'P/B', 'pb')}${th('dy', T('عائد توزيع', 'Yield'), 'dy')}${th('nde', T('صافي دين/حقوق', 'ND/E'), 'nde')}${th('growth', T('نمو', 'Growth'), 'growth')}${th('red', T('ملاحظات', 'Notes'))}</tr>
      ${list.map((x) => { const h = hist[x.c.symbol] || []; const ch5 = h.length > 1 ? x.c.price / h[Math.max(0, h.length - 6)] - 1 : 0; return `<tr data-sym="${x.c.symbol}"><td><b>${x.c.symbol}</b><div class="muted small">${esc(L() === 'ar' ? x.c.name_ar : x.c.name_en)}</div></td><td class="num">${n(x.c.price, x.c.price < 1 ? 3 : 2)}</td><td>${spark(h.slice(-15))}<span class="num small ${cls(ch5)}">${pct(ch5)}</span></td><td class="num">${x.r.pe ? n(x.r.pe, 1) : '—'}</td><td class="num">${n(x.r.pb, 2)}</td><td class="num">${pctPlain(x.r.dy)}</td><td class="num">${x.r.nde == null ? '—' : n(x.r.nde, 2)}</td><td class="num ${cls(x.r.growth)}">${pct(x.r.growth, 0)}</td><td>${'🔴'.repeat(Math.min(3, x.red))}${'🟢'.repeat(Math.min(3, x.green))}</td></tr>`; }).join('')}
    </table></div><p class="muted small">${T('اضغط على أي سهم تفتح ملفه الكامل. حط الماوس على ⓘ تعرف معنى المؤشر.', 'Click a stock for its full file. Hover ⓘ for definitions.')}</p></div>`, { wide: true });
  panel.onclick = (e) => {
    if (e.target.id === 'sc-x') return mapScreen();
    const pr = e.target.closest('[data-preset]')?.dataset.preset; if (pr) { G.screenPreset = pr; return screenerPanel(s); }
    const so = e.target.closest('[data-sort]')?.dataset.sort; if (so) { G.sortKey = so; return screenerPanel(s); }
    const sym = e.target.closest('[data-sym]')?.dataset.sym; if (sym) { G.resTab = 'overview'; dossierPanel(s, sym); }
  };
}

function spark(arr) {
  if (arr.length < 2) return '';
  const mn = Math.min(...arr), mx = Math.max(...arr), w = 60, h = 18;
  const pts = arr.map((v, i) => `${(i / (arr.length - 1)) * w},${h - ((v - mn) / (mx - mn || 1)) * h}`).join(' ');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${arr[arr.length - 1] >= arr[0] ? '#4ade80' : '#f87171'}" stroke-width="1.6"/></svg>`;
}

function dossierPanel(s, sym, { readOnly = false, companies = null } = {}) {
  const cs = companies || companiesNow();
  const c = cs.find((x) => x.symbol === sym);
  const d = dossier(c);
  const r = ratios(c, d, c.price);
  const fl = dossierFlags(c, d, c.price);
  if (G.career && !readOnly) { C.markRead(G.career, sym); save(); }
  const tabs = [['overview', T('نظرة عامة', 'Overview')], ['income', T('قائمة الدخل', 'Income')], ['balance', T('الميزانية', 'Balance sheet')], ['cash', T('التدفقات النقدية', 'Cash flow')], ['debt', T('الديون', 'Debt')], ['owners', T('الملاك والمجلس', 'Owners & board')], ['disc', T('الإفصاحات', 'Disclosures')]];
  if (d.bank) tabs.splice(3, 2);
  const tab = G.resTab;
  const Y = FISCAL_YEARS.map((y) => `<th class="num">${digits('FY' + y)}</th>`).join('');
  const rowM = (lbl, key, opt = {}) => `<tr class="${opt.b ? 'b' : ''}"><td>${lbl}</td>${d.statements.map((y) => `<td class="num ${opt.sign ? cls(y[key]) : ''}">${mil(opt.neg ? -y[key] : y[key])}</td>`).join('')}</tr>`;
  let body = '';
  if (tab === 'overview') {
    const note = G.career?.notes?.[sym];
    body = `<div class="ov-grid">
      <div><p class="desc">${esc(c.desc_ar)}</p>
        <div class="kv">
          <div><span>${T('السعر', 'Price')}</span><b class="num">${n(c.price, c.price < 1 ? 3 : 2)}</b></div>
          <div><span>${T('القيمة السوقية', 'Market cap')}</span><b class="num">${mil(r.mcap)} ${T('مليون', 'm')}</b></div>
          <div title="${esc(RATIO_HELP.pe[L()])}"><span>P/E ⓘ</span><b class="num">${r.pe ? n(r.pe, 1) : '—'}</b></div>
          <div title="${esc(RATIO_HELP.pb[L()])}"><span>P/B ⓘ</span><b class="num">${n(r.pb, 2)}</b></div>
          <div title="${esc(RATIO_HELP.dy[L()])}"><span>${T('عائد التوزيع', 'Yield')} ⓘ</span><b class="num">${pctPlain(r.dy)}</b></div>
          <div title="${esc(RATIO_HELP.roe[L()])}"><span>ROE ⓘ</span><b class="num ${cls(r.roe)}">${pctPlain(r.roe)}</b></div>
          ${d.bank ? `<div title="${esc(RATIO_HELP.npl[L()])}"><span>NPL ⓘ</span><b class="num">${pctPlain(r.npl)}</b></div><div title="${esc(RATIO_HELP.car[L()])}"><span>CAR ⓘ</span><b class="num">${pctPlain(r.car)}</b></div><div title="${esc(RATIO_HELP.costIncome[L()])}"><span>${T('تكلفة/دخل', 'Cost/Income')} ⓘ</span><b class="num">${pctPlain(r.costIncome)}</b></div>`
    : `<div title="${esc(RATIO_HELP.evEbitda[L()])}"><span>EV/EBITDA ⓘ</span><b class="num">${r.evEbitda ? n(r.evEbitda, 1) : '—'}</b></div><div title="${esc(RATIO_HELP.nde[L()])}"><span>${T('صافي دين/حقوق', 'ND/E')} ⓘ</span><b class="num">${n(r.nde, 2)}</b></div><div title="${esc(RATIO_HELP.coverage[L()])}"><span>${T('تغطية الفوايد', 'Interest cover')} ⓘ</span><b class="num">${r.coverage ? mult(r.coverage) : '—'}</b></div><div title="${esc(RATIO_HELP.current[L()])}"><span>${T('نسبة التداول', 'Current ratio')} ⓘ</span><b class="num">${n(r.current, 2)}</b></div><div title="${esc(RATIO_HELP.fcfYield[L()])}"><span>${T('عائد FCF', 'FCF yield')} ⓘ</span><b class="num ${cls(r.fcfYield)}">${pctPlain(r.fcfYield)}</b></div><div title="${esc(RATIO_HELP.netMargin[L()])}"><span>${T('هامش صافي', 'Net margin')} ⓘ</span><b class="num ${cls(r.netMargin)}">${pctPlain(r.netMargin)}</b></div>`}
        </div>
        <div class="tagline2">${c.t0 ? `<span class="tag ok">T+0</span>` : `<span class="tag">${T('مش T+0', 'not T+0')}</span>`}${c.margin ? `<span class="tag ok">${T('مسموح مارجن', 'Marginable')}</span>` : ''}<span class="tag">${esc(c.sector_ar)}</span>${c.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>
      </div>
      <div class="notes"><h4>📝 ${T('ملاحظات المحلل', 'Analyst notes')}</h4>${fl.length ? fl.map((f) => `<div class="fl ${f.level}">${f.level === 'red' ? '🔴' : '🟢'} ${esc(L() === 'ar' ? f.ar : f.en)}</div>`).join('') : `<div class="muted">${T('مفيش حاجة لافتة.', 'Nothing notable.')}</div>`}
        <div class="auditor ${d.auditorOpinion.kind}"><b>${T('رأي مراقب الحسابات', 'Auditor\'s opinion')}</b> (${esc(d.auditor)}): ${esc(d.auditorOpinion.text_ar)}</div>
        ${!readOnly && G.career ? `<div class="buy-note">${note ? `<div class="rnote"><b>${T('تقرير مستقل', 'Independent note')}:</b> ${T('السعر المستهدف', 'Target')} <span class="num">${n(note.target, 2)}</span> (${pct(note.target / c.price - 1)}) · <b>${{ buy: T('شراء', 'Buy'), hold: T('احتفاظ', 'Hold'), sell: T('بيع', 'Sell') }[note.rating]}</b> <span class="muted small">${T('بتاريخ', 'dated')} ${digits(note.date)}</span></div>` : ''}<button class="gbtn small" id="buy-note">📘 ${T('اشتري تقرير تقييم مستقل', 'Buy an independent valuation note')} (${egp(250)})</button></div>` : ''}
      </div></div>`;
  } else if (tab === 'income') {
    body = d.bank ? `<table class="tbl2 fin"><tr><th>${T('مليون جنيه', 'EGP m')}</th>${Y}</tr>${rowM(T('صافي دخل العائد (الفوايد)', 'Net interest income'), 'netInterestIncome')}${rowM(T('دخل الأتعاب والعمولات', 'Fee income'), 'feeIncome')}${rowM(T('إجمالي دخل التشغيل', 'Operating income'), 'operatingIncome', { b: 1 })}${rowM(T('مصروفات إدارية', 'Opex'), 'opex', { neg: 1 })}${rowM(T('مخصصات خسائر ائتمان', 'Provisions'), 'provisions', { neg: 1 })}${rowM(T('الربح قبل الضرايب', 'Profit before tax'), 'pbt', { b: 1 })}${rowM(T('الضرايب', 'Tax'), 'tax', { neg: 1 })}${rowM(T('صافي الربح', 'Net income'), 'netIncome', { b: 1, sign: 1 })}<tr><td>${T('ربحية السهم (ج)', 'EPS (EGP)')}</td>${d.statements.map((y) => `<td class="num">${n(y.eps, 2)}</td>`).join('')}</tr></table>`
      : `<table class="tbl2 fin"><tr><th>${T('مليون جنيه', 'EGP m')}</th>${Y}</tr>${rowM(T('الإيرادات (المبيعات)', 'Revenue'), 'revenue', { b: 1 })}${rowM(T('تكلفة المبيعات', 'COGS'), 'cogs', { neg: 1 })}${rowM(T('مجمل الربح', 'Gross profit'), 'grossProfit', { b: 1 })}${rowM(T('مصروفات بيع وإدارية', 'SG&A'), 'sga', { neg: 1 })}${rowM('EBITDA', 'ebitda', { b: 1, sign: 1 })}${rowM(T('إهلاك واستهلاك', 'D&A'), 'da', { neg: 1 })}${rowM(T('الربح التشغيلي EBIT', 'EBIT'), 'ebit', { sign: 1 })}${rowM(T('مصروف الفوايد', 'Interest expense'), 'interest', { neg: 1 })}${rowM(T('فوايد دائنة على الكاش', 'Interest income'), 'interestIncome')}${rowM(T('الربح قبل الضرايب', 'PBT'), 'pbt', { b: 1, sign: 1 })}${rowM(T('ضريبة الدخل (٢٢٫٥٪)', 'Income tax (22.5%)'), 'tax', { neg: 1 })}${rowM(T('صافي الربح', 'Net income'), 'netIncome', { b: 1, sign: 1 })}<tr><td>${T('ربحية السهم (ج)', 'EPS')}</td>${d.statements.map((y) => `<td class="num ${cls(y.eps)}">${n(y.eps, 3)}</td>`).join('')}</tr><tr><td>${T('كوبون السهم (ج)', 'DPS')}</td>${d.statements.map((y) => `<td class="num">${n(y.dps, 2)}</td>`).join('')}</tr></table>`;
  } else if (tab === 'balance') {
    body = d.bank ? `<table class="tbl2 fin"><tr><th>${T('مليون جنيه', 'EGP m')}</th>${Y}</tr>${rowM(T('القروض للعملاء (صافي)', 'Loans (net)'), 'loans')}${rowM(T('أذون وسندات خزانة', 'T-bills & bonds'), 'tbills')}${rowM(T('إجمالي الأصول', 'Total assets'), 'totalAssets', { b: 1 })}${rowM(T('ودائع العملاء', 'Customer deposits'), 'deposits')}${rowM(T('حقوق المساهمين', 'Equity'), 'equity', { b: 1 })}<tr><td>${T('القروض/الودائع', 'Loans/deposits')}</td>${d.statements.map((y) => `<td class="num">${pctPlain(y.loansToDeposits)}</td>`).join('')}</tr></table>`
      : `<table class="tbl2 fin"><tr><th>${T('مليون جنيه', 'EGP m')}</th>${Y}</tr>${rowM(T('النقدية', 'Cash'), 'cash')}${rowM(T('العملاء (مدينون)', 'Receivables'), 'receivables')}${rowM(T('المخزون', 'Inventory'), 'inventory')}${rowM(T('أصول ثابتة وأخرى', 'Fixed & other assets'), 'fixedAssets')}${rowM(T('إجمالي الأصول', 'Total assets'), 'totalAssets', { b: 1 })}${rowM(T('الموردين (دائنون)', 'Payables'), 'payables')}${rowM(T('القروض والتسهيلات', 'Borrowings'), 'debt')}${rowM(T('التزامات أخرى', 'Other liabilities'), 'otherLiabilities')}${rowM(T('حقوق المساهمين', 'Equity'), 'equity', { b: 1, sign: 1 })}<tr><td>${T('رأس المال المدفوع', 'Paid-in capital')}</td>${d.statements.map(() => `<td class="num">${mil(d.paidCapital)}</td>`).join('')}</tr></table><p class="muted small">${T('الميزانية لازم تتوازن: الأصول = الالتزامات + حقوق المساهمين.', 'Assets = liabilities + equity.')}</p>`;
  } else if (tab === 'cash') {
    body = `<table class="tbl2 fin"><tr><th>${T('مليون جنيه', 'EGP m')}</th>${Y}</tr>${rowM(T('صافي الربح', 'Net income'), 'netIncome', { sign: 1 })}${rowM(T('التدفق من التشغيل (CFO)', 'Cash from operations'), 'cfo', { b: 1, sign: 1 })}${rowM(T('استثمارات رأسمالية (Capex)', 'Capex'), 'capex', { neg: 1 })}${rowM(T('التدفق النقدي الحر (FCF)', 'Free cash flow'), 'fcf', { b: 1, sign: 1 })}${rowM(T('توزيعات مدفوعة', 'Dividends paid'), 'dividendsPaid', { neg: 1 })}${rowM(T('صافي اقتراض/(سداد)', 'Net borrowing'), 'netBorrowing', { sign: 1 })}${rowM(T('أخرى', 'Other'), 'otherCash')}</table><p class="muted small">${T('لو صافي الربح عالي والـ CFO ضعيف سنة ورا سنة — الأرباح "على الورق" (عملاء مش بيدفعوا أو مخزون متكدس).', 'If net income is high but CFO is weak year after year, profits are "on paper".')}</p>`;
  } else if (tab === 'debt') {
    body = d.debt.length ? `<table class="tbl2"><tr><th>${T('النوع', 'Type')}</th><th>${T('المُقرض', 'Lender')}</th><th>${T('العملة', 'Ccy')}</th><th>${T('المبلغ (مليون ج)', 'Amount (EGP m)')}</th><th>${T('الفايدة', 'Rate')}</th><th>${T('الاستحقاق', 'Maturity')}</th><th>${T('الضمان', 'Security')}</th></tr>${d.debt.map((x) => `<tr class="${x.overdue ? 'bad' : ''}"><td>${esc(x.kind_ar)}${x.restructured ? ` <span class="tag bad">${T('جدولة', 'resched.')}</span>` : ''}${x.overdue ? ` <span class="tag bad">${T('متأخر', 'overdue')}</span>` : ''}</td><td>${esc(x.lender)}</td><td>${x.currency}</td><td class="num">${mil(x.amount)}</td><td class="num">${pctPlain(x.rate)}</td><td class="num">${digits(x.maturity)}</td><td>${esc(x.secured_ar)}</td></tr>`).join('')}</table><p class="muted small">${T('دين بالدولار + إيرادات بالجنيه = أي تعويم بيكبّر الدين ويضرب الأرباح بخسائر فروق عملة.', 'USD debt + EGP revenue = devaluation inflates the debt.')}</p>` : `<p>${T('مفيش ديون بنكية — الشركة ممولة بالكامل من حقوق المساهمين والكاش.', 'No bank debt.')}</p>`;
  } else if (tab === 'owners') {
    body = `<div class="own-grid"><div><h4>${T('هيكل الملكية', 'Shareholders')}</h4>${d.holders.map((h) => `<div class="own"><span>${esc(h.name_ar)}</span><div class="bar"><i style="width:${Math.round(h.pct * 100)}%"></i></div><b class="num">${pctPlain(h.pct)}</b></div>`).join('')}</div>
      <div><h4>${T('مجلس الإدارة والإدارة', 'Board & management')}</h4>${[...d.board, ...d.mgmt].map((b) => `<div class="person"><b>${esc(b.full)}</b><span class="muted">${esc(b.role_ar)}</span></div>`).join('')}</div></div>
      <p class="muted small">${T('مهم للمحقق: أسماء العائلات هنا ممكن تتكرر في ملفات العملاء اللي بيتداولوا قبل الإفصاحات.', 'Inspector tip: board family names may reappear in client files trading before disclosures.')}</p>`;
  } else if (tab === 'disc') {
    body = d.disclosures.map((x) => `<div class="disc ${x.kind}"><span class="num">${digits(x.date)}</span><b>${esc(x.title_ar)}</b><p>${esc(x.body_ar)}</p></div>`).join('');
  }
  const panel = s.panel(`<div class="sheet dossier">
    <div class="sheet-h"><h2>🗂️ ${c.symbol} — ${esc(L() === 'ar' ? c.name_ar : c.name_en)}</h2><div>${readOnly ? '' : `<button class="gbtn ghost small" id="ds-back">← ${T('الفلتر', 'Screener')}</button>`}<button class="gbtn ghost small" id="ds-x">✕</button></div></div>
    <div class="tabs2">${tabs.map(([k2, l]) => `<button class="${tab === k2 ? 'on' : ''}" data-tab="${k2}">${l}</button>`).join('')}</div>
    <div class="ds-body">${body}</div></div>`, { wide: true });
  panel.onclick = async (e) => {
    const tb = e.target.closest('[data-tab]')?.dataset.tab;
    if (tb) { G.resTab = tb; return dossierPanel(s, sym, { readOnly, companies }); }
    if (e.target.id === 'ds-back') return screenerPanel(s);
    if (e.target.id === 'ds-x') { if (readOnly) { s.closePanel(); return; } return mapScreen(); }
    if (e.target.id === 'buy-note') {
      const k = G.career;
      if (k.wallet < 250) { alert(T('رصيد البنك مش مكفي.', 'Not enough in the bank.')); return; }
      k.wallet -= 250;
      const nt = researchNote(c, d, c.price, { day: k.dayIndex });
      k.notes = k.notes || {};
      k.notes[sym] = { ...nt, date: k.date };
      save(); hud();
      dossierPanel(s, sym);
    }
  };
}

// ------------------------------------------------------------------ REGULATOR
async function regulatorScene() {
  const k = G.career;
  setScreen('regulator', regulatorScene);
  hud();
  const s = scene('regulator', 'chief', { title: T('الهيئة — إدارة الرقابة على التداول', 'Regulator — Trading Surveillance') });
  if (!k.metChief) {
    k.metChief = true; save();
    await s.say('chief', T(GX('إنت اللي بيقولوا عليه بيقرا القوائم ويفهم الشاشة؟ إحنا محتاجين مفتشين بدوام جزئي.', 'إنتي اللي بيقولوا عليها بتقرا القوائم وتفهم الشاشة؟ إحنا محتاجين مفتشين بدوام جزئي.'), 'You\'re the one who reads statements and understands the tape? We need part-time inspectors.'), 'neutral');
    await s.say('chief', T('الشغلانة: النظام الآلي بيطلّع تنبيه على سهم. إنت بتفتح الملف: الشارت، تعاملات الحسابات حساب بحساب، ملفات "اعرف عميلك"، البوستات، والإفصاحات. وتقرر: تلاعب؟ معلومات داخلية؟ ولا إنذار كاذب؟', 'The job: an automated alert fires on a stock. You open the file: chart, account-level trades, KYC files, posts and disclosures. Then you decide: manipulation? insider trading? or a false alarm?'), 'neutral');
    await s.say('chief', T('وخلي بالك: اتهام حد بريء ليه تمن. مش أي حد اشترى كتير يبقى حرامي.', 'Careful: accusing an innocent person has a cost. Not everyone who bought a lot is a crook.'), 'angry');
  }
  const opts = [{ label: T('🕵️ افتح قضية جديدة', '🕵️ Open a new case'), value: 'case' }, { label: T('📚 القضايا اللي حليتها', '📚 My cases'), value: 'hist' }, { label: T('🗺️ رجوع', '🗺️ Back'), value: 'back' }];
  const c = await s.ask(opts);
  if (c === 'back') return mapScreen();
  if (c === 'case') { G.fromCareer = true; return newCase(); }
  if (c === 'hist') {
    const h = k.cases.history;
    s.panel(`<div class="sheet paper"><div class="paper-head"><b>${T('سجل القضايا', 'Case log')}</b><span>${digits(k.cases.solved)}/${digits(k.cases.attempted)} ${T('صح', 'correct')}</span></div>
      ${h.length ? `<table class="tbl2"><tr><th>${T('التاريخ', 'Date')}</th><th>${T('السهم', 'Stock')}</th><th>${T('النوع الحقيقي', 'Truth')}</th><th>${T('الدرجة', 'Score')}</th></tr>${h.map((x) => `<tr><td class="num">${digits(x.date)}</td><td>${x.symbol}</td><td>${esc(CASE_TYPES[x.type]?.[L()] || x.type)}</td><td class="num ${x.correct ? 'up' : 'down'}">${digits(x.score)}</td></tr>`).join('')}</table>` : `<p class="muted">${T('لسه مفيش قضايا.', 'No cases yet.')}</p>`}
      <button class="gbtn" onclick="this.closest('.panel-area').className='panel-area'">${T('تمام', 'OK')}</button></div>`, { wide: true });
    const c2 = await s.ask([{ label: T('🗺️ رجوع', '🗺️ Back'), value: 'back' }, { label: T('🕵️ قضية جديدة', '🕵️ New case'), value: 'case' }]);
    if (c2 === 'case') { G.fromCareer = true; return newCase(); }
    return mapScreen();
  }
}

// ------------------------------------------------------------------ the investigation board
function newCase() {
  setScreen(G.fromCareer ? 'case' : 'case-solo', caseScreen);
  hud();
  stage().innerHTML = `<div class="loading big">🗂️ ${T('بنجهّز ملف القضية… (السوق بيتعاد تمثيله دقيقة بدقيقة)', 'Preparing the case file… (re-running the session minute by minute)')}</div>`;
  setTimeout(() => {
    const k = G.career;
    const opts = { cfg: G.cfg, seed: 'case-' + Math.floor(Math.random() * 1e9) };
    if (G.fromCareer && k) { opts.companies = k.market.companies; opts.indexLevels = k.market.indexLevels; opts.date = k.date; }
    G.caseFile = generateCase(opts);
    G.caseAns = { type: null, suspects: [], evidence: [], sanction: null };
    G.caseTab = 'brief';
    G.caseSel = null;
    G.caseResult = null;
    caseScreen();
  }, 40);
}

function caseScreen() {
  const f = G.caseFile;
  if (!f) return newCase();
  setScreen(G.fromCareer ? 'case' : 'case-solo', caseScreen);
  hud();
  const a = f.alert;
  const tabs = [['brief', '📁 ' + T('البلاغ', 'Brief')], ['chart', '📈 ' + T('حركة السهم', 'Price action')], ['accounts', '👥 ' + T('الحسابات', 'Accounts') + (G.caseAns.suspects.length ? ` (📌${digits(G.caseAns.suspects.length)})` : '')], ['social', '💬 ' + T('السوشيال والأخبار', 'Social & news')], ['company', '🏢 ' + T('الشركة', 'Company')], ['verdict', '⚖️ ' + T('القرار', 'Verdict')]];
  const tab = G.caseResult ? 'result' : G.caseTab;
  let body = '';
  const P = (m) => n(m / 1000, m < 1000 ? 3 : 2);
  if (tab === 'brief') {
    body = `<div class="memo paper">
      <div class="paper-head"><b>${T('مذكرة داخلية — سري', 'Internal memo — confidential')}</b><span class="num">${digits(f.date)}</span></div>
      <p>${T('من: المستشار عادل، رئيس الرقابة على التداول', 'From: Counselor Adel, head of surveillance')}<br>${T('إلى: المفتش', 'To: Inspector')} ${esc(G.career?.player.name || '')}</p>
      <p><b>${esc(a.rule_ar)}</b> — ${T('سهم', 'stock')} <b>${a.symbol}</b> (${esc(L() === 'ar' ? a.name_ar : a.name_en)}).</p>
      <div class="kv"><div><span>${T('السعر المرجعي', 'Reference')}</span><b class="num">${P(a.ref)}</b></div><div><span>${T('الإقفال', 'Close')}</span><b class="num ${cls(a.chg)}">${P(a.close)} (${pct(a.chg)})</b></div><div><span>${T('أعلى ارتفاع خلال اليوم', 'Max intraday rise')}</span><b class="num">${pct(a.maxUp)}</b></div><div><span>${T('أحجام التداول مقابل المعتاد', 'Volume vs normal')}</span><b class="num">${mult(a.volMultiple)}</b></div><div><span>${T('عدد الصفقات', 'Trades')}</span><b class="num">${n(a.trades)}</b></div><div><span>${T('أكبر حساب من الأحجام', 'Top account share')}</span><b class="num">${pctPlain(a.topShare)}</b></div></div>
      <p>${T('المطلوب: راجع الحركة والحسابات وملفات العملاء والسوشيال. حدد نوع المخالفة (لو موجودة)، الحسابات المتورطة، الأدلة اللي بتثبت ده، والإجراء. التقرير بيتعرض على اللجنة.', 'Review price action, accounts, KYC files and social media. Decide the violation (if any), the accounts involved, the proving evidence and the action.')}</p>
      <p class="muted small">${T('نصيحة: قارن توقيت شراء كل حساب بتوقيت البوستات والإفصاحات. وبص على الـIP والعناوين والقرابة.', 'Tip: compare each account\'s buying time with posts and disclosures. Check IPs, addresses and family links.')}</p>
    </div>`;
  } else if (tab === 'chart') {
    body = `<div class="case-chart"><canvas id="case-cv"></canvas></div>
      <div class="timeline2">${[...f.posts.filter((p) => p.symbol === a.symbol).map((p) => ({ clock: p.clock, k: 'post', txt: `${p.persona.avatar} ${p.persona.name}: ${p.text.slice(0, 90)}…` })), ...f.news.filter((x) => x.symbol === a.symbol).map((x) => ({ clock: x.clock, k: 'news', txt: `📰 ${L() === 'ar' ? x.title_ar : x.title_en}` }))].sort((x, y) => (x.clock > y.clock ? 1 : -1)).map((e) => `<div class="te ${e.k}"><span class="num">${digits(e.clock)}</span>${esc(e.txt)}</div>`).join('') || `<div class="muted">${T('مفيش بوستات أو أخبار عن السهم ده.', 'No posts or news on this stock.')}</div>`}</div>`;
  } else if (tab === 'accounts') {
    const sel = G.caseSel;
    body = `<div class="acc-grid"><div class="tbl-wrap"><table class="tbl2 hover"><tr><th></th><th>${T('كود المستثمر', 'Investor code')}</th><th>${T('اشترى', 'Bought')}</th><th>${T('باع', 'Sold')}</th><th>${T('صافي', 'Net')}</th><th>${T('متوسط شراء', 'Avg buy')}</th><th>${T('متوسط بيع', 'Avg sell')}</th><th>${T('أول/آخر صفقة', 'First/last')}</th><th>${T('من الأحجام', 'Share')}</th></tr>
      ${f.files.map((x) => `<tr data-acc="${x.code}" class="${sel === x.code ? 'sel' : ''}"><td>${G.caseAns.suspects.includes(x.code) ? '📌' : ''}</td><td class="num"><b>${digits(x.code)}</b><div class="muted small">${esc(x.kind)}</div></td><td class="num">${n(x.stats.buyQty)}</td><td class="num">${n(x.stats.sellQty)}</td><td class="num ${cls(x.stats.net)}">${n(x.stats.net)}</td><td class="num">${x.stats.avgBuy ? P(x.stats.avgBuy * 1000) : '—'}</td><td class="num">${x.stats.avgSell ? P(x.stats.avgSell * 1000) : '—'}</td><td class="num small">${digits(x.stats.first)}–${digits(x.stats.last)}</td><td class="num">${pctPlain(x.stats.share)}</td></tr>`).join('')}</table></div>
      <div class="kyc">${sel ? kycCard(f.files.find((x) => x.code === sel)) : `<div class="muted">${T('اختار حساب من الجدول عشان تفتح ملف "اعرف عميلك" وسجل تعاملاته.', 'Pick an account to open its KYC file and trade log.')}</div>`}</div></div>`;
  } else if (tab === 'social') {
    body = `<div class="soc-grid"><div><h4>💬 ${T('السوشيال', 'Social')}</h4>${f.posts.map((p) => `<div class="post2 ${p.symbol === a.symbol ? 'hl' : ''}"><div class="ph"><span>${p.persona.avatar} <b>${esc(p.persona.name)}</b> <span class="muted">${esc(p.persona.handle)} · ${digits(Number(p.persona.followers).toLocaleString('en-US'))} ${T('متابع', 'followers')}</span></span><span class="num">${digits(p.clock)}</span></div><p>${esc(p.text)}</p><div class="muted small">❤️ ${n(p.likes)} · 🔁 ${n(p.shares)}</div></div>`).join('') || '—'}</div>
      <div><h4>📰 ${T('الأخبار والإفصاحات', 'News & disclosures')}</h4>${f.news.map((x) => `<div class="news2 ${x.symbol === a.symbol ? 'hl' : ''}"><span class="num">${digits(x.clock)}</span> <b>${esc(L() === 'ar' ? x.title_ar : x.title_en)}</b><p class="muted small">${esc(x.outlet?.name_ar || '')} — ${esc(x.body_ar || '')}</p></div>`).join('') || '—'}</div></div>`;
  } else if (tab === 'company') {
    body = `<div class="own-grid"><div><h4>${T('مجلس الإدارة', 'Board')}</h4>${f.dossier.board.map((b) => `<div class="person"><b>${esc(b.full)}</b><span class="muted">${esc(b.role_ar)}</span></div>`).join('')}</div>
      <div><h4>${T('هيكل الملكية', 'Shareholders')}</h4>${f.dossier.holders.map((h) => `<div class="own"><span>${esc(h.name_ar)}</span><div class="bar"><i style="width:${Math.round(h.pct * 100)}%"></i></div><b class="num">${pctPlain(h.pct)}</b></div>`).join('')}
      <h4>${T('آخر الإفصاحات', 'Recent disclosures')}</h4>${f.dossier.disclosures.map((x) => `<div class="disc"><span class="num">${digits(x.date)}</span> <b>${esc(x.title_ar)}</b></div>`).join('')}</div></div>`;
  } else if (tab === 'verdict') {
    const A = G.caseAns;
    body = `<div class="verdict paper">
      <h3>١. ${T('إيه اللي حصل؟', 'What happened?')}</h3><div class="opts">${Object.entries(CASE_TYPES).map(([k2, v]) => `<label class="opt ${A.type === k2 ? 'on' : ''}"><input type="radio" name="vt" value="${k2}" ${A.type === k2 ? 'checked' : ''}/> ${esc(v[L()])}</label>`).join('')}</div>
      <h3>٢. ${T('الحسابات المتورطة', 'Accounts involved')}</h3><div class="opts">${f.files.map((x) => `<label class="opt small ${A.suspects.includes(x.code) ? 'on' : ''}"><input type="checkbox" name="vs" value="${x.code}" ${A.suspects.includes(x.code) ? 'checked' : ''}/> <span class="num">${digits(x.code)}</span> <span class="muted">${esc(x.name)}</span></label>`).join('')}</div>
      <h3>٣. ${T('الأدلة', 'Evidence')}</h3><div class="opts">${f.evidenceOptions.map((k2) => `<label class="opt small ${A.evidence.includes(k2) ? 'on' : ''}"><input type="checkbox" name="ve" value="${k2}" ${A.evidence.includes(k2) ? 'checked' : ''}/> ${esc(EVIDENCE[k2][L()])}</label>`).join('')}</div>
      <h3>٤. ${T('الإجراء', 'Action')}</h3><div class="opts">${Object.entries(SANCTIONS).map(([k2, v]) => `<label class="opt ${A.sanction === k2 ? 'on' : ''}"><input type="radio" name="vx" value="${k2}" ${A.sanction === k2 ? 'checked' : ''}/> ${esc(v[L()])}</label>`).join('')}</div>
      <div class="err-line" id="v-err"></div>
      <button class="gbtn gold wide" id="v-go">⚖️ ${T('ارفع التقرير للجنة', 'Submit the report')}</button></div>`;
  } else if (tab === 'result') {
    body = caseResultHtml();
  }
  stage().innerHTML = `<div class="board">
    <div class="board-head"><div><span class="case-no">${T('قضية رقم', 'Case')} ${digits(String(f.id).slice(-5))}</span><h2>🕵️ ${T('تنبيه على', 'Alert on')} ${a.symbol} — ${esc(L() === 'ar' ? a.name_ar : a.name_en)}</h2></div><div>${G.fromCareer ? `<button class="gbtn ghost small" id="cs-back">🗺️ ${T('المدينة', 'City')}</button>` : `<button class="gbtn ghost small" id="cs-menu">☰ ${T('القائمة', 'Menu')}</button>`}</div></div>
    ${G.caseResult ? '' : `<div class="tabs2 board-tabs">${tabs.map(([k2, l]) => `<button class="${tab === k2 ? 'on' : ''}" data-ct="${k2}">${l}</button>`).join('')}</div>`}
    <div class="board-body">${body}</div></div>`;
  if (tab === 'chart') drawCaseChart($('case-cv'), f);
  stage().onclick = (e) => {
    const ct = e.target.closest('[data-ct]')?.dataset.ct; if (ct) { G.caseTab = ct; return caseScreen(); }
    if (e.target.id === 'cs-back') return mapScreen();
    if (e.target.id === 'cs-menu') return menuScreen();
    const acc = e.target.closest('[data-acc]')?.dataset.acc; if (acc) { G.caseSel = acc; return caseScreen(); }
    const pin = e.target.closest('[data-pin]')?.dataset.pin;
    if (pin) { const s2 = G.caseAns.suspects; const i = s2.indexOf(pin); if (i >= 0) s2.splice(i, 1); else s2.push(pin); return caseScreen(); }
    if (e.target.id === 'v-go') return submitVerdict();
    if (e.target.id === 'r-again') return newCase();
    if (e.target.id === 'r-city') return G.fromCareer ? mapScreen() : menuScreen();
  };
  stage().onchange = (e) => {
    const A = G.caseAns;
    if (e.target.name === 'vt') A.type = e.target.value;
    if (e.target.name === 'vx') A.sanction = e.target.value;
    if (e.target.name === 'vs') { const s2 = new Set(A.suspects); e.target.checked ? s2.add(e.target.value) : s2.delete(e.target.value); A.suspects = [...s2]; }
    if (e.target.name === 've') { const s2 = new Set(A.evidence); e.target.checked ? s2.add(e.target.value) : s2.delete(e.target.value); A.evidence = [...s2]; }
    caseScreen();
  };
}

function kycCard(x) {
  const P = (m) => n(m / 1000, m < 1000 ? 3 : 2);
  const pinned = G.caseAns.suspects.includes(x.code);
  return `<div class="kyc-card paper">
    <div class="kyc-h"><div class="silh">👤</div><div><b>${esc(x.name)}</b><div class="muted small">${T('كود', 'Code')} <span class="num">${digits(x.code)}</span> · ${esc(x.kind)}</div></div><button class="gbtn small ${pinned ? 'gold' : ''}" data-pin="${x.code}">📌 ${pinned ? T('مشتبه فيه', 'Suspect') : T('علّم كمشتبه', 'Mark suspect')}</button></div>
    <table class="kv2">
      <tr><td>${T('الرقم القومي', 'National ID')}</td><td class="num">${digits(x.nid)}</td></tr>
      <tr><td>${T('الموبايل', 'Mobile')}</td><td class="num">${digits(x.phone)}</td></tr>
      <tr><td>${T('العنوان', 'Address')}</td><td>${esc(x.address)}</td></tr>
      <tr><td>${T('الوظيفة', 'Occupation')}</td><td>${esc(x.job)}</td></tr>
      <tr><td>${T('شركة السمسرة', 'Broker')}</td><td>${esc(x.broker)}</td></tr>
      <tr><td>${T('تاريخ فتح الحساب', 'Opened')}</td><td class="num">${digits(x.opened)}</td></tr>
      <tr><td>${T('آخر نشاط قبل اليوم', 'Prior activity')}</td><td>${esc(x.lastActive)}</td></tr>
      <tr><td>${T('IP/الجهاز اللي دخل منه الأوامر', 'Order-entry IP/device')}</td><td class="num">${digits(x.ip)}</td></tr>
    </table>
    ${x.notes.length ? `<div class="kyc-notes">${x.notes.map((t) => `<div>🔎 ${esc(t)}</div>`).join('')}</div>` : ''}
    <h4>${T('سجل التعاملات على السهم', 'Trades in the stock')} <span class="muted small">(${digits(x.stats.trades)} ${T('صفقة', 'trades')}${x.stats.groupTrades ? ` · ${T('منها', 'of which')} ${digits(x.stats.groupTrades)} ${T('مع حسابات نفس المجموعة', 'with same-group accounts')}` : ''})</span></h4>
    <div class="log"><table class="tbl2 small"><tr><th>⏱</th><th></th><th>${T('السعر', 'Price')}</th><th>${T('الكمية', 'Qty')}</th><th>${T('الطرف التاني', 'Counterparty')}</th></tr>${x.log.slice(0, 60).map((l) => `<tr><td class="num">${digits(l.clock)}</td><td class="${l.side === 'BUY' ? 'up' : 'down'}">${l.side === 'BUY' ? T('شراء', 'Buy') : T('بيع', 'Sell')}</td><td class="num">${P(l.price)}</td><td class="num">${n(l.qty)}</td><td class="num">${digits(l.cpCode)}</td></tr>`).join('')}</table></div>
  </div>`;
}

function drawCaseChart(cv, f) {
  if (!cv) return;
  const dpr = window.devicePixelRatio || 1;
  const W = cv.clientWidth || 700, H = cv.clientHeight || 320;
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const bars = f.bars;
  if (!bars.length) return;
  const t0 = 600, t1 = 870;
  const lo = Math.min(f.band.lower, ...bars.map((b) => b.l)), hi = Math.max(f.band.upper, ...bars.map((b) => b.h));
  const vmax = Math.max(...bars.map((b) => b.v));
  const padL = 50, padR = 10, top = 12, ph = H * 0.68, vh = H * 0.2;
  const x = (t) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
  const y = (p) => top + (1 - (p - lo) / (hi - lo || 1)) * ph;
  ctx.fillStyle = '#0d1117'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#2a3140'; ctx.lineWidth = 1; ctx.font = '11px JetBrains Mono, monospace'; ctx.fillStyle = '#8b93a7';
  for (let i = 0; i <= 4; i++) { const p = lo + (hi - lo) * i / 4; ctx.beginPath(); ctx.moveTo(padL, y(p)); ctx.lineTo(W - padR, y(p)); ctx.stroke(); ctx.fillText((p / 1000).toFixed(p < 1000 ? 3 : 2), 2, y(p) + 4); }
  for (let h = 10; h <= 14; h++) { ctx.fillText(`${h}:00`, x(h * 60) - 14, H - 4); }
  ctx.setLineDash([4, 4]); ctx.strokeStyle = '#8b93a7'; ctx.beginPath(); ctx.moveTo(padL, y(f.ref)); ctx.lineTo(W - padR, y(f.ref)); ctx.stroke(); ctx.setLineDash([]);
  for (const b of bars) { ctx.fillStyle = b.c >= b.o ? 'rgba(74,222,128,.55)' : 'rgba(248,113,113,.55)'; const bh = (b.v / vmax) * vh; ctx.fillRect(x(b.t), H - 18 - bh, Math.max(1, (W - padL) / 280), bh); }
  ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 1.8; ctx.beginPath();
  bars.forEach((b, i) => { const px = x(b.t), py = y(b.c); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }); ctx.stroke();
  const mark = (clock, color, label) => { const [hh, mm] = clock.split(':').map(Number); const t = hh * 60 + mm; ctx.strokeStyle = color; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(x(t), top); ctx.lineTo(x(t), top + ph); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = color; ctx.fillText(label, x(t) + 2, top + 10); };
  for (const p of f.posts.filter((p) => p.symbol === f.alert.symbol)) mark(p.clock, '#60a5fa', 'P');
  for (const nn of f.news.filter((p) => p.symbol === f.alert.symbol)) mark(nn.clock, '#f59e0b', 'N');
}

function submitVerdict() {
  const A = G.caseAns;
  if (!A.type || !A.sanction) { $('v-err').textContent = T('اختار نوع القضية والإجراء.', 'Pick a case type and an action.'); return; }
  const r = gradeCase(G.caseFile, A);
  G.caseResult = r;
  if (G.fromCareer && G.career) { C.recordCase(G.career, r); save(); }
  caseScreen();
}

function caseResultHtml() {
  const f = G.caseFile, r = G.caseResult, T2 = f.truth;
  const P = (m) => n(m / 1000, m < 1000 ? 3 : 2);
  const culprits = f.files.filter((x) => T2.culprits.includes(x.code));
  const lesson = {
    pump_dump: T('الشلة بتشتغل بحسابات كتير (قرايب، "ربة منزل" بدخل صغير)، من نفس الجهاز، وبتعمل صفقات بين بعضها عشان ترسم حجم وهمي. بعدين بتصرّف في المتابعين بعد بوستات التليجرام.', 'Rings use many related accounts on one device, wash-trade to paint volume, then dump on channel followers.'),
    insider: T('المعلومة الداخلية بتبان في التوقيت: حسابات نايمة قرايب أو موظفين عند أعضاء المجلس بتشتري بهدوء قبل الإفصاح بساعات — من غير ما ترفع السعر كتير.', 'Insider trading shows in timing: dormant accounts linked to board members buy quietly hours before disclosure.'),
    scalping: T('"الخبير" بيلم السهم قبل البوست بساعة، ويكتب "أنا مش داخل"، وبيبيع في متابعينه في أول نص ساعة. الدليل: توقيت الشراء والبيع حوالين البوست + إن الحساب بتاعه هو.', 'The guru buys before posting, claims not to own it, and sells into followers. Proof: timing around the post + ownership.'),
    false_alarm: T('مش كل ارتفاع بأحجام تلاعب. صندوق مؤشرات مرخص بينفذ مراجعة معلنة مسبقًا، وصانع السوق بيوازن. الاتهام هنا كان هيبقى ظلم وهيخوّف المستثمرين الأجانب.', 'Not every volume spike is manipulation: a licensed index fund executing a pre-announced review, plus the market maker.'),
  }[T2.type];
  return `<div class="result">
    <div class="stamp-big ${r.correct ? 'ok' : 'bad'}">${r.correct ? T('قرار سليم', 'CORRECT') : T('قرار خاطئ', 'WRONG')}</div>
    <div class="kv"><div><span>${T('الدرجة', 'Score')}</span><b class="num">${digits(r.score)}/١٠٠</b></div><div><span>${T('نوع القضية', 'Case type')}</span><b class="${r.typeOk ? 'up' : 'down'}">${r.typeOk ? '✓' : '✗'} ${esc(CASE_TYPES[T2.type][L()])}</b></div><div><span>${T('دقة تحديد الحسابات', 'Accounts accuracy')}</span><b class="num">${pctPlain(r.f1, 0)}</b></div><div><span>${T('الأدلة', 'Evidence')}</span><b class="num">${pctPlain(r.evScore, 0)}</b></div><div><span>${T('الإجراء الصحيح', 'Correct action')}</span><b class="${r.sanctionOk ? 'up' : 'down'}">${esc(SANCTIONS[T2.sanction][L()])}</b></div>${r.wrongful ? `<div><span>${T('أبرياء اتهمتهم', 'Innocents accused')}</span><b class="num down">${digits(r.wrongful)}</b></div>` : ''}</div>
    ${T2.story ? `<div class="story2"><h4>🎭 ${T('اللي حصل فعلًا', 'What really happened')}: ${esc(T2.story.title_ar)}</h4><div class="timeline">${T2.story.stages.map((s) => `<span><b class="num">${digits(s.clock)}</b>${esc(s.label_ar)}</span>`).join('')}</div></div>` : ''}
    ${culprits.length ? `<h4>${T('المتورطين', 'Culprits')}</h4>${culprits.map((x) => `<div class="culprit"><b>${esc(x.name)}</b> <span class="num muted">${digits(x.code)}</span> — ${T('اشترى', 'bought')} ${n(x.stats.buyQty)} ${x.stats.avgBuy ? `@ ${P(x.stats.avgBuy * 1000)}` : ''} · ${T('باع', 'sold')} ${n(x.stats.sellQty)} ${x.stats.avgSell ? `@ ${P(x.stats.avgSell * 1000)}` : ''}</div>`).join('')}<p>${T('مكسب المجموعة التقديري', 'Estimated group profit')}: <b class="num">${egp(T2.profit)}</b></p>` : ''}
    <div class="lesson">💡 ${esc(lesson)}</div>
    <p class="muted small">${T('الأدلة الصح كانت', 'The key evidence was')}: ${T2.evidence.map((e) => esc(EVIDENCE[e][L()])).join(' · ')}</p>
    <div class="row"><button class="gbtn gold" id="r-again">🕵️ ${T('قضية تانية', 'Another case')}</button><button class="gbtn ghost" id="r-city">${G.fromCareer ? '🗺️ ' + T('المدينة', 'City') : '☰ ' + T('القائمة', 'Menu')}</button></div>
  </div>`;
}

// ------------------------------------------------------------------ HOME
async function homeScene() {
  const k = G.career;
  setScreen('home', homeScene);
  hud();
  const s = scene('home', 'mom', { title: T('البيت', 'Home') });
  const r = C.rankOf(k.xp);
  const w = C.wealth(k, G.cfg);
  const res = k.results.slice(-12).reverse();
  const done = Object.values(k.missions).filter(Boolean).length;
  const wealthSeries = [k.startWealth];
  s.panel(`<div class="sheet home-sheet">
    <div class="sheet-h"><h2>🏠 ${T('ملفك', 'Your file')}</h2><button class="gbtn ghost small" id="h-x">✕</button></div>
    <div class="home-grid">
      <div class="me-card">${avatarSVG(me('happy'), 120)}<b>${esc(k.player.name)}</b><span>${esc(L() === 'ar' ? r.ar : r.en)} · <span class="num">${digits(k.xp)} XP</span></span>
        <div class="kv"><div><span>${T('الثروة الكلية', 'Total wealth')}</span><b class="num ${cls(w - k.startWealth)}">${egp(w)}</b></div><div><span>${T('العائد من البداية', 'Return since start')}</span><b class="num ${cls(w - k.startWealth)}">${pct(w / k.startWealth - 1)}</b></div><div><span>${T('جلسات اتداولت فيها', 'Sessions traded')}</span><b class="num">${digits(k.results.length)}</b></div><div><span>${T('قضايا صح', 'Cases solved')}</span><b class="num">${digits(k.cases.solved)}</b></div></div>
      </div>
      <div><h3>🎯 ${T('المهام', 'Missions')} <span class="muted num">${digits(done)}/${digits(C.MISSIONS.length)}</span></h3>${C.MISSIONS.map((m) => `<div class="mission ${k.missions[m.id] ? 'done' : ''}">${k.missions[m.id] ? '✅' : '⬜'} ${esc(L() === 'ar' ? m.ar : m.en)} <span class="num muted">+${digits(m.xp)}</span></div>`).join('')}</div>
      <div><h3>📒 ${T('اليوميات', 'Journal')}</h3><div class="journal">${k.journal.slice(-30).reverse().map((j) => `<div><span class="num muted">${digits(j.date)}</span> ${esc(L() === 'ar' ? j.ar : j.en)}</div>`).join('')}</div>
        ${res.length ? `<h3>📊 ${T('نتايج الجلسات', 'Session results')}</h3><table class="tbl2 small"><tr><th>${T('التاريخ', 'Date')}</th><th>${T('صافي', 'Net')}</th><th>${T('مصاريف', 'Fees')}</th><th>${T('تقييم', 'Grade')}</th></tr>${res.map((x) => `<tr><td class="num">${digits(x.date)}</td><td class="num ${cls(x.net)}">${n(x.net, 2)}</td><td class="num down">${n(x.fees, 2)}</td><td><b>${x.grade}</b></td></tr>`).join('')}</table>` : ''}
      </div>
    </div>
    <div class="row"><button class="gbtn" id="h-skip">😴 ${T('نام — فوّت الجلسة', 'Sleep — skip the session')}</button><button class="gbtn ghost" id="h-reset">🗑️ ${T('امسح المسيرة', 'Delete career')}</button></div>
  </div>`, { wide: true });
  void wealthSeries;
  $('h-x').onclick = () => mapScreen();
  $('h-skip').onclick = () => skipSession();
  $('h-reset').onclick = () => { if (confirm(T('تمسح المسيرة نهائيًا؟', 'Delete the career permanently?'))) { localStorage.removeItem(C.SAVE_KEY); G.career = null; menuScreen(); } };
}

// ------------------------------------------------------------------ fx helpers
function stamp(el, text) {
  const s = document.createElement('div');
  s.className = 'stamp';
  s.textContent = text;
  el.querySelector('.sheet')?.appendChild(s) || el.appendChild(s);
}
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
