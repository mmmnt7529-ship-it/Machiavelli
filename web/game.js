// Machiavelli Bourse — the game shell: title screen, character creation, the city, locations with
// characters and dialogue, the paperwork, research house, bank, café, home, and the inspector's
// investigation board. The trading terminal (app.js) is one screen inside this world.

import * as Term from './app.js';
import { pxAvatar, mountScene, mountMap, mountTitle, logoSVG, idCardHTML, SKINS, HAIR_COLORS, OUTFITS, HAIR_M, HAIR_F } from './pixel.js';
import { NPC, LOCATIONS, npcOf } from './cast.js';
import * as Snd from './sound.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/story.js';
import * as D from '../src/career/deep.js';
import * as A from '../src/career/assets.js';
import * as Gr from '../src/career/groups.js';
import * as Fb from '../src/career/fbpage.js';
import * as Pk from '../src/career/picks.js';
import { GLOBAL_LABELS, chg as gchg } from '../src/career/world.js';
import { MarketSim } from '../src/engine/market.js';
import { COMPANIES, PRIOR_INDEX_LEVELS } from '../src/content/companies.js';
import { buildReport } from '../src/engine/report.js';
import { generateCase, gradeCase, CASE_TYPES, SANCTIONS, EVIDENCE } from '../src/career/detective.js';
import { dossier, ratios, flags as dossierFlags, RATIO_HELP, SCREENS, researchNote, FISCAL_YEARS } from '../src/content/financials.js';
import { Account } from '../src/engine/account.js';
import { drawChart } from './chart.js';
import * as Dom from './domino.js';
import * as Cine from './cinema.js';
import { DOWNLOAD_URL, COMMUNITY_URL, FB_PAGE_URL, FB_GROUPS_SEARCH } from './links.js';
import { BUILD, UPDATE_URL } from './version.js';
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
/** Pixel portrait (img). crop 'face' for small avatars. */
const ava = (av, size, opts = {}) => pxAvatar(av, size, opts);
const sfx = (k, ...a) => { try { Snd.sfx[k]?.(...a); } catch { /* audio is optional */ } };

// ------------------------------------------------------------------ boot
Term.ready.then((cfg) => {
  G.cfg = cfg;
  G.career = C.loadCareer(localStorage);
  if (G.career) { S.initStory(G.career); save(); }
  Term.onLang(() => { if (!document.body.classList.contains('in-terminal')) rerender(); });
  initBackNav();
  // sound: browsers allow audio only after a gesture; every button clicks
  const unlock = () => { Snd.unlock(); window.removeEventListener('pointerdown', unlock); };
  window.addEventListener('pointerdown', unlock);
  document.addEventListener('click', (e) => { if (e.target.closest('button, .map-spot, [data-act], [data-loc]')) sfx('click'); }, true);
  window.addEventListener('mb-sfx', (e) => sfx(e.detail));
  menuScreen();
  checkUpdate();
});

function save() { if (G.career) C.saveCareer(G.career, localStorage); }
function show() { $('game').classList.remove('hidden'); }
function stage() { return $('g-stage'); }
function rerender() { (G.rerender || menuScreen)(); }
function setScreen(name, fn) {
  G.screen = name; G.rerender = fn; G.token++; G.busy = null; show();
  const st = stage(); st.onclick = st.onchange = st.oninput = st.onkeydown = null; st.scrollTop = 0;
}


// ------------------------------------------------------------------ one "back" for everything
// The Android back button (the APK calls window.mbBack()), the browser back button, Esc and the ✕ on
// every panel all go one step back: dialog → phone → panel → location → city → menu.
const BACK_TEXT = /^(🗺️\s*)?(رجوع|ارجع|اطوي|كفاية|Back|Fold|Enough)/;
function panelBackButton(pa) {
  const btns = [...pa.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent !== null && !b.classList.contains('panel-x'));
  return btns.find((b) => /(^|-)(close|back|x|done|cancel)$/i.test(b.id)) || btns.find((b) => BACK_TEXT.test(b.textContent.trim()));
}
/** May the player leave what they are doing? (a domino game in progress costs the stake) */
async function leaveOk() {
  if (!G.busy) return true;
  const ok = await Term.askBox(G.busy.msg, { ok: T('أيوه، اخرج', 'Leave'), cancel: T('أكمّل', 'Stay'), danger: true });
  if (ok) { G.busy.onLeave?.(); G.busy = null; }
  return ok;
}
async function goBack() {
  const ask = document.querySelector('.mb-ask');
  if (ask) { (ask.querySelector('[data-a="0"]') || ask.querySelector('[data-a="1"]'))?.click(); return true; }
  const ov = document.querySelector('.g-overlay');
  if (ov) { const b = ov.querySelector('[data-x="1"], [data-x]') || ov.querySelector('button'); if (b) b.click(); else ov.remove(); return true; }
  if (document.getElementById('phone-ov')) {
    if (G.phoneTab === 'groups' && G.grpOpen) { G.grpOpen = null; openPhone('groups'); return true; }
    if (G.phoneTab === 'chats' && document.querySelector('#phone-ov [data-back]')) { openPhone('chats'); return true; }
    closePhone(); return true;
  }
  if (document.body.classList.contains('in-terminal')) { document.getElementById('btn-exit')?.click(); return true; }
  const pa = document.querySelector('#sc-panel.on');
  if (pa) {
    if (!(await leaveOk())) return true;
    const b = panelBackButton(pa);
    if (b) b.click(); else { $('sc-back')?.click(); }
    return true;
  }
  if (G.screen === 'menu') return false;
  if (!(await leaveOk())) return true;
  if (G.screen === 'map' || !G.career) { menuScreen(); return true; }
  sfx('door'); mapScreen(); return true;
}
// ------------------------------------------------------------------ forced update
// Every copy asks update.json (on GitHub) for the latest build. If there is a newer one, the game locks
// behind an "update now" screen. The newest build seen is remembered, so going offline doesn't unlock it.
const LATEST_KEY = 'machiavelli.latest.v1';
function updateLock(info) {
  if (document.getElementById('upd-ov')) return;
  const o = document.createElement('div');
  o.id = 'upd-ov'; o.className = 'g-overlay upd-ov';
  const url = info.url || DOWNLOAD_URL;
  o.innerHTML = `<div class="g-ov-card upd-card"><div class="upd-ic">⬆️</div><h2>${T('لازم تحدّث اللعبة', 'Update required')}</h2>
    <p>${esc(info.message || T('نزلت نسخة جديدة من ميكافيلي البورصة. النسخة دي قديمة ومش هتشتغل.', 'A new version is out. This copy is outdated.'))}</p>
    <ol class="upd-steps"><li>${T('دوس "نزّل التحديث" تحت.', 'Tap "Download the update".')}</li><li>${T('امسح النسخة القديمة من الموبايل (لو الموبايل قالك "لم يتم التثبيت").', 'Uninstall the old app if the phone refuses.')}</li><li>${T('ثبّت الملف الجديد وافتحه.', 'Install the new file and open it.')}</li></ol>
    ${url ? `<a class="gbtn gold wide" href="${esc(url)}" target="_blank" rel="noopener">📥 ${T('نزّل التحديث', 'Download the update')}</a>` : ''}
    ${info.web ? `<a class="gbtn wide" href="${esc(info.web)}" target="_blank" rel="noopener">🌐 ${T('أو العب من المتصفح على طول', 'Or play in the browser')}</a>` : ''}
    <small class="muted">${T('نسختك', 'Your build')} <span class="num">${digits(BUILD)}</span> · ${T('الأحدث', 'Latest')} <span class="num">${digits(info.build)}</span></small></div>`;
  document.body.appendChild(o);
}
async function checkUpdate() {
  try { const known = JSON.parse(localStorage.getItem(LATEST_KEY) || 'null'); if (known && known.build > BUILD) updateLock(known); } catch { /* no storage */ }
  if (!UPDATE_URL) return;
  try {
    const r = await fetch(`${UPDATE_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return;
    const info = await r.json();
    if (!(Number(info.build) > 0)) return;
    try { localStorage.setItem(LATEST_KEY, JSON.stringify(info)); } catch { /* no storage */ }
    if (info.build > BUILD) updateLock(info);
    else document.getElementById('upd-ov')?.remove();
  } catch { /* offline, or the page isn't allowed to reach GitHub: keep playing */ }
}
function initBackNav() {
  window.mbBack = () => { const quick = G.screen !== 'menu' || document.querySelector('.mb-ask, .g-overlay, #phone-ov'); goBack(); return !!quick; };
  try {
    history.replaceState({ mb: 0 }, '');
    history.pushState({ mb: 1 }, '');
    window.addEventListener('popstate', async () => {
      const handled = await goBack();
      if (handled || G.screen !== 'menu') history.pushState({ mb: 1 }, '');
    });
  } catch { /* sandboxed frames may refuse history */ }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); goBack(); } });
  // a ✕ on every panel, wherever it was opened
  document.addEventListener('click', (e) => { if (e.target.closest('.panel-x')) { e.preventDefault(); e.stopPropagation(); goBack(); } }, true);
}

// ------------------------------------------------------------------ HUD
function soundBtns() {
  return `<button class="gbtn ghost small icon" data-act="mute" title="${T('الصوت', 'Sound')}">${Snd.isMuted() ? '🔇' : '🔊'}</button><button class="gbtn ghost small icon ${Snd.isMusicOn() ? '' : 'off'}" data-act="music" title="${T('الموسيقى', 'Music')}">🎵</button>`;
}
function hud() {
  const k = G.career;
  const langBtn = `<button class="gbtn ghost small" data-act="lang">${L() === 'ar' ? 'EN' : 'ع'}</button><button class="gbtn ghost small" data-act="nums">${Term.getLang().nums === 'ar' ? '123' : '١٢٣'}</button>`;
  const brand = `<div class="hud-brand" data-act="menu">${logoSVG({ size: 30, fg: '#f4efe4', cls: 'hud-logo' })}<span>${T('ميكافيلي البورصة', 'Machiavelli Bourse')}</span></div>`;
  if (!k || ['menu', 'create', 'case-solo', 'gallery', 'daily'].includes(G.screen)) {
    $('g-hud').innerHTML = `${brand}<div class="hud-r">${soundBtns()}${G.screen !== 'menu' ? `<button class="gbtn ghost small" data-act="menu">☰ ${T('القائمة', 'Menu')}</button>` : ''}${langBtn}</div>`;
  } else {
    const r = C.rankOf(k.xp);
    const prog = r.next ? (k.xp - r.xp) / (r.next.xp - r.xp) : 1;
    const w = C.wealth(k, G.cfg);
    const cp = S.chapterProgress(k, G.cfg);
    const unread = k.phone?.unread || 0;
    $('g-hud').innerHTML = `
      <div class="hud-me" data-act="home">${ava(k.player.avatar, 46, { crop: 'face', cls: 'hud-face' })}<div><div class="hud-name">${esc(k.player.name)}</div><div class="hud-rank">${esc(L() === 'ar' ? r.ar : r.en)} <span class="xpbar"><i style="width:${Math.round(prog * 100)}%"></i></span></div></div></div>
      <button class="hud-chapter" data-act="chapter" title="${esc(L() === 'ar' ? cp.goal_ar : cp.goal_en)}"><small>${cp.done ? '★' : T('المرحلة', 'Ch.') + ' ' + digits(cp.ch)}</small><b>${esc(L() === 'ar' ? cp.title.ar : cp.title.en)}</b><span class="chbar"><i style="width:${Math.round((cp.pct || 0) * 100)}%"></i></span></button>
      <div class="hud-stats">
        <div><span>${T('الثروة', 'Wealth')}</span><b class="num ${cls(w - k.startWealth)}">${egp(w)}</b></div>
        <div class="hide-s"><span>${T('البنك', 'Bank')}</span><b class="num">${egp(k.wallet)}</b></div>
        <div class="hide-s"><span>${T('الجلسة', 'Session')}</span><b class="num">${digits(k.date.slice(5))} · ${weekday(k.date)}</b></div>
      </div>
      <div class="hud-r">
        <button class="gbtn small phone-btn ${unread ? 'ring' : ''}" data-act="phone">📱${unread ? `<i class="badge">${digits(Math.min(99, unread))}</i>` : ''}</button>
        <button class="gbtn ghost small" data-act="map">🗺️<span class="hide-s"> ${T('المدينة', 'City')}</span></button>
        ${soundBtns()}<button class="gbtn ghost small" data-act="menu">☰</button>${langBtn}</div>`;
  }
  $('g-hud').onclick = async (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (['menu', 'map', 'home', 'lang'].includes(a) && !(await leaveOk())) return;
    if (a === 'lang') Term.setLang(L() === 'ar' ? 'en' : 'ar');
    if (a === 'nums') Term.setLang(null, Term.getLang().nums === 'ar' ? 'en' : 'ar');
    if (a === 'menu') menuScreen();
    if (a === 'map') mapScreen();
    if (a === 'home') location('home');
    if (a === 'phone') openPhone();
    if (a === 'chapter') chapterCard(G.career.story.chapter, { info: true });
    if (a === 'mute') { Snd.setMuted(!Snd.isMuted()); hud(); }
    if (a === 'music') { Snd.setMusic(!Snd.isMusicOn()); hud(); }
  };
}
function weekday(d) {
  const i = new Date(d + 'T12:00:00Z').getUTCDay();
  return (L() === 'ar' ? ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])[i];
}

// ------------------------------------------------------------------ title screen
const today = () => new Date().toISOString().slice(0, 10);
function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}
const BEST_KEY = 'machiavelli.best.v1';
function bests() { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch { return {}; } }
function setBest(key, score) { const b = bests(); if (!(b[key] >= score)) { b[key] = score; localStorage.setItem(BEST_KEY, JSON.stringify(b)); return true; } return false; }

function menuScreen() {
  setScreen('menu', menuScreen);
  hud();
  Snd.ambience('none'); Snd.music('title');
  const k = G.career;
  const gal = S.endingsGallery(localStorage);
  const nEnd = Object.keys(S.ENDINGS).length, got = Object.keys(gal).length;
  const b = bests();
  const dKey = 'daily:' + today(), wKey = 'week:' + isoWeek();
  stage().innerHTML = `
    <div class="title-screen">
      <div class="title-bg" id="title-bg"></div>
      <div class="title-card">
        <div class="title-logo">${logoSVG({ size: 112, fg: '#f4efe4', cls: 'logo-main' })}</div>
        <h1>${T('ميكافيلي البورصة', 'Machiavelli Bourse')}</h1>
        <p class="tagline">${T('السوق مش أرقام… السوق ناس. اتعلم تقرأهم قبل ما يقروك.', 'The market isn\'t numbers… it\'s people. Learn to read them before they read you.')}</p>
        <div class="menu-btns">
          ${k ? `<button class="mbtn gold" data-m="continue"><b>▶ ${T('كمّل المسيرة', 'Continue career')}</b><small>${esc(k.player.name)} · ${T('المرحلة', 'Chapter')} ${digits(k.story?.chapter || 1)}${k.story?.path ? ' · ' + esc(S.PATHS[k.story.path][L()]) : ''} · ${egp(C.wealth(k, G.cfg))}</small></button>` : ''}
          <button class="mbtn ${k ? '' : 'gold'}" data-m="new"><b>✦ ${T('مسيرة جديدة', 'New career')}</b><small>${T('٥ مراحل · ٣ طرق (مستثمر · نجم · محقق) · أكتر من ٣٠ نهاية حسب دماغك', '5 chapters · 3 paths (investor · star · inspector) · 30+ endings shaped by your mind')}</small></button>
          <div class="mbtn-row">
            <button class="mbtn small" data-m="daily"><b>📅 ${T('تحدي النهارده', 'Daily challenge')}</b><small>${T('نفس السوق لكل اللاعبين النهارده', 'Same market for everyone today')}${b[dKey] != null ? ` · ${T('أحسن', 'best')} <span class="num">${digits(b[dKey])}</span>` : ''}</small></button>
            <button class="mbtn small" data-m="weekly"><b>🗂️ ${T('قضية الأسبوع', 'Case of the week')}</b><small>${digits(isoWeek())}${b[wKey] != null ? ` · ${T('أحسن', 'best')} <span class="num">${digits(b[wKey])}</span>` : ''}</small></button>
          </div>
          <div class="mbtn-row">
            <button class="mbtn small" data-m="case"><b>🕵️ ${T('قضية عشوائية', 'Random case')}</b><small>${T('اكشف التلاعب حساب بحساب', 'Expose manipulation account by account')}</small></button>
            <button class="mbtn small" data-m="quick"><b>⚡ ${T('يوم تداول حر', 'Free trading day')}</b><small>${T('الشاشة على طول', 'Straight to the screen')}</small></button>
          </div>
          <button class="mbtn small" data-m="gallery"><b>🏆 ${T('معرض النهايات', 'Endings gallery')}</b><small><span class="num">${digits(got)}/${digits(nEnd)}</span> ${T('نهاية اتفتحت', 'endings unlocked')}</small></button>
          ${DOWNLOAD_URL || COMMUNITY_URL || FB_PAGE_URL ? `<div class="mbtn-row">${DOWNLOAD_URL ? `<a class="mbtn small" href="${esc(DOWNLOAD_URL)}" target="_blank" rel="noopener"><b>📥 ${T('حمّل اللعبة', 'Download the game')}</b><small>${T('تشتغل من غير نت على الكمبيوتر والموبايل', 'Runs offline on desktop and mobile')}</small></a>` : ''}${FB_PAGE_URL ? `<a class="mbtn small" href="${esc(FB_PAGE_URL)}" target="_blank" rel="noopener"><b>📘 ${T('صفحتنا على فيسبوك', 'Our Facebook page')}</b><small>${T('لايك وفولو وكومنت وكود الأسبوع = فلوس في اللعبة 🎁', 'Like, follow, comment, weekly code = in-game money 🎁')}</small></a>` : ''}${COMMUNITY_URL ? `<a class="mbtn small" href="${esc(COMMUNITY_URL)}" target="_blank" rel="noopener"><b>👥 ${T('جروب اللعبة', 'Game community')}</b><small>${T('البورصة المصرية مع ميكافيلي البورصة', 'The official group')}</small></a>` : ''}</div>` : ''}
        </div>
        <p class="disclaimer">${T('لعبة تعليمية. كل الشركات والأشخاص والسماسرة والبنوك والصفحات والجرايد خيالية. الأرقام التنظيمية للتوضيح ولازم تتراجع على القواعد الحالية. مش نصيحة استثمار.', 'Educational game. All companies, people, brokers, banks, pages and newspapers are fictional. Regulatory numbers are illustrative and must be verified. Not investment advice.')}</p>
      </div>
    </div>`;
  mountTitle($('title-bg'), { quotes: tapeQuotes() });
  stage().onclick = (e) => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'continue') { sfx('door'); mapScreen(); }
    if (m === 'new') { if (!k) createScreen(); else Term.askBox(T('هتبدأ مسيرة جديدة مكان الحالية. متأكد؟', 'This replaces your current career. Sure?'), { ok: T('مسيرة جديدة', 'New career'), danger: true }).then((y) => y && createScreen()); }
    if (m === 'case') { G.fromCareer = false; G.caseSeed = null; newCase(); }
    if (m === 'weekly') { G.fromCareer = false; G.caseSeed = 'week-' + isoWeek(); newCase(); }
    if (m === 'daily') dailyIntro();
    if (m === 'gallery') galleryScreen();
    if (m === 'quick') { Snd.stopMusic(); $('game').classList.add('hidden'); Term.openQuick({ onExit: () => menuScreen() }); }
  };
}
function tapeQuotes() {
  const k = G.career;
  if (!k) return [];
  return k.market.companies.slice(0, 14).map((c) => { const h = k.market.history[c.symbol] || []; const p = h.at(-2) || c.price; return { s: c.symbol, p: c.price < 1 ? c.price.toFixed(3) : c.price.toFixed(2), ch: (c.price / p - 1) * 100 }; });
}

// ------------------------------------------------------------------ endings gallery
function galleryScreen() {
  setScreen('gallery', galleryScreen);
  hud();
  const gal = S.endingsGallery(localStorage);
  const groups = [[1, T('المرحلة ١ — الجرس الأول', 'Ch.1 — The First Bell')], [2, T('المرحلة ٢ — جروب الـVIP', 'Ch.2 — The VIP Group')], [4, T('المرحلة ٤ — الاختبار الكبير', 'Ch.4 — The Big Test')], [5, T('الخاتمة', 'Finale')], [0, T('نهاية مبكرة', 'Early end')]];
  stage().innerHTML = `<div class="gallery"><h2>🏆 ${T('معرض النهايات', 'Endings gallery')}</h2><p class="muted">${T('كل نهاية بتتفتح حسب قراراتك وتداولك وأخلاقك. النهايات بتتحفظ حتى لو بدأت مسيرة جديدة.', 'Every ending depends on your choices, trading and ethics. Unlocked endings persist across careers.')}</p>
    ${groups.map(([ch, title]) => `<h3>${title}</h3><div class="end-grid">${Object.entries(S.ENDINGS).filter(([, e]) => e.ch === ch).map(([id, e]) => { const got = gal[id]; return `<div class="end-card ${got ? 'got' : 'locked'} ${e.path ? 'p-' + e.path : ''}"><div class="end-ic">${got ? e.icon : '❔'}</div><b>${got ? esc(e[L()]) : '???'}</b>${e.path ? `<span class="tag">${S.PATHS[e.path].icon} ${esc(S.PATHS[e.path][L()])}</span>` : ''}<p>${got ? esc(L() === 'ar' ? e.ep_ar : e.ep_en) : T('لسه متفتحتش…', 'Not unlocked yet…')}</p>${got ? `<small class="num muted">${digits(got.at)}</small>` : ''}</div>`; }).join('')}</div>`).join('')}
    <button class="gbtn" id="gal-back">☰ ${T('القائمة', 'Menu')}</button></div>`;
  $('gal-back').onclick = () => menuScreen();
}

// ------------------------------------------------------------------ the daily challenge
const DAILY_SCEN = ['normal', 'normal', 'black_day', 'euphoria', 'normal'];
function dailyIntro() {
  setScreen('daily', dailyIntro);
  hud();
  const d = today();
  const seed = 'daily-' + d;
  let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const scen = DAILY_SCEN[h % DAILY_SCEN.length];
  const best = bests()['daily:' + d];
  stage().innerHTML = `<div class="daily paper sheet"><h2>📅 ${T('تحدي النهارده', 'Today\'s challenge')} — <span class="num">${digits(d)}</span></h2>
    <p>${T('كل اللاعبين بيلعبوا نفس السوق النهارده: نفس الأسهم ونفس الشلل ونفس الإشاعات. معاك ١٠٠٬٠٠٠ ج في حساب جاهز. النتيجة = تقييم اليوم من ١٠٠ (ربح + انضباط + فهم).', 'Everyone plays the same market today: same stocks, crews and rumors. You get EGP 100,000. Score = the day\'s grade out of 100 (profit + discipline + insight).')}</p>
    <p class="muted">${T('نوع اليوم مخفي لحد ما تدخل… بس اقرا الأخبار كويس.', 'The day type is hidden until you enter… read the news carefully.')}</p>
    ${best != null ? `<p>${T('أحسن نتيجة ليك النهارده', 'Your best today')}: <b class="num">${digits(best)}</b>/١٠٠</p>` : ''}
    <div class="row"><button class="gbtn gold" id="dl-go">🔔 ${T('ادخل الجلسة', 'Enter the session')}</button><button class="gbtn ghost" id="dl-back">☰ ${T('القائمة', 'Menu')}</button></div></div>`;
  $('dl-back').onclick = () => menuScreen();
  $('dl-go').onclick = () => {
    const sim = new MarketSim({ cfg: G.cfg, companies: COMPANIES, priorIndexLevels: PRIOR_INDEX_LEVELS, date: d, scenario: scen, brokerId: G.cfg.brokers[0].id, startCash: 100000, seed, useMargin: false });
    Snd.stopMusic(); Snd.ambience('floor');
    $('game').classList.add('hidden');
    Term.openSession(sim, {
      title: T(`📅 تحدي ${digits(d)}`, `📅 Challenge ${d}`),
      onDone: (done) => {
        const r = buildReport(done);
        const sc = r.scores.overall;
        const tradedAny = done.playerFills.length > 0;
        const rec = tradedAny && setBest('daily:' + d, sc);
        setScreen('daily', dailyIntro); hud(); Snd.ambience('none');
        sfx(rec ? 'levelUp' : 'paper');
        stage().innerHTML = `<div class="daily paper sheet"><h2>📅 ${T('نتيجة التحدي', 'Challenge result')}</h2>
          <div class="kv"><div><span>${T('التقييم', 'Score')}</span><b class="num">${digits(sc)}/١٠٠ (${r.scores.grade})</b></div><div><span>${T('صافي الربح', 'Net P&L')}</span><b class="num ${cls(r.summary.net)}">${egp(r.summary.net, 2)}</b></div><div><span>${T('الانضباط', 'Discipline')}</span><b class="num">${digits(r.scores.discipline)}</b></div><div><span>${T('الفهم', 'Insight')}</span><b class="num">${digits(r.scores.insight)}</b></div></div>
          ${rec ? `<p class="up">🏅 ${T('رقم قياسي جديد ليك النهارده!', 'New personal best today!')}</p>` : ''}
          ${!tradedAny ? `<p class="warn-line">${T('ماتداولتش خالص — النتيجة مش بتتحسب في التحدي. التحدي إنك تتداول صح، مش إنك تهرب.', 'No trades — the score doesn\'t count. The challenge is to trade well, not to hide.')}</p>` : ''}
          <p class="muted">${T('ارجع بكرة: تحدي جديد كل يوم.', 'Come back tomorrow: a new challenge every day.')}</p>
          <div class="row"><button class="gbtn gold" id="dl-again">↻ ${T('حاول تاني', 'Try again')}</button><button class="gbtn ghost" id="dl-back">☰ ${T('القائمة', 'Menu')}</button></div></div>`;
        $('dl-back').onclick = () => menuScreen();
        $('dl-again').onclick = () => dailyIntro();
      },
    });
  };
}

// ------------------------------------------------------------------ character creation
function createScreen() {
  const st = G.create || (G.create = { name: '', gender: 'm', skin: 1, hair: 'short', hairColor: 0, outfit: 0, glasses: false, hijab: false, beard: null, background: 'employee', difficulty: 'normal' });
  if (!st.difficulty) st.difficulty = 'normal';
  setScreen('create', createScreen);
  hud();
  const hairs = st.gender === 'm' ? HAIR_M : HAIR_F;
  if (!hairs.includes(st.hair)) st.hair = hairs[0];
  const sw = (key, arr, isColor = true) => arr.map((v, i) => `<button class="sw ${st[key] === i ? 'on' : ''}" data-k="${key}" data-v="${i}" ${isColor ? `style="background:${v}"` : ''}>${isColor ? '' : v}</button>`).join('');
  const av = { ...st, mood: 'happy' };
  stage().innerHTML = `
    <div class="create">
      <div class="create-preview">
        <div class="spot">${ava(av, 220, { cls: 'big' })}</div>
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
        <div class="bg-cards">${Object.entries(C.BACKGROUNDS).map(([id, b]) => `<button class="bgc ${st.background === id ? 'on' : ''}" data-bg="${id}"><b>${esc(L() === 'ar' ? b.ar : b.en)}</b><span class="num">${egp(Math.round(b.wallet * (D.DIFFICULTY[st.difficulty]?.wallet ?? 1)))}</span></button>`).join('')}</div>
        <h3>${T('مستوى الصعوبة', 'Difficulty')}</h3>
        <div class="bg-cards diff-cards">${Object.entries(D.DIFFICULTY).map(([id, d]) => `<button class="bgc ${st.difficulty === id ? 'on' : ''}" data-diff="${id}"><b>${esc(L() === 'ar' ? d.ar : d.en)}</b><span class="small">${esc(d.desc_ar)}</span></button>`).join('')}</div>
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
    else if (b.dataset.diff) st.difficulty = b.dataset.diff;
    else if (b.id === 'c-go') {
      if (!st.name.trim()) { $('c-name').focus(); $('c-name').classList.add('err'); return; }
      const avatar = { gender: st.gender, skin: st.skin, hair: st.hair, hairColor: st.hairColor, outfit: st.outfit, glasses: st.glasses, hijab: st.hijab, beard: st.beard };
      G.career = C.newCareer({ cfg: G.cfg, name: st.name.trim(), gender: st.gender, avatar, background: st.background, difficulty: st.difficulty, startDate: new Date().toISOString().slice(0, 10) });
      S.initStory(G.career);
      save();
      sfx('levelUp');
      introScene();
      return;
    } else return;
    createScreen();
  };
}
function hairName(h) { return { short: T('قصير', 'Short'), side: T('جنب', 'Side part'), curly: T('كيرلي', 'Curly'), bald: T('أصلع', 'Bald'), buzz: T('زيرو', 'Buzz'), long: T('طويل', 'Long'), bob: T('بوب', 'Bob'), bun: T('كعكة', 'Bun'), curly_long: T('كيرلي طويل', 'Long curly') }[h]; }

// ------------------------------------------------------------------ scenes & dialogue
function me(mood = 'neutral') { return { ...G.career.player.avatar, mood }; }
/** Voice pitch per character, so every NPC "sounds" different. */
const PITCH = { me: 330, uncle: 170, clerk: 420, dealer: 240, teller: 260, analyst: 380, chief: 160, waiter: 210, young: 300, mom: 400, dad: 180, sister: 460, captain: 220, guru: 250, nour: 390, kiosk: 190, coworker: 280, shadow: 140, host: 440 };
/** Render a location scene with an NPC; returns helpers bound to this scene. */
function scene(loc, npcKey, { title, night = false } = {}) {
  const tok = G.token;
  const npc = NPC[npcKey];
  const lc = LOCATIONS[loc];
  stage().innerHTML = `
    <div class="scene loc-${loc} ${night ? 'night' : ''}" id="sc-root">
      <div class="scene-title">${lc?.icon || ''} ${esc(title || (lc ? lc[L()] : ''))}</div>
      <button class="gbtn ghost small scene-back" id="sc-back">🗺️ ${T('رجوع للمدينة', 'Back to city')}</button>
      <div class="panel-area" id="sc-panel"></div>
      <div class="dlg hidden" id="sc-dlg"><div class="who" id="sc-who"></div><div class="txt" id="sc-txt"></div><div class="choices" id="sc-ch"></div><div class="next" id="sc-next">▼</div></div>
    </div>`;
  const px = mountScene($('sc-root'), loc, { npc: npc ? { ...npc.av } : null, me: me(), night, quotes: tapeQuotes(), rtl: L() === 'ar' });
  Snd.ambience(lc?.amb || 'none');
  $('sc-back').onclick = async () => { if (!(await leaveOk())) return; sfx('door'); mapScreen(); };
  const alive = () => tok === G.token;
  const setMood = (who, mood) => px.setMood(who === 'me' ? 'me' : 'npc', mood);
  const say = (who, text, mood) => new Promise((resolve) => {
    if (!alive()) return;
    const pa = $('sc-panel'); if (pa) { pa.className = 'panel-area'; pa.innerHTML = ''; }
    const box = $('sc-dlg');
    box.classList.remove('hidden');
    $('sc-ch').innerHTML = '';
    const speaker = who === 'me' ? G.career.player.name : (NPC[who] ? NPC[who][L() === 'ar' ? 'name_ar' : 'name_en'] : who);
    $('sc-who').innerHTML = `${who !== 'me' && NPC[who] ? ava(NPC[who].av, 34, { crop: 'face', cls: 'who-face' }) : who === 'me' ? ava(me(), 34, { crop: 'face', cls: 'who-face' }) : ''}<span>${esc(speaker)}</span>`;
    box.classList.toggle('mine', who === 'me');
    if (who !== 'me' && NPC[who] && who !== npcKey) px.setNpc({ ...NPC[who].av }, mood);
    px.setSpeaker(who === 'me' ? 'me' : 'npc');
    if (mood) setMood(who === 'me' ? 'me' : 'npc', mood);
    px.setTalking(true);
    const el = $('sc-txt');
    let i = 0;
    const full = text;
    el.textContent = '';
    $('sc-next').classList.add('hidden');
    const pitch = PITCH[who] || 300;
    const done = () => { px.setTalking(false); $('sc-next').classList.remove('hidden'); };
    let timer = setInterval(() => {
      if (!alive()) { clearInterval(timer); return; }
      i += 2;
      el.textContent = full.slice(0, i);
      if (i % 6 === 0 && full[i] !== ' ') sfx('blip', pitch);
      if (i >= full.length) { clearInterval(timer); timer = null; done(); }
    }, 18);
    box.onclick = () => {
      if (timer) { clearInterval(timer); timer = null; el.textContent = full; done(); return; }
      box.onclick = null;
      resolve();
    };
  });
  const ask = (options) => new Promise((resolve) => {
    if (!alive()) return;
    const box = $('sc-dlg');
    box.classList.remove('hidden');
    $('sc-next').classList.add('hidden');
    px.setSpeaker('me'); px.setTalking(false);
    box.onclick = null;
    $('sc-ch').innerHTML = options.map((o, i) => `<button class="choice" data-i="${i}">${esc(o.label)}</button>`).join('');
    $('sc-ch').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; e.stopPropagation(); $('sc-ch').innerHTML = ''; resolve(options[Number(b.dataset.i)].value); };
  });
  const hideDlg = () => { $('sc-dlg')?.classList.add('hidden'); px.setTalking(false); };
  const panel = (html, { wide = false } = {}) => { const p = $('sc-panel'); p.oninput = p.onclick = p.onchange = null; p.className = 'panel-area on' + (wide ? ' wide' : ''); p.innerHTML = `<button class="panel-x" aria-label="close" title="${T('رجوع', 'Back')}">✕</button>` + html; hideDlg(); sfx('paper'); return p; };
  const closePanel = () => { const p = $('sc-panel'); p.className = 'panel-area'; p.innerHTML = ''; };
  return { say, ask, panel, closePanel, alive, setMood, hideDlg, px };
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
  if (k.paperSeen !== k.date) b.kiosk = 1;
  if ((k.newMissions || []).length || (k.story.chapter === 3 && !k.story.path)) b.home = 1;
  if (k.story.path === 'inspector' && k.story.flags.bigCase && !k.story.flags.bigCaseDone) b.regulator = 1;
  if (k.story.path === 'star' && k.story.flags.tvDay !== k.dayIndex && k.social.followers >= 1000) b.studio = 1;
  return b;
}
function studioOpen(k) { return k.story.path === 'star' || k.social.followers >= 2000; }
function mapScreen(opts = {}) {
  if (!G.career) return menuScreen();
  setScreen('map', () => mapScreen(opts));
  const k = G.career;
  S.initStory(k);
  C.prepareMorning(k, G.cfg);
  const before = k.phone.unread;
  S.morning(k, G.cfg);
  save();
  hud();
  Snd.ambience('street'); Snd.music(k.story.chapter === 4 && !k.story.flags.testResolved ? 'tension' : 'city');
  if (k.phone.unread > before) setTimeout(() => sfx('msg'), 400);
  setTimeout(awardBadges, 700);
  const p = k.paperwork;
  const hint = opts.hint || (p.stage === 'none' ? 'broker' : p.stage === 'waiting_code' ? 'exchange' : p.stage === 'active' && k.account.cash < 1 && !k.account.positions.length ? 'bank' : p.stage === 'active' && !k.missions.read_papers && !k.missions.first_trade ? 'research' : p.stage === 'active' && !k.missions.first_trade ? 'trade' : null);
  const cp = S.chapterProgress(k, G.cfg);
  const hintText = {
    broker: T('👈 ابدأ بشركة السمسرة: افتح حساب تداول.', '👉 Start at the brokerage: open an account.'),
    bank: T('👈 الحساب اتفعل — روح البنك وحوّل فلوس لحساب السمسرة.', '👉 Account active — go to the bank and fund it.'),
    exchange: T('الكود بيطلع يوم التداول الجاي. اتفرج على البورصة، اسمع القهوة، اشتري الجرنال، أو اقرا القوائم في مركز الأبحاث.', 'Your code arrives next session. Watch the market, listen at the café, buy the paper, or read statements.'),
    research: T('👈 الفلوس وصلت! قبل ما تشتري: روح مركز الأبحاث وافتح ملف شركة واحدة بس واقراه (ده بيخلّص مهمة كمان).', '👉 Funded! Before buying, open one company file at the research center.'),
    trade: T('👈 دلوقتي روح البورصة واشتري أول سهم بمبلغ صغير (٥–١٠٪ من فلوسك). مش لازم تكسب من أول يوم — المهم تفهم.', '👉 Now go to the exchange and buy your first stock with a small amount.'),
  }[hint] || `🎯 ${esc(L() === 'ar' ? cp.goal_ar : cp.goal_en)}`;
  const news = k.journal.slice(-5).reverse();
  const bd = badges();
  const mac = k.world.macro;
  const night = false;
  stage().innerHTML = `
    <div class="city-wrap">
      <div class="city-map" id="city-map"></div>
      <div class="hint">${hintText}</div>
      ${tasksCard(k)}
      ${rotationStrip(k)}
      <div class="macro-strip"><span>🏦 ${T('فايدة المركزي', 'CBE rate')} <b class="num">${pctPlain(mac.rate, 2)}</b></span><span>📈 ${T('التضخم', 'Inflation')} <b class="num">${pctPlain(mac.inflation, 1)}</b></span><span>💵 ${T('الدولار', 'USD')} <b class="num">${n(mac.usd, 2)}</b></span><span>🥇 ${T('جرام ٢١', 'Gold 21k')} <b class="num">${n(mac.gold)}</b></span><span>🗓️ ${T('اجتماع المركزي بعد', 'CBE meets in')} <b class="num">${digits(mac.nextCBE)}</b> ${T('جلسات', 'sessions')}</span></div>
      <div class="loc-list">${Object.entries(LOCATIONS).map(([id, l]) => `<button class="locbtn ${bd[id] ? 'flag' : ''} ${id === 'studio' && !studioOpen(k) ? 'locked' : ''}" data-loc="${id}">${l.icon}<span>${l[L()]}</span></button>`).join('')}</div>
      <div class="day-bar">
        <button class="gbtn gold" data-loc="exchange">🔔 ${T('روح البورصة — جلسة', 'Go to the exchange — session')} <span class="num">${digits(k.date)}</span></button>
        <button class="gbtn" id="btn-tips">📋 ${T('توصيات اليوم', 'Today\'s ideas')}</button>
        <button class="gbtn ghost" id="btn-skip">😴 ${T('فوّت الجلسة دي', 'Skip this session')}</button>
      </div>
      <div class="ticker-news">${news.map((j) => `<span>📌 ${esc(L() === 'ar' ? j.ar : j.en)}</span>`).join('')}</div>
    </div>`;
  const labels = Object.fromEntries(Object.entries(LOCATIONS).map(([id, l]) => [id, l[L()]]));
  mountMap($('city-map'), { night, labels, badges: bd, locked: { studio: !studioOpen(k) }, quotes: tapeQuotes(), onPick: (id) => location(id) });
  stage().onclick = (e) => {
    if (e.target.closest('.map-spot')) return;
    const tk = e.target.closest('[data-task]')?.dataset.task;
    if (tk) return goTask(tk);
    const l = e.target.closest('[data-loc]')?.dataset.loc;
    if (l) return location(l);
    if (e.target.id === 'btn-skip') skipSession();
    if (e.target.closest('#btn-tips, [data-tips]')) tipsPanel();
  };
  // a chapter that began (or ended) overnight is announced once
  const q = k.story.queue || [];
  if (q.length) { k.story.queue = []; save(); showEvents(q); }
}

function location(id) {
  sfx('door');
  if (id === 'studio' && !studioOpen(G.career)) { toastG(T('الاستوديو بيستضيف ناس ليها جمهور: محتاج ٢٬٠٠٠ متابع أو طريق النجم.', 'The studio hosts people with an audience: 2,000 followers or the star path.')); return; }
  ({ broker: brokerScene, bank: bankScene, cafe: cafeScene, research: researchScene, regulator: regulatorScene, home: homeScene, exchange: exchangeScene, kiosk: kioskScene, studio: studioScene, souk: soukScene })[id]?.();
}
/** Report a daily-task action; toasts progress and the reward when all three are done. */
function task(key) {
  const k = G.career; if (!k) return;
  const r = C.taskEvent(k, key);
  if (!r) return;
  const t = C.TASKS[key];
  toastG(`✅ ${T('مهمة اليوم', 'Daily task')}: ${t ? (L() === 'ar' ? t.ar : t.en) : key} (+${C.TASK_REWARD.xp} XP)`);
  if (r.all) setTimeout(() => { toastG(`🎯 ${T('خلصت مهام اليوم! مكافأة', 'All daily tasks done! Reward')} ${egp(r.reward)} · 🔥 ${T('ستريك', 'streak')} ${digits(r.streak)}`); sfx('levelUp'); }, 1200);
  C.checkMissions(k, G.cfg);
  save(); hud();
}
/** Complete a mission now and say so (it also shows on tonight's card). */
function mission(id) {
  const k = G.career;
  if (!k || !C.completeMission(k, id)) return;
  const m = C.MISSIONS.find((x) => x.id === id);
  setTimeout(() => { toastG(`🏅 ${T('مهمة اتحققت', 'Mission complete')}: ${L() === 'ar' ? m.ar : m.en} +${m.xp} XP`); sfx('levelUp'); }, 600);
  save(); hud();
}
function rotationStrip(k) {
  const r = k.market.rotation; if (!r || r.day !== k.dayIndex) return '';
  return `<div class="rot-strip" data-tips="1"><span>🔥 ${T('القطاع الساخن النهارده', 'Hot sector today')}: <b>${esc(Pk.sectorAr(k, r.hot))}</b> <small>— ${esc(r.why)}</small></span><span>🧊 ${T('تحت ضغط', 'Under pressure')}: <b>${esc(Pk.sectorAr(k, r.cold))}</b> <small>— ${esc(r.coldWhy)}</small></span></div>`;
}
/** The recommendations desk: today's ideas, the sector rotation and an honest track record. */
function tipsPanel() {
  const k = G.career; if (!k) return;
  const d = Pk.deskMorning(k), tr = Pk.trackRecord(k), r = k.market.rotation;
  save();
  const st = { open: ['⏳', T('مفتوحة', 'open')], target: ['✅', T('وصلت الهدف', 'target hit')], stop: ['❌', T('ضربت الوقف', 'stopped')], expired: ['⌛', T('انتهت', 'expired')] };
  const px = (x) => n(x, x < 10 ? 3 : 2);
  const kindAr = { sector: T('🔥 قطاع', '🔥 Sector'), value: T('💎 قيمة', '💎 Value'), momentum: T('🚀 زخم', '🚀 Momentum') };
  const cards = d.list.map((p) => `<div class="tip-card"><div class="tip-h"><b>${p.sym}</b> <span>${esc(p.name)}</span><i>${kindAr[p.kind]}</i></div>
    <small class="muted">${esc(p.sector)} · ${esc(p.analyst)}</small><p>${esc(p.why)}</p>
    <div class="tip-lv"><span>${T('دخول حوالين', 'Entry ~')} <b class="num">${px(p.entry)}</b></span><span>${T('وقف خسارة', 'Stop')} <b class="num down">${px(p.stop)}</b></span><span>${T('هدف', 'Target')} <b class="num up">${px(p.target)}</b></span></div></div>`).join('');
  const hist = d.history.filter((p) => p.day < k.dayIndex).slice(-12).reverse().map((p) => { const ex = p.exit ?? p.last ?? p.entry, ret = ex / p.entry - 1; return `<tr><td class="num">${digits(p.date.slice(5))}</td><td><b>${p.sym}</b></td><td class="num">${px(p.entry)}</td><td class="num ${cls(ret)}">${pct(ret)}</td><td>${st[p.status][0]} ${st[p.status][1]}</td></tr>`; }).join('');
  const o = overlay(`<div class="tips-panel"><h2>📋 ${T('توصيات اليوم', 'Today\'s ideas')} <small class="num muted">${digits(k.date)}</small></h2>
    ${r && r.day === k.dayIndex ? `<div class="rot-strip in"><span>🔥 <b>${esc(Pk.sectorAr(k, r.hot))}</b> — ${esc(r.why)}</span><span>🧊 <b>${esc(Pk.sectorAr(k, r.cold))}</b> — ${esc(r.coldWhy)}</span></div>` : ''}
    <p class="muted small">${T('كل يوم السيولة بتلف على قطاع مختلف — سهم يكسب النهارده وغيره بكرة. التوصيات دي أفكار من محللين جوه اللعبة: بتصيب وبتخيب، فشوف سجلهم تحت قبل ما تصدّق.', 'Money rotates between sectors every day. These ideas hit and miss — check the record below.')}</p>
    ${cards || `<p class="muted">${T('مفيش أفكار النهارده.', 'No ideas today.')}</p>`}
    <h3>📈 ${T('سجل التوصيات', 'Track record')}</h3>
    <div class="mn-grid dark"><span>${T('اتقفلت', 'Closed')}<b class="num">${digits(tr.closed)}</b></span><span>${T('كسبانة', 'Winners')}<b class="num">${digits(tr.wins)} (${pctPlain(tr.rate, 0)})</b></span><span>${T('متوسط العائد', 'Avg return')}<b class="num ${cls(tr.avg)}">${pct(tr.avg)}</b></span></div>
    ${hist ? `<table class="tbl2 small"><tr><th>${T('يوم', 'Day')}</th><th>${T('السهم', 'Stock')}</th><th>${T('دخول', 'Entry')}</th><th>${T('النتيجة', 'Result')}</th><th></th></tr>${hist}</table>` : `<p class="muted small">${T('السجل هيبدأ يتملي من بكرة.', 'The record fills from tomorrow.')}</p>`}
    <p class="muted small">⚠️ ${T('للتعليم جوه اللعبة بس — مش توصية في البورصة الحقيقية. قاعدة: متحطش أكتر من ١–٢٪ مخاطرة في الفكرة الواحدة، والتزم بالوقف.', 'In-game education only. Risk 1–2% per idea and respect the stop.')}</p>
    <div class="row"><button class="gbtn gold" data-x="ex">🔔 ${T('روح البورصة', 'Go to the exchange')}</button><button class="gbtn ghost" data-x="close">${T('رجوع', 'Back')}</button></div></div>`, 'tips-ov');
  o.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (e.target === o || x === 'close') { o.remove(); return; }
    if (x === 'ex') { o.remove(); location('exchange'); }
  };
}
function tasksCard(k) {
  const t = C.dailyTasks(k);
  const done = t.list.filter((x) => x.done).length;
  return `<div class="tasks-card ${done === 3 ? 'all' : ''}"><div class="tc-h"><b>🎯 ${T('مهام اليوم', 'Today\'s tasks')}</b> <span class="num">${digits(done)}/٣</span>${t.streak ? ` · 🔥 <span class="num">${digits(t.streak)}</span>` : ''}<small class="muted">${done === 3 ? T('خلصت! تعالى بكرة', 'Done! Back tomorrow') : `${T('المكافأة', 'Reward')} ${egp(C.TASK_REWARD.cash + C.TASK_REWARD.streakBonus * Math.min(t.streak, 6))} + XP`}</small></div>
    ${t.list.map((x) => { const d = C.TASKS[x.id]; return `<button class="tc-row ${x.done ? 'done' : ''}" data-task="${x.id}"><span>${x.done ? '✅' : d.icon}</span><span>${esc(L() === 'ar' ? d.ar : d.en)}</span>${x.done ? '' : `<i>${T('يلا', 'Go')} ←</i>`}</button>`; }).join('')}</div>`;
}
function goTask(id) {
  const d = C.TASKS[id]; if (!d) return;
  const phoneTab = { page_react: 'page', page_quiz: 'page', poll: 'page', chat_reply: 'chats', wallet: 'money', lesson: 'groups' }[id];
  if (phoneTab) { if (id === 'lesson') G.grpOpen = 'official'; return openPhone(phoneTab); }
  location(d.where);
}
function toastG(text) {
  const t = document.createElement('div');
  t.className = 'g-toast';
  t.textContent = text;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

// ------------------------------------------------------------------ story cards (chapters, endings)
function overlay(html, cls = '') {
  const o = document.createElement('div');
  o.className = 'g-overlay ' + cls;
  o.innerHTML = `<div class="g-ov-card">${html}</div>`;
  document.body.appendChild(o);
  return o;
}
function chapterCard(ch, { info = false } = {}) {
  const k = G.career;
  const c = S.CHAPTERS[ch];
  if (!c) return Promise.resolve();
  const cp = S.chapterProgress(k, G.cfg);
  if (!info) sfx('levelUp');
  return new Promise((res) => {
    const o = overlay(`<div class="ch-num">${T('المرحلة', 'Chapter')} ${digits(ch)}</div><h2>${esc(c[L()])}</h2>
      <p>${esc(L() === 'ar' ? (info ? cp.goal_ar : c.goal_ar) : (info ? cp.goal_en : c.goal_en))}</p>
      ${info ? `<div class="chbar big"><i style="width:${Math.round((cp.pct || 0) * 100)}%"></i></div><p class="muted small">${T('جلسات في المرحلة', 'Sessions in chapter')}: <span class="num">${digits(cp.elapsed)}</span>${cp.max ? ` / ${T('حد أقصى', 'max')} <span class="num">${digits(cp.max)}</span>` : ''}</p>${pathLine(k)}` : ''}
      <div class="ch-dots">${[1, 2, 3, 4, 5].map((i) => `<i class="${i < ch ? 'done' : i === ch ? 'on' : ''}"></i>`).join('')}</div>
      <button class="gbtn gold" data-x="1">${info ? T('تمام', 'OK') : T('يلا بينا', 'Let\'s go')}</button>`, 'chapter-ov');
    o.onclick = (e) => { if (e.target.closest('[data-x]') || e.target === o) { o.remove(); res(); } };
  });
}
function pathLine(k) { return k.story.path ? `<p>${S.PATHS[k.story.path].icon} <b>${esc(S.PATHS[k.story.path][L()])}</b></p>` : ''; }
function endingCard(id) {
  const e = S.ENDINGS[id];
  if (!e) return Promise.resolve();
  const k = G.career;
  S.unlockEnding(localStorage, id, e.ar);
  sfx('ending');
  return new Promise((res) => {
    const o = overlay(`<div class="end-kicker">${e.final ? T('النهاية', 'THE END') : T('نهاية المرحلة', 'Chapter ending')}${e.ch ? ' ' + digits(e.ch) : ''}</div>
      <div class="end-big">${e.icon}</div><h2>${esc(e[L()])}</h2><p class="ep">${esc(L() === 'ar' ? e.ep_ar : e.ep_en)}</p>
      ${mindBars(k.mind, true)}
      ${e.final ? `<p class="muted small">${T('المسيرة خلصت. تقدر تكمّل لعب حر بنفس الشخصية، أو تبدأ مسيرة جديدة وتجرب طريق تاني.', 'Story complete. Keep playing freely, or start a new career and try another path.')}</p>` : ''}
      <div class="row center"><button class="gbtn gold" data-x="1">${e.final ? T('كمّل لعب حر', 'Free play') : T('كمّل', 'Continue')}</button>${e.final ? `<button class="gbtn ghost" data-x="gal">🏆 ${T('معرض النهايات', 'Gallery')}</button>` : ''}</div>`, 'ending-ov' + (e.over ? ' over' : ''));
    o.onclick = (ev) => { const x = ev.target.closest('[data-x]')?.dataset.x; if (!x) return; o.remove(); if (x === 'gal') { galleryScreen(); return; } res(); };
  });
}
function mindBars(m, compact = false) {
  return `<div class="mind ${compact ? 'compact' : ''}">${Object.entries(S.TRAITS).map(([key, t]) => `<div class="trait t-${key}"><span>${t.icon} ${esc(t[L()])}</span><div class="tbar"><i style="width:${m[key]}%"></i></div><b class="num">${digits(m[key])}</b></div>`).join('')}</div>`;
}
/** Play story events one after another (chapter starts, endings, path choice…). */
async function showEvents(evs) {
  for (const e of evs) {
    if (e.type === 'ending') await endingCard(e.id);
    else if (e.type === 'chapter') await chapterCard(e.ch);
  }
  if (G.screen === 'map') hud();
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
  Snd.stopMusic(); Snd.ambience('floor'); sfx('bell');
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

async function skipSession() {
  const k = G.career;
  if (!(await Term.askBox(T('السوق هيشتغل النهارده من غيرك: الأسعار هتتحرك، والتسويات والكوبونات هتمشي. قرارك.', 'The market trades without you today. Your call.'), { ok: T('⏭️ فوّت الجلسة', '⏭️ Skip the session'), cancel: T('رجوع', 'Back') }))) return;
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
  const evs = S.evening(k, G.cfg, { report, traded });
  setScreen('evening', mapScreen);
  hud();
  Snd.ambience('none'); Snd.music('city');
  C.checkMissions(k, G.cfg);
  const after = C.wealth(k, G.cfg);
  const d = after - before;
  const newM = (k.newMissions || []).map((id) => C.MISSIONS.find((m) => m.id === id)).filter(Boolean);
  k.newMissions = [];
  const newBadges = D.checkBadges(k, C.wealth(k, G.cfg));
  // endings play tonight; a new chapter is announced tomorrow morning
  const now = evs.filter((e) => e.type === 'ending');
  k.story.queue = [...(k.story.queue || []), ...evs.filter((e) => e.type === 'chapter')];
  save();
  const r = C.rankOf(k.xp);
  const mind = evs.find((e) => e.type === 'mind')?.applied || {};
  const calls = evs.find((e) => e.type === 'calls')?.calls || [];
  const aev = evs.filter((e) => e.type === 'asset');
  const assetLine = (e) => e.subtype === 'liquidated' || e.type2 === 'liquidated' ? `💥 ${T('اتصفّت صفقتك على', 'Liquidated:')} ${esc(A.INSTR[e.sym]?.ar || e.sym)} (${digits(e.lev)}×) — ${T('خسارة', 'loss')} <b class="num down">${n(Math.abs(e.pnl), 2)}$</b>`
    : e.type2 === 'margin_call' ? `⚠️ ${T('مارجن كول: مستوى الهامش في حساب الفوركس', 'Margin call: FX margin level')} <b class="num">${digits(Math.round(e.level * 100))}%</b> — ${T('زوّد فلوس أو اقفل صفقات قبل الإيقاف.', 'add funds or close before stop-out.')}`
      : e.type2 === 'negative' ? `🧾 ${T('حساب الفوركس بالسالب', 'FX account negative')} <b class="num down">${n(e.usd, 2)}$</b> — ${T('البروكر ده مفيهوش حماية، وهيطالبك.', 'no protection; they will chase you.')}`
        : e.type2 === 'bank_flag' ? `🏦 ${T('البنك جمّد تحويلاتك ٣ جلسات بسبب تحويلات الـ P2P الكتير وطلب "مصدر الأموال".', 'Bank froze transfers for 3 sessions over P2P activity.')}`
          : e.type2 === 'wallet_move' ? `💰 ${T('محفظة الدهب والكريبتو', 'Gold & crypto wallet')} ${e.delta >= 0 ? T('كسبت', 'gained') : T('خسرت', 'lost')} <b class="num ${cls(e.delta)}">${egp(Math.abs(e.delta))}</b> ${T('النهارده', 'today')} — ${T('قيمتها دلوقتي', 'now worth')} <b class="num">${egp(e.value)}</b> · ${T('إجمالي مكسبك منها', 'total P&L')} <b class="num ${cls(e.pnl)}">${e.pnl >= 0 ? '+' : ''}${egp(e.pnl)}</b>` : '';
  const momLine = !traded ? T('قعدت في البيت النهارده؟ ساعات أحسن قرار إنك ماتعملش حاجة.', 'Stayed home today? Sometimes doing nothing is the best trade.')
    : d > 0 ? T('شكلك مبسوط… بس افتكر: يوم حلو مش معناه إنك فهمت. اكتب عملت إيه صح.', 'You look happy… but one good day doesn\'t mean you understood. Write down what you did right.')
      : T('خسرت النهارده؟ مش مهم الخسارة، المهم تعرف ليه. اقرا التقرير تاني.', 'Lost today? What matters is knowing why. Read the report again.');
  const stories = (k.lastStories || []).filter((x) => x.symbol);
  stage().innerHTML = `
    <div class="scene loc-home night" id="ev-root">
      <div class="evening-card paper">
        <div class="ev-head">${ava(me(d >= 0 ? 'happy' : 'worried'), 84, { crop: 'face' })}<div><h2>🌙 ${T('آخر اليوم', 'End of day')}</h2><div class="muted">${T('الجلسة الجاية', 'Next session')}: <b class="num">${digits(k.date)}</b> · ${weekday(k.date)}</div></div></div>
        <div class="ev-kpis">
          <div><span>${T('تغير ثروتك', 'Wealth change')}</span><b class="num ${cls(d)}">${egp(d, 2)}</b></div>
          <div><span>${T('الثروة', 'Wealth')}</span><b class="num">${egp(after)}</b></div>
          ${traded ? `<div><span>${T('تقييم اليوم', 'Day grade')}</span><b class="grade-s">${report.scores.grade}</b></div><div><span>${T('مصاريف دفعتها', 'Fees paid')}</span><b class="num down">${egp(report.summary.fees, 2)}</b></div>` : ''}
        </div>
        ${traded && (k.lastFills || []).length ? `<div class="ev-fills"><h4>🧾 ${T('صفقاتك النهارده', 'Your trades today')}</h4><table class="tbl2 small"><tr><th>${T('السهم', 'Stock')}</th><th></th><th>${T('الكمية', 'Qty')}</th><th>${T('السعر', 'Price')}</th><th>${T('الإقفال', 'Close')}</th><th>${T('محقق', 'Realized')}</th></tr>${k.lastFills.slice(0, 12).map((f) => `<tr><td><b>${f.symbol}</b></td><td class="${f.side === 'BUY' ? 'up' : 'down'}">${f.side === 'BUY' ? T('شراء', 'Buy') : T('بيع', 'Sell')}</td><td class="num">${n(f.qty)}</td><td class="num">${n(f.price, f.price < 1 ? 3 : 2)}</td><td class="num">${n(f.close, f.close < 1 ? 3 : 2)}</td><td class="num ${cls(f.realized)}">${f.side === 'SELL' ? n(f.realized, 2) : '—'}</td></tr>`).join('')}</table></div>` : ''}
        ${Object.keys(mind).length ? `<div class="ev-mind">🧠 ${T('دماغك اتغيرت النهارده', 'Your mind shifted today')}: ${Object.entries(mind).map(([t, v]) => `<span class="mchip ${v > 0 ? 'up' : 'down'}">${S.TRAITS[t].icon} ${esc(S.TRAITS[t][L()])} <b class="num">${v > 0 ? '+' : ''}${digits(v)}</b></span>`).join('')}</div>` : ''}
        ${calls.length ? `<div class="ev-calls"><h4>📣 ${T('توقعاتك على ساحة اتحاسبت', 'Your Saha calls were settled')}</h4>${calls.map((c) => `<div class="${c.right ? 'up' : 'down'}">${c.right ? '✅' : '❌'} <b>${c.symbol}</b> ${c.dir === 'up' ? '↗' : '↘'} <span class="num">${pct(c.ret)}</span> → <span class="num">${c.delta >= 0 ? '+' : ''}${n(c.delta)}</span> ${T('متابع', 'followers')}${c.style === 'paid' ? ` <span class="tag bad">${T('مدفوع', 'paid')}</span>` : ''}</div>`).join('')}<p class="muted small">${T('المتابعين دلوقتي', 'Followers now')}: <b class="num">${n(k.social.followers)}</b></p></div>` : ''}
        ${aev.length ? `<div class="ev-calls"><h4>💰 ${T('برا البورصة', 'Off-exchange')}</h4>${aev.map((e) => `<div>${assetLine(e)}</div>`).join('')}</div>` : ''}
        ${newM.length ? `<div class="ev-missions">${newM.map((m) => `<div class="mission-done">🏅 ${esc(L() === 'ar' ? m.ar : m.en)} <b>+${digits(m.xp)} XP</b></div>`).join('')}</div>` : ''}
        ${newBadges.length ? `<div class="ev-missions">${newBadges.map((b) => `<div class="mission-done badge-new">${b.icon} ${T('شارة جديدة', 'New badge')}: <b>${esc(L() === 'ar' ? b.ar : b.en)}</b> <small>${esc(b.desc_ar)}</small> <b>+${digits(b.tier * 15)} XP</b></div>`).join('')}</div>` : ''}
        <div class="ev-rank">${T('الرتبة', 'Rank')}: <b>${esc(L() === 'ar' ? r.ar : r.en)}</b> · <span class="num">${digits(k.xp)} XP</span>${r.next ? ` · ${T('الجاية', 'next')} ${esc(L() === 'ar' ? r.next.ar : r.next.en)} ${T('عند', 'at')} ${digits(r.next.xp)}` : ''}</div>
        ${stories.length ? `<div class="ev-stories"><h4>📰 ${T('اللي اتعرف بعد الإقفال', 'What came out after the close')}</h4>${stories.map((x) => `<div class="evs ${x.truth}"><b>${x.symbol}</b> ${esc(x.title_ar)}</div>`).join('')}</div>` : ''}
        <div class="ev-mom">${ava(NPC.mom.av, 56, { crop: 'face' })}<p>${esc(momLine)}</p></div>
        <button class="gbtn gold wide" id="ev-next">☀️ ${T('صباح يوم جديد', 'A new morning')}</button>
      </div>
    </div>`;
  mountScene($('ev-root'), 'home', { night: true, me: null, npc: null });
  $('ev-next').onclick = () => { sfx('door'); mapScreen(); };
  if (now.length) setTimeout(() => showEvents(now), 500);
  if (d > 0 && traded) sfx('cash');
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
    <div class="idcard-wrap"><div id="idprev">${idCardHTML({ name: f.fullName, nid: f.nationalId, av: me() })}</div><p class="muted small">${T('في اللعبة: أي رقم قومي ١٤ رقم يبدأ بـ ٢ أو ٣ ينفع (متخترعش رقم حد حقيقي).', 'In-game: any 14-digit number starting with 2 or 3 works.')}</p></div>
    <div class="err-line" id="f-err"></div>
    <button class="gbtn gold" id="f-submit">✍️ ${T('قدّم الاستمارة', 'Submit form')}</button>
  </div>`, { wide: true });
  panel.oninput = () => {
    const fd = Object.fromEntries([...panel.querySelectorAll('input,select')].map((el) => [el.name, el.type === 'checkbox' ? el.checked : el.value]));
    $('idprev').innerHTML = idCardHTML({ name: fd.fullName, nid: fd.nationalId, av: me() });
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
  task('bank');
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
  task('cafe');
  Snd.music(G.radio || 'tarab'); // the café radio: original pieces only (taqsim/takht, shaabi, oldies)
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
  cafeMenu(s);
}
async function cafeMenu(s) {
  const k = G.career;
  const c = await s.ask([{ label: T('🁫 دور دومينو مع عمو فتحي', '🁫 Domino with Uncle Fathi'), value: 'domino' }, { label: T('🎬 سينما زمان على تلفزيون القهوة', '🎬 Old films on the café TV'), value: 'cinema' }, { label: T('📻 غيّر محطة الراديو', '📻 Change the radio'), value: 'radio' }, { label: T('📊 أروح أتأكد في مركز الأبحاث', '📊 Verify at the research house'), value: 'research' }, { label: T('🗺️ أقوم', '🗺️ Leave'), value: 'back' }]);
  if (c === 'research') return researchScene();
  if (c === 'back') return mapScreen();
  if (c === 'cinema') return cinemaList(s);
  if (c === 'radio') {
    const r = await s.ask([{ label: T('🎻 طرب (تقاسيم وتخت)', '🎻 Tarab (taqsim & takht)'), value: 'tarab' }, { label: T('🥁 شعبي', '🥁 Shaabi'), value: 'shaabi' }, { label: T('📼 زمن الفن الجميل', '📼 Golden oldies'), value: 'oldies' }, { label: T('🎭 مونولوج فكاهي', '🎭 Comic monologue'), value: 'monolog' }, { label: T('🎞️ موسيقى أفلام زمان', '🎞️ Old film music'), value: 'film' }, { label: T('🔇 اقفل الراديو', '🔇 Off'), value: 'off' }]);
    G.radio = r === 'off' ? null : r;
    if (r === 'off') Snd.stopMusic(); else Snd.music(r);
    await s.say('waiter', T({ tarab: 'الست بتاعتنا… قصدي التقاسيم بتاعتنا 😄 كل الألحان دي من تأليف القهوة.', shaabi: 'شغّلنا شعبي! 🥁 القهوة صحيت.', oldies: 'زمن الفن الجميل 📼 عمو فتحي هيعيط دلوقتي.', monolog: 'مونولوج من تأليف واحد من زباين القهوة 😂 اسمع الكلام:', film: 'موسيقى أفلام الأبيض والأسود 🎞️ كأنك في سينما مترو الصيفي.', off: 'خلاص، هدوء.' }[r], 'Radio changed.'), 'happy');
    if (r === 'monolog') return monologPanel(s);
    return cafeMenu(s);
  }
  const stake = await s.ask([{ label: T('🍵 على كوباية شاي (ببلاش)', '🍵 For a cup of tea'), value: 0 }, { label: T('💵 على ١٠٠ جنيه', '💵 For EGP 100'), value: 100 }, { label: T('💰 على ٥٠٠ جنيه', '💰 For EGP 500'), value: 500 }]);
  if (stake && k.wallet < stake) { await s.say('uncle', T('معاكش؟ نلعب على شاي يا سيدي 😄', 'Short? Tea it is 😄'), 'smug'); }
  dominoPanel(s, k.wallet >= stake ? stake : 0);
}
// ---------------------------------------------------------------- café cinema (original fictional films)
const grayAva = (av, size) => `<span class="bw">${ava(av, size, { crop: 'face' })}</span>`;
function monologPanel(s) {
  const m = Cine.MONOLOG, ar = L() === 'ar';
  const panel = s.panel(`<div class="sheet cine-sheet"><div class="cine-screen"><div class="cine-card"><div class="cine-orn">✦ ✦ ✦</div><h3>${esc(ar ? m.title_ar : m.title_en)}</h3>
    ${(ar ? m.lines_ar : m.lines_en).map((l, i) => `<p class="cine-line" style="animation-delay:${i * 1.6}s">${esc(l)}</p>`).join('')}
    <div class="cine-orn">✦ ✦ ✦</div></div><i class="cine-grain"></i></div>
    <p class="muted small">${T('كلمات ولحن أصليين من تأليف اللعبة.', 'Original words and tune written for the game.')}</p>
    <div class="row"><button class="gbtn gold" id="mo-back">${T('رجوع للقهوة', 'Back to the café')}</button></div></div>`, { wide: true });
  panel.onclick = (ev) => { if (ev.target.closest('#mo-back')) { s.closePanel(); cafeMenu(s); } };
}
function cinemaList(s) {
  const k = G.career; k.films = k.films || [];
  const ar = L() === 'ar';
  const html = `<div class="sheet cine-sheet"><h3>🎬 ${T('سينما زمان — تلفزيون القهوة', 'Old films — the café TV')}</h3>
    <p class="muted small">${T('أفلام أبيض وأسود من إنتاج', 'Black-and-white films from')} ${esc(Cine.STUDIO[L()])} — ${T('كل الأفلام والنجوم دول من خيال اللعبة.', 'every film and star here is fictional.')}</p>
    <div class="cine-grid">${Cine.FILMS.map((f) => { const st = Cine.STARS[f.star], co = Cine.STARS[f.co]; return `<button class="cine-poster" data-film="${f.id}">
      <div class="cine-p-top">${esc(Cine.STUDIO[L()])} · <span class="num">${digits(f.year)}</span></div>
      <div class="cine-p-faces">${grayAva(st.av, 54)}${grayAva(co.av, 42)}</div>
      <div class="cine-p-title">${esc(ar ? f.ar : f.en)}</div>
      <div class="cine-p-stars">${esc(ar ? st.ar : st.en)} · ${esc(ar ? co.ar : co.en)}</div>
      <div class="cine-p-tag">${esc(ar ? f.tag_ar : f.tag_en)}</div>
      ${k.films.includes(f.id) ? `<div class="cine-seen">✓ ${T('اتفرجت', 'Watched')}</div>` : ''}</button>`; }).join('')}</div>
    <div class="row"><button class="gbtn ghost" id="cn-back">${T('رجوع للقهوة', 'Back to the café')}</button></div></div>`;
  const panel = s.panel(html, { wide: true });
  panel.onclick = (ev) => {
    if (ev.target.closest('#cn-back')) { s.closePanel(); Snd.music(G.radio || 'tarab'); return cafeMenu(s); }
    const id = ev.target.closest('[data-film]')?.dataset.film;
    if (id) filmPanel(s, Cine.FILM_BY_ID[id]);
  };
}
function filmPanel(s, f, i = -1) {
  const k = G.career, ar = L() === 'ar';
  if (i === -1) Snd.music('film');
  const st = Cine.STARS[f.star], co = Cine.STARS[f.co];
  let body;
  if (i === -1) body = `<div class="cine-card ct-title"><div class="cine-orn">${esc(Cine.STUDIO[L()])} ${T('تقدم', 'presents')}</div><h2>${esc(ar ? f.ar : f.en)}</h2><div class="cine-p-faces">${grayAva(st.av, 72)}${grayAva(co.av, 56)}</div><p>${T('بطولة', 'Starring')} ${esc(ar ? st.ar : st.en)} — ${esc(ar ? st.tag_ar : st.tag_en)}<br>${T('مع', 'with')} ${esc(ar ? co.ar : co.en)}</p></div>`;
  else if (i < f.scenes.length) {
    const [who, la, le] = f.scenes[i];
    body = who ? `<div class="cine-card ct-scene"><div class="cine-face">${grayAva(Cine.STARS[who].av, 84)}</div><div class="cine-who">${esc(ar ? Cine.STARS[who].ar : Cine.STARS[who].en)}</div><p class="cine-say">«${esc(ar ? la : le)}»</p></div>`
      : `<div class="cine-card ct-inter"><div class="cine-orn">✦ ✦ ✦</div><p>${esc(ar ? la : le)}</p><div class="cine-orn">✦ ✦ ✦</div></div>`;
  } else {
    if (!k.films.includes(f.id)) { k.films.push(f.id); save(); }
    body = `<div class="cine-card ct-inter"><h2>${T('النهاية', 'THE END')}</h2><p class="cine-moral">💡 ${esc(ar ? f.moral_ar : f.moral_en)}</p></div>`;
  }
  const last = i >= f.scenes.length;
  const html = `<div class="sheet cine-sheet"><div class="cine-screen">${body}<i class="cine-grain"></i></div>
    <div class="row center"><span class="muted small num">${digits(Math.max(0, Math.min(i + 1, f.scenes.length)))} / ${digits(f.scenes.length)}</span></div>
    <div class="row">${last ? `<button class="gbtn gold" id="fm-back">${T('أفلام تانية', 'More films')}</button>` : `<button class="gbtn gold" id="fm-next">${i === -1 ? T('▶ ابدأ الفيلم', '▶ Start') : T('▶ اللي بعده', '▶ Next')}</button><button class="gbtn ghost" id="fm-back">${T('اقفل الفيلم', 'Stop')}</button>`}</div></div>`;
  const panel = s.panel(html, { wide: true });
  panel.onclick = (ev) => {
    if (ev.target.closest('#fm-next')) { sfx('click'); return filmPanel(s, f, i + 1); }
    if (ev.target.closest('#fm-back')) return cinemaList(s);
  };
}
function dominoPanel(s, stake, g = Dom.newDomino()) {
  const k = G.career;
  const tile = (t, attrs = '', cls = '') => `<button class="dom ${cls}" ${attrs}><span>${'•'.repeat(t[0]) || '&nbsp;'}</span><i></i><span>${'•'.repeat(t[1]) || '&nbsp;'}</span><small class="num">${t[0]}|${t[1]}</small></button>`;
  const render = (msg = '') => {
    const e = Dom.ends(g);
    const over = g.over;
    G.busy = over ? null : { msg: stake ? T(`الدور لسه مخلصش. لو خرجت هتخسر الرهان (${egp(stake)}). تخرج؟`, `The game isn't over. Leaving forfeits ${egp(stake)}. Leave?`) : T('الدور لسه مخلصش. تسيب الدومينو؟', 'The game isn\'t over. Leave?'), onLeave: () => { if (stake) { k.wallet -= stake; save(); hud(); } } };
    const html = `<div class="sheet dom-sheet"><h3>🁫 ${T('دومينو', 'Domino')} — ${stake ? `${T('على', 'for')} ${egp(stake)}` : T('على شاي', 'for tea')}</h3>
      <div class="dom-ai">${ava(NPC.uncle.av, 34, { crop: 'face' })} ${T('عمو فتحي', 'Uncle Fathi')}: <b class="num">${digits(g.ai.length)}</b> ${T('حتة', 'tiles')} · ${T('الضمّة', 'boneyard')} <b class="num">${digits(g.bone.length)}</b></div>
      <div class="dom-line" dir="ltr">${g.line.map((t) => tile(t, 'disabled', 'small')).join('')}</div>
      <p class="muted small">${e ? `${T('الأطراف', 'Ends')}: <b class="num">${e[0]}</b> ${T('و', 'and')} <b class="num">${e[1]}</b>` : ''} ${esc(msg)}</p>
      ${over ? `<div class="dom-over ${over.winner === 'me' ? 'up' : over.winner === 'ai' ? 'down' : ''}">${over.winner === 'me' ? T('🎉 كسبت!', '🎉 You win!') : over.winner === 'ai' ? T('😤 عمو فتحي كسب', 'Uncle Fathi wins') : T('تعادل', 'Draw')}${over.why === 'blocked' ? ` (${T('اتقفلت — النقط', 'blocked — pips')}: ${digits(over.me)} / ${digits(over.ai)})` : ''}</div><div class="row"><button class="gbtn gold" id="dm-again">${T('دور كمان', 'Again')}</button><button class="gbtn ghost" id="dm-close">${T('كفاية', 'Enough')}</button></div>`
        : `<div class="dom-hand" dir="ltr">${g.me.map((t, i) => tile(t, `data-t="${i}" ${Dom.fits(g, t).length ? '' : 'disabled'}`, Dom.fits(g, t).length ? 'ok' : '')).join('')}</div>
      <div class="row center">${!Dom.canPlay(g, 'me') ? (g.bone.length ? `<button class="gbtn gold" id="dm-draw">${T('اسحب من الضمّة', 'Draw')}</button>` : `<button class="gbtn gold" id="dm-pass">${T('باص', 'Pass')}</button>`) : ''}</div><div class="dom-foot"><button class="gbtn ghost small" id="dm-quit">🏳️ ${T('انسحب', 'Quit')}</button></div>`}</div>`;
    const panel = s.panel(html, { wide: true });
    panel.onclick = async (ev) => {
      const id = ev.target.closest('button')?.id;
      const ti = ev.target.closest('[data-t]')?.dataset.t;
      if (id === 'dm-quit') { if (!(await leaveOk())) return; s.closePanel(); return cafeMenu(s); }
      if (id === 'dm-close') { G.busy = null; s.closePanel(); return cafeMenu(s); }
      if (id === 'dm-again') { if (stake && k.wallet < stake) stake = 0; return dominoPanel(s, stake); }
      if (id === 'dm-draw') { const n2 = Dom.draw(g, 'me'); sfx('click'); return render(T(`سحبت ${n2}`, `Drew ${n2}`)); }
      if (id === 'dm-pass') { Dom.pass(g, 'me'); return aiTurn(); }
      if (ti != null) {
        const t = g.me[Number(ti)], sides = Dom.fits(g, t);
        let side = sides[0];
        if (sides.length === 2 && sides[0] !== sides[1] && Dom.ends(g)[0] !== Dom.ends(g)[1]) side = (await Term.askBox(T('تحطها فين؟', 'Which end?'), { ok: T(`ناحية ${Dom.ends(g)[1]}`, `On ${Dom.ends(g)[1]}`), cancel: T(`ناحية ${Dom.ends(g)[0]}`, `On ${Dom.ends(g)[0]}`) })) ? 'R' : 'L';
        Dom.play(g, 'me', t, side); sfx('click');
        return aiTurn();
      }
    };
  };
  const finish = () => {
    if (!g.over) return;
    if (g.over.winner === 'me') { k.wallet += stake; S.nudge(k, { nerve: 1 }, 'domino'); sfx('cash'); mission('domino_win'); }
    if (g.over.winner === 'ai') k.wallet -= stake;
    k.domino = k.domino || { w: 0, l: 0 }; if (g.over.winner === 'me') k.domino.w++; else if (g.over.winner === 'ai') k.domino.l++;
    save(); hud();
  };
  const aiTurn = async () => {
    finish(); if (g.over) return render();
    render(T('عمو فتحي بيفكر…', 'Uncle is thinking…'));
    await wait(600);
    Dom.aiMove(g);
    finish();
    render(g.over ? '' : T('دورك', 'Your turn'));
  };
  if (g.turn === 'ai') aiTurn(); else render(T('دورك', 'Your turn'));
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
  const rows = cs.map((c) => { const d = dossier(c); const r = ratios(c, d, c.price); const fl = dossierFlags(c, d, c.price); const t = D.technical(G.career, c.symbol); return { c, r, t, red: fl.filter((x) => x.level === 'red').length, green: fl.filter((x) => x.level === 'green').length }; });
  const preset = G.screenPreset;
  const q = (G.scrQ || '').toLowerCase();
  const list0 = rows.filter((x) => (preset === 'all' || SCREENS[preset].fn(x.c, x.r)) && (!G.scrSec || x.c.sector === G.scrSec) && (!q || (x.c.symbol + ' ' + x.c.name_ar + ' ' + x.c.name_en + ' ' + (x.c.nick_ar || '')).toLowerCase().includes(q)));
  const list = list0;
  const key = G.sortKey;
  const val = (x) => ({ symbol: x.c.symbol, price: x.c.price, pe: x.r.pe ?? 1e9, pb: x.r.pb, dy: -x.r.dy, nde: x.r.nde ?? -9, growth: -(x.r.growth ?? 0), red: -x.red, rsi: x.t.last.rsi, tscore: -x.t.score })[key];
  list.sort((a, b) => (val(a) > val(b) ? 1 : -1));
  const PG = 40, pages = Math.max(1, Math.ceil(list.length / PG)), page = Math.min(G.scrPage || 0, pages - 1);
  const shown = list.slice(page * PG, page * PG + PG);
  const secs = [...new Set(cs.map((c) => c.sector))];
  const hist = G.career.market.history;
  const th = (k2, lbl, help) => `<th data-sort="${k2}" ${help ? `title="${esc(RATIO_HELP[help][L()])}"` : ''} class="${key === k2 ? 'on' : ''}">${lbl}${help ? ' ⓘ' : ''}</th>`;
  const panel = s.panel(`<div class="sheet screener">
    <div class="sheet-h"><h2>🔎 ${T('فلتر الأسهم', 'Stock screener')}</h2><div><button class="gbtn gold small" id="sc-exams">🎓 ${T('امتحانات الرخصة', 'Licence exams')} <span class="num">(${digits(D.examLevel(G.career))}/٥)</span></button><button class="gbtn ghost small" id="sc-x">✕</button></div></div>
    <div class="chips">${[['all', T('الكل', 'All')], ...Object.entries(SCREENS).map(([k2, v]) => [k2, L() === 'ar' ? v.ar : v.en])].map(([k2, l]) => `<button class="chip ${preset === k2 ? 'on' : ''}" data-preset="${k2}">${esc(l)}</button>`).join('')}</div>
    <div class="scr-tools"><input id="scr-q" type="search" placeholder="${T(`🔎 ابحث في ${digits(cs.length)} شركة: رمز، اسم، أو لون (مثلًا: الأخضر)`, `🔎 Search ${cs.length} companies`)}" value="${esc(G.scrQ || '')}"><select id="scr-sec"><option value="">${T('كل القطاعات', 'All sectors')}</option>${secs.map((x) => `<option value="${x}" ${G.scrSec === x ? 'selected' : ''}>${esc(cs.find((c) => c.sector === x).sector_ar)}</option>`).join('')}</select><span class="muted small">${digits(list.length)} ${T('سهم', 'stocks')}</span></div>
    <div class="tbl-wrap"><table class="tbl2 hover">
      <tr>${th('symbol', T('السهم', 'Stock'))}${th('price', T('السعر', 'Price'))}<th>${T('٥ جلسات', '5d')}</th>${th('pe', 'P/E', 'pe')}${th('pb', 'P/B', 'pb')}${th('dy', T('عائد توزيع', 'Yield'), 'dy')}${th('nde', T('صافي دين/حقوق', 'ND/E'), 'nde')}${th('growth', T('نمو', 'Growth'), 'growth')}${th('rsi', 'RSI')}${th('tscore', T('فني', 'Tech'))}${th('red', T('ملاحظات', 'Notes'))}</tr>
      ${shown.map((x) => { const h = hist[x.c.symbol] || []; const ch5 = h.length > 1 ? x.c.price / h[Math.max(0, h.length - 6)] - 1 : 0; return `<tr data-sym="${x.c.symbol}"><td>${x.c.color ? `<i class="cdot" style="background:${x.c.color}"></i>` : ''}<b>${x.c.symbol}</b><div class="muted small">${esc(L() === 'ar' ? x.c.name_ar : x.c.name_en)}${x.c.nick_ar && L() === 'ar' ? ` · <span style="color:${x.c.color}">${esc(x.c.nick_ar)}</span>` : ''}</div></td><td class="num">${n(x.c.price, x.c.price < 1 ? 3 : 2)}</td><td>${spark(h.slice(-15))}<span class="num small ${cls(ch5)}">${pct(ch5)}</span></td><td class="num">${x.r.pe ? n(x.r.pe, 1) : '—'}</td><td class="num">${n(x.r.pb, 2)}</td><td class="num">${pctPlain(x.r.dy)}</td><td class="num">${x.r.nde == null ? '—' : n(x.r.nde, 2)}</td><td class="num ${cls(x.r.growth)}">${pct(x.r.growth, 0)}</td><td class="num ${x.t.last.rsi >= 70 ? 'down' : x.t.last.rsi <= 30 ? 'up' : ''}">${n(x.t.last.rsi, 0)}</td><td class="num ${cls(x.t.score)}">${{ up: '↗', down: '↘', side: '↔' }[x.t.trend]} ${digits((x.t.score > 0 ? '+' : '') + x.t.score)}</td><td>${'🔴'.repeat(Math.min(3, x.red))}${'🟢'.repeat(Math.min(3, x.green))}</td></tr>`; }).join('')}
    </table></div>${pages > 1 ? `<div class="pager">${Array.from({ length: pages }, (_, i) => `<button class="chip ${i === page ? 'on' : ''}" data-pg="${i}">${digits(i + 1)}</button>`).join('')}</div>` : ''}<p class="muted small">${T('اضغط على أي سهم تفتح ملفه الكامل. حط الماوس على ⓘ تعرف معنى المؤشر.', 'Click a stock for its full file. Hover ⓘ for definitions.')}</p></div>`, { wide: true });
  panel.onclick = (e) => {
    if (e.target.id === 'sc-x') return mapScreen();
    if (e.target.closest('#sc-exams')) return examsPanel(s);
    const pg = e.target.closest('[data-pg]')?.dataset.pg; if (pg) { G.scrPage = Number(pg); return screenerPanel(s); }
    const pr = e.target.closest('[data-preset]')?.dataset.preset; if (pr) { G.screenPreset = pr; G.scrPage = 0; return screenerPanel(s); }
    const so = e.target.closest('[data-sort]')?.dataset.sort; if (so) { G.sortKey = so; return screenerPanel(s); }
    const sym = e.target.closest('[data-sym]')?.dataset.sym; if (sym) { G.resTab = 'overview'; dossierPanel(s, sym); }
  };
  panel.onchange = (e) => { if (e.target.id === 'scr-sec') { G.scrSec = e.target.value; G.scrPage = 0; screenerPanel(s); } };
  const qi = $('scr-q');
  qi.oninput = () => { clearTimeout(G.scrT); G.scrT = setTimeout(() => { G.scrQ = qi.value; G.scrPage = 0; screenerPanel(s); const q2 = $('scr-q'); q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); }, 250); };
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
  const live = G.career && !readOnly;
  tabs.splice(1, 0, ...(live ? [['tech', T('📈 فني', '📈 Technical')]] : []), ['biz', T('🏭 النشاط', '🏭 Business')], ['val', T('📐 التقييم', '📐 Valuation')]);
  if (live) tabs.push(['contact', T('🤝 اتصالات', '🤝 Contacts')]);
  if (!tabs.some((x) => x[0] === G.resTab)) G.resTab = 'overview';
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
  } else if (tab === 'tech') body = techBody(sym);
  else if (tab === 'biz') body = bizBody(c, cs);
  else if (tab === 'val') body = valBody(c, cs);
  else if (tab === 'contact') body = contactBody(c, cs);
  const panel = s.panel(`<div class="sheet dossier">
    <div class="sheet-h"><h2>🗂️ ${c.symbol} — ${esc(L() === 'ar' ? c.name_ar : c.name_en)}</h2><div>${readOnly ? '' : `<button class="gbtn ghost small" id="ds-back">← ${T('الفلتر', 'Screener')}</button>`}<button class="gbtn ghost small" id="ds-x">✕</button></div></div>
    <div class="tabs2">${tabs.map(([k2, l]) => `<button class="${tab === k2 ? 'on' : ''}" data-tab="${k2}">${l}</button>`).join('')}</div>
    <div class="ds-body">${body}</div></div>`, { wide: true });
  const again = () => dossierPanel(s, sym, { readOnly, companies });
  if (tab === 'tech') mountTech(sym);
  if (tab === 'val') panel.onchange = (e) => { if (e.target.id === 'val-k') G.valK = Number(e.target.value) / 100; if (e.target.id === 'val-g') G.valG = Number(e.target.value) / 100; if (e.target.id === 'val-k' || e.target.id === 'val-g') again(); };
  panel.onclick = async (e) => {
    const tb = e.target.closest('[data-tab]')?.dataset.tab;
    if (tb) { G.resTab = tb; return again(); }
    const rg = e.target.closest('[data-rng]')?.dataset.rng; if (rg) { G.chartRange = Number(rg); return again(); }
    const ov = e.target.closest('[data-ov]')?.dataset.ov; if (ov) { G.chartShow = { ...chartShow(), [ov]: !chartShow()[ov] }; return again(); }
    const peer = e.target.closest('[data-peer]')?.dataset.peer; if (peer) { return dossierPanel(s, peer, { readOnly, companies }); }
    if (e.target.id === 'val-reset') { G.valK = null; G.valG = null; return again(); }
    const call = e.target.closest('[data-call]')?.dataset.call; if (call) return companyCall(s, c, cs, call);
    if (e.target.id === 'ds-back') return screenerPanel(s);
    if (e.target.id === 'ds-x') { if (readOnly) { s.closePanel(); return; } return mapScreen(); }
    if (e.target.id === 'buy-note') {
      const k = G.career;
      if (k.wallet < 250) { Term.noteBox(T('رصيد البنك مش مكفي.', 'Not enough in the bank.')); return; }
      k.wallet -= 250;
      const nt = researchNote(c, d, c.price, { day: k.dayIndex });
      k.notes = k.notes || {};
      k.notes[sym] = { ...nt, date: k.date };
      save(); hud();
      dossierPanel(s, sym);
    }
  };
}

// ------------------------------------------------------------------ RESEARCH: technical, business, valuation, contacts
const chartShow = () => G.chartShow || { s20: true, s50: true, s100: false, bb: true, lv: true };
const TONE = { pos: 'up', neg: 'down', neu: '' };
const fp = (v) => (v == null || !isFinite(v) ? '—' : n(v, v < 1 ? 3 : 2));
function techBody(sym) {
  const t = D.technical(G.career, sym);
  const rg = G.chartRange ?? 60, sh = chartShow(), L1 = t.last;
  const trendTxt = { up: T('صاعد ↗', 'Up ↗'), down: T('هابط ↘', 'Down ↘'), side: T('عرضي ↔', 'Sideways ↔') }[t.trend];
  const kv = (lbl, v, c = '', help = '') => `<div ${help ? `title="${esc(help)}"` : ''}><span>${lbl}${help ? ' ⓘ' : ''}</span><b class="num ${c}">${v}</b></div>`;
  const sc = t.score;
  const verdict = sc >= 2 ? T('الصورة الفنية إيجابية — بس افتكر: الفني بيقولك "إمتى"، والقوائم بتقولك "إيه".', 'Technical picture positive — technicals say "when", statements say "what".') : sc <= -2 ? T('الصورة الفنية سلبية — مش وقت تمسك سكينة بتقع.', 'Technical picture negative — don\'t catch a falling knife.') : T('الصورة الفنية مختلطة — مفيش إشارة واضحة.', 'Mixed technical picture — no clear signal.');
  return `<div class="tech">
    <div class="chips">${[[30, T('شهر ونص', '30')], [60, T('٣ شهور', '60')], [120, T('٦ شهور', '120')], [0, T('الكل', 'All')]].map(([v, l]) => `<button class="chip ${rg === v ? 'on' : ''}" data-rng="${v}">${l}</button>`).join('')}
      <span class="sep"></span>${[['s20', 'SMA20', '#facc15'], ['s50', 'SMA50', '#38bdf8'], ['s100', 'SMA100', '#c084fc'], ['bb', 'Bollinger', '#94a3b8'], ['lv', T('دعم/مقاومة', 'S/R'), '#22c55e']].map(([k2, l, c]) => `<button class="chip ov ${sh[k2] ? 'on' : ''}" data-ov="${k2}"><i style="background:${c}"></i>${l}</button>`).join('')}</div>
    <div class="chart-wrap"><canvas id="tech-cv"></canvas><div class="readout num" id="tech-ro"></div></div>
    <div class="tech-grid">
      <div class="kv">
        ${kv(T('الاتجاه', 'Trend'), trendTxt, t.trend === 'up' ? 'up' : t.trend === 'down' ? 'down' : '')}
        ${kv('RSI 14', n(L1.rsi, 0), L1.rsi >= 70 ? 'down' : L1.rsi <= 30 ? 'up' : '', T('مؤشر القوة النسبية: فوق ٧٠ تشبع شرائي، تحت ٣٠ تشبع بيعي.', 'Relative strength: >70 overbought, <30 oversold.'))}
        ${kv('MACD', `${n(L1.macd, 3)} / ${n(L1.signal, 3)}`, cls(L1.hist), T('الفرق بين متوسط أسي ١٢ و٢٦ يوم، وخط الإشارة متوسط ٩ أيام منه. فوق الإشارة = زخم إيجابي.', 'EMA12 − EMA26 vs its 9-day signal.'))}
        ${kv('ATR 14', `${fp(L1.atr)} (${pctPlain(L1.atrPct)})`, '', T('متوسط المدى الحقيقي: السهم بيتحرك قد إيه في اليوم. استخدمه لحساب وقف الخسارة.', 'Average true range: typical daily move.'))}
        ${kv('SMA 20 / 50 / 100', `${fp(L1.sma20)} · ${fp(L1.sma50)} · ${fp(L1.sma100)}`)}
        ${kv(T('بولينجر (أعلى/أسفل)', 'Bollinger (up/low)'), `${fp(L1.bbUp)} · ${fp(L1.bbLo)}`, '', T('متوسط ٢٠ ± انحرافين معياريين. ٩٥٪ من الحركة جوه النطاق.', 'SMA20 ± 2 standard deviations.'))}
        ${kv(T('أعلى/أدنى ٦ شهور', '6-month high/low'), `${fp(t.hi)} · ${fp(t.lo)}`)}
        ${kv(T('بُعده عن القمة', 'Off the high'), pct(t.fromHi), cls(t.fromHi))}
        ${kv(T('أداء ٥ / ٢٠ / ٦٠ جلسة', 'Return 5/20/60'), `${pct(t.ret.d5)} · ${pct(t.ret.d20)} · ${pct(t.ret.d60)}`)}
        ${kv(T('الأحجام ÷ متوسط ٢٠', 'Volume ÷ 20d avg'), mult(L1.volRatio))}
        ${kv(T('دعم', 'Support'), t.levels.support ? `${fp(t.levels.support)} <small>(${digits(t.levels.supportTouches)}×)</small>` : '—', 'up')}
        ${kv(T('مقاومة', 'Resistance'), t.levels.resistance ? `${fp(t.levels.resistance)} <small>(${digits(t.levels.resistanceTouches)}×)</small>` : T('مفيش — قمة جديدة', 'none — at highs'), 'down')}
        ${kv(T('وقف خسارة مقترح', 'Suggested stop'), `${fp(t.stop)} (${pct(t.stop / t.price - 1)})`, 'down', T('تحت الدعم بشوية أو ٢×ATR تحت السعر — اللي أقرب.', 'Just under support or 2×ATR below price.'))}
      </div>
      <div><h4>🧭 ${T('القراءة الفنية', 'Reading')}</h4>${t.signals.map((x) => `<div class="sig ${TONE[x.tone]}">${x.tone === 'pos' ? '🟢' : x.tone === 'neg' ? '🔴' : '⚪'} ${esc(L() === 'ar' ? x.ar : x.en)}</div>`).join('')}
        <div class="verdict ${sc >= 2 ? 'up' : sc <= -2 ? 'down' : ''}"><b>${T('الخلاصة', 'Bottom line')} (${digits((sc > 0 ? '+' : '') + sc)}):</b> ${verdict}</div></div>
    </div>
    <details class="learn"><summary>📘 ${T('إزاي تقرا الشارت ده؟', 'How to read this chart')}</summary>
      <p><b>${T('الشموع', 'Candles')}:</b> ${T('كل شمعة = جلسة. الجسم من الفتح للإقفال، والفتيل أعلى وأقل سعر. المفرغة الخضرا = قفل أعلى من الفتح، والمليانة الحمرا = قفل أقل.', 'Each candle is a session: body open→close, wicks high/low.')}</p>
      <p><b>${T('المتوسطات المتحركة', 'Moving averages')}:</b> ${T('متوسط آخر ٢٠ أو ٥٠ أو ١٠٠ إقفال. السعر فوقهم والقصير فوق الطويل = اتجاه صاعد. القصير لما يقطع الطويل لفوق = "تقاطع ذهبي"، ولتحت = "تقاطع مميت".', 'Price above rising averages = uptrend; 20 crossing 50 = golden/death cross.')}</p>
      <p><b>${T('بولينجر', 'Bollinger')}:</b> ${T('النطاق بيوسع مع التذبذب ويضيق مع الهدوء. الضيق الشديد ("الانضغاط") غالبًا بيسبق حركة كبيرة.', 'Bands widen with volatility; a squeeze often precedes a big move.')}</p>
      <p><b>RSI:</b> ${T('من ٠ لـ ١٠٠ — بيقيس قوة الصعود مقابل الهبوط في ١٤ جلسة. فوق ٧٠ تشبع شرائي وتحت ٣٠ تشبع بيعي. في الاتجاهات القوية ممكن يفضل فوق ٧٠ أسابيع.', '0–100 momentum over 14 sessions.')}</p>
      <p><b>MACD:</b> ${T('الخط الأزرق = الفرق بين متوسطين أسيين، والبرتقالي = إشارته. الأعمدة = الفرق بينهم. لما الأعمدة تقلب من سالب لموجب الزخم بيتحسن.', 'Histogram flipping positive = improving momentum.')}</p>
      <p><b>${T('الدعم والمقاومة', 'Support & resistance')}:</b> ${T('أسعار السهم ارتد منها أكتر من مرة. كسر الدعم بأحجام عالية إشارة سلبية قوية، واختراق المقاومة بأحجام عالية إشارة إيجابية.', 'Levels the price bounced off; breaks on volume matter.')}</p>
      <p class="muted">${T('⚠️ الشارت ممكن يترسم بفلوس الشلة: سهم صغير بأحجام فجأة ومفيش إفصاح = افتح القوائم والإفصاحات الأول.', '⚠️ Charts can be painted by pump groups.')}</p>
    </details></div>`;
}
let techChart = null;
function mountTech(sym) {
  const cv = $('tech-cv'); if (!cv) return;
  techChart?.destroy();
  const t = D.technical(G.career, sym);
  const lastT = t.bars.at(-1).t;
  requestAnimationFrame(() => {
    techChart = drawChart(cv, t, { range: G.chartRange ?? 60, show: chartShow(), readout: $('tech-ro'), idle: T('حرّك الماوس/صباعك على الشارت تشوف تفاصيل كل جلسة', 'Hover the chart for each session'), dayLabel: (tt) => (tt === lastT ? T('آخر جلسة', 'last') : T(`من ${digits(lastT - tt)} جلسة`, `${lastT - tt} sessions ago`)) });
  });
}

function bizBody(c, cs) {
  const p = D.profile(c, cs);
  const d = dossier(c);
  return `<div class="biz">
    <p class="desc big">${esc(p.activity)}</p>
    <div class="biz-grid">
      <div><h4>💰 ${T('الإيرادات جاية منين؟ (آخر سنة)', 'Where revenue comes from (last FY)')}</h4>
        ${p.segments.map((x) => `<div class="own"><span>${esc(x.name)}</span><div class="bar"><i style="width:${Math.round(x.share * 100)}%"></i></div><b class="num">${pctPlain(x.share, 0)}</b><small class="num muted">${mil(x.revenue)} ${T('م', 'm')}</small></div>`).join('')}
        <div class="kv">
          <div><span>${T('عدد', 'Count of')} ${esc(p.units.label)}</span><b class="num">${n(p.units.n)}</b></div>
          <div><span>${T('الموظفين', 'Employees')}</span><b class="num">${n(p.employees)}</b></div>
          <div><span>${T('سنة التأسيس / القيد', 'Founded / listed')}</span><b class="num">${digits(p.founded)} / ${digits(p.listed)}</b></div>
          <div><span>${T('المقر الرئيسي', 'HQ')}</span><b>${esc(p.hq)}</b></div>
          <div><span>${T('المواقع', 'Sites')}</span><b>${esc(p.sites.join('، '))}</b></div>
          <div><span>${T('إيرادات بالدولار/تصدير', 'USD/export revenue')}</span><b class="num">${pctPlain(p.exportPct, 0)}</b></div>
          <div><span>${T('الأسهم حرة التداول', 'Free float')}</span><b class="num">${pctPlain(p.freeFloat, 0)}</b></div>
          <div><span>${T('مراقب الحسابات', 'Auditor')}</span><b>${esc(d.auditor)}</b></div>
        </div></div>
      <div>
        <h4>👥 ${T('العملاء', 'Clients')}</h4><p>${esc(p.clients)}</p>
        <h4>⚙️ ${T('أهم مدخلات التكلفة', 'Key cost inputs')}</h4><p>${esc(p.inputs)}</p>
        <h4>📏 ${T('المؤشرات اللي المحللين بيتابعوها', 'KPIs analysts watch')}</h4><ul>${p.kpis.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h4>⚠️ ${T('المخاطر', 'Risks')}</h4><ul class="risks">${p.risks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h4>🏁 ${T('المنافسين في البورصة', 'Listed peers')}</h4><div class="chips">${p.peers.length ? p.peers.map((x) => `<button class="chip" data-peer="${x}">${x}</button>`).join('') : `<span class="muted">${T('مفيش شركة تانية مقيدة في نفس القطاع.', 'No listed peer in this sector.')}</span>`}</div>
        <h4>👔 ${T('الإدارة', 'Management')}</h4><p>${T('رئيس مجلس الإدارة', 'Chair')}: <b>${esc(p.chair || '—')}</b><br>${T('الرئيس التنفيذي', 'CEO')}: <b>${esc(p.ceo || '—')}</b><br>${T('المدير المالي', 'CFO')}: <b>${esc(p.cfo || '—')}</b></p>
      </div></div></div>`;
}

function valBody(c, cs) {
  const v = D.valuation(c, cs, { k: G.valK ?? null, g: G.valG ?? null, rate: G.career?.world?.macro?.rate ?? 0.25 });
  const pr = c.price;
  const rng = v.range;
  const pos = (x) => (rng ? Math.max(0, Math.min(100, ((x - rng.lo * 0.85) / (rng.hi * 1.15 - rng.lo * 0.85)) * 100)) : 50);
  return `<div class="val">
    <div class="val-head">
      ${rng ? `<div class="fv-bar"><div class="fv-range" style="left:${pos(rng.lo)}%;right:${100 - pos(rng.hi)}%"></div><i class="fv-mid" style="left:${pos(rng.mid)}%" title="${T('الوسيط', 'Median')}"></i><i class="fv-px" style="left:${pos(pr)}%"></i>
        <span class="lbl lo num" style="left:${pos(rng.lo)}%">${fp(rng.lo)}</span><span class="lbl hi num" style="left:${pos(rng.hi)}%">${fp(rng.hi)}</span><span class="lbl px num" style="left:${pos(pr)}%">▲ ${T('السعر', 'Price')} ${fp(pr)}</span></div>
      <p class="big">${T('القيمة العادلة (الوسيط بين الطرق)', 'Fair value (median of methods)')}: <b class="num">${fp(rng.mid)}</b> — ${T('الفرق عن السعر', 'vs price')} <b class="num ${cls(v.upside)}">${pct(v.upside)}</b></p>` : `<p class="muted">${T('مفيش بيانات كفاية للتقييم (خسائر أو قيمة دفترية سالبة).', 'Not enough data to value (losses or negative equity).')}</p>`}
    </div>
    <div class="val-grid">
      <div><h4>🧮 ${T('طرق التقييم', 'Methods')}</h4><table class="tbl2"><tr><th>${T('الطريقة', 'Method')}</th><th>${T('القيمة للسهم', 'Value/share')}</th><th>${T('مقابل السعر', 'vs price')}</th></tr>
        ${v.methods.map((m) => `<tr><td>${esc(m.ar)}</td><td class="num">${fp(m.value)}</td><td class="num ${cls(m.value / pr - 1)}">${pct(m.value / pr - 1)}</td></tr>`).join('')}</table>
        <p class="muted small">${T('ربحية السهم', 'EPS')} ${fp(v.eps)} · ${T('دفترية السهم', 'BVPS')} ${fp(v.bvps)} · ${T('كوبون', 'DPS')} ${fp(v.dps)}</p>
        <h4>🏁 ${T('مقارنة بالمنافسين', 'Peer comparison')}</h4>${v.peers.length ? `<table class="tbl2 small"><tr><th></th><th>P/E</th><th>P/B</th><th>EV/EBITDA</th><th>${T('صافي دين/حقوق', 'ND/E')}</th><th>ROE</th></tr>
          <tr class="b"><td>${c.symbol}</td>${(() => { const r = ratios(c, dossier(c), pr); return `<td class="num">${r.pe ? n(r.pe, 1) : '—'}</td><td class="num">${n(r.pb, 2)}</td><td class="num">${r.evEbitda ? n(r.evEbitda, 1) : '—'}</td><td class="num">${r.nde == null ? '—' : n(r.nde, 2)}</td><td class="num">${pctPlain(r.roe)}</td>`; })()}</tr>
          ${v.peers.map((x) => `<tr data-peer="${x.s}" class="link"><td>${x.s}</td><td class="num">${x.pe ? n(x.pe, 1) : '—'}</td><td class="num">${n(x.pb, 2)}</td><td class="num">${x.evEbitda ? n(x.evEbitda, 1) : '—'}</td><td class="num">${x.nde == null ? '—' : n(x.nde, 2)}</td><td class="num">${pctPlain(x.roe)}</td></tr>`).join('')}
          <tr class="muted"><td>${T('الوسيط', 'Median')}</td><td class="num">${v.med.pe ? n(v.med.pe, 1) : '—'}</td><td class="num">${v.med.pb ? n(v.med.pb, 2) : '—'}</td><td class="num">${v.med.evEbitda ? n(v.med.evEbitda, 1) : '—'}</td><td></td><td></td></tr></table>` : `<p class="muted">${T('مفيش منافسين مقيدين — التقييم بالمضاعفات مش متاح.', 'No listed peers — multiples not available.')}</p>`}
      </div>
      <div><h4>💵 ${T('التدفقات النقدية المخصومة (DCF)', 'Discounted cash flow')}</h4>
        <div class="dcf-in"><label>${T('معدل الخصم k', 'Discount rate k')} <input id="val-k" type="number" step="0.5" min="10" max="50" value="${(v.k * 100).toFixed(1)}">٪</label>
          <label>${T('النمو g (أول سنة)', 'Growth g (yr 1)')} <input id="val-g" type="number" step="1" min="-10" max="60" value="${(v.g * 100).toFixed(0)}">٪</label>
          <button class="gbtn ghost small" id="val-reset">↺</button></div>
        <p class="muted small">${T(`k = فايدة المركزي (${pctPlain(G.career?.world?.macro?.rate ?? 0.25)}) + علاوة مخاطر ٦٪. النمو بيقل تدريجيًا، والنمو الدائم بعد ٥ سنين ${pctPlain(v.tg, 0)}.`, `k = CBE rate + 6% premium. Growth fades; terminal growth ${pctPlain(v.tg, 0)}.`)}</p>
        ${v.dcf ? `<table class="tbl2 small"><tr><th>${T('السنة', 'Year')}</th><th>FCF ${T('(مليون)', '(m)')}</th><th>${T('القيمة الحالية', 'PV')}</th></tr>${v.dcf.rows.map((r) => `<tr><td class="num">${digits(r.t)}</td><td class="num ${cls(r.fcf)}">${mil(r.fcf)}</td><td class="num">${mil(r.pv)}</td></tr>`).join('')}
          <tr><td>${T('القيمة النهائية (مخصومة)', 'Terminal value (PV)')}</td><td></td><td class="num">${mil(v.dcf.pvTv)}</td></tr>
          <tr><td>${T('ناقص صافي الدين', 'Less net debt')}</td><td></td><td class="num down">${mil(-v.dcf.netDebt)}</td></tr>
          <tr class="b"><td>${T('قيمة حقوق الملكية', 'Equity value')}</td><td></td><td class="num">${mil(v.dcf.equity)}</td></tr>
          <tr class="b"><td>${T('للسهم', 'Per share')}</td><td></td><td class="num ${cls(v.dcf.perShare / pr - 1)}">${fp(v.dcf.perShare)}</td></tr></table>
          ${v.dcf.perShare <= 0 ? `<p class="fl red">🔴 ${T('التدفق الحر سالب أو الدين أكبر من قيمة التدفقات — الـ DCF مش بيدعم أي قيمة للسهم بالافتراضات دي.', 'FCF negative or debt exceeds the cash flows — DCF supports no value.')}</p>` : ''}` : `<p class="muted">${T('البنوك مبتتقيمش بالـ DCF (الفلوس هي المادة الخام بتاعتها) — استخدم مضاعف الدفترية وخصم التوزيعات.', 'Banks are not valued by DCF — use P/B and dividends.')}</p>`}
        <p class="muted small">⚠️ ${T('التقييم رأي مبني على افتراضات، مش توصية. غيّر k وg وشوف القيمة بتتحرك قد إيه — ده اسمه تحليل الحساسية.', 'A valuation is assumptions, not advice. Move k and g to see the sensitivity.')}</p>
      </div></div></div>`;
}

function contactBody(c, cs) {
  const p = D.profile(c, cs);
  const k = G.career;
  return `<div class="contact-grid">
    <div class="ccard">${ava(callAvatar(p.ir.name, p.ir.female, c.symbol + 'ir'), 64, { crop: 'face' })}<div><h4>📧 ${T('علاقات المستثمرين', 'Investor relations')}</h4><b>${esc(p.ir.name)}</b><div class="muted small num">${esc(p.ir.email)}</div>
      <p class="small">${T('بيرد على أسئلة المستثمرين عن النشاط والنتايج والديون والتوزيعات — من المعلومات المنشورة بس.', 'Answers investor questions from public information only.')}</p>
      <button class="gbtn small" data-call="ir">📞 ${T('اتصل', 'Call')}</button></div></div>
    <div class="ccard">${p.mm ? `${ava(callAvatar(p.mm.trader, p.mm.female, c.symbol + 'mm'), 64, { crop: 'face' })}<div><h4>🏦 ${T('صانع السوق', 'Market maker')}</h4><b>${esc(p.mm.firm)}</b><div>${T('المتداول المسؤول', 'Trader')}: <b>${esc(p.mm.trader)}</b></div>
      <table class="tbl2 small"><tr><td>${T('أقصى فرق بين العرض والطلب', 'Max spread')}</td><td class="num">${pctPlain(p.mm.maxSpread)}</td></tr><tr><td>${T('أقل كمية في كل أمر', 'Min quote size')}</td><td class="num">${n(p.mm.minQuote)} ${T('سهم', 'sh')}</td></tr><tr><td>${T('التواجد المطلوب من وقت الجلسة', 'Required presence')}</td><td class="num">${pctPlain(p.mm.presence, 0)}</td></tr><tr><td>${T('من سنة', 'Since')}</td><td class="num">${digits(p.mm.since)}</td></tr></table>
      <button class="gbtn small" data-call="mm">📞 ${T('اتصل', 'Call')}</button></div>`
    : `<div><h4>🏦 ${T('صانع السوق', 'Market maker')}</h4><p>${T('السهم ده سيولته عالية ومش محتاج صانع سوق: آلاف المتداولين بيعملوا الدور ده كل يوم.', 'This stock is liquid enough that it needs no market maker.')}</p><p class="muted small">${T('صناع السوق بيتعينوا للأسهم الضعيفة السيولة عشان يضمنوا إن فيه دايمًا سعر شراء وسعر بيع قريبين من بعض.', 'Market makers are appointed for illiquid stocks to guarantee two-way quotes.')}</p></div>`}</div>
  </div>
  ${k.story?.flags?.mmOffer ? `<p class="muted small">${T('قرارك مع صانع السوق اتسجّل في ملفك', 'Your market-maker decision is on file')}: <b>${{ accept: T('وافقت', 'accepted'), refuse: T('رفضت', 'refused'), report: T('بلّغت', 'reported') }[k.story.flags.mmOffer]}</b></p>` : ''}`;
}
function callAvatar(name, female, seed) {
  let h = 0; for (const ch of String(seed) + name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pick = (a) => a[(h = (h * 1103515245 + 12345) >>> 0) % a.length];
  return female ? { gender: 'f', skin: pick([0, 1, 2]), hijab: pick([true, false]), hijabColor: pick(['#2c4a7a', '#6b3a4a', '#3a5b4a']), hair: pick(HAIR_F), hairColor: pick([0, 1, 2]), outfit: pick([0, 1, 3]), glasses: pick([true, false]), mood: 'neutral' }
    : { gender: 'm', skin: pick([0, 1, 2, 3]), hair: pick(HAIR_M.filter((x) => x !== 'bald')), hairColor: pick([0, 1, 3]), outfit: pick([0, 1, 3]), glasses: pick([true, false]), beard: pick([null, 'stubble', 'mustache']), mood: 'neutral' };
}

async function companyCall(s, c, cs, who) {
  const k = G.career, p = D.profile(c, cs), d = dossier(c), r = ratios(c, d, c.price), y = d.statements.at(-1), y0 = d.statements.at(-2);
  const person = who === 'mm' ? { name: p.mm.trader, female: p.mm.female, role: p.mm.firm } : { name: p.ir.name, female: p.ir.female, role: T('علاقات المستثمرين', 'IR') + ' — ' + (L() === 'ar' ? c.name_ar : c.name_en) };
  NPC.call = { name_ar: `${person.name} (${person.role})`, name_en: `${person.name} (${person.role})`, av: callAvatar(person.name, person.female, c.symbol + who) };
  s.closePanel();
  s.px.setNpc({ ...NPC.call.av }, 'neutral');
  sfx('feed');
  const back = () => { save(); hud(); G.resTab = 'contact'; dossierPanel(s, c.symbol); };
  if (who === 'ir') {
    await s.say('call', T(`ألو، مع حضرتك ${person.name} من علاقات المستثمرين في ${c.name_ar}. أقدر أفيد حضرتك بإيه؟`, `Hello, ${person.name}, investor relations at ${c.name_en}. How can I help?`));
    for (let i = 0; i < 6; i++) {
      const q = await s.ask([
        { label: T('🏭 الشركة بتكسب منين بالظبط؟', '🏭 How exactly do you make money?'), value: 'biz' },
        { label: T('📊 إيه أخبار النتايج؟', '📊 How are results?'), value: 'res' },
        { label: T('🏦 الديون وخطة السداد؟', '🏦 Debt and repayment plan?'), value: 'debt' },
        { label: T('🎁 سياسة التوزيعات؟', '🎁 Dividend policy?'), value: 'div' },
        { label: T('🤫 في أخبار جاية قريب؟', '🤫 Any news coming soon?'), value: 'inside' },
        { label: T('👋 شكرًا، مع السلامة', '👋 Thanks, bye'), value: 'end' },
      ]);
      if (q === 'end') break;
      if (q === 'biz') await s.say('call', T(`${p.activity} أكبر نشاط عندنا "${p.segments[0].name}" بحوالي ${pctPlain(p.segments[0].share, 0)} من الإيرادات. ${p.exportPct ? `و${pctPlain(p.exportPct, 0)} من إيراداتنا بالدولار.` : ''}`, `${p.segments[0].name} is our largest segment (${pctPlain(p.segments[0].share, 0)} of revenue).`));
      if (q === 'res') {
        const top = d.bank ? y.operatingIncome : y.revenue, top0 = d.bank ? y0.operatingIncome : y0.revenue;
        await s.say('call', T(`آخر سنة مالية: ${d.bank ? 'دخل التشغيل' : 'الإيرادات'} ${mil(top)} مليون (${pct(top / top0 - 1)} عن السنة اللي قبلها)، وصافي الربح ${mil(y.netIncome)} مليون (${pct(y.netIncome / y0.netIncome - 1)}). ${!d.bank && y.cfo < y.netIncome * 0.6 ? 'بصراحة التحصيل من العملاء كان أبطأ من المعتاد.' : ''} كل التفاصيل في القوائم المنشورة على شاشة البورصة.`, `Last FY: top line ${mil(top)}m, net income ${mil(y.netIncome)}m. Full detail is in the published statements.`));
      }
      if (q === 'debt') {
        if (d.bank) await s.say('call', T(`إحنا بنك — التمويل الأساسي ودائع العملاء. نسبة كفاية رأس المال ${pctPlain(r.car)} فوق الحد الأدنى الرقابي، والقروض المتعثرة ${pctPlain(r.npl)}.`, `We're a bank: deposits fund us. CAR ${pctPlain(r.car)}, NPL ${pctPlain(r.npl)}.`));
        else {
          const debts = d.debt, near = debts.filter((x) => x.short || x.maturity <= 2027).reduce((s2, x) => s2 + x.amount, 0);
          await s.say('call', T(`إجمالي القروض ${mil(y.debt)} مليون، والكاش ${mil(y.cash)} مليون، يعني صافي دين ${mil(r.netDebt)} مليون (${n(r.nde, 2)} من حقوق الملكية). ${pctPlain(r.usdDebtShare, 0)} منها بالدولار. المستحق خلال سنة تقريبًا ${mil(near)} مليون. ${r.coverage != null && r.coverage < 1.5 ? 'وإحنا في مفاوضات مع البنوك على إعادة جدولة جزء.' : 'وخطة السداد ماشية من التدفقات التشغيلية.'}`, `Debt ${mil(y.debt)}m, cash ${mil(y.cash)}m, ${pctPlain(r.usdDebtShare, 0)} in USD.`));
        }
      }
      if (q === 'div') await s.say('call', T(y.dps > 0 ? `آخر كوبون ${fp(y.dps)} ج للسهم، يعني توزيع حوالي ${pctPlain(y.dps / Math.max(0.001, y.eps), 0)} من الربح. أي كوبون جديد بيتعلن على الشاشة الأول بتاريخ الاستحقاق.` : 'الشركة مش بتوزع حاليًا — الأولوية لسداد الديون والتوسعات.', y.dps > 0 ? `Last dividend ${fp(y.dps)} per share.` : 'No dividend currently — priority is debt and growth.'));
      if (q === 'inside') {
        const res = S.irCall(k, c.symbol);
        if (res.slip) {
          await s.say('call', T('بص… بيني وبينك ومتقولش إني قلتلك: في مستثمر استراتيجي بيدرس عرض شراء للشركة، والإعلان ممكن يطلع في أي وقت. لو مكانك… 😉', 'Between us… a strategic investor is studying a bid. The announcement could come any time. If I were you… 😉'), 'smug');
          const ch = await s.ask([{ label: T('📣 أبلغ الهيئة إن في تسريب', '📣 Report the leak to the regulator'), value: 'report' }, { label: T('🙅 أنا ماسمعتش حاجة', '🙅 I didn\'t hear anything'), value: 'ignore' }, { label: T('🤑 شكرًا يا باشا…', '🤑 Thanks…'), value: 'keep' }]);
          S.tipDecision(k, c.symbol, ch);
          if (ch === 'keep') await s.say('me', T(`(لو اشتريت ${c.symbol} النهارده بناءً على الكلام ده، ده تداول بناءً على معلومات داخلية… وده جريمة.)`, `(Buying ${c.symbol} today on this is insider trading — a crime.)`), 'worried');
          else if (ch === 'report') toastG(T('📣 اتبلّغ — +٣٠ XP، والنزاهة زادت', '📣 Reported — +30 XP'));
          break;
        }
        await s.say('call', T('حضرتك عارف إن أي معلومة جوهرية لازم تتنشر على شاشة البورصة للكل في نفس اللحظة. مقدرش أقول لحد حاجة قبل التاني — ده القانون.', 'Material information is published to everyone at once on the exchange screen. I can\'t tell anyone first — that\'s the law.'));
      }
    }
    return back();
  }
  // market maker
  await s.say('call', T(`أهلًا، ${person.name} من ${p.mm.firm}. إحنا صانع السوق المرخّص على ${c.symbol} من ${digits(p.mm.since)}.`, `Hi, ${person.name} at ${p.mm.firm}, licensed market maker on ${c.symbol} since ${p.mm.since}.`));
  const pos = k.account?.positions?.find((x) => x.symbol === c.symbol);
  let offered = false;
  for (let i = 0; i < 6; i++) {
    const q = await s.ask([
      { label: T('📋 إيه التزاماتكم بالظبط؟', '📋 What exactly are your obligations?'), value: 'oblig' },
      { label: T('↔️ ليه الفرق بين العرض والطلب واسع؟', '↔️ Why is the spread wide?'), value: 'spread' },
      { label: T('📦 عايز أبيع كمية كبيرة', '📦 I want to sell a big block'), value: 'block' },
      { label: T('💸 إنتو بتكسبوا منين؟', '💸 How do you make money?'), value: 'earn' },
      { label: T('👋 شكرًا', '👋 Thanks'), value: 'end' },
    ]);
    if (q === 'end') break;
    if (q === 'oblig') await s.say('call', T(`طول الجلسة لازم يكون لينا أمر شراء وأمر بيع على الشاشة، الفرق بينهم ميزيدش عن ${pctPlain(p.mm.maxSpread)}، وكل أمر مش أقل من ${n(p.mm.minQuote)} سهم، ونكون موجودين على الأقل ${pctPlain(p.mm.presence, 0)} من وقت الجلسة. لو قصّرنا البورصة بتحاسبنا.`, `Two-sided quotes all session, spread ≤ ${pctPlain(p.mm.maxSpread)}, min ${n(p.mm.minQuote)} shares, ${pctPlain(p.mm.presence, 0)} presence.`));
    if (q === 'spread') await s.say('call', T('السهم ده بيتداول بأحجام قليلة. كل ما الأحجام أقل، كل ما المخاطرة عليّا أكبر إني أمسك بضاعة ومحدش يشتريها، فبوسّع الفرق في حدود المسموح. لو الفرق عدّى الحد ده بقى مخالفة علينا — وتقدر تشتكي للبورصة.', 'Low volume means more inventory risk, so the spread widens within the limit. Beyond it, it\'s a violation you can report.'));
    if (q === 'block') await s.say('call', T(`لو رميت كمية كبيرة بسعر السوق هتكسر السعر عليك وعلى الكل. الأفضل تقسّمها على كذا جلسة بأوامر محددة السعر، أو لو الكمية فوق ${n(p.mm.minQuote * 20)} سهم نشوف لك "صفقة كبيرة" مع مشتري مؤسسي بخصم بسيط.`, 'Don\'t dump at market: split it over sessions with limits, or arrange a block trade at a small discount.'));
    if (q === 'earn') await s.say('call', T('من الفرق بين سعر الشراء وسعر البيع، ومن عمولات مخفضة من البورصة مقابل الالتزامات. مش من إننا نوجّه السعر — ده ممنوع.', 'From the spread and fee rebates for our obligations — not from steering the price. That\'s forbidden.'));
    if (!offered && pos?.qty) {
      offered = true;
      const o = S.mmCall(k, c.symbol, pos.qty);
      if (o.offer) {
        await s.say('call', T(`بص… إنت ماسك ${n(pos.qty)} سهم ${c.symbol}. لو عايز تقييم محفظتك آخر النهار يبقى أحلى، أنا ممكن أظبط لك الإقفال ٣–٤٪ فوق في آخر ٥ دقايق. ${n(o.fee)} ج كاش وبس، ومحدش هياخد باله.`, `You hold ${n(pos.qty)} ${c.symbol}. For EGP ${o.fee}, I can lift the close 3–4% in the last five minutes. Nobody will notice.`), 'smug');
        const ch = await s.ask([{ label: T(`💰 موافق (${n(o.fee)} ج)`, `💰 Deal (EGP ${o.fee})`), value: 'accept' }, { label: T('🚫 لأ، ده تلاعب', '🚫 No, that\'s manipulation'), value: 'refuse' }, { label: T('📣 هبلّغ الهيئة', '📣 I\'ll report you'), value: 'report' }]);
        S.mmDecision(k, c.symbol, ch);
        if (ch === 'accept') await s.say('call', T('تمام يا باشا. اعتبره حصل 😎', 'Done, boss 😎'), 'smug');
        else if (ch === 'refuse') await s.say('call', T('خلاص خلاص… كنت بهزر معاك. 😅', 'Relax… I was joking. 😅'), 'worried');
        else { await s.say('call', T('إيه؟! لأ استنى بس— (قفل السكة)', 'What?! Wait— (hangs up)'), 'angry'); toastG(T('📣 اتبلّغ — +٤٠ XP', '📣 Reported — +40 XP')); }
        break;
      }
    }
  }
  return back();
}

// ------------------------------------------------------------------ EXAMS (research house)
function examsPanel(s) {
  const k = G.career;
  const lvl = D.examLevel(k);
  const reasons = { PREV: T('لازم تنجح في المستوى اللي قبله', 'Pass the previous level first'), DONE: T('ناجح ✅', 'Passed ✅'), TODAY: T('امتحنت النهارده — حاول الجلسة الجاية', 'Tried today — next session'), FEE: T('الرسوم مش مكفية في البنك', 'Not enough in the bank') };
  const needs = Object.entries(S.ENDING_EXAMS).filter(() => k.difficulty && k.difficulty !== 'easy').map(([id, l]) => `${S.ENDINGS[id].icon} ${esc(S.ENDINGS[id][L()])}: ${T('مستوى', 'level')} ${digits(l)}`).join(' · ');
  const panel = s.panel(`<div class="sheet exams">
    <div class="sheet-h"><h2>🎓 ${T('امتحانات الرخصة المهنية', 'Licensing exams')}</h2><button class="gbtn ghost small" id="ex-x">✕</button></div>
    <p>${T('خمس مستويات زي شهادات المحللين الحقيقية. الأسئلة بتتولد من أرقام الشركات والشارتات اللي قدامك في اللعبة — يعني لازم تفتح الملفات وتحسب. كل مستوى بيفتح اللي بعده، ونجاحك بيدّيك XP وشارات.', 'Five levels. Questions are built from the live companies and charts — you have to open the files and compute.')}</p>
    ${needs ? `<p class="muted small">🔒 ${T('النهايات الكبيرة محتاجة رخصة', 'Big endings need a licence')}: ${needs}</p>` : ''}
    <div class="ex-list">${Object.entries(D.EXAMS).map(([l, e]) => { const L0 = Number(l); const st = k.exams?.[L0]; const can = D.canTakeExam(k, L0); return `<div class="ex-card ${st?.passed ? 'done' : L0 === lvl + 1 ? 'next' : 'locked'}">
      <b>${esc(L() === 'ar' ? e.ar : e.en)}</b>
      <span class="muted small">${digits(e.n)} ${T('أسئلة', 'questions')} · ${T('النجاح', 'pass')} ${pctPlain(D.passMark(k, L0), 0)} · ${T('الرسوم', 'fee')} ${egp(e.fee)} · +${digits(e.xp)} XP</span>
      ${st ? `<span class="small">${T('أحسن نتيجة', 'Best')}: <b class="num">${pctPlain(st.best, 0)}</b> · ${T('محاولات', 'tries')} ${digits(st.tries)}</span>` : ''}
      ${can.ok ? `<button class="gbtn gold small" data-exam="${L0}">✍️ ${T('ادخل الامتحان', 'Sit the exam')}</button>` : `<span class="tag">${reasons[can.reason]}</span>`}</div>`; }).join('')}</div></div>`, { wide: true });
  panel.onclick = (e) => {
    if (e.target.id === 'ex-x') return screenerPanel(s);
    const L0 = e.target.closest('[data-exam]')?.dataset.exam; if (L0) startExam(s, Number(L0));
  };
}
function startExam(s, level) {
  const k = G.career;
  if (!D.canTakeExam(k, level).ok) return examsPanel(s);
  k.wallet -= D.EXAMS[level].fee;
  const ex = D.makeExam(k, level, String(k.dayIndex));
  save(); hud();
  const ans = new Array(ex.questions.length).fill(-1);
  const secs = level >= 4 ? 120 : level >= 2 ? 90 : 60;
  let i = 0, timer = null;
  const show = () => {
    clearInterval(timer);
    if (i >= ex.questions.length) return finish();
    const q = ex.questions[i];
    let left = secs;
    const panel = s.panel(`<div class="sheet exam-q">
      <div class="sheet-h"><h2>✍️ ${esc(L() === 'ar' ? D.EXAMS[level].ar : D.EXAMS[level].en)}</h2><span class="num timer" id="ex-t">${digits(left)}</span></div>
      <div class="ex-prog"><i style="width:${(i / ex.questions.length) * 100}%"></i></div>
      <p class="muted small">${T('سؤال', 'Question')} ${digits(i + 1)}/${digits(ex.questions.length)} — ${T('تقدر تفتح ملفات الشركات من الفلتر في جلسة تانية، بس الوقت بيجري هنا.', 'The clock is running.')}</p>
      <h3 class="q">${esc(q.q)}</h3>
      <div class="ex-opts">${q.a.map((a, j) => `<button class="choice" data-a="${j}">${'أبجد'[j] ? (L() === 'ar' ? 'أبجد'[j] : 'ABCD'[j]) + ') ' : ''}${esc(a)}</button>`).join('')}</div></div>`, { wide: true });
    timer = setInterval(() => { left--; const el = $('ex-t'); if (!el) { clearInterval(timer); return; } el.textContent = digits(left); el.classList.toggle('down', left <= 10); if (left <= 0) { clearInterval(timer); sfx('error'); i++; show(); } }, 1000);
    panel.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; ans[i] = Number(b.dataset.a); sfx('click'); i++; show(); };
  };
  const finish = () => {
    const r = D.gradeExam(k, ex, ans);
    const got = D.checkBadges(k, C.wealth(k, G.cfg));
    save(); hud();
    sfx(r.passed ? 'levelUp' : 'error');
    const panel = s.panel(`<div class="sheet exam-res">
      <div class="sheet-h"><h2>${r.passed ? '🎉' : '📚'} ${r.passed ? T('نجحت!', 'Passed!') : T('مانجحتش المرة دي', 'Not this time')}</h2></div>
      <p class="big">${T('النتيجة', 'Score')}: <b class="num ${r.passed ? 'up' : 'down'}">${digits(r.right)}/${digits(r.total)} (${pctPlain(r.score, 0)})</b> — ${T('المطلوب', 'needed')} ${pctPlain(ex.pass, 0)}${r.first ? ` · <b>+${digits(D.EXAMS[level].xp)} XP</b>` : ''}</p>
      ${got.map((b) => `<div class="badge-new">${b.icon} ${T('شارة جديدة', 'New badge')}: <b>${esc(L() === 'ar' ? b.ar : b.en)}</b></div>`).join('')}
      <div class="ex-review">${ex.questions.map((q, j) => `<div class="exr ${ans[j] === q.ok ? 'ok' : 'bad'}"><b>${ans[j] === q.ok ? '✅' : '❌'} ${esc(q.q)}</b><div>${T('الإجابة الصح', 'Answer')}: <b>${esc(q.a[q.ok])}</b>${ans[j] >= 0 && ans[j] !== q.ok ? ` · ${T('إجابتك', 'yours')}: <s>${esc(q.a[ans[j]])}</s>` : ans[j] < 0 ? ` · <i>${T('الوقت خلص', 'time ran out')}</i>` : ''}</div><div class="muted small">💡 ${esc(q.explain)}</div></div>`).join('')}</div>
      <button class="gbtn" id="ex-back">← ${T('الامتحانات', 'Exams')}</button></div>`, { wide: true });
    panel.onclick = (e) => { if (e.target.id === 'ex-back') examsPanel(s); };
  };
  show();
}

// ------------------------------------------------------------------ BADGES
function badgesHtml(k) {
  const got = k.badges || {};
  const n0 = Object.keys(got).length;
  return `<h3>🏅 ${T('الشارات', 'Badges')} <span class="muted num">${digits(n0)}/${digits(D.BADGES.length)}</span></h3>
    <div class="badge-grid">${D.BADGES.map((b) => `<div class="badge t${b.tier} ${got[b.id] ? 'on' : ''}" title="${esc(b.desc_ar)}"><span class="bi">${got[b.id] ? b.icon : '🔒'}</span><b>${esc(L() === 'ar' ? b.ar : b.en)}</b><small>${esc(b.desc_ar)}</small>${got[b.id] ? `<small class="num muted">${digits(got[b.id])}</small>` : ''}</div>`).join('')}</div>`;
}
function awardBadges() {
  const k = G.career; if (!k) return [];
  const got = D.checkBadges(k, C.wealth(k, G.cfg));
  for (const b of got) toastG(`${b.icon} ${T('شارة جديدة', 'New badge')}: ${L() === 'ar' ? b.ar : b.en}`);
  if (got.length) { sfx('levelUp'); save(); }
  return got;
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
  const f = k.story.flags;
  const bigOpen = f.bigCase && !f.bigCaseDone && !f.buried;
  if (bigOpen) await s.say('chief', T('القضية التقيلة مستنياك. افتكر: أي مكالمة تجيلك وتطلب منك تقفل الملف — ده نفسه دليل.', 'The heavy case is waiting. Remember: any call asking you to close the file is itself evidence.'), 'angry');
  const opts = [...(bigOpen ? [{ label: T('🔥 افتح القضية التقيلة', '🔥 Open the heavy case'), value: 'big' }] : []), { label: T('🕵️ افتح قضية جديدة', '🕵️ Open a new case'), value: 'case' }, { label: T('📚 القضايا اللي حليتها', '📚 My cases'), value: 'hist' }, { label: T('🗺️ رجوع', '🗺️ Back'), value: 'back' }];
  const c = await s.ask(opts);
  if (c === 'back') return mapScreen();
  G.caseSeed = null;
  if (c === 'big') { G.fromCareer = true; G.bigCase = true; G.caseSeed = `${k.seed}:big:${k.story.chapterStart.day}`; return newCase(); }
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
    const opts = { cfg: G.cfg, seed: G.caseSeed || 'case-' + Math.floor(Math.random() * 1e9) };
    if (G.fromCareer && k) { opts.companies = k.market.companies.filter((c) => !c.gen); /* the case replays the core market: fast */ opts.indexLevels = k.market.indexLevels; opts.date = k.date; }
    if (G.bigCase) opts.type = 'insider';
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
    <div class="board-head"><div><span class="case-no">${!G.fromCareer && G.caseSeed ? `🗂️ ${T('قضية الأسبوع', 'Case of the week')} ${digits(isoWeek())}` : `${T('قضية رقم', 'Case')} ${digits(String(f.id).slice(-5))}`}</span><h2>🕵️ ${T('تنبيه على', 'Alert on')} ${a.symbol} — ${esc(L() === 'ar' ? a.name_ar : a.name_en)}</h2></div><div>${G.fromCareer ? `<button class="gbtn ghost small" id="cs-back">🗺️ ${T('المدينة', 'City')}</button>` : `<button class="gbtn ghost small" id="cs-menu">☰ ${T('القائمة', 'Menu')}</button>`}</div></div>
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
  if (G.fromCareer && G.career) {
    const k = G.career;
    const big = !!(k.story.flags.bigCase && !k.story.flags.bigCaseDone && G.bigCase);
    C.recordCase(k, r);
    S.onCase(k, r, { big });
    G.bigCase = false;
    save();
  }
  if (!G.fromCareer && G.caseSeed) { G.caseRecord = setBest('week:' + isoWeek(), r.score); }
  sfx(r.correct ? 'levelUp' : 'error');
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
    ${!G.fromCareer && G.caseSeed ? `<p class="${G.caseRecord ? 'up' : 'muted'}">🗂️ ${T('قضية الأسبوع', 'Case of the week')} ${digits(isoWeek())} — ${G.caseRecord ? T('رقم قياسي جديد ليك!', 'new personal best!') : T('أحسن نتيجة ليك', 'your best') + ': ' + digits(bests()['week:' + isoWeek()] ?? r.score)}</p>` : ''}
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
  const st = k.story;
  if (st.chapter === 3 && !st.path && !st.final) {
    await s.say('mom', T(GX('اقعد يا حبيبي. شفتك الشهور اللي فاتت… السوق ده بقى حياتك. بس لازم تقرر: هتكمّل إزاي؟', 'اقعدي يا حبيبتي. شفتك الشهور اللي فاتت… السوق ده بقى حياتك. بس لازم تقرري: هتكمّلي إزاي؟'), 'Sit down. The market has become your life. But you must decide: how will you go on?'), 'worried');
    await s.say('dad', T('أنا رأيي… أي طريق تختاره، خليك نضيف. الفلوس بتروح وتيجي، الاسم لأ.', 'My view… whatever path, stay clean. Money comes and goes, a name doesn\'t.'), 'neutral');
    return pathPanel(s);
  }
  homePanel(s);
}
function pathPanel(s) {
  const k = G.career;
  const m = k.mind;
  const fit = { investor: m.discipline + m.knowledge, star: m.fame * 2 + m.nerve, inspector: m.ethics + m.knowledge };
  const best = Object.entries(fit).sort((a, b) => b[1] - a[1])[0][0];
  const goal = (p) => ({ investor: T('هدف المرحلة: كبّر ثروتك ١٢٪. الاختبار: أزمة في السوق.', 'Chapter goal: +12% wealth. The test: a market crash.'), star: T('هدف المرحلة: ٢٬٠٠٠ متابع على ساحة. الاختبار: عرض فلوس مقابل بوست.', 'Goal: 2,000 Saha followers. The test: cash for a post.'), inspector: T('هدف المرحلة: حل ٣ قضايا صح. الاختبار: قضية فيها اسم تقيل.', 'Goal: solve 3 cases. The test: a case with a powerful name.') }[p]);
  const panel = s.panel(`<div class="sheet paths"><h2>🛤️ ${T('مفترق الطرق — اختار مسيرتك', 'The crossroads — choose your career')}</h2>
    <p class="muted">${T('زي مسيرة اللاعب ومسيرة النجم… بس في البورصة. كل طريق ليه أهداف واختبار ونهايات مختلفة، ودماغك (الصفات) بتحدد النهاية.', 'Like a player or star career… on the bourse. Each path has goals, a test and different endings, decided by your mind (traits).')}</p>
    ${mindBars(m)}
    <div class="path-cards">${Object.entries(S.PATHS).map(([id, p]) => `<button class="path-card ${id === best ? 'fit' : ''}" data-path="${id}"><div class="pc-ic">${p.icon}</div><b>${esc(p[L()])}</b><p>${esc(L() === 'ar' ? p.desc_ar : p.desc_en)}</p><small>${goal(id)}</small>${id === best ? `<span class="tag ok">${T('مناسب لدماغك', 'Fits your mind')}</span>` : ''}</button>`).join('')}</div></div>`, { wide: true });
  panel.onclick = async (e) => {
    const id = e.target.closest('[data-path]')?.dataset.path;
    if (!id) return;
    if (!(await Term.askBox(T(`${S.PATHS[id].ar}؟ ده قرارك وإنت المسؤول عنه — مش هتقدر ترجع فيه في المسيرة دي.`, `${S.PATHS[id].en}? Your call — you can't undo it in this career.`), { ok: T('ده طريقي', 'This is my path') }))) return;
    S.choosePath(k, G.cfg, id);
    save();
    s.closePanel();
    sfx('levelUp');
    await s.say('mom', { investor: T('ربنا يوفقك. بس خلي بالك من فلوسك… وفلوس الناس لو بقيت بتديرها.', 'Good luck. Mind your money… and others\' if you ever manage it.'), star: T('هتطلع في التلفزيون؟! 😄 بس متقولش حاجة مش متأكد منها، الناس بتصدق.', 'You\'ll be on TV?! 😄 Don\'t say what you\'re not sure of — people believe.'), inspector: T('شغلانة محترمة. هيضغطوا عليك… بس إحنا في ضهرك.', 'A respectable job. They\'ll pressure you… we\'re behind you.') }[id], 'happy');
    hud();
    homePanel(s);
  };
}
function homePanel(s, tab = G.homeTab || 'me') {
  const k = G.career;
  G.homeTab = tab;
  const r = C.rankOf(k.xp);
  const w = C.wealth(k, G.cfg);
  const res = k.results.slice(-14).reverse();
  const done = Object.values(k.missions).filter(Boolean).length;
  const cp = S.chapterProgress(k, G.cfg);
  const st = k.story;
  const tabs = [['me', '🧠 ' + T('أنا', 'Me')], ['story', '📖 ' + T('المسيرة', 'Story')], ['missions', '🎯 ' + T('المهام', 'Missions')], ['badges', '🏅 ' + T('الشارات', 'Badges')], ['journal', '📒 ' + T('اليوميات', 'Journal')]];
  let body = '';
  if (tab === 'me') {
    body = `<div class="home-grid">
      <div class="me-card">${ava(me('happy'), 132)}<b>${esc(k.player.name)}</b><span>${esc(L() === 'ar' ? r.ar : r.en)} · <span class="num">${digits(k.xp)} XP</span></span>${pathLine(k)}
        <div class="kv"><div><span>${T('الثروة الكلية', 'Total wealth')}</span><b class="num ${cls(w - k.startWealth)}">${egp(w)}</b></div><div><span>${T('العائد من البداية', 'Return since start')}</span><b class="num ${cls(w - k.startWealth)}">${pct(w / k.startWealth - 1)}</b></div><div><span>${T('متابعين ساحة', 'Saha followers')}</span><b class="num">${n(k.social.followers)}</b></div><div><span>${T('قضايا صح', 'Cases solved')}</span><b class="num">${digits(k.cases.solved)}/${digits(k.cases.attempted)}</b></div></div>
      </div>
      <div><h3>🧠 ${T('دماغك', 'Your mind')}</h3>${mindBars(k.mind)}<p class="muted small">${T('كل قرار وكل صفقة بيحركوا الصفات دي، والصفات بتحدد نهايتك في كل مرحلة.', 'Every choice and trade moves these traits, and they decide your ending in each chapter.')}</p>
        <h4>${T('آخر اللي غيّر دماغك', 'What changed you lately')}</h4><div class="journal small">${(st.mindLog || []).slice(-8).reverse().map((x) => `<div>${Object.entries(x.applied).map(([t, v]) => `<span class="mchip ${v > 0 ? 'up' : 'down'}">${S.TRAITS[t].icon}${v > 0 ? '+' : ''}${digits(v)}</span>`).join(' ')} <span class="muted">${esc(whyText(x.why))}</span></div>`).join('') || `<span class="muted">—</span>`}</div></div>
    </div>`;
  } else if (tab === 'story') {
    body = `<div class="story-line">${[1, 2, 3, 4, 5].map((ch) => { const o = st.outcomes.find((x) => x.ch === ch && x.id); const e = o && S.ENDINGS[o.id]; const cur = st.chapter === ch && !st.final; return `<div class="sl-step ${o ? 'done' : cur ? 'on' : ''}"><div class="sl-n">${digits(ch)}</div><b>${esc(S.CHAPTERS[ch][L()])}</b>${e ? `<span>${e.icon} ${esc(e[L()])}</span>` : cur ? `<span class="muted">${esc(L() === 'ar' ? cp.goal_ar : cp.goal_en)}</span><div class="chbar"><i style="width:${Math.round(cp.pct * 100)}%"></i></div>` : ch === 3 && st.path ? `<span>${S.PATHS[st.path].icon} ${esc(S.PATHS[st.path][L()])}</span>` : ''}</div>`; }).join('')}</div>
      ${st.final ? `<div class="final-box">${S.ENDINGS[st.final].icon} <b>${esc(S.ENDINGS[st.final][L()])}</b><p>${esc(L() === 'ar' ? S.ENDINGS[st.final].ep_ar : S.ENDINGS[st.final].ep_en)}</p></div>` : ''}
      <h3>📊 ${T('الترتيب: إنت قدام مين؟', 'League: who are you beating?')}</h3>${leagueHtml(S.leagueTable(k, G.cfg))}`;
  } else if (tab === 'badges') {
    body = badgesHtml(k) + `<h3>🎓 ${T('الرخص المهنية', 'Licences')}</h3><p>${T('المستوى الحالي', 'Current level')}: <b class="num">${digits(D.examLevel(k))}/٥</b> — ${T('الامتحانات في بيت الأبحاث.', 'Exams are at the research house.')} · ${T('الصعوبة', 'Difficulty')}: <b>${esc(D.DIFFICULTY[k.difficulty || 'easy'][L()] || D.DIFFICULTY[k.difficulty || 'easy'].ar)}</b></p>`;
  } else if (tab === 'missions') {
    body = `${tasksCard(k)}<h3>🎯 ${T('المهام', 'Missions')} <span class="muted num">${digits(done)}/${digits(C.MISSIONS.length)}</span></h3>${C.MISSIONS.map((m) => `<div class="mission ${k.missions[m.id] ? 'done' : ''}">${k.missions[m.id] ? '✅' : '⬜'} ${esc(L() === 'ar' ? m.ar : m.en)} <span class="num muted">+${digits(m.xp)}</span></div>`).join('')}`;
  } else {
    body = `<div class="home-grid"><div><h3>📒 ${T('اليوميات', 'Journal')}</h3><div class="journal">${k.journal.slice(-40).reverse().map((j) => `<div><span class="num muted">${digits(j.date)}</span> ${esc(L() === 'ar' ? j.ar : j.en)}</div>`).join('')}</div></div>
      <div>${res.length ? `<h3>📊 ${T('نتايج الجلسات', 'Session results')}</h3><table class="tbl2 small"><tr><th>${T('التاريخ', 'Date')}</th><th>${T('صافي', 'Net')}</th><th>${T('مصاريف', 'Fees')}</th><th>${T('تقييم', 'Grade')}</th></tr>${res.map((x) => `<tr><td class="num">${digits(x.date)}</td><td class="num ${cls(x.net)}">${n(x.net, 2)}</td><td class="num down">${n(x.fees, 2)}</td><td><b>${x.grade}</b></td></tr>`).join('')}</table>` : ''}</div></div>`;
  }
  const panel = s.panel(`<div class="sheet home-sheet">
    <div class="sheet-h"><h2>🏠 ${T('ملفك', 'Your file')}</h2><button class="gbtn ghost small" id="h-x">✕</button></div>
    <div class="tabs2">${tabs.map(([k2, l]) => `<button class="${tab === k2 ? 'on' : ''}" data-ht="${k2}">${l}</button>`).join('')}</div>
    ${body}
    <div class="row"><button class="gbtn" id="h-skip">😴 ${T('نام — فوّت الجلسة', 'Sleep — skip the session')}</button><button class="gbtn ghost" id="h-reset">🗑️ ${T('امسح المسيرة', 'Delete career')}</button></div>
  </div>`, { wide: true });
  panel.onclick = async (e) => {
    const tk = e.target.closest('[data-task]')?.dataset.task;
    if (tk) { s.closePanel?.(); return goTask(tk); }
    const t = e.target.closest('[data-ht]')?.dataset.ht;
    if (t) return homePanel(s, t);
    if (e.target.id === 'h-x') return mapScreen();
    if (e.target.id === 'h-skip') return skipSession();
    if (e.target.id === 'h-reset' && await Term.askBox(T('تمسح المسيرة نهائيًا؟ (النهايات اللي فتحتها هتفضل في المعرض)', 'Delete the career permanently? (Unlocked endings stay in the gallery)'), { ok: T('امسح', 'Delete'), danger: true })) { localStorage.removeItem(C.SAVE_KEY); G.career = null; menuScreen(); }
  };
}
function whyText(why) {
  return ({ day: T('تداول اليوم', 'the day\'s trading'), vip_join: T('اشتركت في جروب VIP', 'joined the VIP group'), vip_ignore: T('رفضت الجروب', 'refused the group'), vip_report: T('بلّغت عن الجروب', 'reported the group'), path: T('اختيار الطريق', 'choosing a path'), case: T('قضية', 'a case'), wrongful: T('اتهمت بريء', 'accused an innocent'), comment: T('تعليق على ساحة', 'a Saha comment'), share: T('شير', 'a share'), hype_post: T('بوست حماسي', 'a hype post'), honest_post: T('تحليل هادي', 'a calm analysis'), tv: T('لقاء تلفزيون', 'a TV appearance'), offer_take: T('قبلت الرشوة', 'took the bribe'), offer_refuse: T('رفضت العرض', 'refused the offer'), offer_expose: T('فضحت العرض', 'exposed the offer'), bury: T('قفلت الملف', 'buried the file'), pursue: T('كمّلت القضية', 'pursued the case'), ch2_rider: T('ركبت موجة الشلة', 'rode the crew\'s wave'), paper: T('قريت الجرنال', 'read the paper') }[why]) || T('قرار', 'a choice');
}
function leagueHtml(rows) {
  return `<table class="tbl2 league">${rows.map((x, i) => `<tr class="${x.id === 'me' ? 'me' : ''}"><td class="num">${digits(i + 1)}</td><td>${x.id === 'me' ? ava(G.career.player.avatar, 26, { crop: 'face' }) : NPC[x.id] ? ava(NPC[x.id].av, 26, { crop: 'face' }) : x.id === 'index' ? '📈' : ''} ${esc(L() === 'ar' ? x.ar : x.en)}</td><td class="num ${cls(x.ret)}">${pct(x.ret)}</td></tr>`).join('')}</table>`;
}

// ------------------------------------------------------------------ KIOSK: the daily paper & weekly magazine
async function kioskScene() {
  const k = G.career;
  setScreen('kiosk', kioskScene);
  hud();
  const s = scene('kiosk', 'kiosk', { title: T('كشك عم رجب — جرايد ومجلات', 'Ragab\'s newsstand') });
  const first = !k.metKiosk;
  if (first) { k.metKiosk = true; save(); await s.say('kiosk', T(GX('صباح الفل يا أستاذ! "صدى البورصة" بـ ٥ جنيه، فيها كل حاجة حصلت امبارح. واللي بيقرا الجرنال قبل الجرس… بيسبق اللي بيقرا الجروبات 😄', 'صباح الفل يا أستاذة! "صدى البورصة" بـ ٥ جنيه، فيها كل حاجة حصلت امبارح. واللي بيقرا الجرنال قبل الجرس… بيسبق اللي بيقرا الجروبات 😄'), 'Morning! "Sada El Borsa" for EGP 5 — all of yesterday. Who reads the paper before the bell beats who reads the groups 😄'), 'happy'); }
  else await s.say('kiosk', T(['الجرنال طازة من المطبعة 📰', 'النهارده العناوين سخنة 🔥', 'المجلة الأسبوعية فيها الترتيب… شوف إنت فين 😉'][k.dayIndex % 3], 'Fresh off the press 📰'), 'happy');
  kioskMenu(s);
}
async function kioskMenu(s) {
  const k = G.career;
  const weekly = k.dayIndex >= 5;
  const c = await s.ask([{ label: T('📰 صدى البورصة — ٥ ج', '📰 Sada El Borsa — EGP 5'), value: 'paper' }, ...(weekly ? [{ label: T('📘 الأسبوع المالي — ١٥ ج', '📘 The Financial Week — EGP 15'), value: 'mag' }] : []), { label: T('🗺️ رجوع', '🗺️ Back'), value: 'back' }]);
  if (c === 'back') return mapScreen();
  const price = c === 'paper' ? 5 : 15;
  const owned = c === 'paper' ? k.paperSeen === k.date : k.magSeen === Math.floor(k.dayIndex / 5);
  if (!owned) {
    if (k.wallet < price) { await s.say('kiosk', T('مفيش فكة؟ ولا يهمك، بكرة 😄', 'No change? Tomorrow then 😄'), 'neutral'); return kioskMenu(s); }
    k.wallet -= price;
    if (c === 'paper') { k.paperSeen = k.date; k.papersBought = (k.papersBought || 0) + 1; S.nudge(k, { knowledge: 1 }, 'paper'); task('paper'); mission('read_paper'); } else k.magSeen = Math.floor(k.dayIndex / 5);
    save(); hud(); sfx('cash');
  }
  if (c === 'paper') paperPanel(s); else magPanel(s);
}
function paperPanel(s) {
  const k = G.career;
  const P = S.dailyPaper(k, G.cfg);
  const tr = (r) => `<tr><td><b>${r.s}</b> <span class="muted small">${esc(r.name)}</span></td><td class="num">${n(r.p, r.p < 1 ? 3 : 2)}</td><td class="num ${cls(r.ch)}">${pct(r.ch, 2)}</td></tr>`;
  const panel = s.panel(`<div class="sheet newspaper">
    <div class="np-mast"><div class="np-side num">${T('العدد', 'Issue')} ${digits(P.issue)}<br>${digits(P.date)}</div><div class="np-name">${esc(P.name[L()])}</div><div class="np-side">${T('يومية اقتصادية', 'Financial daily')}<br><span class="num">${digits(P.price)}</span> ${T('ج', 'EGP')}</div></div>
    <div class="np-rule"></div>
    <h1 class="np-head">${esc(P.headline)}</h1><h3 class="np-sub">${esc(P.sub)}</h3>
    <div class="np-cols">
      <div class="np-col"><h4>${T('حصاد الجلسة', 'Session wrap')}</h4><p>${esc(P.wrap)}</p>
        ${P.gainers.length ? `<h4>${T('الأعلى ارتفاعًا', 'Top gainers')}</h4><table class="np-tbl">${P.gainers.map(tr).join('')}</table>
        <h4>${T('الأكثر تراجعًا', 'Top losers')}</h4><table class="np-tbl">${P.losers.map(tr).join('')}</table>` : `<h4>${T('أكبر الشركات', 'Largest companies')}</h4><table class="np-tbl">${[...P.table].sort((a, b) => b.p - a.p).slice(0, 6).map(tr).join('')}</table>`}</div>
      <div class="np-col"><h4>${T('أخبار الشركات', 'Corporate')}</h4>${P.corp.length ? P.corp.map((x) => `<p>■ ${esc(x)}</p>`).join('') : `<p class="muted">${T('لا توجد أحداث مؤسسية اليوم.', 'No corporate events today.')}</p>`}
        ${P.revealed.length ? `<h4>${T('ماذا حدث أمس؟', 'What happened yesterday?')}</h4>${P.revealed.map((x) => `<p class="np-rev ${x.truth}">■ <b>${x.s}</b>: ${esc(x.title)}</p>`).join('')}` : ''}
        <h4>${T('كواليس السوق (غير مؤكدة)', 'Market whispers (unconfirmed)')}</h4>${P.rumors.map((x) => `<p class="np-rumor">❝ ${esc(x.text)} ❞</p>`).join('')}
        <p class="muted small">${T('⚠️ الجرنال بينقل اللي بيتقال، مش كله حقيقي. الإفصاح الرسمي هو الحكم.', '⚠️ Whispers aren\'t facts. Official disclosures decide.')}</p></div>
      <div class="np-col"><h4>${T('المؤشرات الاقتصادية', 'Macro')}</h4><table class="np-tbl"><tr><td>${T('فايدة الإيداع', 'Deposit rate')}</td><td class="num">${pctPlain(P.macro.rate, 2)}</td></tr><tr><td>${T('التضخم السنوي', 'Inflation')}</td><td class="num">${pctPlain(P.macro.inflation, 1)}</td></tr><tr><td>${T('الدولار', 'USD/EGP')}</td><td class="num">${n(P.macro.usd, 2)}</td></tr><tr><td>${T('ذهب عيار ٢١', 'Gold 21k')}</td><td class="num">${n(P.macro.gold)}</td></tr><tr><td>${T('اجتماع المركزي بعد', 'CBE meets in')}</td><td class="num">${digits(P.macro.next)} ${T('جلسات', 'sessions')}</td></tr></table>
        <div class="np-op"><h4>✒️ ${T('رأي', 'Opinion')}: ${esc(P.opinion.title)}</h4><p>${esc(P.opinion.body)}</p><small>— ${esc(P.opinion.by)}</small></div>
        <div class="np-ad"><b>${esc(P.ad[0])}</b><small>${T('ملاحظة اللعبة', 'Game note')}: ${esc(P.ad[1])}</small></div></div>
    </div>
    ${worldPage(k)}
    <details class="np-prices"><summary>📋 ${T('أسعار الإقفال — كل الأسهم', 'Closing prices — all stocks')} (${digits(P.table.length)})</summary><table class="np-tbl wide">${[...P.table].sort((a, b) => (a.s > b.s ? 1 : -1)).map(tr).join('')}</table></details>
    <div class="row"><button class="gbtn" id="np-close">${T('اطوي الجرنال', 'Fold the paper')}</button></div></div>`, { wide: true });
  panel.querySelector('#np-close').onclick = () => { s.closePanel(); kioskMenu(s); };
}
function worldPage(k) {
  const g = k.world.global;
  if (!g) return '';
  const R = { us: ['🇺🇸', 'أمريكا', 'USA'], world: ['🌍', 'العالم والبترول', 'World & oil'], asia: ['🌏', 'آسيا وأوروبا', 'Asia & Europe'], gulf: ['🕌', 'الخليج', 'Gulf'], crypto: ['🪙', 'العملات المشفرة', 'Crypto'], egypt: ['🇪🇬', 'انعكاسات على مصر', 'Impact on Egypt'] };
  const by = {};
  for (const h of g.headlines || []) (by[h.region] = by[h.region] || []).push(h);
  const row = (key) => `<tr><td>${esc(GLOBAL_LABELS[key].ar)}</td><td class="num">${key === 'us10y' ? pctPlain(g.px[key], 2) : n(g.px[key], GLOBAL_LABELS[key].d)}</td><td class="num ${cls(gchg(g, key))}">${pct(gchg(g, key), 2)}</td></tr>`;
  const fedIn = g.fedNext, cpiIn = g.cpiNext;
  return `<div class="np-rule"></div><h2 class="np-sec">🌐 ${T('الصفحة الدولية', 'World page')}</h2><div class="np-cols">
    <div class="np-col">${['us', 'world'].map((r) => by[r] ? `<h4>${R[r][0]} ${T(R[r][1], R[r][2])}</h4>${by[r].map((h) => `<p class="${h.big ? 'np-big' : ''}">■ ${esc(h.ar)}</p>`).join('')}` : '').join('')}</div>
    <div class="np-col">${['asia', 'gulf', 'crypto', 'egypt'].map((r) => by[r] ? `<h4>${R[r][0]} ${T(R[r][1], R[r][2])}</h4>${by[r].map((h) => `<p class="${h.big ? 'np-big' : ''}">■ ${esc(h.ar)}</p>`).join('')}` : '').join('')}</div>
    <div class="np-col"><h4>📊 ${T('الأسواق العالمية', 'Global markets')}</h4><table class="np-tbl">${['spx', 'ndx', 'dow', 'dax', 'nikkei', 'hsi', 'tasi', 'adx', 'brent', 'xau', 'btc', 'eurusd', 'dxy', 'us10y'].map(row).join('')}</table>
      <h4>🗓️ ${T('الأجندة', 'Agenda')}</h4><p>${T('الفيدرالي الأمريكي', 'Fed')}: ${pctPlain(g.fed, 2)} — ${T('الاجتماع بعد', 'meets in')} <b class="num">${digits(fedIn)}</b> ${T('جلسة', 'sessions')}</p><p>${T('التضخم الأمريكي', 'US CPI')}: ${pctPlain(g.usCPI, 1)} — ${T('الرقم الجاي بعد', 'next in')} <b class="num">${digits(cpiIn)}</b></p><p>${T('البطالة', 'Unemployment')}: ${pctPlain(g.unemp, 1)}</p>
      <p class="muted small">${T('ليه ده يهمك؟ الأجانب بيبيعوا في الأسواق الناشئة لما وول ستريت تقع، والدهب بيتحرك مع الفايدة الأمريكية، والبترول بيأثر على شركات الأسمدة والبتروكيماويات.', 'Why it matters: foreigners sell EM when Wall St falls; gold follows US rates; oil drives fertilizer and petrochemical stocks.')}</p></div>
  </div>`;
}
function magPanel(s) {
  const k = G.career;
  const M = S.weeklyMag(k, G.cfg);
  const panel = s.panel(`<div class="sheet magazine">
    <div class="mag-cover"><div class="mag-name">${esc(M.name[L()])}</div><div class="num">${T('العدد', 'No.')} ${digits(M.issue)} · ${digits(M.date)} · ${digits(M.price)} ${T('ج', 'EGP')}</div>
      <h2>${T('المؤشر في أسبوع', 'The index this week')}: <span class="num ${cls(M.ixW)}">${pct(M.ixW, 2)}</span></h2></div>
    <div class="home-grid"><div><h4>🏆 ${T('نجوم الأسبوع', 'Stars of the week')}</h4><table class="np-tbl">${M.best.map((r) => `<tr><td><b>${r.s}</b> ${esc(r.name)}</td><td class="num up">${pct(r.ch)}</td></tr>`).join('')}</table>
      <h4>💔 ${T('خيبات الأسبوع', 'Flops of the week')}</h4><table class="np-tbl">${M.worst.map((r) => `<tr><td><b>${r.s}</b> ${esc(r.name)}</td><td class="num down">${pct(r.ch)}</td></tr>`).join('')}</table></div>
      <div><h4>📊 ${T('ترتيب المستثمرين من بداية مسيرتك', 'Investor league since you started')}</h4>${leagueHtml(M.league)}
      <div class="np-op"><h4>🎓 ${T('درس الأسبوع', 'Lesson of the week')}: ${esc(M.lesson[0])}</h4><p>${esc(M.lesson[1])}</p></div></div></div>
    <div class="row"><button class="gbtn" id="mg-close">${T('اقفل المجلة', 'Close')}</button></div></div>`, { wide: true });
  panel.querySelector('#mg-close').onclick = () => { s.closePanel(); kioskMenu(s); };
}

// ------------------------------------------------------------------ STUDIO: Boursa TV
async function studioScene() {
  const k = G.career;
  setScreen('studio', studioScene);
  hud();
  const s = scene('studio', 'host', { title: T('بورصة تي في — برنامج "الجرس"', 'Boursa TV — "The Bell"') });
  if (k.story.flags.tvDay === k.dayIndex) {
    await s.say('host', T('إنت لسه طالع معانا النهارده! تعالى بكرة 😄', 'You were on today already! Come back tomorrow 😄'), 'happy');
    return mapScreen();
  }
  Snd.music('tension');
  await s.say('host', T(`مساء الخير يا مشاهدين! معانا النهارده ${k.player.name}، ${k.social.followers >= 5000 ? 'من أشهر الأصوات على ساحة' : 'صوت جديد على ساحة'}. ٣ أسئلة على الهوا… والجمهور بيحكم.`, `Good evening! With us tonight: ${k.player.name}. Three live questions… the audience decides.`), 'happy');
  const qs = S.tvQuiz(k);
  let correct = 0;
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    await s.say('host', `${T('سؤال', 'Q')} ${digits(i + 1)}: ${q.q}`, 'neutral');
    const a = await s.ask(q.a.map((label, j) => ({ label, value: j })));
    if (a === q.ok) { correct++; sfx('cash'); await s.say('host', T('إجابة محترمة 👏', 'Solid answer 👏'), 'happy'); }
    else { sfx('error'); await s.say('host', T(`لأ… الإجابة الأدق: "${q.a[q.ok]}"`, `No… the better answer: "${q.a[q.ok]}"`), 'worried'); }
  }
  const gain = S.tvResult(k, correct);
  save(); hud();
  await s.say('host', gain > 0 ? T(`${digits(correct)} من ٣! الجمهور حبك: +${n(gain)} متابع 📈`, `${correct}/3! The audience loves you: +${gain} followers`) : T(`${digits(correct)} من ٣… الجمهور مش مقتنع (${n(gain)} متابع).`, `${correct}/3… not convincing (${gain} followers).`), gain > 0 ? 'happy' : 'worried');
  mapScreen();
}

// ------------------------------------------------------------------ the phone: chats (WhatsApp-like) and Saha (social)
function openPhone(tab = G.phoneTab || 'chats', thread = null) {
  const k = G.career;
  if (!k) return;
  G.phoneTab = tab;
  let o = document.getElementById('phone-ov');
  if (!o) { o = document.createElement('div'); o.id = 'phone-ov'; o.className = 'phone-ov'; document.body.appendChild(o); sfx('notify'); }
  const now = new Date();
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  let body = '';
  if (tab === 'chats' && thread) body = chatView(k, thread);
  else if (tab === 'chats') body = chatList(k);
  else if (tab === 'saha') body = sahaView(k);
  else if (tab === 'groups') body = groupsView(k);
  else if (tab === 'money') { body = moneyView(k); setTimeout(() => task('wallet'), 300); }
  else if (tab === 'page') { body = pageView(k); Fb.markSeen(k); }
  o.innerHTML = `<div class="phone"><div class="ph-notch"></div><div class="ph-status"><span class="num">${digits(clock)}</span><span>📶 🔋</span></div>
    <div class="ph-screen">${body}</div>
    <div class="ph-tabs"><button class="${tab === 'chats' ? 'on' : ''}" data-pt="chats">💬 ${T('شات', 'Chats')}${k.phone.unread ? `<i>${digits(k.phone.unread)}</i>` : ''}</button><button class="${tab === 'saha' ? 'on' : ''}" data-pt="saha">🟠 ${T('ساحة', 'Saha')}</button><button class="${tab === 'page' ? 'on' : ''}" data-pt="page">📘 ${T('الصفحة', 'Page')}${tab !== 'page' && Fb.unseen(k) ? `<i>${digits(Fb.unseen(k))}</i>` : ''}</button><button class="${tab === 'groups' ? 'on' : ''}" data-pt="groups">👥 ${T('جروبات', 'Groups')}</button><button class="${tab === 'money' ? 'on' : ''}" data-pt="money">💰 ${T('محفظة', 'Wallet')}</button><button data-pt="close">✕</button></div></div>`;
  if (tab === 'chats' && thread) { const sc = o.querySelector('.chat-body'); if (sc) sc.scrollTop = sc.scrollHeight; }
  o.onclick = async (e) => {
    if (e.target === o) return closePhone();
    const pt = e.target.closest('[data-pt]')?.dataset.pt;
    if (pt === 'close') return closePhone();
    if (pt) return openPhone(pt);
    if (tab === 'groups' && await groupsClick(e, k)) return openPhone('groups');
    if (tab === 'page' && await pageClick(e, k)) return openPhone('page');
    if (tab === 'money' && await moneyClick(e, k, o)) return openPhone('money');
    const th = e.target.closest('[data-th]')?.dataset.th;
    if (th) { S.markThreadRead(k, th); save(); hud(); return openPhone('chats', th); }
    if (e.target.closest('[data-back]')) return openPhone('chats');
    const ch = e.target.closest('[data-choice]');
    if (ch) {
      const evs = S.answer(k, G.cfg, ch.dataset.thread, ch.dataset.msg, ch.dataset.choice);
      S.markThreadRead(k, ch.dataset.thread);
      task('chat_reply');
      if (evs.some((x) => x.type === 'mentor' && x.heard >= 3)) mission('mentor');
      save(); sfx('msg');
      if (evs.some((x) => x.type === 'cash')) sfx('cash');
      hud();
      return openPhone('chats', ch.dataset.thread);
    }
    const play = e.target.closest('[data-voice]');
    if (play) { play.classList.add('playing'); for (let i = 0; i < 8; i++) setTimeout(() => sfx('blip', PITCH[play.dataset.voice] || 220), i * 110); setTimeout(() => play.classList.remove('playing'), 1000); return; }
    const like = e.target.closest('[data-like]')?.dataset.like;
    if (like) { S.likePost(k, like); save(); sfx('click'); return openPhone('saha'); }
    const share = e.target.closest('[data-share]')?.dataset.share;
    if (share) { S.sharePost(k, share); save(); sfx('notify'); return openPhone('saha'); }
    const cm = e.target.closest('[data-cm]');
    if (cm) { S.commentPost(k, cm.dataset.cm, cm.dataset.c); save(); sfx('msg'); return openPhone('saha'); }
    const cmOpen = e.target.closest('[data-cmopen]')?.dataset.cmopen;
    if (cmOpen) { G.cmOpen = G.cmOpen === cmOpen ? null : cmOpen; return openPhone('saha'); }
    if (e.target.id === 'call-go') {
      const sym = o.querySelector('#call-sym').value, dir = o.querySelector('input[name=cd]:checked')?.value, style = o.querySelector('input[name=cs]:checked')?.value;
      const r = S.postCall(k, { symbol: sym, dir, style });
      if (!r.ok) { toastG(T('بوست توقع واحد في اليوم — المصداقية مش بالكترة.', 'One call a day — credibility isn\'t volume.')); return; }
      save(); sfx('notify'); hud();
      return openPhone('saha');
    }
  };
}
function closePhone() { document.getElementById('phone-ov')?.remove(); if (G.screen === 'map') mapScreen(); else hud(); }
function contactName(key) { const c = S.CONTACTS[key]; return c ? c[L()] : key; }
function chatList(k) {
  const order = [...k.phone.order, ...Object.keys(k.phone.threads).filter((t) => !k.phone.order.includes(t))];
  return `<div class="ph-head wa"><b>${T('المحادثات', 'Chats')}</b></div><div class="chat-list">${order.map((t) => {
    const th = k.phone.threads[t] || []; const last = th.at(-1); if (!last) return '';
    const c = S.CONTACTS[t] || {}; const u = S.unreadIn(k, t);
    const pending = th.some((m) => m.choices && !m.chosen);
    return `<button class="chat-row" data-th="${t}">${c.system ? `<span class="sys-ic">${t === 'bank' ? '🏦' : t === 'sms' ? '📩' : '💼'}</span>` : ava(npcOf(c.npc).av, 44, { crop: 'face', cls: 'ch-face' })}<div class="cr-mid"><b>${esc(contactName(t))}</b><span>${last.from === 'me' ? '✓✓ ' : ''}${esc((L() === 'ar' ? last.ar : last.en || last.ar).slice(0, 52))}</span></div><div class="cr-end"><small class="num">${digits(last.date.slice(5))}</small>${u ? `<i class="badge">${digits(u)}</i>` : pending ? '<i class="badge q">؟</i>' : ''}</div></button>`;
  }).join('') || `<p class="muted center">${T('مفيش رسايل لسه.', 'No messages yet.')}</p>`}</div>`;
}
function chatView(k, t) {
  const th = k.phone.threads[t] || [];
  const c = S.CONTACTS[t] || {};
  let lastDate = '';
  const msgs = th.map((m) => {
    const sep = m.date !== lastDate ? `<div class="day-sep num">${digits(m.date)}</div>` : '';
    lastDate = m.date;
    const mine = m.from === 'me';
    const who = !mine && c.group && m.from !== t ? `<b class="gfrom">${esc(npcOf(S.CONTACTS[m.from]?.npc || m.from)[L() === 'ar' ? 'name_ar' : 'name_en'])}</b>` : '';
    const text = L() === 'ar' ? m.ar : (m.en || m.ar);
    const voice = m.kind === 'voice' ? `<div class="voice" data-voice="${S.CONTACTS[t]?.npc || 'shadow'}">▶ <span class="wave">${'▮▯▮▮▯▮▮▮▯▮▯▮▮'.split('').map((x) => `<i>${x}</i>`).join('')}</span><span class="num">0:${String(m.dur || 20).padStart(2, '0')}</span></div><div class="transcript">${esc(text)}</div>` : esc(text).replace(/\n/g, '<br>');
    const choices = m.choices && !m.chosen ? `<div class="chat-choices">${m.choices.map((ch) => `<button data-choice="${ch.id}" data-msg="${m.id}" data-thread="${t}">${esc(L() === 'ar' ? ch.ar : ch.en)}</button>`).join('')}</div>` : '';
    return `${sep}<div class="bubble ${mine ? 'me' : 'them'}">${who}${voice}<span class="meta">${mine ? '✓✓' : ''}</span></div>${choices}`;
  }).join('');
  return `<div class="ph-head wa"><button class="ph-back" data-back="1">→</button>${c.system ? '' : ava(npcOf(c.npc).av, 34, { crop: 'face', cls: 'ch-face' })}<div><b>${esc(contactName(t))}</b><small>${c.group ? T('جروب', 'group') : c.system ? T('رسائل آلية', 'automated') : T('متصل الآن', 'online')}</small></div></div><div class="chat-body">${msgs}</div>`;
}
const PERSONA_UI = { captain: ['الكابتن سمير VIP 💰🚀', '@captain_samir_vip', 'captain'], hazem: ['أسرار البورصة مع أ. حازم', 'Hazem.Borsa.Secrets', 'guru'], nour: ['نور | تحليل فني بهدوء', 'Nour.Charts', 'nour'], bullnile: ['Bull Nile 🐂', '@BullNileEGX', 'young'], bearish: ['الدب الحكيم 🐻', '@WiseBearEG', 'uncle'], sada: ['جريدة صدى البورصة 📰', '@SadaBorsa', 'kiosk'], memes: ['كوميكس البورصة 😂', '@BorsaMemes', 'sister'] };
function sahaView(k) {
  const so = k.social;
  const star = k.story.path === 'star';
  const compose = star ? `<div class="compose"><b>📣 ${T('انشر توقع النهارده', 'Post today\'s call')}</b>
    <div class="row"><select id="call-sym">${k.market.companies.map((c) => `<option value="${c.symbol}">${c.symbol} — ${esc(L() === 'ar' ? c.name_ar : c.name_en)}</option>`).join('')}</select></div>
    <div class="row"><label><input type="radio" name="cd" value="up" checked/> ↗ ${T('هيطلع', 'Up')}</label><label><input type="radio" name="cd" value="down"/> ↘ ${T('هينزل', 'Down')}</label></div>
    <div class="row"><label><input type="radio" name="cs" value="honest" checked/> ${esc(S.CALL_STYLES.honest[L()])}</label><label><input type="radio" name="cs" value="hype"/> ${esc(S.CALL_STYLES.hype[L()])}</label></div>
    <button class="gbtn gold small" id="call-go">${T('انشر', 'Post')}</button><small class="muted">${T('بيتحاسب على إقفال الجلسة الجاية. الصح بيجيب متابعين، والغلط بيخسّرك.', 'Settled at the next close. Right calls gain followers, wrong ones lose them.')}</small></div>` : '';
  const posts = so.feed.map((p) => {
    const mine = p.by === 'me';
    const pu = PERSONA_UI[p.by] || [k.player.name, '@me', null];
    const face = mine ? ava(k.player.avatar, 38, { crop: 'face' }) : ava(NPC[pu[2]]?.av || NPC.shadow.av, 38, { crop: 'face' });
    const liked = so.liked[p.id];
    return `<div class="spost ${p.hype ? 'hype' : ''} ${mine ? 'mine' : ''}"><div class="sp-h">${face}<div><b>${esc(mine ? k.player.name : pu[0])}</b><small>${esc(mine ? '@' + k.player.name.replace(/\s+/g, '_') : pu[1])} · <span class="num">${digits(p.date.slice(5))}</span></small></div>${p.symbol ? `<span class="sym-tag">$${p.symbol}</span>` : ''}</div>
      <p>${esc(p.text).replace(/\n/g, '<br>')}</p>
      <div class="sp-act"><button data-like="${p.id}" class="${liked ? 'on' : ''}">${liked ? '❤️' : '🤍'} <span class="num">${n(p.likes + (liked ? 1 : 0))}</span></button><button data-cmopen="${p.id}">💬 <span class="num">${digits((p.comments || []).length)}</span></button><button data-share="${p.id}" class="${p.shared ? 'on' : ''}">🔁 <span class="num">${n(p.shares)}</span></button></div>
      ${G.cmOpen === p.id ? `<div class="sp-comments">${(p.comments || []).map((c) => `<div class="cm ${c.who === 'me' ? 'me' : ''}"><b>${esc(c.who === 'me' ? k.player.name : c.who)}</b> ${esc(c.text)}</div>`).join('')}${!p.myComment && !mine ? `<div class="cm-choices">${S.COMMENT_CHOICES.map((c) => `<button data-cm="${p.id}" data-c="${c.id}">${esc(c[L()])}</button>`).join('')}</div>` : ''}</div>` : ''}
    </div>`;
  }).join('');
  return `<div class="ph-head saha"><b>🟠 ${T('ساحة', 'Saha')}</b><small><span class="num">${n(so.followers)}</span> ${T('متابع', 'followers')}</small></div>
    <div class="saha-body">${compose}${posts || `<p class="muted center">${T('الساحة هادية…', 'Quiet today…')}</p>`}
    <p class="muted small center">${T('ساحة شبكة خيالية في اللعبة. البوستات اللي فيها 🚀 من غير إفصاح غالبًا فخ.', 'Saha is a fictional in-game network. Rocket posts without a disclosure are usually a trap.')}</p></div>`;
}

// ------------------------------------------------------------------ the gold souk
const ASSET_ERR = { CASH: ['الرصيد مش مكفّي.', 'Not enough funds.'], QTY: ['الكمية مش صح.', 'Invalid quantity.'], FROZEN: ['البنك مجمّد التحويلات مؤقتًا — استنى كام جلسة.', 'Transfers frozen for a few sessions.'], LEV: ['الرافعة دي أكبر من المسموح.', 'Leverage above the limit.'], BROKER: ['افتح حساب عند بروكر الأول.', 'Open a broker account first.'], MIN: ['أقل إيداع ٢٠٠$ (١٠٠$ عند البروكر الأوفشور).', 'Below the minimum deposit.'], BLOCKED: ['الحساب متجمد "تحت المراجعة"… ومحدش بيرد.', 'Account frozen "under review".'], SCAM: ['السحب اتعلّق. الدعم بيطلب "رسوم تفعيل" عشان يفك الفلوس.', 'Withdrawal stuck — support wants an "activation fee".'], BONUS_LOTS: ['مش هينفع تسحب قبل ما تتاجر حجم لوتات معين بسبب البونص (مكتوب في الشروط الصغيرة).', 'Bonus terms: trade more lots before withdrawing.'], MARGIN: ['الفلوس محجوزة هامش لصفقات مفتوحة.', 'Funds are tied up as margin.'], HAS_ACCOUNT: ['عندك حساب فيه فلوس بالفعل.', 'You already have a funded account.'] };
const assetErr = (r) => T(...(ASSET_ERR[r?.reason] || ['مينفعش دلوقتي.', 'Not possible now.']));
async function soukScene() {
  const k = G.career;
  setScreen('souk', soukScene);
  hud();
  A.initAssets(k);
  const s = scene('souk', 'goldsmith', { title: T('الصاغة — محل الحاج عطية', 'The gold souk — Hajj Attia') });
  const first = !k.metSouk;
  if (first) { k.metSouk = true; save(); await s.say('goldsmith', T(GX('أهلاً يا بني، نورت الصاغة! الدهب عمره ما بيخسر على المدى الطويل… بس اسمع مني: المشغولات فيها مصنعية، والسبيكة أوفر لو ناوي تحوّش. وماتشتريش وانت مستعجل.', 'أهلاً يا بنتي، نورتي الصاغة! الدهب عمره ما بيخسر على المدى الطويل… بس اسمعي مني: المشغولات فيها مصنعية، والسبيكة أوفر لو ناوية تحوّشي. وماتشتريش وانتي مستعجلة.'), 'Welcome to the souk! Jewellery carries a making fee; bars are cheaper if you are saving. Never buy in a hurry.'), 'happy'); }
  else await s.say('goldsmith', T(['الأوقية بره ' + n(k.world.global.px.xau) + ' دولار النهارده، والدولار هنا ' + n(k.world.macro.usd, 2) + '. اعمل حسابك.', 'الدهب مخزن قيمة يا بني، مش ورقة يانصيب 😄', 'الناس كلها جاية تبيع لما الدولار نزل… وكلها جاية تشتري لما طلع. اعكس 😉'][k.dayIndex % 3], 'Gold today…'), 'happy');
  soukMenu(s);
}
async function soukMenu(s) {
  const c = await s.ask([{ label: T('🥇 اشتري / بيع دهب', '🥇 Buy / sell gold'), value: 'gold' }, { label: T('❓ ليه سعر الدهب بيتحرك؟', '❓ Why does gold move?'), value: 'why' }, { label: T('💵 والكريبتو والفوركس؟', '💵 What about crypto and forex?'), value: 'crypto' }, { label: T('🗺️ رجوع', '🗺️ Back'), value: 'back' }]);
  if (c === 'back') return mapScreen();
  if (c === 'why') { await s.say('goldsmith', T('سعر الجرام عندنا = سعر الأوقية بالدولار بره ÷ ٣١ جرام × سعر الدولار هنا، وعيار ٢١ يعني ٨٧٫٥٪ دهب. يعني لو الفيدرالي الأمريكي خفّض الفايدة الدهب بيطلع بره، ولو الجنيه ضعف الدهب بيطلع هنا. والفرق اللي بين البيع والشرا ده مكسبي أنا 😄', 'Gram price = ounce price ÷ 31.1 × local USD rate × purity…'), 'neutral'); return soukMenu(s); }
  if (c === 'crypto') { await s.say('goldsmith', T('يا بني أنا راجل دهب. بس الواد زياد اللي بيبيع "يو إس دي تي" على الموبايل وكوتش الفوركس اللي لابس النضارة السودا… فلوسهم بتطير في يوم. افتح "المحفظة" في موبايلك لو عايز تجرب، بس اعرف إن الكريبتو من غير ترخيص من البنك المركزي عليه قيود قانونية في مصر، وإن الرافعة الكبيرة بتصفّي الحساب في دقيقة.', 'Open the Wallet app on your phone — but know the legal limits and that leverage liquidates.'), 'worried'); return soukMenu(s); }
  goldPanel(s);
}
function goldPanel(s) {
  const k = G.career, a = A.initAssets(k);
  task('gold');
  const row = (sym) => { const q = A.quote(k, sym), h = a.gold[sym] || { qty: 0, cost: 0 }; return `<tr><td><b>${esc(A.INSTR[sym].ar)}</b><br><small class="muted">${sym === 'GOLD21' ? T('مصنعية ~٣٫٥٪ + فرق بيع وشرا — للزينة', 'making ~3.5% + spread') : T('مصنعية ~٠٫٨٪ — الأوفر للادخار', 'making ~0.8% — best for saving')}</small></td><td class="num up">${n(q.ask)}</td><td class="num down">${n(q.bid)}</td><td class="num">${n(h.qty, 1)} ${T('جم', 'g')}<br><small class="${cls(h.qty * q.bid - h.cost)}">${h.qty ? `${h.qty * q.bid - h.cost >= 0 ? '+' : ''}${n(h.qty * q.bid - h.cost)} ${T('ج', 'EGP')} (${pct(h.qty * q.bid / h.cost - 1)})<br>${T('تكسب لما "بنشتري منك" يعدّي', 'profit above bid')} ${n(h.cost / h.qty)}` : ''}</small></td></tr>`; };
  const g = k.world.global;
  const panel = s.panel(`<div class="sheet gold-sheet"><h3>🥇 ${T('أسعار النهارده', 'Today\'s prices')} <small class="muted">${T('(سعر البيع ليك / سعر الشرا منك)', '(we sell / we buy)')}</small></h3>
    <table class="np-tbl wide"><tr><th></th><th>${T('بنبيعلك', 'Ask')}</th><th>${T('بنشتري منك', 'Bid')}</th><th>${T('معاك', 'Held')}</th></tr>${row('GOLD21')}${row('GOLD24')}</table>
    <p class="muted small">${T('الأوقية', 'Ounce')} <b class="num">${n(g.px.xau)}$</b> (<span class="${cls(gchg(g, 'xau'))}">${pct(gchg(g, 'xau'))}</span>) · ${T('الدولار', 'USD')} <b class="num">${n(k.world.macro.usd, 2)}</b> · ${T('الفيدرالي', 'Fed')} <b class="num">${pctPlain(g.fed, 2)}</b></p>
    <div class="row"><select id="gd-sym"><option value="GOLD21">${T('عيار ٢١', '21k')}</option><option value="GOLD24">${T('سبيكة ٢٤', '24k bar')}</option></select>
    <input id="gd-q" type="number" min="0.1" step="0.1" value="5" style="width:80px"/> ${T('جرام', 'g')}
    <button class="gbtn gold small" id="gd-buy">${T('اشتري', 'Buy')}</button><button class="gbtn small" id="gd-sell">${T('بيع', 'Sell')}</button></div>
    <p class="muted small">${T('محفظتك', 'Wallet')}: <b class="num">${egp(k.wallet)}</b> — ${T('الدهب بيتحسب في صافي ثروتك بسعر "بنشتري منك".', 'Gold counts in your net worth at the bid.')}</p>
    <div class="row"><button class="gbtn ghost" id="gd-close">${T('رجوع', 'Back')}</button></div></div>`, { wide: true });
  panel.onclick = async (e) => {
    const id = e.target.id;
    if (id === 'gd-close') { s.closePanel(); return soukMenu(s); }
    if (id !== 'gd-buy' && id !== 'gd-sell') return;
    const sym = panel.querySelector('#gd-sym').value, q = Number(panel.querySelector('#gd-q').value);
    const r = id === 'gd-buy' ? A.buyGold(k, sym, q) : A.sellGold(k, sym, q);
    if (!r.ok) { toastG(assetErr(r)); return; }
    sfx('cash'); save(); hud();
    if (id === 'gd-buy') mission('buy_gold');
    if (id === 'gd-sell' && r.pnl < 0) toastG(T(`اتباع بخسارة ${n(-r.pnl)} ج — فرق البيع والشرا والمصنعية.`, `Sold at a loss of ${n(-r.pnl)} — spread and making fee.`));
    goldPanel(s);
  };
}

// ------------------------------------------------------------------ phone: groups (Facebook-like)
function groupsView(k) {
  Gr.initGroups(k);
  const st = k.groups;
  const open = G.grpOpen;
  if (!open) {
    return `<div class="ph-head fb"><b>👥 ${T('الجروبات', 'Groups')}</b><small>${T('مجتمعات البورصة', 'Market communities')}</small></div><div class="grp-list">${Object.entries(Gr.GROUPS).map(([id, g]) => {
      const j = st.joined[id], p = st.pending[id];
      return `<button class="grp-row" data-gopen="${id}"><span class="grp-ic" style="background:linear-gradient(135deg,${g.cover[0]},${g.cover[1]})">${g.icon}</span><div class="cr-mid"><b>${esc(g.ar)}${g.official ? ' <i class="g-off">✔ رسمي</i>' : ''}</b><span>${g.privacy === 'private' ? '🔒 ' + T('جروب خاص', 'Private group') : '🌐 ' + T('جروب عام', 'Public group')} · ${digits(Gr.groupMembersLabel(k, id))} ${T('عضو', 'members')}</span></div><div class="cr-end">${j ? '<small class="up">✓</small>' : p ? `<small class="muted">${T('مستني', 'pending')}</small>` : ''}</div></button>`;
    }).join('')}</div><p class="muted small center">${T('كل الجروبات والأعضاء خياليين داخل اللعبة، ماعدا روح الجروب الرسمي 😉. أي رقم تليفون أو "قناة VIP" هنا للتوعية بس.', 'All groups and members are fictional. Phone numbers and "VIP channels" are for awareness only.')}</p>`;
  }
  const g = Gr.GROUPS[open], j = st.joined[open], p = st.pending[open];
  const head = `<div class="ph-head fb"><button class="ph-back" data-gback="1">→</button><b>${esc(g.ar)}</b></div>
    <div class="grp-cover" style="background:linear-gradient(135deg,${g.cover[0]},${g.cover[1]})"><span class="grp-big">${g.icon}</span><div><b>${esc(g.ar)}</b><small>${esc(g.tagline)}</small></div></div>
    <div class="grp-meta">${g.privacy === 'private' ? '🔒 ' + T('جروب خاص', 'Private') : '🌐 ' + T('جروب عام', 'Public')} · <b class="num">${digits(Gr.groupMembersLabel(k, open))}</b> ${T('عضو', 'members')}
      ${g.official && j ? `<span class="grp-btn on">⚙️ ${T('إدارة', 'Manage')}</span>` : j ? `<button class="grp-btn" data-gleave="${open}">${T('مغادرة', 'Leave')}</button>` : p ? `<span class="grp-btn">${T('طلب الانضمام قيد المراجعة', 'Request pending')}</span>` : `<button class="grp-btn join" data-gjoin="${open}">＋ ${T('انضمام للجروب', 'Join group')}</button>`}</div>
    <p class="grp-about muted small">${esc(g.about)}</p>`;
  if (!j && g.privacy === 'private') return head + `<p class="muted center">🔒 ${T('انضم عشان تشوف البوستات. الأعضاء بس يقدروا يشوفوا مين في الجروب واللي بينشروه.', 'Join to see the posts.')}</p>`;
  const posts = Gr.feed(k, open).map((x) => groupPost(k, x)).join('');
  return head + `<div class="saha-body">${posts}</div>`;
}
function groupPost(k, x) {
  const st = k.groups;
  const person = Gr.PEOPLE[x.by];
  if (x.pendingNote) return `<div class="spost grp-pend">📝 <b class="num">${digits(x.pendingNote)}</b> ${T('منشور في انتظار موافقة المسؤولين', 'posts awaiting admin approval')}</div>`;
  if (x.ad) return `<div class="spost grp-ad"><small class="muted">${T('إعلان مثبت', 'Pinned ad')}</small><p>${esc(x.text)}</p><small class="np-ad-note">⚠️ ${T('ملاحظة اللعبة: "أرباح مضمونة" = نصب. التوصيات المدفوعة من غير ترخيص من الهيئة مخالفة.', 'Game note: "guaranteed profits" is a scam.')}</small></div>`;
  const name = person ? person.ar : x.anon ? `${T('عضو مجهول', 'Anonymous member')} · ${x.by}` : x.by;
  const face = person ? (x.by === 'machiavelli' ? `<span class="mk-face">♟️</span>` : ava(npcOf(person.npc).av, 38, { crop: 'face' })) : x.anon ? '<span class="anon-face">👤</span>' : ava(NPC[['young', 'coworker', 'uncle', 'sister', 'waiter', 'dad'][x.by.length % 6]].av, 38, { crop: 'face' });
  const liked = st.liked[x.id];
  const shot = x.shot ? `<div class="pf-shot"><div class="pf-h">${T('محفظتي', 'My portfolio')} 📉</div><table><tr><td>${x.shot.sym}<br><small>${esc(x.shot.name)}</small></td><td class="num">${n(x.shot.qty)}</td><td class="num">${n(x.shot.avg, 3)}<br><small>${T('متوسط', 'avg')}</small></td><td class="num">${n(x.shot.price, 3)}</td></tr></table><div class="pf-pl down num">${n(x.shot.pl)} ${T('ج', 'EGP')} (${pct(x.shot.price / x.shot.avg - 1)})</div></div>` : '';
  const poll = x.poll ? `<div class="g-poll">${x.poll.map(([t, v]) => { const tot = x.poll.reduce((s2, z) => s2 + z[1], 0); return `<div class="gp-row"><span style="width:${Math.round(v / tot * 100)}%"></span><b>${esc(t)}</b><i class="num">${digits(Math.round(v / tot * 100))}%</i></div>`; }).join('')}</div>` : '';
  const mine = st.comments[x.id];
  const replies = x.shot || x.hype ? (mine ? `<div class="cm me"><b>${esc(k.player.name)}</b> ${esc(Gr.REPLIES.find((r) => r.id === mine).ar)}</div>` : `<div class="cm-choices">${Gr.REPLIES.map((r) => `<button data-greply="${x.id}" data-r="${r.id}">${esc(r.ar)}</button>`).join('')}</div>`) : '';
  return `<div class="spost ${x.hype ? 'hype' : ''} ${x.pinned ? 'pinned' : ''}"><div class="sp-h">${face}<div><b>${esc(name)}</b>${person?.badge ? ` <i class="g-badge">${esc(person.badge)}</i>` : ''}<small>${x.feeling ? `${T('حاسس بـ', 'feeling')} ${esc(x.feeling)} · ` : ''}${x.pinned ? '📌 ' : ''}<span class="num">${digits(k.date.slice(5))}</span></small></div>${x.symbol ? `<span class="sym-tag">$${x.symbol}</span>` : ''}</div>
    <p>${esc(x.text).replace(/\n/g, '<br>')}</p>${shot}${poll}
    ${x.lesson && k.groups.lessonDay !== k.dayIndex ? `<button class="gbtn small" data-glesson="1">📖 ${T('قريت الدرس (+معرفة)', 'I read it (+knowledge)')}</button>` : ''}
    <div class="sp-act"><button data-glike="${x.id}" class="${liked ? 'on' : ''}">${liked ? '👍' : '👍🏻'} <span class="num">${n(x.likes + (liked ? 1 : 0))}</span></button><span class="muted">💬 <span class="num">${digits(x.comments.length)}</span></span></div>
    <div class="sp-comments">${x.comments.map((c) => `<div class="cm"><b>${esc(c.who)}</b> ${esc(c.text)}</div>`).join('')}${replies}</div></div>`;
}
async function groupsClick(e, k) {
  const t = e.target;
  const go = t.closest('[data-gopen]')?.dataset.gopen; if (go) { G.grpOpen = go; sfx('click'); return true; }
  if (t.closest('[data-gback]')) { G.grpOpen = null; return true; }
  const jn = t.closest('[data-gjoin]')?.dataset.gjoin; if (jn) { const r = Gr.join(k, jn); if (r.ok && !r.pending) mission('join_group'); if (r.pending) toastG(T('طلبك اتبعت — المشرف هيرد بكرة.', 'Request sent — the admin decides tomorrow.')); save(); sfx('notify'); return true; }
  const lv = t.closest('[data-gleave]')?.dataset.gleave; if (lv) { if (await Term.askBox(T('تخرج من الجروب؟', 'Leave the group?'), { ok: T('مغادرة', 'Leave'), cancel: T('لا', 'No') })) { Gr.leave(k, lv); save(); } return true; }
  const lk = t.closest('[data-glike]')?.dataset.glike; if (lk) { Gr.like(k, lk); save(); sfx('click'); return true; }
  const rp = t.closest('[data-greply]'); if (rp) { const r = Gr.reply(k, rp.dataset.greply, rp.dataset.r); if (r.ok) { S.nudge(k, r.good ? { ethics: 1 } : { ethics: -1, greed: 1 }, 'groups'); toastG(r.good ? T('نصيحة محترمة 👏 الناس بتثق فيك أكتر.', 'Sound advice 👏') : T('نصيحة بتشجّع على المخاطرة… لو حد خسر هتبقى شريك.', 'Risky advice…')); } save(); sfx('msg'); return true; }
  if (t.closest('[data-glesson]')) { if (Gr.readLesson(k)) { S.nudge(k, { knowledge: 2 }, 'lesson'); sfx('levelUp'); task('lesson'); } save(); hud(); return true; }
  return false;
}

// ------------------------------------------------------------------ phone: the official Facebook-style page
function pageView(k) {
  const fb = Fb.initPage(k);
  Fb.pageMorning(k);
  if (G.pageTab === 'inbox') {
    return `<div class="ph-head fb"><button class="ph-back" data-pgtab="posts">→</button><b>💬 ${T('ماسنجر — ميكافيلي البورصة', 'Messenger — Machiavelli')}</b><small>${esc(Fb.PAGE.responseTime)}</small></div>
      <div class="chat-body pg-inbox">${fb.inbox.map((m) => `<div class="bubble ${m.from === 'me' ? 'me' : 'them'}">${m.from === 'page' ? '<b>♟️ </b>' : ''}${esc(m.text)}</div>`).join('')}</div>
      <div class="cm-choices pg-faq">${Fb.INBOX_FAQ.map(([id, q]) => `<button data-faq="${id}">${esc(q)}</button>`).join('')}</div>`;
  }
  const head = `<div class="ph-head fb"><b>📘 ${T('صفحة', 'Page')}</b><small>${esc(Fb.PAGE.handle)}</small></div>
    <div class="pg-cover"><div class="pg-logo">♟️</div><div class="pg-id"><b>${esc(Fb.PAGE.name)} <i class="pg-ver">✔</i></b><small>${esc(Fb.PAGE.category)}</small><small><span class="num">${digits(n(Fb.pageLikes(k)))}</span> ${T('تسجيل إعجاب', 'likes')} · <span class="num">${digits(n(Fb.followers(k)))}</span> ${T('متابع', 'followers')}</small></div></div>
    <div class="pg-btns"><button class="${fb.follow ? 'on' : 'pri'}" data-pgfollow="1">${fb.follow ? '✓ ' + T('بتتابع', 'Following') : '＋ ' + T('متابعة', 'Follow')}</button><button data-pgtab="inbox">💬 ${T('مراسلة', 'Message')}</button><button class="${fb.notify ? 'on' : ''}" data-pgnotify="1">${fb.notify ? '🔔' : '🔕'}</button></div>
    <details class="pg-about"><summary>ℹ️ ${T('عن الصفحة', 'About')}</summary><p>${esc(Fb.PAGE.about)}</p><p class="muted">${esc(Fb.PAGE.motto)}</p><p class="muted small">📅 ${T('اتعملت', 'Created')} ${esc(Fb.PAGE.founded)} · ⏱️ ${esc(Fb.PAGE.responseTime)} · 🛡️ ${T('الصفحة مش بتطلب فلوس ولا بيانات بنكية من حد', 'The page never asks for money or bank details')}</p></details>`;
  const used = (fb.codes || {})[Fb.weekKey()];
  const codeCard = !FB_PAGE_URL ? '' : honorCard(k) + `<div class="pg-code ${used ? 'used' : ''}"><b>🎁 ${T('كود الأسبوع', 'Weekly code')} — ${egp(Fb.CODE_REWARD)}</b>
    <small>${used ? T('✅ خدت كود الأسبوع ده. كود جديد كل أسبوع على صفحتنا الحقيقية.', '✅ Redeemed this week. A new code every week.') : T('كل أسبوع بننزل كود جوه بوست على صفحة ميكافيلي الحقيقية على فيسبوك. اقرا البوستات، لاقي الكود، واكتبه هنا.', 'Every week a code is hidden in a post on our real Facebook page. Read the posts, find it, enter it here.')}</small>
    <div class="row"><a class="gbtn small" href="${esc(FB_PAGE_URL)}" target="_blank" rel="noopener">📘 ${T('افتح الصفحة', 'Open the page')}</a>${used ? '' : `<input id="pg-code" placeholder="MK-XXXXX" maxlength="9" dir="ltr"/><button class="gbtn small gold" data-pgcode="1">${T('استلم', 'Redeem')}</button>`}</div></div>`;
  const posts = fb.posts.map((p) => pagePost(k, p)).join('');
  return head + codeCard + `<div class="saha-body">${posts}</div>`;
}
/** Honour version: one row per action on the real page, paid when the player says it's done. */
function honorCard(k) {
  const every = { once: T('مرة واحدة', 'once'), day: T('كل يوم', 'daily'), week: T('كل أسبوع', 'weekly') };
  const rows = Object.entries(Fb.HONOR).map(([id, h]) => {
    const st = Fb.honorState(k, id);
    const btn = st.done ? `<span class="hn-done">✅ ${T('خدتها', 'Claimed')}</span>`
      : `<a class="gbtn small" href="${esc(id === 'group' ? FB_GROUPS_SEARCH : FB_PAGE_URL)}" target="_blank" rel="noopener" data-hopen="${id}">${T('افتح', 'Open')}</a><button class="gbtn small gold" data-hclaim="${id}" ${st.opened ? '' : 'disabled'}>${T('عملتها ✓', 'Done ✓')}</button>`;
    return `<div class="hn-row ${st.done ? 'done' : ''}"><span class="hn-ic">${h.icon}</span><div><b>${esc(h.ar)}</b> <i class="num">+${egp(h.amount)}</i><small>${esc(h.hint)} · ${every[h.every]}</small></div><div class="hn-btns">${btn}</div></div>`;
  }).join('');
  return `<div class="pg-code honor"><b>🎁 ${T('اكسب فلوس من صفحتنا الحقيقية', 'Earn from our real page')}</b><small>${T('دوس "افتح"، اعمل المطلوب على فيسبوك بجد، وارجع دوس "عملتها". على ضميرك 🤝', 'Open, do it on Facebook for real, come back and tap Done. On your honour 🤝')}</small>${rows}</div>`;
}
function pagePost(k, p) {
  const fb = k.fb, R = Fb.reactionTotals(k, p), open = G.pgOpen === p.id;
  const mineC = fb.comments[p.id], opts = Fb.MY_COMMENTS[p.kind] || [];
  let extra = '';
  if (p.points) extra += `<div class="pg-card"><b>${esc(p.title)}</b><ol>${p.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>`;
  if (p.quiz) {
    const a = fb.quiz[p.id];
    extra += `<div class="pg-quiz">${p.quiz.a.map((x, i) => `<button data-pgquiz="${p.id}" data-o="${i}" class="${a ? (i === p.quiz.ok ? 'ok' : a.opt === i ? 'bad' : '') : ''}" ${a ? 'disabled' : ''}>${'أبج'[i]}) ${esc(x)}</button>`).join('')}${a ? `<p class="${a.correct ? 'up' : 'down'}">${a.correct ? '✅ ' + T('صح!', 'Correct!') : '❌ ' + T('مش دي', 'Not quite')} — ${esc(p.quiz.why)}</p>` : ''}</div>`;
  }
  if (p.poll) {
    const v = fb.votes[p.id], tot = p.poll.v.reduce((s2, x) => s2 + x, 0), show = v != null || p.poll.result != null;
    extra += `<div class="g-poll">${p.poll.o.map((o, i) => show ? `<div class="gp-row ${v === i ? 'mine' : ''}"><span style="width:${Math.round(p.poll.v[i] / tot * 100)}%"></span><b>${esc(o)}${v === i ? ' ✓' : ''}</b><i class="num">${digits(Math.round(p.poll.v[i] / tot * 100))}%</i></div>` : `<button class="gp-vote" data-pgvote="${p.id}" data-o="${i}">${esc(o)}</button>`).join('')}<small class="muted num">${digits(n(tot))} ${T('صوت', 'votes')}</small></div>`;
  }
  const comments = p.comments.map((c) => `<div class="cm"><b>${esc(c.who)}</b> ${esc(c.text)}<small class="muted"> · ${esc(c.ago)} · 👍 ${digits(c.likes)}</small>${c.reply ? `<div class="cm reply ${c.reply.page ? 'page' : ''}">${c.reply.page ? '♟️ ' : ''}<b>${esc(c.reply.who)}</b>${c.reply.page ? ' <i class="g-badge">' + T('الصفحة', 'Page') + '</i>' : ''} ${esc(c.reply.text)}</div>` : ''}</div>`).join('');
  const mine = mineC ? (() => { const c = opts.find((x) => x[0] === mineC); return c ? `<div class="cm me"><b>${esc(k.player.name)}</b> ${esc(c[1])}<small class="muted"> · ${T('دلوقتي', 'now')}</small><div class="cm reply page">♟️ <b>${esc(Fb.PAGE.name)}</b> <i class="g-badge">${T('الصفحة', 'Page')}</i> ${esc(c[3])}</div></div>` : ''; })()
    : opts.length ? `<div class="cm-choices">${opts.map((c) => `<button data-pgcm="${p.id}" data-c="${c[0]}">✍️ ${esc(c[1])}</button>`).join('')}</div>` : '';
  return `<div class="spost pg-post ${p.pinned ? 'pinned' : ''} ${p.verdict ? 'verdict' : ''}"><div class="sp-h"><span class="mk-face">♟️</span><div><b>${esc(Fb.PAGE.name)} <i class="pg-ver">✔</i></b><small>${p.pinned ? '📌 ' + T('مثبت', 'Pinned') + ' · ' : ''}${p.day < k.dayIndex ? T('امبارح', 'Yesterday') : `${T('من', '')} ${digits(p.hours || 1)} ${T('س', 'h')}`} · 🌐</small></div>${p.symbol ? `<span class="sym-tag">$${p.symbol}</span>` : ''}</div>
    ${p.points ? '' : `<p class="pg-title"><b>${esc(p.title)}</b></p>`}<p>${esc(p.text).replace(/\n/g, '<br>')}</p>${extra}
    <div class="pg-stats"><span>${R.top.join('')} <span class="num">${digits(n(R.total))}</span></span><span class="muted"><span class="num">${digits(n(p.comments.length + (mineC ? 1 : 0)))}</span> ${T('تعليق', 'comments')} · <span class="num">${digits(n(p.shares + (fb.shares[p.id] ? 1 : 0)))}</span> ${T('مشاركة', 'shares')}</span></div>
    <div class="pg-react">${Object.entries(Fb.REACTIONS).map(([t, e]) => `<button class="${R.mine === t ? 'on' : ''}" data-pgr="${p.id}" data-t="${t}" title="${Fb.REACTION_AR[t]}">${e}</button>`).join('')}<button data-pgopen="${p.id}">💬</button><button class="${fb.shares[p.id] ? 'on' : ''}" data-pgshare="${p.id}">↗️</button></div>
    ${open || mineC ? `<div class="sp-comments">${comments}${mine}</div>` : `<button class="pg-more" data-pgopen="${p.id}">${T('اعرض التعليقات', 'Show comments')} (${digits(p.comments.length)})</button>`}</div>`;
}
async function pageClick(e, k) {
  const t = e.target;
  const tab = t.closest('[data-pgtab]')?.dataset.pgtab; if (tab) { G.pageTab = tab; return true; }
  const ho = t.closest('[data-hopen]')?.dataset.hopen;
  if (ho) { Fb.honorOpen(k, ho); save(); setTimeout(() => openPhone('page'), 200); return false; }
  const hc = t.closest('[data-hclaim]')?.dataset.hclaim;
  if (hc) {
    const st = Fb.honorState(k, hc);
    if (st.opened && st.ready && !(await Term.askBox(T(`بضميرك… عملت "${Fb.HONOR[hc].ar}" فعلًا؟`, 'Honestly, did you do it?'), { ok: T('أيوه عملتها', 'Yes'), cancel: T('لسه', 'Not yet') }))) return true;
    const r = Fb.honorClaim(k, hc);
    if (r.ok) { sfx('cash'); toastG(`🎁 ${T('شكرًا! اتضاف', 'Thanks! Added')} ${egp(r.amount)}`); }
    else toastG(r.reason === 'WAIT' ? T(`لسه بدري… خليك على الصفحة واعمل المطلوب بجد (${r.left} ثانية)`, `Too quick — do it for real (${r.left}s)`) : r.reason === 'OPEN' ? T('دوس "افتح" الأول وروح الصفحة.', 'Tap Open first.') : T('خدت المكافأة دي خلاص.', 'Already claimed.'));
    save(); hud(); return true;
  }
  if (t.closest('[data-pgcode]')) {
    const r = Fb.redeemCode(k, document.getElementById('pg-code')?.value);
    if (r.ok) { sfx('cash'); toastG(`🎁 ${T('الكود صح! اتضاف', 'Code accepted!')} ${egp(r.amount)} ${T('لحساب البنك', 'to your bank')}`); }
    else { sfx('error'); toastG(r.reason === 'USED' ? T('استخدمت كود الأسبوع ده قبل كده. استنى كود الأسبوع الجاي 😉', 'Already used this week.') : T('الكود ده مش صح أو قديم. ادخل الصفحة واقرا بوستات الأسبوع ده.', 'Wrong or expired code. Check this week\'s posts.')); }
    save(); hud(); return true;
  }
  if (t.closest('[data-pgfollow]')) { if (Fb.toggleFollow(k)) { mission('follow_page'); sfx('notify'); toastG(T('بقيت بتتابع الصفحة 📘 البوستات الجديدة هتظهر كل يوم الصبح.', 'Following 📘')); } save(); return true; }
  if (t.closest('[data-pgnotify]')) { Fb.toggleNotify(k); save(); sfx('click'); return true; }
  const faq = t.closest('[data-faq]')?.dataset.faq; if (faq) { Fb.ask(k, faq); save(); sfx('msg'); return true; }
  const r = t.closest('[data-pgr]'); if (r) { Fb.react(k, r.dataset.pgr, r.dataset.t); task('page_react'); save(); sfx('click'); return true; }
  const op = t.closest('[data-pgopen]')?.dataset.pgopen; if (op) { G.pgOpen = G.pgOpen === op ? null : op; return true; }
  const sh = t.closest('[data-pgshare]')?.dataset.pgshare; if (sh) { const x = Fb.share(k, sh); if (x.ok) { if (x.good) { S.nudge(k, { ethics: 1, fame: 1 }, 'share'); k.social.followers += 15; } toastG(x.good ? T('شيّرت التوعية ↗️ +متابعين على ساحة', 'Shared ↗️') : T('اتشيّرت ↗️', 'Shared ↗️')); sfx('notify'); } save(); return true; }
  const cm = t.closest('[data-pgcm]'); if (cm) { const x = Fb.comment(k, cm.dataset.pgcm, cm.dataset.c); if (x.ok) { S.nudge(k, x.fx, 'page_comment'); mission('page_comment'); G.pgOpen = cm.dataset.pgcm; sfx('msg'); } save(); return true; }
  const vt = t.closest('[data-pgvote]'); if (vt) { if (Fb.vote(k, vt.dataset.pgvote, Number(vt.dataset.o)).ok) { task('poll'); sfx('click'); } save(); return true; }
  const qz = t.closest('[data-pgquiz]'); if (qz) { const x = Fb.answerQuiz(k, qz.dataset.pgquiz, Number(qz.dataset.o)); if (x.ok) { if (x.correct) { k.xp += 20; S.nudge(k, { knowledge: 2 }, 'quiz'); sfx('levelUp'); toastG(`✅ ${T('إجابة صح! +٢٠ XP', 'Correct! +20 XP')}${x.streak > 1 ? ` · 🔥 ${digits(x.streak)}` : ''}`); } else { sfx('error'); } task('page_quiz'); } save(); hud(); return true; }
  return false;
}

// ------------------------------------------------------------------ phone: wallet (crypto P2P, spot, perps, forex)
function moneyView(k) {
  const a = A.initAssets(k), mt = G.moneyTab || 'crypto', u = k.world.macro.usd, g = k.world.global;
  const tabs = `<div class="mn-tabs">${[['crypto', '🪙 ' + T('كريبتو', 'Crypto')], ['fx', '💱 ' + T('فوركس', 'Forex')], ['world', '🌍 ' + T('الأسواق', 'Markets')], ['log', '🧾 ' + T('السجل', 'Log')]].map(([id, l]) => `<button class="${mt === id ? 'on' : ''}" data-mt="${id}">${l}</button>`).join('')}</div>`;
  let body = '';
  const posRow = (p) => { const q = A.quote(k, p.sym); const ex = p.dir > 0 ? q.bid : q.ask; const pl = p.notional * (ex / p.entry - 1) * p.dir * (A.INSTR[p.sym].inverse ? p.entry / ex : 1); return `<div class="pos-row"><b>${p.dir > 0 ? '🟢 ' + T('شراء', 'Long') : '🔴 ' + T('بيع', 'Short')} ${esc(A.INSTR[p.sym].ar)}</b><small class="num">${n(p.notional)}$ · ${digits(p.lev)}× · ${T('دخول', 'entry')} ${n(p.entry, p.entry < 10 ? 4 : 1)} · ${T('تصفية', 'liq')} ${n(p.liq, p.liq < 10 ? 4 : 1)}</small><span class="num ${cls(pl)}">${n(pl, 2)}$</span><button class="gbtn small" data-close="${p.id}">${T('اقفل', 'Close')}</button></div>`; };
  if (mt === 'crypto') {
    const c = a.crypto;
    const hv = Object.entries(c.hold).filter(([, h]) => h.qty > 0).map(([sym, h]) => { const q = A.quote(k, sym); return `<div class="pos-row"><b>${sym}</b><small class="num">${h.qty.toFixed(6)} · ${T('تكلفة', 'cost')} ${n(h.cost, 2)}$</small><span class="num ${cls(h.qty * q.bid - h.cost)}">${n(h.qty * q.bid, 2)}$</span></div>`; }).join('');
    body = `<div class="mn-card warn">⚖️ ${T('تحذير: التعامل في العملات المشفرة من غير جهة مرخصة من البنك المركزي عليه قيود قانونية في مصر (قانون البنوك ١٩٤ لسنة ٢٠٢٠). اللعبة بتوريك المخاطر — مش بتنصحك بيها.', 'Warning: dealing in crypto through unlicensed venues is restricted in Egypt (Law 194/2020). The game shows the risks, not a recommendation.')}</div>
      <div class="mn-card"><b>USDT</b> <span class="num big">${n(c.usdt, 2)}</span> ${c.frozenUntil != null && k.dayIndex < c.frozenUntil ? `<i class="down">🧊 ${T('مجمد', 'frozen')}</i>` : ''}
        <div class="row"><input id="p2p-egp" type="number" value="5000" style="width:90px"/> ${T('ج', 'EGP')} <button class="gbtn small gold" data-act2="p2pbuy">${T('اشتري USDT من تاجر P2P', 'Buy USDT (P2P)')}</button></div>
        <div class="row"><input id="p2p-u" type="number" value="50" style="width:90px"/> USDT <button class="gbtn small" data-act2="p2psell">${T('بيع USDT', 'Sell USDT')}</button></div>
        <small class="muted">${T('سعر الدولار الرسمي', 'Official USD')} ${n(u, 2)} · ${T('التاجر بيبيعلك بـ', 'P2P ask')} ${n(u * (1 + A.P2P.buyPrem), 2)} · ${T('وبيشتري منك بـ', 'P2P bid')} ${n(u * (1 - A.P2P.sellDisc), 2)}</small></div>
      <div class="mn-card"><b>${T('شراء/بيع فوري', 'Spot')}</b> — BTC <span class="num">${n(g.px.btc)}$</span> <span class="${cls(gchg(g, 'btc'))}">${pct(gchg(g, 'btc'))}</span> · ETH <span class="num">${n(g.px.eth)}$</span> <span class="${cls(gchg(g, 'eth'))}">${pct(gchg(g, 'eth'))}</span>
        <div class="row"><select id="sp-sym"><option>BTC</option><option>ETH</option></select><input id="sp-amt" type="number" value="50" style="width:80px"/> USDT <button class="gbtn small gold" data-act2="spbuy">${T('اشتري', 'Buy')}</button><button class="gbtn small" data-act2="spsell">${T('بيع', 'Sell')}</button></div>${hv}</div>
      <div class="mn-card"><b>⚡ ${T('عقد بيتكوين دائم (فيوتشر) — رافعة لحد ٥٠×', 'BTC perpetual — up to 50×')}</b>
        <div class="row"><select id="pp-dir"><option value="1">${T('شراء (لونج)', 'Long')}</option><option value="-1">${T('بيع (شورت)', 'Short')}</option></select><input id="pp-not" type="number" value="500" style="width:80px"/>$ <select id="pp-lev">${[2, 5, 10, 20, 50].map((x) => `<option>${x}</option>`).join('')}</select>× <button class="gbtn small gold" data-act2="ppopen">${T('افتح', 'Open')}</button></div>
        <small class="muted">${T('الهامش من رصيد الـ USDT. لو سعر اليوم لمس سعر التصفية في أي لحظة، الصفقة بتتقفل وبتخسر الهامش — حتى لو السعر رجع بعدها. فيه رسوم تمويل كل ليلة.', 'Margin comes from USDT. If the day\'s range touches your liquidation price, you lose the margin even if price recovers. Funding is charged nightly.')}</small>
        ${(c.perps || []).map(posRow).join('')}</div>`;
  } else if (mt === 'fx') {
    const f = a.fx, b = A.BROKERS[f.broker];
    if (!b) body = `<div class="mn-card">${T('اختار البروكر:', 'Choose a broker:')}</div>${Object.entries(A.BROKERS).map(([id, x]) => `<div class="mn-card ${id === 'bonus' ? 'shiny' : ''}"><b>${esc(x.ar)}</b><ul class="small"><li>${T('أقصى رافعة', 'Max leverage')} 1:${digits(x.maxLev)}</li><li>${T('السبريد', 'Spread')} ×${digits(x.spreadX)}</li><li>${x.bonus ? '🎁 ' + T('بونص ١٠٠٪ على الإيداع!', '100% deposit bonus!') : T('مفيش بونص', 'No bonus')}</li><li>${x.negProtect ? T('حماية من الرصيد السالب', 'Negative balance protection') : T('مفيش حماية من الرصيد السالب', 'No negative balance protection')}</li><li>${T('إيقاف الخسارة عند هامش', 'Stop-out at margin level')} ${digits(Math.round(x.stopOut * 100))}%</li></ul><button class="gbtn small ${id === 'bonus' ? 'gold' : ''}" data-broker="${id}">${T('افتح حساب', 'Open account')}</button></div>`).join('')}<p class="muted small">${T('الكوتش مازن بيقول البروكر التاني "أحسن بكتير" 🤔', 'Coach Mazen says the second one is "much better" 🤔')}</p>`;
    else {
      const eq = A.fxEquity(k), mu = A.fxMarginUsed(k);
      body = `<div class="mn-card"><b>${esc(b.ar)}</b> ${f.blocked ? `<i class="down">🚫 ${T('الحساب مجمد', 'frozen')}</i>` : ''}<div class="mn-grid"><span>${T('الرصيد', 'Balance')}<b class="num">${n(f.cash, 2)}$</b></span><span>${T('بونص', 'Bonus')}<b class="num">${n(f.bonus, 2)}$</b></span><span>${T('الصافي', 'Equity')}<b class="num ${cls(eq - f.cash - f.bonus)}">${n(eq, 2)}$</b></span><span>${T('هامش مستخدم', 'Margin')}<b class="num">${n(mu, 2)}$</b></span><span>${T('مستوى الهامش', 'Margin level')}<b class="num ${mu && eq / mu < 1 ? 'down' : ''}">${mu ? digits(Math.round(eq / mu * 100)) + '%' : '—'}</b></span></div>
        <div class="row"><input id="fx-dep" type="number" value="10000" style="width:90px"/> ${T('ج', 'EGP')} <button class="gbtn small" data-act2="fxdep">${T('إيداع بالكارت', 'Deposit')}</button></div>
        <div class="row"><input id="fx-wd" type="number" value="100" style="width:90px"/>$ <button class="gbtn small" data-act2="fxwd">${T('اطلب سحب', 'Withdraw')}</button></div></div>
      <div class="mn-card"><b>${T('صفقة جديدة', 'New trade')}</b><div class="row"><select id="fx-sym">${Object.entries(A.INSTR).filter(([, I]) => I.venue === 'fx').map(([sym, I]) => { const q = A.quote(k, sym); return `<option value="${sym}">${esc(I.ar)} — ${n(q.mid, q.mid < 10 ? 4 : 1)}</option>`; }).join('')}</select></div>
        <div class="row"><select id="fx-dir"><option value="1">${T('شراء', 'Buy')}</option><option value="-1">${T('بيع', 'Sell')}</option></select><input id="fx-not" type="number" value="5000" style="width:80px"/>$ <select id="fx-lev">${[1, 10, 30, 100, 200, 500].filter((x) => x <= b.maxLev).map((x) => `<option>${x}</option>`).join('')}</select>× <button class="gbtn small gold" data-act2="fxopen">${T('افتح', 'Open')}</button></div>
        <small class="muted">${T('القيمة = حجم الصفقة. الهامش = القيمة ÷ الرافعة. فيه "سواب" كل ليلة على الصفقات المفتوحة.', 'Notional ÷ leverage = margin. Overnight swap applies.')}</small>
        ${f.positions.map(posRow).join('')}</div>`;
    }
  } else if (mt === 'world') {
    const keys = Object.keys(GLOBAL_LABELS);
    body = `<div class="mn-card"><table class="np-tbl wide">${keys.map((key) => `<tr><td>${esc(GLOBAL_LABELS[key].ar)}</td><td class="num">${key === 'us10y' ? pctPlain(g.px[key], 2) : n(g.px[key], GLOBAL_LABELS[key].d)}</td><td class="num ${cls(gchg(g, key))}">${pct(gchg(g, key), 2)}</td></tr>`).join('')}</table></div>
      <div class="mn-card">${(g.headlines || []).filter((h) => !h.wrap).map((h) => `<p>■ ${esc(h.ar)}</p>`).join('') || `<p class="muted">${T('يوم هادي في العالم.', 'Quiet day worldwide.')}</p>`}</div>`;
  } else {
    body = `<div class="mn-card">${a.log.slice().reverse().map((x) => `<p class="${x.kind === 'bad' ? 'down' : ''}"><small class="num muted">${digits(x.date.slice(5))}</small> ${esc(x.ar)}</p>`).join('') || `<p class="muted">${T('مفيش عمليات لسه.', 'No activity yet.')}</p>`}<p class="muted small">${T('صافي الأرباح/الخسائر المحققة', 'Realized P&L')}: <b class="num ${cls(a.realized)}">${egp(a.realized)}</b> · ${T('مرات التصفية', 'Liquidations')}: <b class="num">${digits(a.liquidations)}</b></p></div>`;
  }
  return `<div class="ph-head money"><b>💰 ${T('محفظتي', 'My wallet')}</b><small>${T('الكاش', 'Cash')} <span class="num">${egp(k.wallet)}</span> · ${T('برا البورصة', 'Off-exchange')} <span class="num">${egp(A.assetsValue(k))}</span></small></div>${tabs}<div class="saha-body money-body">${walletSummary(k)}${body}</div>`;
}
/** The card on top of the wallet: one honest number for "am I making money?" plus each holding. */
function walletSummary(k) {
  const w = A.walletPnl(k), hs = A.holdings(k), mv = k.assets?.lastMove;
  if (!(w.invested > 0) && !hs.length) return `<div class="mn-card tip">💡 ${T('إزاي المحفظة بتكسب؟ ١) حوّل جنيه لـ USDT أو اشتري دهب. ٢) الأسعار بتتحرك <b>كل ليلة</b> بعد الجلسة (مش وإنت فاتح الموبايل). ٣) أول ما تشتري هتلاقي نفسك خسران شوية = فرق البيع والشرا. ٤) لما السعر يعدّي "سعر التعادل" تبدأ تكسب. ٥) تابع السطر الأخضر/الأحمر هنا كل يوم.', 'How the wallet earns: buy USDT or gold; prices move every night after the session; you start slightly down (spread); once price passes break-even you profit.')}</div>`;
  const rows = hs.map((h) => `<div class="pos-row"><b>${h.kind === 'gold' ? '🥇' : '🪙'} ${esc(h.ar)}</b><small class="num">${h.kind === 'gold' ? n(h.qty, 1) + ' ' + T('جم', 'g') : h.qty.toFixed(6)} · ${T('اشتريت بـ', 'avg')} ${n(h.avg, h.avg < 10 ? 4 : 0)} · ${T('دلوقتي', 'now')} ${n(h.now, h.now < 10 ? 4 : 0)} · ${T('تعادل عند', 'break-even')} ${n(h.breakeven, h.breakeven < 10 ? 4 : 0)}${h.ccy === 'USD' ? '$' : ''}</small><span class="num ${cls(h.pnl)}">${h.pnl >= 0 ? '+' : ''}${n(h.pnl, h.ccy === 'USD' ? 2 : 0)}${h.ccy === 'USD' ? '$' : ' ' + T('ج', 'EGP')} (${pct(h.pct)})</span></div>`).join('');
  return `<div class="mn-card pnl-card ${w.pnl >= 0 ? 'good' : 'bad'}">
    <div class="mn-grid"><span>${T('حطيت', 'Put in')}<b class="num">${egp(w.invested)}</b></span><span>${T('رجعلك', 'Took out')}<b class="num">${egp(w.returned)}</b></span><span>${T('قيمتها دلوقتي', 'Worth now')}<b class="num">${egp(w.value)}</b></span><span>${T('مكسبك / خسارتك', 'Your P&L')}<b class="num ${cls(w.pnl)}">${w.pnl >= 0 ? '+' : ''}${egp(w.pnl)} (${pct(w.pct)})</b></span></div>
    ${mv && mv.day === k.dayIndex - 1 ? `<small>${T('حركة امبارح بالليل', 'Last night')}: <b class="num ${cls(mv.delta)}">${mv.delta >= 0 ? '+' : ''}${egp(mv.delta)}</b></small>` : ''}
    ${rows}
    <small class="muted">${T('الأسعار بتتحدث كل ليلة بعد الجلسة. القيمة محسوبة بسعر البيع الفعلي (بعد فرق البيع والشرا)، فطبيعي تبدأ بخسارة صغيرة.', 'Prices update nightly. Value is at the real sell price, so you start slightly negative.')}</small></div>`;
}
async function moneyClick(e, k, o) {
  const t = e.target, v = (id) => Number(o.querySelector('#' + id)?.value);
  const mt = t.closest('[data-mt]')?.dataset.mt; if (mt) { G.moneyTab = mt; return true; }
  const br = t.closest('[data-broker]')?.dataset.broker;
  if (br) {
    if (br === 'bonus' && !(await Term.askBox(T('البروكر ده مش مرخص في أي جهة رقابية معروفة، والبونص ليه شروط سحب. متأكد؟', 'This broker isn\'t regulated anywhere known and the bonus has withdrawal conditions. Sure?'), { ok: T('أيوه، البونص يستاهل', 'Yes'), cancel: T('لا', 'No'), danger: true }))) return true;
    A.fxOpenAccount(k, br); save(); sfx('notify'); return true;
  }
  const cl = t.closest('[data-close]')?.dataset.close;
  if (cl) { const r = A.closeLev(k, Number(cl)); if (r.ok) { sfx(r.pnl >= 0 ? 'cash' : 'click'); save(); hud(); } return true; }
  const act = t.closest('[data-act2]')?.dataset.act2;
  if (!act) return false;
  let r;
  if (act === 'p2pbuy') { r = A.p2p(k, 'buy', v('p2p-egp')); if (r.ok && r.flagged) toastG(T('🏦 تحويل كبير لشخص مجهول… البنك ممكن يسأل.', 'Large transfer to a stranger… the bank may ask.')); }
  if (act === 'p2psell') r = A.p2p(k, 'sell', v('p2p-u'));
  if (act === 'spbuy' || act === 'spsell') r = A.cryptoTrade(k, act === 'spbuy' ? 'buy' : 'sell', o.querySelector('#sp-sym').value, v('sp-amt'));
  if (act === 'ppopen') {
    const lev = v('pp-lev');
    if (lev >= 20 && !(await Term.askBox(T(`رافعة ${lev}× يعني حركة ${(100 / lev).toFixed(1)}٪ عكسك تصفّي الصفقة. بيتكوين بيتحرك أكتر من كده في يوم عادي. تكمل؟`, `${lev}× means a ${(100 / lev).toFixed(1)}% move against you liquidates. Continue?`), { ok: T('كمّل', 'Go'), cancel: T('لا', 'No'), danger: true }))) return true;
    r = A.openLev(k, 'BTCPERP', v('pp-dir'), v('pp-not'), lev);
  }
  if (act === 'fxdep') r = A.fxDeposit(k, v('fx-dep'));
  if (act === 'fxwd') r = A.fxWithdraw(k, v('fx-wd'));
  if (act === 'fxopen') r = A.openLev(k, o.querySelector('#fx-sym').value, v('fx-dir'), v('fx-not'), v('fx-lev'));
  if (!r?.ok) { if (r?.reason === 'BONUS_LOTS') toastG(T(`شروط البونص: لازم تتاجر ${r.need} لوت قبل السحب (اتاجرت ${r.have}).`, `Bonus terms: trade ${r.need} lots first (${r.have} so far).`)); else toastG(assetErr(r)); if (r?.reason === 'SCAM') sfx('error'); }
  else sfx('cash');
  save(); hud();
  return true;
}

// ------------------------------------------------------------------ fx helpers
function stamp(el, text) {
  const s = document.createElement('div');
  s.className = 'stamp';
  s.textContent = text;
  sfx('stamp');
  el.querySelector('.sheet')?.appendChild(s) || el.appendChild(s);
}
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }
