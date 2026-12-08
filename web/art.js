// Hand-built SVG art: character portraits (player + NPCs), the city map and location backdrops.
// Everything is vector so it stays sharp on phones and weighs nothing.

export const SKINS = ['#f3d2b5', '#e5b48f', '#c98e66', '#a86b45', '#7a4a2d'];
export const HAIR_COLORS = ['#1b1410', '#3b2417', '#6b4226', '#9b9b9b', '#c9a227'];
export const OUTFITS = ['#1f2a44', '#3a3a3a', '#5b1f2a', '#1f4d3a', '#6b5a2a', '#e8e1d0'];
export const HAIR_M = ['short', 'side', 'curly', 'bald', 'buzz'];
export const HAIR_F = ['long', 'bob', 'bun', 'curly_long'];

/**
 * Portrait SVG. a: { gender, skin, hair, hairColor, outfit, glasses, hijab, hijabColor, beard, mood, tie, accessory }
 */
export function avatarSVG(a = {}, size = 120, cls = '') {
  const g = a.gender || 'm';
  const skin = SKINS[a.skin ?? 1] || a.skin;
  const hc = HAIR_COLORS[a.hairColor ?? 0] || a.hairColor;
  const out = OUTFITS[a.outfit ?? 0] || a.outfit;
  const mood = a.mood || 'neutral';
  const shade = shadeColor(skin, -0.12);
  const hijab = g === 'f' && a.hijab;
  const hjc = a.hijabColor || '#7a3b52';
  const hair = a.hair || (g === 'm' ? 'short' : 'long');
  const parts = [];
  // back hair (long styles)
  if (!hijab && g === 'f' && (hair === 'long' || hair === 'curly_long')) parts.push(`<path d="M30 60 Q28 112 40 128 L80 128 Q92 112 90 60 Z" fill="${hc}"/>`);
  if (hijab) parts.push(`<path d="M24 70 Q22 30 60 24 Q98 30 96 70 L100 132 L20 132 Z" fill="${hjc}"/>`);
  // body
  parts.push(`<path d="M18 140 Q20 104 60 100 Q100 104 102 140 Z" fill="${out}"/>`);
  if (!hijab) parts.push(`<rect x="51" y="82" width="18" height="22" rx="6" fill="${shade}"/>`);
  if (a.tie !== false && g === 'm' && out !== OUTFITS[5]) parts.push(`<path d="M52 101 L60 112 L68 101 Z" fill="#f4efe4"/><path d="M58 106 L62 106 L64 128 L60 133 L56 128 Z" fill="${a.tieColor || '#a8832a'}"/>`);
  if (out === OUTFITS[5]) parts.push(`<path d="M50 101 Q60 116 70 101" stroke="#cfc6b0" stroke-width="2" fill="none"/>`); // galabeya collar
  // ears
  if (!hijab) parts.push(`<ellipse cx="34" cy="62" rx="5" ry="8" fill="${shade}"/><ellipse cx="86" cy="62" rx="5" ry="8" fill="${shade}"/>`);
  // head
  parts.push(`<ellipse cx="60" cy="58" rx="26" ry="30" fill="${skin}"/>`);
  if (hijab) parts.push(`<path d="M33 52 Q36 28 60 27 Q84 28 87 52 Q78 38 60 38 Q42 38 33 52 Z" fill="${hjc}"/><path d="M32 60 Q30 86 44 94 L34 98 Q26 84 28 60 Z M88 60 Q90 86 76 94 L86 98 Q94 84 92 60 Z" fill="${hjc}"/>`);
  // front hair
  if (!hijab) {
    if (hair === 'short') parts.push(`<path d="M34 52 Q34 26 60 26 Q88 26 86 52 Q80 38 66 38 Q48 36 34 52 Z" fill="${hc}"/>`);
    if (hair === 'side') parts.push(`<path d="M34 54 Q32 24 62 25 Q90 28 86 50 Q74 34 50 40 Q40 44 34 54 Z" fill="${hc}"/><path d="M50 40 Q60 30 80 36" stroke="${shadeColor(hc, 0.2)}" stroke-width="2" fill="none"/>`);
    if (hair === 'buzz') parts.push(`<path d="M35 50 Q36 28 60 28 Q84 28 85 50 Q72 40 60 40 Q48 40 35 50 Z" fill="${hc}" opacity="0.75"/>`);
    if (hair === 'bald') parts.push(`<path d="M34 60 Q33 48 37 44 L40 56 Z M86 60 Q87 48 83 44 L80 56 Z" fill="${hc}"/><ellipse cx="52" cy="36" rx="8" ry="4" fill="#fff" opacity="0.18"/>`);
    if (hair === 'curly' || hair === 'curly_long') { let c = ''; for (let i = 0; i < 9; i++) c += `<circle cx="${36 + i * 6}" cy="${36 - Math.sin(i / 8 * Math.PI) * 8}" r="8" fill="${hc}"/>`; parts.push(c); }
    if (hair === 'long') parts.push(`<path d="M33 60 Q30 26 60 26 Q90 26 87 60 Q84 42 70 38 Q56 46 40 44 Q36 50 33 60 Z" fill="${hc}"/>`);
    if (hair === 'bob') parts.push(`<path d="M31 74 Q26 26 60 26 Q94 26 89 74 L82 74 Q84 44 66 40 Q50 46 38 46 Q36 60 38 74 Z" fill="${hc}"/>`);
    if (hair === 'bun') parts.push(`<circle cx="60" cy="22" r="10" fill="${hc}"/><path d="M34 54 Q34 28 60 28 Q86 28 86 54 Q78 38 60 38 Q42 38 34 54 Z" fill="${hc}"/>`);
  }
  // brows & eyes
  const browY = mood === 'worried' ? 46 : 47;
  const browTilt = mood === 'worried' ? 3 : mood === 'smug' ? -2 : mood === 'angry' ? -4 : 0;
  parts.push(`<path d="M42 ${browY + browTilt} L54 ${browY}" stroke="${g === 'm' ? hc : shadeColor(hc, 0.1)}" stroke-width="2.6" stroke-linecap="round"/><path d="M66 ${browY} L78 ${browY + browTilt}" stroke="${g === 'm' ? hc : shadeColor(hc, 0.1)}" stroke-width="2.6" stroke-linecap="round"/>`);
  if (mood === 'happy') parts.push(`<path d="M44 57 Q48 53 52 57" stroke="#2a1d14" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M68 57 Q72 53 76 57" stroke="#2a1d14" stroke-width="2.4" fill="none" stroke-linecap="round"/>`);
  else parts.push(`<ellipse cx="48" cy="57" rx="3.2" ry="${mood === 'smug' ? 2 : 3.6}" fill="#2a1d14"/><ellipse cx="72" cy="57" rx="3.2" ry="${mood === 'smug' ? 2 : 3.6}" fill="#2a1d14"/><circle cx="49" cy="56" r="1" fill="#fff"/><circle cx="73" cy="56" r="1" fill="#fff"/>`);
  if (g === 'f') parts.push(`<path d="M43 54 L41 52 M77 54 L79 52" stroke="#2a1d14" stroke-width="1.4"/>`);
  // nose & mouth
  parts.push(`<path d="M60 60 Q57 68 60 70" stroke="${shade}" stroke-width="2" fill="none"/>`);
  const mouth = { happy: 'M50 76 Q60 86 70 76', neutral: 'M52 78 Q60 80 68 78', worried: 'M52 80 Q60 75 68 80', smug: 'M52 78 Q62 82 70 74', angry: 'M52 80 Q60 76 68 80' }[mood] || 'M52 78 Q60 80 68 78';
  parts.push(`<path d="${mouth}" stroke="#7a2e2e" stroke-width="2.6" fill="none" stroke-linecap="round"/>`);
  if (g === 'f' && !a.noLip) parts.push(`<path d="${mouth}" stroke="#b5485a" stroke-width="1.2" fill="none" opacity="0.6"/>`);
  // facial hair
  if (g === 'm' && a.beard === 'mustache') parts.push(`<path d="M48 73 Q60 67 72 73 Q60 71 48 73 Z" fill="${hc}" stroke="${hc}" stroke-width="2"/>`);
  if (g === 'm' && a.beard === 'beard') parts.push(`<path d="M36 64 Q38 94 60 92 Q82 94 84 64 Q80 82 70 84 Q60 80 50 84 Q40 82 36 64 Z" fill="${hc}" opacity="0.85"/><path d="M50 74 Q60 70 70 74" stroke="${hc}" stroke-width="3" fill="none"/>`);
  if (g === 'm' && a.beard === 'stubble') parts.push(`<path d="M38 68 Q40 92 60 92 Q80 92 82 68 Q72 86 60 86 Q48 86 38 68 Z" fill="${hc}" opacity="0.25"/>`);
  if (a.glasses) parts.push(`<g fill="none" stroke="${a.glassesColor || '#1a1a1a'}" stroke-width="2.2"><rect x="38" y="50" width="18" height="13" rx="5"/><rect x="64" y="50" width="18" height="13" rx="5"/><path d="M56 55 L64 55 M38 55 L33 53 M82 55 L87 53"/></g><rect x="40" y="51" width="6" height="3" rx="1.5" fill="#fff" opacity="0.35"/>`);
  if (a.accessory === 'beads') parts.push(`<g fill="#7a4b1f">${Array.from({ length: 9 }, (_, i) => `<circle cx="${80 + i * 2.2}" cy="${110 + i * 2.5}" r="2.2"/>`).join('')}</g>`);
  if (a.accessory === 'badge') parts.push(`<rect x="72" y="112" width="18" height="12" rx="2" fill="#e8e1d0"/><rect x="74" y="114" width="6" height="8" fill="#888"/><rect x="82" y="115" width="6" height="1.6" fill="#555"/><rect x="82" y="118" width="5" height="1.6" fill="#555"/>`);
  if (a.accessory === 'phone') parts.push(`<rect x="82" y="104" width="12" height="20" rx="2" fill="#111" stroke="#c9a227" stroke-width="1"/>`);
  if (mood === 'happy' || mood === 'smug') parts.push(`<ellipse cx="42" cy="68" rx="5" ry="3" fill="#e88" opacity="0.25"/><ellipse cx="78" cy="68" rx="5" ry="3" fill="#e88" opacity="0.25"/>`);
  return `<svg class="avatar ${cls}" viewBox="0 0 120 140" width="${size}" height="${Math.round(size * 140 / 120)}" aria-hidden="true">${parts.join('')}</svg>`;
}

export const NPC = {
  uncle: { name_ar: 'عمو فتحي', name_en: 'Uncle Fathi', role_ar: 'زبون القهوة من ٣٠ سنة', av: { gender: 'm', skin: 2, hair: 'bald', hairColor: 3, outfit: 5, beard: 'mustache', accessory: 'beads', mood: 'smug' } },
  clerk: { name_ar: 'أ. منى — خدمة العملاء', name_en: 'Mona — client service', role_ar: 'شركة السمسرة', av: { gender: 'f', skin: 1, hijab: true, hijabColor: '#2c4a7a', outfit: 0, mood: 'happy', accessory: 'badge' } },
  dealer: { name_ar: 'مدحت الديلر', name_en: 'Medhat the dealer', role_ar: 'مندوب تداول — بيكلم ٢٠٠ عميل', av: { gender: 'm', skin: 2, hair: 'side', hairColor: 0, outfit: 1, beard: 'stubble', accessory: 'phone', mood: 'smug', tieColor: '#5b1f2a' } },
  teller: { name_ar: 'أ. شريف — صراف البنك', name_en: 'Sherif — bank teller', role_ar: 'البنك', av: { gender: 'm', skin: 1, hair: 'short', hairColor: 1, outfit: 0, glasses: true, mood: 'neutral', tieColor: '#2c4a7a' } },
  analyst: { name_ar: 'د. سلمى — محللة مالية', name_en: 'Dr. Salma — analyst', role_ar: 'بيت الخبرة للأبحاث', av: { gender: 'f', skin: 0, hair: 'bob', hairColor: 1, outfit: 3, glasses: true, mood: 'neutral' } },
  chief: { name_ar: 'المستشار عادل — رئيس الرقابة', name_en: 'Counselor Adel — head of surveillance', role_ar: 'إدارة الرقابة على التداول', av: { gender: 'm', skin: 2, hair: 'short', hairColor: 3, outfit: 1, glasses: true, beard: 'mustache', mood: 'neutral', tieColor: '#1f4d3a' } },
  waiter: { name_ar: 'عم سيد القهوجي', name_en: 'Sayed the waiter', role_ar: 'القهوة', av: { gender: 'm', skin: 3, hair: 'buzz', hairColor: 0, outfit: 5, beard: 'mustache', mood: 'happy' } },
  young: { name_ar: 'كريم — طالب تجارة', name_en: 'Karim — commerce student', role_ar: 'زبون جديد', av: { gender: 'm', skin: 1, hair: 'curly', hairColor: 0, outfit: 3, tie: false, mood: 'happy', accessory: 'phone' } },
  mom: { name_ar: 'ماما', name_en: 'Mom', role_ar: 'البيت', av: { gender: 'f', skin: 2, hijab: true, hijabColor: '#5b3a6b', outfit: 4, mood: 'worried' } },
};

// ------------------------------------------------------------------ the city map
export const LOCATIONS = {
  exchange: { ar: 'البورصة', en: 'The Exchange', x: 470, y: 250, icon: '🏛️' },
  broker: { ar: 'شركة السمسرة', en: 'Brokerage', x: 700, y: 230, icon: '💼' },
  bank: { ar: 'البنك', en: 'Bank', x: 255, y: 265, icon: '🏦' },
  cafe: { ar: 'قهوة البورصة', en: 'The Café', x: 610, y: 372, icon: '☕' },
  research: { ar: 'مركز الأبحاث', en: 'Research House', x: 860, y: 300, icon: '📊' },
  regulator: { ar: 'الهيئة (الرقابة)', en: 'Regulator', x: 110, y: 225, icon: '⚖️' },
  home: { ar: 'البيت', en: 'Home', x: 330, y: 395, icon: '🏠' },
};

export function cityMapSVG({ lang = 'ar', badges = {}, night = false } = {}) {
  const sky = night ? ['#0b1020', '#1c2140', '#3a2a40'] : ['#f6c178', '#f0a36b', '#9c6aa0'];
  const L = (k) => LOCATIONS[k][lang === 'ar' ? 'ar' : 'en'];
  const sign = (k, dy = -18) => {
    const l = LOCATIONS[k];
    const b = badges[k] ? `<g class="badge"><circle cx="${l.x + 52}" cy="${l.y + dy - 14}" r="11" fill="#e04848"/><text x="${l.x + 52}" y="${l.y + dy - 10}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">!</text></g>` : '';
    return `<g class="sign"><rect x="${l.x - 62}" y="${l.y + dy - 14}" width="124" height="26" rx="13" fill="#141821" stroke="#c9a227" stroke-width="1.5" opacity="0.92"/><text x="${l.x}" y="${l.y + dy + 4}" text-anchor="middle" font-size="14" font-weight="600" fill="#f3e4b8">${l.icon} ${L(k)}</text>${b}</g>`;
  };
  const win = (x, y, w, h, cols, rows, lit = 0.5, seed = 1) => {
    let s = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const on = ((x * 7 + y * 3 + r * 11 + c * 5 + seed) % 10) / 10 < lit;
      s += `<rect x="${x + c * (w + 5)}" y="${y + r * (h + 6)}" width="${w}" height="${h}" fill="${on ? (night ? '#ffd27a' : '#fff2c8') : (night ? '#1b2238' : '#5a6a8a')}" opacity="${on ? 0.95 : 0.7}"/>`;
    }
    return s;
  };
  return `<svg class="city" viewBox="0 0 1000 560" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="0.55" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/></linearGradient>
    <linearGradient id="nile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#1d3458' : '#3f7fa8'}"/><stop offset="1" stop-color="${night ? '#0d1a30' : '#1f4f78'}"/></linearGradient>
    <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#2a2530' : '#d9b98a'}"/><stop offset="1" stop-color="${night ? '#1a1620' : '#b8946a'}"/></linearGradient>
    <radialGradient id="sun"><stop offset="0" stop-color="${night ? '#fffbe8' : '#fff4c2'}"/><stop offset="1" stop-color="${night ? '#fffbe8' : '#ffd27a'}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1000" height="560" fill="url(#sky)"/>
  <circle cx="${night ? 820 : 180}" cy="${night ? 70 : 120}" r="${night ? 60 : 110}" fill="url(#sun)"/>
  <circle cx="${night ? 820 : 180}" cy="${night ? 70 : 120}" r="${night ? 18 : 34}" fill="${night ? '#fffbe8' : '#fff1b0'}"/>
  ${night ? Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 97) % 1000}" cy="${(i * 53) % 180}" r="${i % 3 ? 1 : 1.6}" fill="#fff" opacity="${0.4 + (i % 5) / 10}"/>`).join('') : ''}
  <!-- far skyline -->
  <g fill="${night ? '#20243a' : '#8a6a8c'}" opacity="0.8">
    <rect x="0" y="150" width="60" height="120"/><rect x="70" y="120" width="40" height="150"/><rect x="120" y="170" width="70" height="100"/>
    <rect x="560" y="130" width="34" height="140"/><rect x="600" y="160" width="50" height="110"/><rect x="900" y="110" width="40" height="160"/><rect x="945" y="150" width="55" height="120"/>
    <path d="M760 270 L760 120 L775 80 L790 120 L790 270 Z"/><circle cx="775" cy="140" r="12"/>
    <path d="M380 270 L380 175 Q405 140 430 175 L430 270 Z"/><rect x="372" y="150" width="6" height="120"/><rect x="432" y="150" width="6" height="120"/>
  </g>
  <rect x="0" y="262" width="1000" height="298" fill="url(#ground)"/>
  <!-- the Nile -->
  <path d="M0 470 Q250 440 500 470 T1000 455 L1000 560 L0 560 Z" fill="url(#nile)"/>
  <path class="ripple" d="M60 500 q20 -6 40 0 M300 520 q20 -6 40 0 M640 505 q20 -6 40 0 M860 525 q20 -6 40 0" stroke="#fff" stroke-opacity="0.35" stroke-width="2" fill="none"/>
  <g class="felucca"><path d="M0 0 L60 0 L50 12 L10 12 Z" fill="#5a3b22"/><path d="M28 0 L28 -54 L62 -6 Z" fill="#f4ead2"/><path d="M28 -54 L28 0" stroke="#3a2a1a" stroke-width="2"/></g>
  <!-- bridge -->
  <path d="M0 445 L1000 430" stroke="#6b5a4a" stroke-width="10"/><path d="M0 438 L1000 423" stroke="#a89070" stroke-width="3"/>
  ${[80, 240, 400, 560, 720, 880].map((x) => `<path d="M${x} 446 Q${x + 80} 400 ${x + 160} 441" stroke="#6b5a4a" stroke-width="5" fill="none"/>`).join('')}
  <g class="car c1"><rect width="26" height="10" rx="3" fill="#e04848"/><circle cx="6" cy="11" r="3" fill="#111"/><circle cx="20" cy="11" r="3" fill="#111"/></g>
  <g class="car c2"><rect width="30" height="11" rx="3" fill="#f0c84a"/><circle cx="7" cy="12" r="3" fill="#111"/><circle cx="23" cy="12" r="3" fill="#111"/></g>
  <!-- streets -->
  <path d="M0 330 L1000 320" stroke="${night ? '#3a3440' : '#a98a64'}" stroke-width="26"/><path d="M0 330 L1000 320" stroke="#f4e6c4" stroke-width="2" stroke-dasharray="14 14" opacity="0.6"/>

  <!-- REGULATOR: grey government tower -->
  <g class="loc" data-loc="regulator" tabindex="0" role="button" aria-label="${L('regulator')}">
    <rect x="62" y="120" width="100" height="190" fill="#6d7380"/><rect x="62" y="120" width="100" height="14" fill="#555b66"/>
    ${win(72, 145, 14, 16, 4, 6, night ? 0.35 : 0.2, 3)}
    <rect x="96" y="275" width="32" height="35" fill="#3a3f4a"/><path d="M90 120 L90 90" stroke="#333" stroke-width="3"/><path d="M90 90 L118 98 L90 106 Z" fill="#c9a227"/>
    <text x="112" y="138" text-anchor="middle" font-size="9" fill="#eee">هيئة الرقابة المالية</text>
  </g>
  <!-- BANK: classical columns -->
  <g class="loc" data-loc="bank" tabindex="0" role="button" aria-label="${L('bank')}">
    <path d="M190 200 L320 200 L255 165 Z" fill="#e9dfc8"/><rect x="195" y="200" width="120" height="10" fill="#d8ccb0"/>
    ${[200, 224, 248, 272, 296].map((x) => `<rect x="${x}" y="210" width="12" height="80" fill="#f2ead6"/>`).join('')}
    <rect x="190" y="290" width="130" height="18" fill="#cfc2a4"/><text x="255" y="196" text-anchor="middle" font-size="10" fill="#6b5a2a" font-weight="700">بنك الدلتا</text>
  </g>
  <!-- HOME: apartment block with balconies -->
  <g class="loc" data-loc="home" tabindex="0" role="button" aria-label="${L('home')}">
    <rect x="285" y="340" width="95" height="90" fill="#c07a4a"/>${win(295, 350, 16, 14, 4, 3, night ? 0.7 : 0.3, 9)}
    <rect x="285" y="368" width="95" height="4" fill="#8a5432"/><rect x="285" y="390" width="95" height="4" fill="#8a5432"/>
    <path d="M300 366 q6 6 12 0 q6 6 12 0" stroke="#e04848" stroke-width="3" fill="none"/><path d="M340 388 q6 6 12 0" stroke="#4a8ad8" stroke-width="3" fill="none"/>
    <rect x="322" y="408" width="20" height="22" fill="#5a3b22"/><circle cx="380" cy="338" r="7" fill="#555"/><path d="M380 338 L398 330" stroke="#555" stroke-width="2"/>
  </g>
  <!-- EXCHANGE: grand building with dome -->
  <g class="loc" data-loc="exchange" tabindex="0" role="button" aria-label="${L('exchange')}">
    <ellipse cx="470" cy="160" rx="44" ry="40" fill="#c9a227"/><rect x="466" y="108" width="8" height="16" fill="#8a6d1a"/>
    <rect x="395" y="165" width="150" height="16" fill="#efe6cf"/>
    ${[400, 425, 450, 475, 500, 525].map((x) => `<rect x="${x}" y="181" width="13" height="90" fill="#f7f0de"/>`).join('')}
    <rect x="388" y="271" width="164" height="14" fill="#d8ccb0"/><rect x="380" y="285" width="180" height="12" fill="#c8bb9c"/>
    <rect x="410" y="188" width="120" height="16" rx="2" fill="#0d1117"/><text class="ticker" x="470" y="200" text-anchor="middle" font-size="10" fill="#4ade80" font-family="monospace">NX30 ▲ OBEN ▼ DCBK ▲</text>
  </g>
  <!-- BROKER: glass tower -->
  <g class="loc" data-loc="broker" tabindex="0" role="button" aria-label="${L('broker')}">
    <rect x="650" y="95" width="100" height="215" fill="#2c4a7a"/><rect x="650" y="95" width="100" height="215" fill="url(#sky)" opacity="0.25"/>
    ${win(658, 110, 12, 10, 5, 12, night ? 0.6 : 0.15, 4)}
    <rect x="680" y="280" width="40" height="30" fill="#1a2a44"/><rect x="660" y="80" width="80" height="15" fill="#1a2a44"/><text x="700" y="91" text-anchor="middle" font-size="9" fill="#c9a227">NILE SECURITIES</text>
  </g>
  <!-- CAFE: awning + chairs -->
  <g class="loc" data-loc="cafe" tabindex="0" role="button" aria-label="${L('cafe')}">
    <rect x="555" y="345" width="115" height="70" fill="#8a5a3a"/><path d="M548 345 L677 345 L667 330 L558 330 Z" fill="#1f6b4a"/>
    ${[558, 578, 598, 618, 638, 658].map((x, i) => `<path d="M${x} 345 L${x + 10} 356 L${x + 20} 345" fill="${i % 2 ? '#1f6b4a' : '#f2ead6'}"/>`).join('')}
    <rect x="572" y="362" width="36" height="26" fill="${night ? '#ffd27a' : '#f6e3b0'}"/><rect x="620" y="362" width="36" height="26" fill="${night ? '#ffd27a' : '#f6e3b0'}"/>
    <rect x="590" y="425" width="26" height="4" fill="#5a3b22"/><rect x="600" y="429" width="5" height="12" fill="#5a3b22"/><circle cx="582" cy="434" r="5" fill="#c94a2a"/><circle cx="626" cy="434" r="5" fill="#c94a2a"/>
    <path class="steam" d="M602 420 q-4 -6 0 -12 q4 -6 0 -12" stroke="#fff" stroke-width="2" fill="none" opacity="0.7"/>
  </g>
  <!-- RESEARCH: modern building with chart -->
  <g class="loc" data-loc="research" tabindex="0" role="button" aria-label="${L('research')}">
    <rect x="800" y="170" width="120" height="140" fill="#3a5a5a"/><rect x="800" y="170" width="120" height="20" fill="#2a4444"/>
    ${win(810, 200, 18, 12, 4, 5, night ? 0.55 : 0.25, 7)}
    <polyline points="812,182 830,176 846,180 862,172 880,174 906,166" stroke="#4ade80" stroke-width="2.5" fill="none"/>
    <rect x="845" y="280" width="30" height="30" fill="#1f3333"/>
  </g>
  ${sign('regulator', -110)}${sign('bank', -58)}${sign('home', -12)}${sign('exchange', -125)}${sign('broker', -150)}${sign('cafe', 60)}${sign('research', -145)}
  <g class="birds" fill="none" stroke="#2a2030" stroke-width="2"><path d="M0 0 q6 -6 12 0 q6 -6 12 0"/><path d="M30 14 q5 -5 10 0 q5 -5 10 0"/></g>
</svg>`;
}

// ------------------------------------------------------------------ location backdrops
export function sceneBG(loc, night = false) {
  const lamp = (x) => `<g><path d="M${x} 0 L${x} 60" stroke="#3a2a1a" stroke-width="2"/><path d="M${x - 22} 82 Q${x} 50 ${x + 22} 82 Z" fill="#c9a227"/><ellipse cx="${x}" cy="88" rx="40" ry="16" fill="#ffd27a" opacity="0.18"/></g>`;
  const base = {
    cafe: `<rect width="800" height="450" fill="#5a3a24"/><rect y="300" width="800" height="150" fill="#3a2414"/>
      <path d="M90 60 Q160 0 230 60 L230 260 L90 260 Z" fill="${night ? '#1c2140' : '#f6c178'}"/><path d="M160 30 L160 260 M90 160 L230 160" stroke="#3a2414" stroke-width="6"/>
      <path d="M560 60 Q630 0 700 60 L700 260 L560 260 Z" fill="${night ? '#1c2140' : '#f0a36b'}"/><path d="M630 30 L630 260 M560 160 L700 160" stroke="#3a2414" stroke-width="6"/>
      <rect x="300" y="70" width="200" height="120" rx="6" fill="#111" stroke="#8a6d1a" stroke-width="5"/><text x="400" y="118" text-anchor="middle" font-size="18" fill="#4ade80" font-family="monospace">NX30 ▲ 0.8%</text><text x="400" y="150" text-anchor="middle" font-size="13" fill="#e04848" font-family="monospace">OBEN ▼ 4.2%  RMTX ▲ 9.9%</text>
      ${lamp(150)}${lamp(650)}
      <rect x="120" y="330" width="160" height="12" rx="4" fill="#8a5a3a"/><rect x="190" y="342" width="16" height="80" fill="#6b4226"/>
      <rect x="520" y="330" width="160" height="12" rx="4" fill="#8a5a3a"/><rect x="590" y="342" width="16" height="80" fill="#6b4226"/>
      <path d="M150 330 l6 -22 l12 0 l6 22 Z M560 330 l6 -22 l12 0 l6 22 Z" fill="#d97a3a" opacity="0.85"/>
      <g opacity="0.5"><rect x="240" y="300" width="20" height="30" rx="3" fill="#c94a2a"/><path d="M250 300 L250 270 Q270 262 268 245" stroke="#888" stroke-width="3" fill="none"/></g>`,
    broker: `<rect width="800" height="450" fill="#1a2a44"/><rect y="320" width="800" height="130" fill="#0f1a2c"/>
      ${Array.from({ length: 6 }, (_, i) => `<rect x="${40 + i * 125}" y="60" width="110" height="70" rx="4" fill="#0d1117" stroke="#2c4a7a" stroke-width="3"/><polyline points="${48 + i * 125},${115 - (i % 3) * 8} ${70 + i * 125},${100 + (i % 2) * 10} ${95 + i * 125},${108 - i * 3} ${120 + i * 125},${85 + (i % 3) * 6} ${142 + i * 125},${90 - (i % 2) * 12}" stroke="${i % 2 ? '#4ade80' : '#e04848'}" stroke-width="2.5" fill="none"/>`).join('')}
      <rect x="40" y="150" width="720" height="26" fill="#0d1117"/><text x="400" y="168" text-anchor="middle" font-size="13" fill="#c9a227" font-family="monospace">DCBK 84.60 ▲  ·  TIBH 21.90 ▼  ·  AHRE 9.84 ▲  ·  OBEN 0.684 ▲  ·  WAHA 6.52 ▬</text>
      <rect x="100" y="300" width="600" height="24" rx="4" fill="#3a4a64"/><rect x="100" y="324" width="600" height="80" fill="#2a3a54"/>
      <text x="400" y="290" text-anchor="middle" font-size="16" fill="#e8e1d0" opacity="0.6">خدمة العملاء · Client Service</text>`,
    bank: `<rect width="800" height="450" fill="#e9dfc8"/><rect y="300" width="800" height="150" fill="#cfc2a4"/>
      ${[80, 220, 360, 500, 640].map((x) => `<rect x="${x}" y="30" width="40" height="270" fill="#f7f0de"/><rect x="${x - 6}" y="20" width="52" height="14" fill="#d8ccb0"/>`).join('')}
      <rect x="80" y="260" width="640" height="60" fill="#6b4a2a"/><rect x="80" y="250" width="640" height="12" fill="#8a6a4a"/>
      ${[160, 300, 440, 580].map((x) => `<rect x="${x}" y="190" width="80" height="60" fill="#bcd4e6" opacity="0.5" stroke="#8a6a4a" stroke-width="3"/><text x="${x + 40}" y="185" text-anchor="middle" font-size="12" fill="#6b5a2a">شباك ${(x - 20) / 140}</text>`).join('')}
      <rect x="330" y="60" width="140" height="40" rx="4" fill="#c94a2a"/><text x="400" y="88" text-anchor="middle" font-size="18" fill="#fff" font-family="monospace">رقم ٢٤٧</text>`,
    research: `<rect width="800" height="450" fill="#1f3333"/><rect y="320" width="800" height="130" fill="#142222"/>
      <rect x="60" y="50" width="300" height="200" fill="#e8e1d0"/><polyline points="80,220 130,180 170,195 220,130 270,150 330,80" stroke="#1f6b4a" stroke-width="4" fill="none"/><path d="M80 230 L340 230 M80 70 L80 230" stroke="#555" stroke-width="2"/>
      ${Array.from({ length: 5 }, (_, i) => `<rect x="${420 + i * 66}" y="${250 - [80, 140, 60, 180, 120][i]}" width="44" height="${[80, 140, 60, 180, 120][i]}" fill="${i === 3 ? '#c9a227' : '#4a8a8a'}"/>`).join('')}
      <path d="M400 250 L760 250" stroke="#aaa" stroke-width="2"/><text x="590" y="280" text-anchor="middle" font-size="14" fill="#aac">EBITDA · FCF · ND/E</text>
      ${Array.from({ length: 4 }, (_, i) => `<rect x="${70 + i * 180}" y="350" width="140" height="70" rx="4" fill="#2a4444"/><rect x="${90 + i * 180}" y="${330 - (i % 2) * 6}" width="100" height="20" fill="#f2ead6" transform="rotate(${i % 2 ? -4 : 3} ${140 + i * 180} 340)"/>`).join('')}`,
    regulator: `<rect width="800" height="450" fill="#3a3f4a"/><rect y="320" width="800" height="130" fill="#262a32"/>
      <rect x="60" y="40" width="680" height="200" fill="#5a4a32"/><rect x="66" y="46" width="668" height="188" fill="#b8945a"/>
      ${Array.from({ length: 9 }, (_, i) => `<rect x="${90 + (i % 5) * 128}" y="${62 + Math.floor(i / 5) * 92}" width="90" height="66" fill="#f2ead6" transform="rotate(${(i * 7) % 9 - 4} ${135 + (i % 5) * 128} ${95 + Math.floor(i / 5) * 92})"/><circle cx="${135 + (i % 5) * 128}" cy="${64 + Math.floor(i / 5) * 92}" r="5" fill="#c94a2a"/>`).join('')}
      <path d="M135 64 L263 156 L391 64 L519 156 L647 64" stroke="#c94a2a" stroke-width="2" fill="none"/>
      <rect x="250" y="270" width="300" height="20" fill="#5a4a32"/><rect x="270" y="290" width="16" height="70" fill="#3a2a1a"/><rect x="514" y="290" width="16" height="70" fill="#3a2a1a"/>`,
    home: `<rect width="800" height="450" fill="#e7d2b0"/><rect y="310" width="800" height="140" fill="#a8774a"/>
      <rect x="520" y="50" width="200" height="170" fill="${night ? '#1c2140' : '#9cc6e8'}" stroke="#fff" stroke-width="8"/><path d="M620 50 L620 220 M520 135 L720 135" stroke="#fff" stroke-width="6"/>
      <rect x="80" y="230" width="300" height="90" rx="20" fill="#7a3b52"/><rect x="70" y="210" width="320" height="40" rx="18" fill="#8a4b62"/>
      <rect x="140" y="80" width="140" height="100" fill="#111" stroke="#333" stroke-width="6"/><text x="210" y="136" text-anchor="middle" font-size="14" fill="#4ade80" font-family="monospace">قناة الاقتصاد</text>
      <rect x="440" y="300" width="120" height="10" fill="#6b4226"/><circle cx="470" cy="292" r="10" fill="#fff"/><rect x="500" y="282" width="40" height="18" fill="#f2ead6"/>`,
    exchange: `<rect width="800" height="450" fill="#0d1117"/>${Array.from({ length: 10 }, (_, i) => `<rect x="${i * 80 + 4}" y="40" width="72" height="44" fill="#141a24"/><text x="${i * 80 + 40}" y="68" text-anchor="middle" font-size="13" fill="${i % 3 ? '#4ade80' : '#e04848'}" font-family="monospace">${['DCBK', 'TIBH', 'AHRE', 'SNFR', 'NTOB', 'CDGT', 'ALST', 'OBEN', 'WAHA', 'RMTX'][i]}</text>`).join('')}`,
  }[loc] || '';
  return `<svg class="scene-bg" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice">${base}</svg>`;
}

function shadeColor(hex, p) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(p < 0 ? c * (1 + p) : c + (255 - c) * p)));
  r = f(r); g = f(g); b = f(b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/** Simple ID-card art for the KYC step. */
export function idCardSVG({ name, nid, av }) {
  return `<svg viewBox="0 0 340 210" class="idcard" style="direction:ltr"><defs><linearGradient id="idg" x1="0" x2="1"><stop offset="0" stop-color="#e9f0e4"/><stop offset="1" stop-color="#d6e2d6"/></linearGradient></defs>
  <rect width="340" height="210" rx="14" fill="url(#idg)" stroke="#9ab09a"/><path d="M0 40 L340 40" stroke="#9ab09a"/>
  <text x="320" y="27" text-anchor="end" font-size="13" fill="#2a4a2a" font-weight="700">بطاقة تحقيق الشخصية (نموذج داخل اللعبة)</text>
  <g transform="translate(14 52) scale(0.85)">${avatarSVG(av, 110).replace('<svg', '<svg x="0" y="0"')}</g>
  <text x="320" y="80" text-anchor="end" font-size="15" fill="#1a2a1a" font-weight="700">${esc(name || '—')}</text>
  <text x="320" y="110" text-anchor="end" font-size="12" fill="#3a4a3a">جمهورية النيل — اللعبة</text>
  <text x="320" y="180" text-anchor="end" font-size="18" fill="#1a2a1a" font-family="monospace" letter-spacing="2">${esc(nid || '— — — —')}</text>
  </svg>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
