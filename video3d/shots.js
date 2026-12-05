// Shot library. Each shot: { key?: overlay html, continue?: reuse previous shot's set, build(ctx) -> update(localT, T, info) }
export function buildShots(k) {
  const { THREE, camera, bloom, clamp, ease, lerp, V, rand, canvasTex, textTex, textPlane, M, floor, spot, shadowAll, camMove, placeTag, scr } = k;
  const CUE = {}; window.TL.cues.forEach(c => CUE[c.scene + ':' + c.tag] = c.t);
  const S = {};
  const PI = Math.PI;
  const point = (c, i, p, d = 20) => { const l = new THREE.PointLight(c, i, d); l.position.copy(p); return l; };
  const fov = f => { if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } };
  const pop = (x) => ease.back(clamp(x));

  // ═════════════ models ═════════════
  const PROFILE = 'M120 20 C150 18 175 35 172 60 L168 72 C172 90 170 110 160 128 C156 150 162 170 175 185 C200 200 215 220 220 260 L40 260 C45 225 60 205 90 195 C100 190 104 182 100 172 C92 168 88 162 90 156 C84 152 82 148 86 144 C80 140 80 136 84 132 C78 128 76 124 80 118 C70 116 64 112 70 104 C76 96 82 90 84 84 C82 78 84 74 86 72 L84 66 C76 62 74 54 80 46 C90 30 104 22 120 20 Z';
  function profileShape() {
    const sh = new THREE.Shape(); const tok = PROFILE.match(/[MLCZ]|-?\d+(\.\d+)?/g); let i = 0, cmd;
    const n = () => +tok[i++]; const P = (x, y) => [(x - 130) / 100, -(y - 140) / 100];
    while (i < tok.length) {
      if (/[MLCZ]/.test(tok[i])) cmd = tok[i++];
      if (cmd === 'M') sh.moveTo(...P(n(), n()));
      else if (cmd === 'L') sh.lineTo(...P(n(), n()));
      else if (cmd === 'C') { const a = P(n(), n()), b = P(n(), n()), c = P(n(), n()); sh.bezierCurveTo(...a, ...b, ...c); }
      else if (cmd === 'Z') sh.closePath();
    }
    return sh;
  }
  function medallion() {
    const g = new THREE.Group(); const gold = M.gold();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, .18, 96), gold); disc.rotation.x = PI / 2; g.add(disc);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.6, .09, 24, 128), gold));
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(1.32, .035, 16, 128), gold); rim2.position.z = .09; g.add(rim2);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.3, 96), new THREE.MeshStandardMaterial({ color: 0x5a1414, metalness: .4, roughness: .45 })); face.position.z = .092; g.add(face);
    const ringTex = canvasTex(1024, 1024, (c, w) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.fillStyle = '#fff'; c.font = '700 64px Amiri';
      const s = 'NICCOLÒ MACHIAVELLI • 1469 – 1527 • '; const ang = PI * 2 / s.length;
      for (let i = 0; i < s.length; i++) { c.save(); c.rotate(i * ang); c.fillText(s[i], -16, -w * .385); c.restore(); }
    });
    const ring = new THREE.Mesh(new THREE.CircleGeometry(1.6, 128), new THREE.MeshStandardMaterial({ color: 0x3a2604, metalness: 1, roughness: .5, alphaMap: ringTex, transparent: true }));
    ring.position.z = .0935; g.add(ring);
    const prof = new THREE.Mesh(new THREE.ExtrudeGeometry(profileShape(), { depth: .12, bevelEnabled: true, bevelThickness: .04, bevelSize: .025, bevelSegments: 4, curveSegments: 24 }), gold);
    prof.scale.set(1.0, 1.0, 1); prof.position.set(.02, .02, .09); g.add(prof);
    return shadowAll(g);
  }
  function chipModel() {
    const g = new THREE.Group();
    const pcbTex = canvasTex(1024, 1024, (c, w) => {
      c.fillStyle = '#0d3b1e'; c.fillRect(0, 0, w, w); const r = rand(5);
      for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(184,140,50,${.18 + r() * .25})`; c.lineWidth = 2 + r() * 3; c.beginPath(); let x = r() * w, y = r() * w; c.moveTo(x, y);
        for (let j = 0; j < 4; j++) { if (r() < .5) x += (r() - .5) * 300; else y += (r() - .5) * 300; c.lineTo(x, y); } c.stroke(); }
      for (let i = 0; i < 400; i++) { c.fillStyle = '#c9a24a'; c.beginPath(); c.arc(r() * w, r() * w, 3 + r() * 3, 0, 7); c.fill(); }
    });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(6, .12, 4.2), new THREE.MeshStandardMaterial({ map: pcbTex, roughness: .5, metalness: .3 })));
    const sub = new THREE.Mesh(new THREE.BoxGeometry(2.6, .1, 2.6), new THREE.MeshStandardMaterial({ color: 0x2b4a2a, roughness: .5 })); sub.position.y = .11; g.add(sub);
    const dieTex = canvasTex(512, 512, (c, w) => {
      const gr = c.createLinearGradient(0, 0, w, w); gr.addColorStop(0, '#2a2f45'); gr.addColorStop(.5, '#6a5a9a'); gr.addColorStop(1, '#1d3a4a');
      c.fillStyle = gr; c.fillRect(0, 0, w, w); const r = rand(9);
      for (let i = 0; i < 64; i++) { c.fillStyle = `rgba(${150 + r() * 100},${120 + r() * 100},255,${.15 + r() * .25})`; c.fillRect((i % 8) * 64 + 4, Math.floor(i / 8) * 64 + 4, 56, 56); }
    });
    const die = new THREE.Mesh(new THREE.BoxGeometry(1.7, .08, 1.7), new THREE.MeshPhysicalMaterial({ map: dieTex, metalness: .9, roughness: .12, clearcoat: 1, iridescence: .8, iridescenceIOR: 1.6 })); die.position.y = .2; g.add(die);
    const hbm = M.dark(); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.5, .1, .72), hbm); b.position.set(s * 1.15, .2, (i - 1) * .8); g.add(b); }
    const capm = M.brass(); const r = rand(2); for (let i = 0; i < 40; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.12, .1, .06), capm); const a = r() * 6.28, d = 1.6 + r() * .9; c.position.set(Math.cos(a) * d * 1.3, .11, Math.sin(a) * d); g.add(c); }
    const glow = new THREE.Mesh(new THREE.BoxGeometry(1.72, .02, 1.72), M.glow(0x76B900, 2)); glow.position.y = .15; g.add(glow); g.userData.glow = glow;
    return shadowAll(g);
  }
  function vaultDoor() {
    const g = new THREE.Group();
    const door = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, .6, 96), M.steel()); door.rotation.x = PI / 2; g.add(door);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(2.45, .18, 24, 96), M.dark()));
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.9 - i * .5, .04, 12, 96), M.dark()); r.position.z = .31; g.add(r); }
    const bolts = new THREE.Group(); for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .9, 24), M.steel()); const a = i / 12 * PI * 2; b.rotation.z = a + PI / 2; b.position.set(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0); bolts.add(b); } g.add(bolts);
    const wheel = new THREE.Group(); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(.75, .07, 16, 64), M.brass()));
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.5, 12), M.brass()); s.rotation.z = i * PI / 3; wheel.add(s); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .3, 32), M.brass()); hub.rotation.x = PI / 2; wheel.add(hub);
    wheel.position.z = .55; g.add(wheel);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .12, 48), new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w) => { c.fillStyle = '#222'; c.fillRect(0, 0, w, w); c.fillStyle = '#ddd'; c.font = '700 22px Cairo'; c.textAlign = 'center'; for (let i = 0; i < 20; i++) { c.save(); c.translate(w / 2, w / 2); c.rotate(i / 20 * 6.28); c.fillText(i * 5, 0, -96); c.restore(); } }), metalness: .6, roughness: .3 }));
    dial.rotation.x = PI / 2; dial.position.set(1.15, 1.15, .36); g.add(dial);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.4, 6.4, .4), new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: .8, roughness: .45 })); frame.position.z = -.5; g.add(frame);
    const crack = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.3, 2.3, .32), V(.1, 1.5, .33), V(-.2, .9, .33), V(.25, .3, .33), V(.05, -.4, .33)]), 60, .03, 8), M.glow(0xff3020, 6));
    crack.visible = false; g.add(crack);
    g.userData = { wheel, bolts, dial, crack };
    return shadowAll(g);
  }
  function execChair() {
    const g = new THREE.Group(); const lm = M.leather(0x1c120e), cm = M.steel();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, .22, 1.2), lm); seat.position.y = 1.05; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.7, .22), lm); back.position.set(0, 2.0, -.55); back.rotation.x = -.12; g.add(back);
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.15, .06, .04), M.brass()); s.position.set(0, 1.45 + i * .38, -.43); s.rotation.x = -.12; g.add(s); }
    for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(.12, .1, .9), lm); a.position.set(sx * .7, 1.5, -.05); g.add(a); const p = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .4), cm); p.position.set(sx * .7, 1.27, .1); g.add(p); }
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .8, 24), cm); post.position.y = .55; g.add(post);
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; const leg = new THREE.Mesh(new THREE.BoxGeometry(.75, .06, .1), cm); leg.position.set(Math.cos(a) * .37, .17, Math.sin(a) * .37); leg.rotation.y = -a; g.add(leg);
      const wh = new THREE.Mesh(new THREE.SphereGeometry(.08, 16, 12), M.dark()); wh.position.set(Math.cos(a) * .72, .08, Math.sin(a) * .72); g.add(wh); }
    return shadowAll(g);
  }
  function calendar(day) {
    const g = new THREE.Group();
    const mk = d => new THREE.MeshStandardMaterial({ roughness: .8, map: canvasTex(512, 600, (c, w, h) => { c.fillStyle = '#f2efe8'; c.fillRect(0, 0, w, h); c.fillStyle = '#b3261e'; c.fillRect(0, 0, w, 150); c.fillStyle = '#fff'; c.font = '900 80px Cairo'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('نوفمبر', w / 2, 80); c.fillStyle = '#1c1c1c'; c.font = '900 300px Cairo'; c.fillText(String(d), w / 2, 390); }) });
    const page = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.9, .06), mk(day)); g.add(page);
    const flip = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.9), mk(day)); flip.position.z = .035; flip.geometry.translate(0, -.95, 0); flip.position.y = .95; g.add(flip);
    for (const x of [-.5, .5]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.08, .02, 8, 24), M.steel()); r.position.set(x, .95, 0); g.add(r); }
    g.userData = { page, flip, mk };
    return shadowAll(g);
  }
  function flagTex(kind) {
    return canvasTex(600, 400, (c, w, h) => {
      const st = (cols, horiz = true) => cols.forEach((col, i) => { c.fillStyle = col; horiz ? c.fillRect(0, i * h / cols.length, w, h / cols.length) : c.fillRect(i * w / cols.length, 0, w / cols.length, h); });
      if (kind === 'es') { st(['#AA151B', '#F1BF00', '#F1BF00', '#AA151B']); }
      else if (kind === 'fr') st(['#002395', '#fff', '#ED2939'], false);
      else if (kind === 'it') st(['#009246', '#fff', '#CE2B37'], false);
      else if (kind === 'pl') st(['#fff', '#DC143C']);
      else if (kind === 'eg') { st(['#CE1126', '#fff', '#000']); c.fillStyle = '#C09300'; c.beginPath(); c.arc(w / 2, h / 2, 40, 0, 7); c.fill(); }
      else if (kind === 'us') { for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#fff' : '#B22234'; c.fillRect(0, i * h / 13, w, h / 13 + 1); } c.fillStyle = '#3C3B6E'; c.fillRect(0, 0, w * .4, h * 7 / 13); c.fillStyle = '#fff'; for (let y = 0; y < 9; y++) for (let x = 0; x < (y % 2 ? 5 : 6); x++) { c.beginPath(); c.arc(18 + x * 40 + (y % 2) * 20, 14 + y * 23, 5, 0, 7); c.fill(); } }
    });
  }
  function clothFlag(kind, w = 3, h = 2) {
    const geo = new THREE.PlaneGeometry(w, h, 36, 24); geo.translate(w / 2, 0, 0);
    const base = geo.attributes.position.array.slice();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTex(kind), side: THREE.DoubleSide, roughness: .85 }));
    m.castShadow = true;
    m.userData.wave = (t, amp = .18) => { const p = geo.attributes.position.array; for (let i = 0; i < p.length; i += 3) { const x = base[i], y = base[i + 1]; p[i + 2] = Math.sin(x * 2.4 - t * 4 + y * .6) * amp * (x / w) + Math.sin(x * 5 - t * 6) * .03 * (x / w); } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); };
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, h + 3, 16), M.steel()); pole.position.set(0, -1.5 + .0, 0);
    const g = new THREE.Group(); g.add(m, pole); m.position.y = (h + 3) / 2 - h / 2 - 1.5 + 1.5 - .2; g.userData.wave = m.userData.wave; return g;
  }
  // Mediterranean "war table" map, lon/lat → canvas
  const MED = [[-5.6, 36], [-0.5, 38.5], [0, 39.5], [3, 42], [5, 43.3], [8, 44], [10, 44], [12.5, 41.5], [15.6, 38.2], [16, 39.5], [18.5, 40.2], [13, 44], [12.3, 45.3], [13.7, 45.6], [15, 44.5], [19.5, 41.8], [20, 39.5], [22, 37], [23, 38], [24, 40.5], [26, 40.8], [26.5, 39.5], [27, 37.5], [28, 36.7], [30.5, 36.5], [32, 36.2], [34, 36.6], [36, 36.6], [35.9, 35], [35.1, 33], [34.5, 31.5], [33, 31.1], [31.5, 31.5], [30, 31.3], [25, 31.7], [20, 31], [20, 32.5], [15, 32.3], [11, 33.2], [10.1, 34], [11, 37], [9.8, 37.3], [5, 36.8], [-1, 35.6], [-5.4, 35.9]];
  const RED = [[32.5, 29.9], [33.6, 27.8], [35.2, 24.3], [37, 21], [38.5, 18], [36.5, 22.5], [34.9, 28.1], [34.4, 28.6], [32.5, 29.9]];
  const MAP = { lon0: -12, lon1: 44, lat0: 20, lat1: 52 };
  const mx = (lon, w) => (lon - MAP.lon0) / (MAP.lon1 - MAP.lon0) * w, my = (lat, h) => (MAP.lat1 - lat) / (MAP.lat1 - MAP.lat0) * h;
  const mapW = 16, mapH = mapW * (MAP.lat1 - MAP.lat0) / (MAP.lon1 - MAP.lon0) * 1.25;
  const geoPos = (lon, lat, y = 0) => V((lon - MAP.lon0) / (MAP.lon1 - MAP.lon0) * mapW - mapW / 2, y, (MAP.lat1 - lat) / (MAP.lat1 - MAP.lat0) * mapH - mapH / 2);
  function warTable() {
    const tex = canvasTex(2048, 2048 * mapH / mapW, (c, w, h) => {
      c.fillStyle = '#2a2b2a'; c.fillRect(0, 0, w, h);
      const r = rand(4); for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(255,255,255,${r() * .03})`; c.fillRect(r() * w, r() * h, 2, 2); }
      c.fillStyle = '#0f2233'; c.beginPath(); MED.forEach(([lo, la], i) => i ? c.lineTo(mx(lo, w), my(la, h)) : c.moveTo(mx(lo, w), my(la, h))); c.closePath(); c.fill();
      c.beginPath(); RED.forEach(([lo, la], i) => i ? c.lineTo(mx(lo, w), my(la, h)) : c.moveTo(mx(lo, w), my(la, h))); c.closePath(); c.fill();
      c.fillRect(0, my(36, h), mx(-5.8, w), h); // Atlantic
      c.strokeStyle = 'rgba(232,196,106,.85)'; c.lineWidth = 4; c.beginPath(); MED.forEach(([lo, la], i) => i ? c.lineTo(mx(lo, w), my(la, h)) : c.moveTo(mx(lo, w), my(la, h))); c.closePath(); c.stroke();
      c.strokeStyle = 'rgba(232,196,106,.18)'; c.lineWidth = 2; for (let lo = -10; lo <= 44; lo += 5) { c.beginPath(); c.moveTo(mx(lo, w), 0); c.lineTo(mx(lo, w), h); c.stroke(); } for (let la = 20; la <= 52; la += 5) { c.beginPath(); c.moveTo(0, my(la, h)); c.lineTo(w, my(la, h)); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([14, 10]); c.lineWidth = 3;
      [[[25, 31.6], [25, 22]], [[25, 22], [36.9, 22]], [[34.2, 31.3], [34.9, 29.5]]].forEach(([[a, b], [d, e]]) => { c.beginPath(); c.moveTo(mx(a, w), my(b, h)); c.lineTo(mx(d, w), my(e, h)); c.stroke(); });
      c.setLineDash([]); c.fillStyle = 'rgba(232,220,190,.55)'; c.font = '900 64px Cairo'; c.textAlign = 'center';
      [['البحر المتوسط', 18, 34.5], ['ليبيا', 18, 27], ['تركيا', 33, 39], ['إيطاليا', 13.5, 43.5], ['فرنسا', 2.5, 46.5], ['الجزائر', 3, 30], ['اليونان', 22, 39.5], ['المغرب', -6, 32]].forEach(([s, lo, la]) => c.fillText(s, mx(lo, w), my(la, h)));
    });
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(mapW, .2, mapH), [M.dark(), M.dark(), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, metalness: .1 }), M.dark(), M.dark(), M.dark()]);
    top.position.y = -.1; top.receiveShadow = true; g.add(top);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(mapW + .6, .5, mapH + .6), new THREE.MeshStandardMaterial({ color: 0x3b2414, roughness: .5, metalness: .1 })); edge.position.y = -.45; g.add(edge);
    return g;
  }
  function pin(color = 0xd23a2a) { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 16), M.plastic(color)); h.position.y = .55; const n = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .55), M.steel()); n.position.y = .27; g.add(h, n); return shadowAll(g); }
  function person(color = 0x8a8f99) {
    const g = new THREE.Group(); const m = M.matte(color);
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .6, 6, 12), m); b.position.y = .55; const h = new THREE.Mesh(new THREE.SphereGeometry(.17, 18, 14), m); h.position.y = 1.18; g.add(b, h); return shadowAll(g);
  }
  let rackSeed = 1;
  function rack(lit = 0x37d67a) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(.9, 2.6, 1.1), new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: .7, roughness: .35 }))); g.children[0].position.y = 1.3;
    const lights = canvasTex(64, 256, (c, w, h) => { c.fillStyle = '#05070a'; c.fillRect(0, 0, w, h); const r = rand((rackSeed++) * 7919 + 13); for (let y = 6; y < h; y += 9) for (let x = 6; x < w; x += 10) if (r() < .55) { c.fillStyle = r() < .85 ? '#37d67a' : '#3aa0ff'; c.fillRect(x, y, 4, 3); } });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.8, 2.4), new THREE.MeshStandardMaterial({ map: lights, emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: 1.4 })); face.position.set(0, 1.3, .56); g.add(face);
    return shadowAll(g);
  }
  function hourglass() {
    const g = new THREE.Group(); const pts = []; for (let i = 0; i <= 24; i++) { const y = i / 24 * 2 - 1; pts.push(new THREE.Vector2(.08 + .62 * Math.pow(Math.abs(y), 1.4), y)); }
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 48), M.glass(0xcfe8ff)));
    for (const y of [-1.08, 1.08]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.85, .85, .14, 48), new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: .45 })); p.position.y = y; g.add(p); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; const r = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.2, 12), M.brass()); r.position.set(Math.cos(a) * .78, 0, Math.sin(a) * .78); g.add(r); }
    const sandTop = new THREE.Mesh(new THREE.ConeGeometry(.5, .6, 32), M.matte(0xd9b36c)); sandTop.rotation.x = PI; sandTop.position.y = .45; g.add(sandTop);
    const sandBot = new THREE.Mesh(new THREE.ConeGeometry(.6, .3, 32), M.matte(0xd9b36c)); sandBot.position.y = -.85; g.add(sandBot);
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, 1, 8), M.matte(0xd9b36c)); stream.position.y = -.4; g.add(stream);
    g.userData = { sandTop, sandBot }; return shadowAll(g);
  }
  function chessPiece(kind, white) {
    const prof = { pawn: [[.0, 0], [.42, 0], [.42, .08], [.3, .14], [.22, .5], [.28, .56], [.14, .62], [.2, .78], [.0, .92]], king: [[0, 0], [.5, 0], [.5, .1], [.36, .18], [.24, .9], [.34, .98], [.2, 1.06], [.3, 1.32], [.0, 1.38]], rook: [[0, 0], [.48, 0], [.48, .1], [.34, .18], [.3, .8], [.4, .86], [.4, 1.02], [0, 1.02]] }[kind];
    const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 48);
    const mat = new THREE.MeshPhysicalMaterial({ color: white ? 0xf2ede2 : 0x1a1614, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat));
    if (kind === 'king') { const c1 = new THREE.Mesh(new THREE.BoxGeometry(.08, .34, .08), mat); c1.position.y = 1.55; const c2 = new THREE.Mesh(new THREE.BoxGeometry(.24, .08, .08), mat); c2.position.y = 1.58; g.add(c1, c2); }
    return shadowAll(g);
  }
  function chessBoard() {
    const tex = canvasTex(1024, 1024, (c, w) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#2b1d14' : '#d8c7a6'; c.fillRect(i * w / 8, j * w / 8, w / 8, w / 8); } });
    const b = new THREE.Mesh(new THREE.BoxGeometry(8, .25, 8), [M.matte(0x3b2414), M.matte(0x3b2414), new THREE.MeshPhysicalMaterial({ map: tex, roughness: .25, clearcoat: .8 }), M.matte(0x3b2414), M.matte(0x3b2414), M.matte(0x3b2414)]);
    b.receiveShadow = true; b.position.y = -.125; return b;
  }
  function latticeModel(n = 5, s = .8) {
    const g = new THREE.Group(); const nodeM = new THREE.MeshPhysicalMaterial({ color: 0x6fd3ff, emissive: 0x1a6aa0, emissiveIntensity: .8, roughness: .1, clearcoat: 1 });
    const rodM = new THREE.MeshStandardMaterial({ color: 0x4aa8d8, emissive: 0x0d4a70, emissiveIntensity: .8, metalness: .3, roughness: .3 });
    const ng = new THREE.SphereGeometry(.09, 16, 12), nodes = [];
    const off = (n - 1) * s / 2; const skew = (x, y, z) => V(x * s - off + y * .18, y * s - off, z * s - off + x * .12);
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) { const m = new THREE.Mesh(ng, nodeM); m.position.copy(skew(x, y, z)); g.add(m); nodes.push(m); }
    const rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(.015, .015, 1, 6), rodM, n * n * (n - 1) * 3); let k = 0; const q = new THREE.Object3D();
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      if (x + dx >= n || y + dy >= n || z + dz >= n) continue; const a = skew(x, y, z), b = skew(x + dx, y + dy, z + dz);
      q.position.copy(a).add(b).multiplyScalar(.5); q.scale.set(1, a.distanceTo(b), 1); q.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); q.updateMatrix(); rods.setMatrixAt(k++, q.matrix); }
    g.add(rods); g.userData = { nodes, nodeM };
    return g;
  }
  function postCard(name, handle, text, w = 4.2) {
    const tex = canvasTex(1200, 700, (c, W, H) => {
      c.fillStyle = '#0f1115'; c.beginPath(); c.roundRect(0, 0, W, H, 48); c.fill(); c.strokeStyle = '#2a2f3a'; c.lineWidth = 6; c.stroke();
      c.fillStyle = '#3a4252'; c.beginPath(); c.arc(W - 110, 110, 60, 0, 7); c.fill();
      c.direction = 'rtl'; c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = '900 56px Cairo'; c.fillText(name, W - 200, 100);
      c.fillStyle = '#8a93a6'; c.font = '700 40px Cairo'; c.fillText(handle, W - 200, 160);
      c.fillStyle = '#e8ecf3'; c.font = '700 58px Cairo'; text.split('\n').forEach((l, i) => c.fillText(l, W - 70, 300 + i * 90));
      c.fillStyle = '#8a93a6'; c.font = '700 38px Cairo'; c.fillText('♡ 128K    ⟲ 41K    💬 22K', W - 70, H - 60);
    });
    return new THREE.Mesh(new THREE.BoxGeometry(w, w * 700 / 1200, .04), [M.dark(), M.dark(), M.dark(), M.dark(), new THREE.MeshStandardMaterial({ map: tex, roughness: .4 }), M.dark()]);
  }
  function stamp(text, color = '#c4161c') {
    return new THREE.Mesh(new THREE.PlaneGeometry(3, 1.3), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(900, 390, (c, w, h) => { c.strokeStyle = color; c.lineWidth = 22; c.strokeRect(20, 20, w - 40, h - 40); c.fillStyle = color; c.font = '900 200px Cairo'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 10); }) }));
  }
  function towerPylon() {
    const g = new THREE.Group(); const m = M.steel(); m.color.set(0x8d949c);
    const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; legs.forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, 8, 6), m); l.position.set(x * .4, 4, z * .4); l.rotation.set(z * .07, 0, -x * .07); g.add(l); });
    for (let y = 1; y < 8; y += 1.2) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4 - y * .1, .05, .05), m); b.position.y = y; g.add(b); const b2 = b.clone(); b2.rotation.y = PI / 2; g.add(b2); }
    for (const y of [6.2, 7.4]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(3.6, .1, .1), m); arm.position.y = y; g.add(arm); }
    return shadowAll(g);
  }
  function coolingTower() { const pts = []; for (let i = 0; i <= 20; i++) { const y = i / 20; pts.push(new THREE.Vector2(1.1 - .45 * Math.sin(y * PI) * .9 + (y > .7 ? .1 * (y - .7) : 0), y * 3.2)); } const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), M.matte(0xbfc3c7)); m.material.side = THREE.DoubleSide; return shadowAll(m); }
  function globe() {
    const g = new THREE.Group();
    const tex = canvasTex(2048, 1024, (c, w, h) => {
      c.fillStyle = '#0b1a2a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,180,230,.25)'; c.lineWidth = 2;
      for (let lo = 0; lo < 360; lo += 15) { c.beginPath(); c.moveTo(lo / 360 * w, 0); c.lineTo(lo / 360 * w, h); c.stroke(); } for (let la = 0; la < 180; la += 15) { c.beginPath(); c.moveTo(0, la / 180 * h); c.lineTo(w, la / 180 * h); c.stroke(); }
      const r = rand(11); c.fillStyle = 'rgba(200,220,240,.55)'; for (let i = 0; i < 18000; i++) { const lo = r() * 360 - 180, la = r() * 140 - 60; const land = (lo > -10 && lo < 40 && la > 36 && la < 70) || (lo > -18 && lo < 50 && la > -35 && la < 36 && !(lo > 0 && lo < 33 && la > 31 && la < 44)) || (lo > 40 && lo < 145 && la > 5 && la < 70) || (lo > -125 && lo < -60 && la > 15 && la < 65) || (lo > -80 && lo < -35 && la > -55 && la < 12) || (lo > 112 && lo < 154 && la > -40 && la < -12); if (land) c.fillRect((lo + 180) / 360 * w, (90 - la) / 180 * h, 3, 3); }
      c.fillStyle = '#ffcf3a'; c.beginPath(); c.arc((-3.7 + 180) / 360 * w, (90 - 40.4) / 180 * h, 14, 0, 7); c.fill();
    });
    const s = new THREE.Mesh(new THREE.SphereGeometry(2, 96, 64), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .55, roughness: .6, metalness: .2 })); g.add(s);
    const atm = new THREE.Mesh(new THREE.SphereGeometry(2.08, 64, 48), new THREE.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: .12, side: THREE.BackSide })); g.add(atm);
    g.userData.sphere = s; return g;
  }
  const latlonRot = (lon, lat) => ({ y: -(lon + 90) * PI / 180, x: lat * PI / 180 });
  function instChips(n, spread, seed) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(.28, .04, .28), new THREE.MeshStandardMaterial({ color: 0x2b2f3a, metalness: .8, roughness: .25, emissive: 0x2a5a00, emissiveIntensity: .4 }), n);
    const r = rand(seed); im.userData.data = Array.from({ length: n }, () => ({ x: (r() - .5) * spread, z: (r() - .5) * spread, d: r() * 3, ry: r() * 6.28, rx: r() * 6.28 })); im.castShadow = true; return im;
  }
  const studio = (group, col = 0x07080c, y = 0) => { const f = floor(col); f.position.y = y; group.add(f); return f; };
  const D = new THREE.Object3D();

  // ═════════════ 0 intro ═════════════
  S['0:logo'] = {
    build({ group, tag }) {
      const med = medallion(); group.add(med); studio(group, 0x07080c, -2.2);
      const [s1, t1] = spot(0xffe2b0, 400, V(-4, 6, 6), V(0, 0, 0), .45); group.add(s1, t1);
      group.add(point(0xff4a3a, 6, V(4, 1, -2), 12)); const sweep = point(0xffffff, 0, V(0, 0, 0), 6); group.add(sweep);
      const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 1500 }, (_, i) => { const r = rand(i + 1); return [(r() - .5) * 14, (r() - .5) * 8, (r() - .5) * 10]; }).flat(), 3)), new THREE.PointsMaterial({ color: 0xffd9a0, size: .025, transparent: true, opacity: .6 }));
      group.add(dust);
      const q = tag('<div style="font-family:Amiri;font-size:64px;line-height:1.5;text-align:center;color:#F3E2B8">«اللي ما بيشوفش اللعبة…<br>بيبقى هو نفسه اللعبة»<div style="font-size:40px;color:#c9a24a">— ميكافيلي</div></div>');
      return (lt) => {
        med.rotation.y = lerp(-1.4, .25, ease.out(lt / 3.2)) + Math.sin(lt * .6) * .06;
        med.position.set(lerp(0, -1.6, ease.inOut((lt - 1.8) / 1.5)), Math.sin(lt * 1.1) * .05, 0);
        sweep.intensity = 8 * Math.max(0, Math.sin(clamp((lt - .6) / 1.6) * PI)); sweep.position.set(lerp(-3, 3, clamp((lt - .6) / 1.6)), 1.2, 1.4);
        dust.rotation.y = lt * .03;
        camMove(lt / 6, V(0, .3, 8.5), V(0, .2, 7.2), V(0, 0, 0), V(-.6, 0, 0), 32, 30);
        placeTag(q, V(1.9, .1, 0), clamp((lt - 2.2) / .6));
      };
    }
  };
  S['0:hook'] = {
    key: '٣ ألغاز… <span style="color:#FFD36B">في أسبوعين</span>', keyTop: 80,
    build({ group }) {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(14, .3, 8), new THREE.MeshPhysicalMaterial({ color: 0x3a2214, roughness: .35, clearcoat: .6 })); desk.position.y = -.15; desk.receiveShadow = true; group.add(desk);
      const files = [];
      ['١', '٢', '٣'].forEach((n, i) => {
        const tex = canvasTex(700, 900, (c, w, h) => { c.fillStyle = '#c8a46a'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 1); c.strokeStyle = '#8b1e1e'; c.lineWidth = 12; c.strokeRect(60, 80, w - 120, 220); c.fillStyle = '#8b1e1e'; c.font = '900 120px Cairo'; c.textAlign = 'center'; c.fillText('لغز ' + n, w / 2, 230); c.fillStyle = '#3b2a1a'; c.font = '700 60px Cairo'; c.fillText('سري للغاية', w / 2, 520); });
        const f = new THREE.Mesh(new THREE.BoxGeometry(2.2, .06, 2.8), [M.matte(0xb08f58), M.matte(0xb08f58), new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }), M.matte(0xb08f58), M.matte(0xb08f58), M.matte(0xb08f58)]);
        f.castShadow = true; f.position.set((i - 1) * 2.8, .04, 0); f.rotation.y = (i - 1) * -.12; group.add(f); files.push(f);
      });
      const lamp = new THREE.Mesh(new THREE.ConeGeometry(.6, .7, 32, 1, true), M.brass()); lamp.position.set(3.6, 3, -1.5); lamp.rotation.z = .5; group.add(lamp);
      const [s1, t1] = spot(0xffd8a0, 350, V(3.6, 3, -1.5), V(0, 0, 0), .6); group.add(s1, t1); group.add(point(0x5a7aff, 2, V(-5, 3, 4)));
      return (lt) => {
        files.forEach((f, i) => { const p = clamp((lt - i * .35) / .6); f.position.y = .04 + (1 - ease.out(p)) * 2.5; f.visible = p > 0; });
        camMove(lt / 4, V(0, 6.5, 5.5), V(0, 4.2, 4.8), V(0, 0, .3), V(0, 0, 0), 38, 34);
      };
    }
  };
  S['0:q1'] = {
    key: 'اللغز <span style="color:#FFD36B">١</span><small>راجل ساب أهم كرسي… ورجع بعد ١١ يوم</small>', keyTop: 70,
    build({ group }) {
      const ch = execChair(); group.add(ch); studio(group, 0x0a0a0d);
      const [s1, t1] = spot(0xfff0d8, 500, V(0, 8, 2), V(0, 1, 0), .32); group.add(s1, t1); group.add(point(0xff6a3a, 3, V(-3, 2, -3)));
      return (lt) => { ch.rotation.y = lt * .9 + .3; camMove(lt / 5, V(0, 2.4, 6.8), V(0, 1.9, 5.4), V(0, 1.3, 0), V(0, 1.4, 0), 34); };
    }
  };
  S['0:q2'] = {
    key: 'اللغز <span style="color:#FFD36B">٢</span><small>قفل بيحمي فلوس الكوكب… فيه شَق</small>', keyTop: 70,
    build({ group }) {
      const v = vaultDoor(); group.add(v); v.userData.crack.visible = true;
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), M.matte(0x1f2228)); wall.position.z = -.75; group.add(wall);
      const [s1, t1] = spot(0xdfe8ff, 500, V(-4, 4, 8), V(0, 0, 0), .45); group.add(s1, t1); const red = point(0xff2a1a, 0, V(0, 1, 1.5), 6); group.add(red);
      return (lt) => { v.userData.crack.material.emissiveIntensity = 3 + Math.sin(lt * 9) * 2.5; red.intensity = 4 + Math.sin(lt * 9) * 2; camMove(lt / 4.5, V(1.2, .4, 9), V(.2, .9, 6.2), V(0, .2, 0), V(0, .9, 0), 34); };
    }
  };
  S['0:q3'] = {
    key: 'اللغز <span style="color:#FFD36B">٣</span><small>بلد كاملة غيّرت اتجاهها في ليلة</small>', keyTop: 70,
    build({ group }) {
      const gl = globe(); group.add(gl); group.add(point(0xffffff, 6, V(5, 3, 6), 30)); scene_bg(group);
      return (lt) => { const r = latlonRot(-3.7, 40.4); gl.rotation.y = lerp(r.y - 1.6, r.y, ease.out(lt / 2.5)); gl.rotation.x = r.x * .9; camMove(lt / 3.2, V(0, 0, 7.5), V(0, 0, 6.3), V(0, 0, 0), V(0, 0, 0), 34); };
    }
  };
  function scene_bg(group) { const st = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 3000 }, (_, i) => { const r = rand(i + 77); const a = r() * 6.28, b = Math.acos(2 * r() - 1), d = 60 + r() * 40; return [d * Math.sin(b) * Math.cos(a), d * Math.cos(b), d * Math.sin(b) * Math.sin(a)]; }).flat(), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: .15, sizeAttenuation: true, fog: false })); group.add(st); return st; }
  S['0:egypt'] = {
    build({ group, tag }) {
      const tb = warTable(); group.add(tb);
      const [s1, t1] = spot(0xfff0d0, 600, V(2, 12, 6), V(0, 0, 0), .6); group.add(s1, t1); group.add(point(0x8b1e1e, 3, V(-6, 3, -4)));
      const egy = geoPos(30.5, 27), pts = [geoPos(35, 31.8), geoPos(18, 37), geoPos(-3.7, 40.4)];
      const ch = chipModel(); ch.scale.setScalar(.12); ch.position.copy(pts[0]).add(V(0, .05, 0)); group.add(ch);
      const lk = vaultDoor(); lk.scale.setScalar(.1); lk.rotation.x = -PI / 2; lk.position.copy(pts[1]).add(V(0, .06, 0)); group.add(lk);
      const fl = clothFlag('es', .8, .55); fl.position.copy(pts[2]).add(V(0, .9, 0)); group.add(fl);
      const egPin = pin(0xE8C46A); egPin.position.copy(egy); egPin.scale.setScalar(1.4); group.add(egPin);
      const threads = pts.map(p => { const c = new THREE.QuadraticBezierCurve3(p.clone().add(V(0, .3, 0)), p.clone().lerp(egy, .5).add(V(0, 1.2, 0)), egy.clone().add(V(0, .75, 0))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 64, .02, 8), M.glow(0xff2a1a, 3)); m.geometry.setDrawRange(0, 0); group.add(m); return m; });
      const tg = tag('<span class="pillx">مصر</span>');
      return (lt) => {
        threads.forEach((m, i) => { const p = clamp((lt - .5 - i * .5) / 1.2); m.geometry.setDrawRange(0, Math.floor(p * m.geometry.index.count / 3) * 3); });
        fl.userData.wave(lt, .08);
        camMove(lt / 6, V(-2, 13, 9), V(3, 6.5, 6), V(0, 0, 0), egy.clone().add(V(0, 0, -1)), 38, 34);
        placeTag(tg, egy.clone().add(V(0, 1.4, 0)), clamp((lt - 2.2) / .4));
      };
    }
  };

  // ═════════════ 1 nvidia ═════════════
  S['1:chip'] = {
    key: '<span class="pillx">شريحة… أصغر من كف إيدك</span>', keyTop: 90,
    build({ group }) {
      const chip = chipModel(); group.add(chip); studio(group, 0x050608, -.07);
      const [s1, t1] = spot(0xffffff, 500, V(3, 7, 4), V(0, 0, 0), .5); group.add(s1, t1); group.add(point(0x3aa0ff, 8, V(-4, 2, -2), 10));
      return (lt) => { chip.userData.glow.material.emissiveIntensity = 1.2 + Math.sin(lt * 3) * .5; const a = -.6 + lt * .12; camera.position.set(Math.sin(a) * 6.5, lerp(5.5, 2.4, ease.inOut(lt / 4)), Math.cos(a) * 6.5); camera.lookAt(0, .1, 0); fov(30); };
    }
  };
  S['1:brain'] = {
    key: 'مخ <span style="color:#76B900">الذكاء الاصطناعي</span>', keyTop: 80,
    build({ group, tag }) {
      const chip = chipModel(); chip.scale.setScalar(.6); group.add(chip); studio(group, 0x050608, -.05);
      const N = 260, r = rand(3), P = []; for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), th = i * 2.399963; P.push(V(Math.cos(th) * rad * 1.5 * (1 + .12 * Math.sin(th * 3)), 2.6 + y * 1.1, Math.sin(th) * rad * 1.2)); }
      const nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(.035, 10, 8), M.glow(0x9cff4a, 1.3), N); P.forEach((p, i) => { D.position.copy(p); D.scale.setScalar(1); D.updateMatrix(); nodes.setMatrixAt(i, D.matrix); }); group.add(nodes);
      const lp = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (P[i].distanceTo(P[j]) < .42 && r() < .6) lp.push(P[i].x, P[i].y, P[i].z, P[j].x, P[j].y, P[j].z);
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)), new THREE.LineBasicMaterial({ color: 0x76B900, transparent: true, opacity: .55 })); group.add(lines);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.05, .9, 2.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x76B900, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false })); beam.position.y = 1.2; group.add(beam);
      const [s1, t1] = spot(0xffffff, 300, V(3, 7, 4), V(0, 0, 0), .5); group.add(s1, t1);
      const nv = tag('<span class="pillx" style="border-color:#76B900">إنفيديا <b style="font-family:Cairo;color:#76B900">NVIDIA</b></span>');
      return (lt, T) => {
        const p = clamp(lt / 1.2); nodes.scale.setScalar(ease.out(p)); lines.material.opacity = .55 * p; nodes.rotation.y = lines.rotation.y = lt * .25;
        nodes.material.emissiveIntensity = 1.2 + Math.sin(lt * 6) * .5;
        camMove(lt / 7, V(0, 2.2, 7.5), V(1.5, 3, 6), V(0, 1.8, 0), V(0, 2.2, 0), 36);
        placeTag(nv, V(0, .1, 2.2), clamp((T - CUE['1:brain'] - 3.6) / .4));
      };
    }
  };
  function boardroom(group, tag, day) {
    const tb = new THREE.Mesh(new THREE.BoxGeometry(2.6, .12, 9), new THREE.MeshPhysicalMaterial({ color: 0x2a160c, roughness: .25, clearcoat: 1 })); tb.position.set(0, 1.0, 0); tb.castShadow = tb.receiveShadow = true; group.add(tb);
    for (const z of [-3, 0, 3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.2, 1, .2), M.dark()); l.position.set(0, .5, z); group.add(l); }
    for (let i = 0; i < 8; i++) { const c = execChair(); c.scale.setScalar(.75); c.position.set(i % 2 ? 1.7 : -1.7, 0, -3 + Math.floor(i / 2) * 2); c.rotation.y = i % 2 ? -PI / 2 : PI / 2; group.add(c); }
    const head = execChair(); head.position.set(0, 0, -5.6); group.add(head);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.4, .32, .06), [M.brass(), M.brass(), M.brass(), M.brass(), new THREE.MeshStandardMaterial({ map: textTex('جينسن هوانج', { font: '900 110px Cairo', color: '#2a1a08', bg: '#d9b45a', w: 1024, h: 230 }), metalness: .6, roughness: .3 }), M.brass()]);
    plate.position.set(0, 1.22, -4.2); plate.castShadow = true; group.add(plate);
    const fl = floor(0x0c0c10, 60, .4); group.add(fl);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 10), new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: .9 })); wall.position.set(0, 5, -7.5); group.add(wall);
    for (let i = 0; i < 5; i++) { const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4), new THREE.MeshBasicMaterial({ color: 0x1b2a44 })); win.position.set(-6 + i * 3, 3.6, -7.45); group.add(win); }
    const cal = calendar(day); cal.position.set(3.4, 3.4, -7.3); group.add(cal);
    const [s1, t1] = spot(0xfff2dc, 650, V(0, 7, -3), V(0, 1, -5.6), .35); group.add(s1, t1); group.add(point(0x4a6aff, 4, V(-5, 4, 4), 20));
    return { head, plate, cal, s1 };
  }
  S['1:chair'] = {
    key: '١٢ نوفمبر<small>ساب الكرسي… ومشي</small>', keyTop: 70, keyAt: .4,
    build({ group, tag }) {
      const b = boardroom(group, tag, 12);
      return (lt) => {
        const p = clamp((lt - 1.4) / .5); b.plate.rotation.x = -ease.in(p) * PI / 2; b.plate.position.y = 1.22 - p * .13;
        b.head.rotation.y = Math.sin(clamp((lt - .5) / 2) * PI) * .6; b.head.position.z = -5.6 - ease.out(clamp((lt - .5) / 2)) * .4;
        camMove(lt / 5.5, V(0, 3.2, 6), V(0, 2.2, 1), V(0, 1.3, -4), V(0, 1.4, -5.6), 38, 32);
      };
    }
  };
  S['1:rumor'] = {
    key: '<span style="color:#ff6a5a">اتقال…</span>', keyTop: 90,
    build({ group }) {
      studio(group, 0x0c0c10); const r = rand(21);
      const lines = ['اتقال: قريب من ست', 'ليها علاقة بالمخابرات الصينية؟', 'أسرار الشركة في خطر؟'];
      const ptex = (i) => canvasTex(900, 1200, (c, w, h) => { c.fillStyle = '#ece6d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = '900 90px Amiri'; c.textAlign = 'center'; c.fillText('الأخبار', w / 2, 110); c.fillRect(40, 140, w - 80, 8); c.direction = 'rtl'; c.textAlign = 'right'; c.font = '900 78px Cairo'; c.fillText(lines[i % 3], w - 50, 270); c.font = '900 62px Cairo'; c.fillText(lines[(i + 1) % 3], w - 50, 370); c.fillStyle = '#999'; c.fillRect(w - 470, 430, 420, 300); for (let y = 450; y < h - 40; y += 34) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(50, y, w - 540 + (y > 740 ? 470 : 0), 12); } });
      const papers = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(2.25, .01, 3), [M.matte(0xe0dacb), M.matte(0xe0dacb), new THREE.MeshStandardMaterial({ map: ptex(i), roughness: .9 }), M.matte(0xe0dacb), M.matte(0xe0dacb), M.matte(0xe0dacb)]); m.castShadow = true; m.userData = { x: (r() - .5) * 5, z: (r() - .5) * 3, ry: (r() - .5) * .9, d: i * .35 }; group.add(m); return m; });
      papers[6].userData = { x: 0, z: .4, ry: 0, d: 2.3 };
      const [s1, t1] = spot(0xfff0d8, 220, V(-2, 9, 4), V(0, 0, 0), .55); group.add(s1, t1); group.add(point(0xff3020, 3, V(4, 2, -3)));
      return (lt) => {
        papers.forEach((m, i) => { const u = m.userData, p = clamp((lt - u.d) / .7); m.visible = p > 0; m.position.set(u.x * (i === 6 ? 1 : 1), .02 + i * .012 + (1 - ease.out(p)) * 4, u.z); m.rotation.set(0, u.ry + (1 - p) * 2, (1 - p) * .8); });
        camMove(lt / 5.7, V(0, 7.5, 3), V(0, 4.6, 2.4), V(0, 0, 0), V(0, 0, .2), 36);
      };
    }
  };
  function chart(group, pts, color) {
    const curve = new THREE.CatmullRomCurve3(pts); const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, .06, 10), M.glow(color, 2.5)); group.add(m);
    const area = []; const N = 120; for (let i = 0; i < N; i++) { const a = curve.getPoint(i / N), b = curve.getPoint((i + 1) / N); area.push(a.x, a.y, 0, b.x, b.y, 0, a.x, -2, 0, b.x, b.y, 0, b.x, -2, 0, a.x, -2, 0); }
    const am = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(area, 3)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false })); group.add(am);
    return { m, am, curve };
  }
  function gridWall(group) { const g = new THREE.GridHelper(40, 40, 0x2a3242, 0x1a2030); g.rotation.x = PI / 2; g.position.z = -.5; group.add(g); }
  S['1:crash'] = {
    key: '<span style="color:#ff4a3a">NVDA ▼</span><small>السوق اتهز</small>', keyTop: 80,
    build({ group }) {
      gridWall(group); const r = rand(8); const pts = []; for (let i = 0; i <= 40; i++) { const x = -7 + i * .35; const y = i < 22 ? 1.6 + Math.sin(i * .7) * .25 + r() * .2 : 1.6 - (i - 22) * .2 - r() * .25; pts.push(V(x, y, 0)); }
      const c = chart(group, pts, 0xff3a2a); group.add(point(0xff3a2a, 6, V(0, 0, 3), 14));
      return (lt) => { const p = clamp(lt / 3.2); const cnt = c.m.geometry.index.count; c.m.geometry.setDrawRange(0, Math.floor(p * cnt / 3) * 3); c.am.geometry.setDrawRange(0, Math.floor(p * 720 / 3) * 3); const head = c.curve.getPoint(p); camera.position.set(head.x - 1, head.y + .5, 6.5 - p); camera.lookAt(head.x + 1, head.y - .3, 0); fov(40); bloom.strength = .7; };
    }
  };
  S['1:back'] = {
    key: 'بعد <span style="color:#FFD36B">١١ يوم</span>… رجع!', keyTop: 70, keyAt: 1.2,
    build({ group, tag }) {
      const b = boardroom(group, tag, 12); const nm = b.cal.userData;
      return (lt) => {
        const p = clamp(lt / 1.5); const day = Math.round(12 + 11 * ease.inOut(p)); if (nm.cur !== day) { nm.cur = day; nm.flip.material.map = nm.mk(day).map; nm.page.material.map = nm.mk(Math.min(23, day + 1)).map; }
        nm.flip.rotation.x = (lt * 8 % 1) * (p < 1 ? -PI * .9 : 0);
        b.plate.rotation.x = -PI / 2 * (1 - ease.back(clamp((lt - 1.6) / .5))); b.s1.intensity = 900 * .12 * (1 + .6 * clamp((lt - 1.6) / .5));
        camMove(clamp(lt / 3.6), V(2.8, 3.6, -3), V(.6, 2.3, -1.2), V(3.4, 3.2, -7.3), V(0, 1.3, -5), 34);
      };
    }
  };
  S['1:trump'] = {
    key: 'ضغط من <span style="color:#FFD36B">ترامب</span>', keyTop: 80,
    build({ group }) {
      const f = clothFlag('us', 4.2, 2.6); f.position.set(-2, 0, 0); group.add(f); studio(group, 0x0a0a0d, -3.2);
      const [s1, t1] = spot(0xfff2dc, 280, V(3, 5, 6), V(0, 0, 0), .5); group.add(s1, t1); group.add(point(0x4a6aff, 4, V(-5, 2, -3)));
      return (lt) => { f.userData.wave(lt, .3); camMove(lt / 4, V(1.5, .8, 7), V(.4, .5, 5.5), V(0, .3, 0), V(0, .5, 0), 34); };
    }
  };
  S['1:pillar'] = {
    key: 'عمود في <span style="color:#FFD36B">الأمن القومي الأمريكي</span>', keyTop: 70, keyAt: 1.2,
    build({ group, tag }) {
      const mm = new THREE.MeshPhysicalMaterial({ color: 0xe8e4da, roughness: .35, clearcoat: .4 });
      const cols = []; for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.32, .36, 5, 32), i === 3 ? new THREE.MeshPhysicalMaterial({ color: 0x76B900, roughness: .3, clearcoat: .6, emissive: 0x2a5a00, emissiveIntensity: .6 }) : mm); c.position.set((i - 3) * 1.4, 2.5, 0); group.add(c); cols.push(c); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(10.5, .7, 1.6), mm); beam.position.y = 5.35; group.add(beam);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 6, 1.6, 3), mm); roof.rotation.set(PI / 2, 0, 0); roof.scale.set(1, .26, 1); roof.position.set(0, 6.4, 0); group.add(roof);
      const steps = new THREE.Mesh(new THREE.BoxGeometry(11.5, .4, 3), mm); steps.position.y = -.2; group.add(steps); shadowAll(group); studio(group, 0x0a0a0d, -.4);
      const [s1, t1] = spot(0xfff2dc, 400, V(-4, 10, 9), V(0, 3, 0), .55); group.add(s1, t1); group.add(point(0x76B900, 5, V(0, 2.5, 1.5), 6));
      const nv = tag('<span class="pillx" style="border-color:#76B900;font-size:44px">إنفيديا</span>');
      return (lt) => { const shake = lt > 2.4 && lt < 4.6 ? Math.sin(lt * 40) * .02 * (1 - (lt - 2.4) / 2.2) : 0; group.position.x = shake; cols[3].material.emissiveIntensity = .6 + Math.sin(lt * 4) * .3; camMove(lt / 7, V(0, 1, 15), V(2.5, 3, 10), V(0, 3, 0), V(0, 3.2, 0), 34); placeTag(nv, V(0, 2.4, .5), clamp((lt - .8) / .4)); };
    }
  };
  S['1:probe'] = {
    key: 'التحقيق؟ <span style="color:#ff6a5a">لسه ما خلصش</span>', keyTop: 80,
    build({ group }) {
      studio(group, 0x111014); const r = rand(31);
      for (let i = 0; i < 5; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(2.2, .01, 2.9), new THREE.MeshStandardMaterial({ map: canvasTex(600, 800, (c, w, h) => { c.fillStyle = '#efeae0'; c.fillRect(0, 0, w, h); for (let y = 80; y < h - 40; y += 30) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(50, y, w - 100 - r() * 120, 10); } c.save(); c.translate(w / 2, h / 2); c.rotate(-.3); c.strokeStyle = '#c4161c'; c.lineWidth = 10; c.strokeRect(-180, -60, 360, 120); c.fillStyle = '#c4161c'; c.font = '900 80px Cairo'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('سري', 0, 6); c.restore(); }), roughness: .9 })); d.position.set((r() - .5) * 3, .01 + i * .01, (r() - .5) * 2); d.rotation.y = (r() - .5); d.receiveShadow = true; group.add(d); }
      const mag = new THREE.Group(); const lens = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .05, 48), M.glass(0xeaf6ff)); const rim = new THREE.Mesh(new THREE.TorusGeometry(.72, .06, 16, 64), M.brass()); rim.rotation.x = PI / 2; const hd = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 1.4, 16), new THREE.MeshStandardMaterial({ color: 0x3b2414, roughness: .4 })); hd.rotation.z = PI / 2; hd.position.x = 1.45; mag.add(lens, rim, hd); shadowAll(mag); group.add(mag);
      const [s1, t1] = spot(0xfff2dc, 200, V(2, 7, 3), V(0, 0, 0), .5); group.add(s1, t1);
      return (lt) => { mag.position.set(Math.sin(lt * .9) * 1.2, .9, Math.cos(lt * .7) * .6); camMove(lt / 3, V(0, 6, 4), V(0, 4.5, 3), V(0, 0, 0), V(0, 0, 0), 36); };
    }
  };

  // ═════════════ 2 deal ═════════════
  S['2:why'] = {
    key: 'ليه <span style="color:#FFD36B">الاستعجال</span> ده؟', keyTop: 90,
    build({ group }) {
      const hg = hourglass(); hg.position.y = 1.1; group.add(hg); studio(group, 0x0a0a0d, 0);
      const [s1, t1] = spot(0xffe2b0, 500, V(-3, 6, 4), V(0, 1, 0), .4); group.add(s1, t1); group.add(point(0x3a7aff, 4, V(3, 2, -3)));
      return (lt) => { const p = clamp(lt / 4.4); hg.userData.sandTop.scale.setScalar(1 - p * .6); hg.userData.sandBot.scale.set(1, 1 + p * 1.2, 1); hg.rotation.y = lt * .2; camMove(lt / 4.4, V(0, 1.8, 5.5), V(0, 1.4, 4.4), V(0, 1.1, 0), V(0, 1.1, 0), 36); };
    }
  };
  S['2:map'] = {
    key: '٣٠ نوفمبر<small>مصانع ذكاء اصطناعي… جنب حدودنا</small>', keyTop: 60, keyAt: .3,
    build({ group, tag }) {
      const tb = warTable(); group.add(tb);
      const [s1, t1] = spot(0xfff0d0, 650, V(2, 12, 6), V(0, 0, 0), .6); group.add(s1, t1);
      const site = geoPos(35, 31.9), egy = geoPos(30.5, 27);
      const blds = []; const r = rand(13); for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.18, 1, .26), new THREE.MeshStandardMaterial({ color: 0x1a1d24, metalness: .6, roughness: .35, emissive: 0x2aa0ff, emissiveIntensity: .25 })); b.position.copy(site).add(V((r() - .5) * .9, 0, (r() - .5) * .9)); b.userData.h = .3 + r() * .5; b.castShadow = true; group.add(b); blds.push(b); }
      const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.3, .34, 64), new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -PI / 2; m.position.copy(site).add(V(0, .03, 0)); group.add(m); return m; });
      const border = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(geoPos(34.25, 31.3, .03), geoPos(34.9, 29.5, .03)), 8, .03, 8), M.glow(0xff3a2a, 4)); group.add(border);
      const egPin = pin(0xE8C46A); egPin.position.copy(egy); egPin.scale.setScalar(1.3); group.add(egPin);
      const t1g = tag('<span class="pillx">الكيان</span>'), t2g = tag('<span class="pillx" style="border-color:#E8C46A">مصر</span>');
      return (lt) => {
        blds.forEach((b, i) => { const p = ease.back(clamp((lt - 1.5 - i * .15) / .6)); b.scale.y = Math.max(.001, p * b.userData.h * 2); b.position.y = p * b.userData.h; });
        rings.forEach((m, i) => { const q = ((lt + i * .8) % 2.4) / 2.4; m.scale.setScalar(1 + q * 5); m.material.opacity = (1 - q) * .8; });
        border.material.emissiveIntensity = 3 + Math.sin(lt * 8) * 2;
        camMove(lt / 8, V(0, 18, 8), V(5.5, 4.5, 4.5), V(0, 0, 0), site.clone().lerp(egy, .4), 38, 32);
        placeTag(t1g, site.clone().add(V(0, 1.3, 0)), clamp((lt - 2) / .4), .9); placeTag(t2g, egy.clone().add(V(0, 1.1, 0)), clamp((lt - 4) / .4), .9);
      };
    }
  };
  S['2:rain'] = {
    build({ group, tag }) {
      studio(group, 0x07080b); const N = 1600; const im = instChips(N, 14, 4); group.add(im);
      const [s1, t1] = spot(0xffffff, 600, V(-3, 14, 6), V(0, 0, 0), .6); group.add(s1, t1); group.add(point(0x76B900, 6, V(0, 3, 0), 16));
      const cnt = tag('<div style="font-family:Lalezar;font-size:150px;line-height:1;color:#fff;text-shadow:0 8px 40px #000"><span class="n">0</span>+<div style="font-family:Cairo;font-weight:900;font-size:48px;color:#9cff4a">شريحة ذكاء اصطناعي</div></div>');
      const b1 = tag('<span class="pillx" style="border-color:#76B900">Blackwell</span>'), b2 = tag('<span class="pillx" style="border-color:#a98bff">Rubin</span>'), b3 = tag('<span class="pillx">على مراحل لحد <b>2030</b></span>');
      return (lt, T) => {
        const d = im.userData.data;
        for (let i = 0; i < N; i++) { const u = d[i]; const fall = clamp((lt - u.d * 1.4) / 1.1); const y = .03 + (1 - ease.in(fall)) * 9 + (fall >= 1 ? 0 : 0); D.position.set(u.x, y, u.z); D.rotation.set(fall >= 1 ? 0 : u.rx * (1 - fall), u.ry, 0); D.scale.setScalar(fall > 0 ? 1 : 0); D.updateMatrix(); im.setMatrixAt(i, D.matrix); }
        im.instanceMatrix.needsUpdate = true;
        camMove(lt / 8.4, V(0, 3.5, 11), V(0, 7, 8), V(0, 1.2, 0), V(0, 0, 0), 38);
        const p = clamp((lt - .3) / 3); cnt.querySelector('.n').textContent = Math.round(200000 * ease.out(p)).toLocaleString('en-US'); scr(cnt, 960, 380, clamp(lt / .4));
        scr(b1, 1250, 640, clamp((T - CUE['2:rain'] - 3.6) / .4)); scr(b2, 670, 640, clamp((T - CUE['2:rain'] - 4.2) / .4)); scr(b3, 960, 760, clamp((T - CUE['2:rain'] - 5.5) / .4));
      };
    }
  };
  S['2:per50'] = {
    key: 'شريحة لكل <span style="color:#FFD36B">٥٠</span> بني آدم', keyTop: 80,
    build({ group }) {
      studio(group, 0x0a0b0e); const ppl = []; for (let i = 0; i < 50; i++) { const p = person(i === 25 ? 0xb9c0c8 : 0x6c7380); p.position.set((i % 10 - 4.5) * .75, 0, (Math.floor(i / 10) - 2) * .85); group.add(p); ppl.push(p); }
      const ch = chipModel(); ch.scale.setScalar(.22); group.add(ch);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.2, 4.5, 3.2, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x9cff4a, transparent: true, opacity: .08, side: THREE.DoubleSide, depthWrite: false })); beam.position.y = 1.7; group.add(beam);
      const [s1, t1] = spot(0xffffff, 450, V(-3, 9, 6), V(0, 0, 0), .6); group.add(s1, t1); group.add(point(0x9cff4a, 6, V(0, 3.2, 0), 8));
      return (lt) => { ppl.forEach((p, i) => { const q = ease.back(clamp((lt - i * .02) / .4)); p.scale.setScalar(Math.max(.001, q)); }); ch.position.set(0, 3.3 + Math.sin(lt * 2) * .1, 0); ch.rotation.y = lt; camMove(lt / 3.6, V(0, 4.5, 9), V(0, 6, 7), V(0, 1, 0), V(0, 1, 0), 38); };
    }
  };
  S['2:x200'] = {
    build({ group, tag }) {
      studio(group, 0x07080b, 0); const one = rack(); one.position.set(0, 0, 4); group.add(one);
      const hall = new THREE.Group(); for (let i = 0; i < 200; i++) { const r = rack(); r.position.set((i % 20 - 9.5) * 1.3, 0, -Math.floor(i / 20) * 2.2 - 1); hall.add(r); } group.add(hall);
      for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(26, .05, .3), M.glow(0xbfd8ff, 2)); l.position.set(0, 3.6, -2 - i * 5.5); group.add(l); }
      const [s1, t1] = spot(0xffffff, 500, V(0, 7, 8), V(0, 1, 4), .4); group.add(s1, t1);
      const a = tag('<span class="pillx">يناير: <b>١٠٠٠</b> شريحة</span>'), big = tag('<div style="font-family:Lalezar;font-size:200px;color:#FFD36B;text-shadow:0 10px 50px #000;direction:ltr">×200</div>');
      return (lt, T) => {
        const reveal = clamp((T - CUE['2:x200'] - 3.4) / 2.5); hall.visible = reveal > 0; hall.position.y = -(1 - ease.out(reveal)) * 3;
        camMove(clamp((T - CUE['2:x200'] - 3) / 4), V(0, 1.8, 8.5), V(0, 9, 14), V(0, 1.3, 4), V(0, 0, -8), 34, 40);
        placeTag(a, V(0, 3.2, 4), clamp(lt / .4) * (1 - reveal)); scr(big, 960, 420, ease.back(clamp((reveal - .3) / .4)));
      };
    }
  };
  // uses: one set with 4 pedestals, camera hops between them on cues
  S['2:uses'] = {
    key: 'هيستخدموه في إيه؟', keyTop: 90, keyDur: 1.6,
    build({ group, tag }) {
      studio(group, 0x07080b);
      const ped = (x) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, .5, 48), new THREE.MeshPhysicalMaterial({ color: 0x15171c, roughness: .3, clearcoat: .8 })); p.position.set(x, .25, 0); group.add(p); return x; };
      const X = [-9, -3, 3, 9]; X.forEach(ped);
      // shield dome (hex)
      const hexTex = canvasTex(1024, 512, (c, w, h) => { c.strokeStyle = '#6fd3ff'; c.lineWidth = 3; const R = 28; for (let y = 0; y < h + R; y += R * 1.5) for (let x = 0; x < w + R; x += R * 1.73) { const ox = (Math.round(y / (R * 1.5)) % 2) * R * .86; c.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28 + .52; c.lineTo(x + ox + Math.cos(a) * R, y + Math.sin(a) * R); } c.closePath(); c.stroke(); } });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.4, 64, 32, 0, PI * 2, 0, PI / 2), new THREE.MeshBasicMaterial({ map: hexTex, transparent: true, opacity: .8, color: 0x6fd3ff, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); dome.position.set(X[0], .5, 0); group.add(dome);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(.35), M.glow(0x6fd3ff, 3)); core.position.set(X[0], 1.1, 0); group.add(core);
      // robot arm
      const arm = new THREE.Group(); arm.position.set(X[1], .5, 0); const am = M.plastic(0xd96a1a), jm = M.dark();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.45, .55, .4, 32), jm); base.position.y = .2; arm.add(base);
      const s1g = new THREE.Group(); s1g.position.y = .45; arm.add(s1g); const l1 = new THREE.Mesh(new THREE.BoxGeometry(.3, 1.5, .3), am); l1.position.y = .75; s1g.add(l1);
      const s2g = new THREE.Group(); s2g.position.y = 1.5; s1g.add(s2g); const j2 = new THREE.Mesh(new THREE.SphereGeometry(.24, 24, 16), jm); s2g.add(j2); const l2 = new THREE.Mesh(new THREE.BoxGeometry(.24, 1.2, .24), am); l2.position.y = .6; s2g.add(l2);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(.4, .2, .2), jm); grip.position.y = 1.25; s2g.add(grip); shadowAll(arm); group.add(arm);
      // eye / surveillance
      const eye = new THREE.Group(); eye.position.set(X[2], 1.6, 0); const ball = new THREE.Mesh(new THREE.SphereGeometry(.9, 64, 48), new THREE.MeshPhysicalMaterial({ color: 0xf4f4f4, roughness: .15, clearcoat: 1 })); eye.add(ball);
      const iris = new THREE.Mesh(new THREE.CircleGeometry(.42, 64), new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 20, w / 2, w / 2, w / 2); g.addColorStop(0, '#000'); g.addColorStop(.32, '#000'); g.addColorStop(.36, '#c22'); g.addColorStop(1, '#300'); c.fillStyle = g; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, 7); c.fill(); }), emissive: 0xff2020, emissiveIntensity: .4 })); iris.position.z = .89; eye.add(iris);
      const lid = new THREE.Mesh(new THREE.TorusGeometry(.92, .06, 16, 64), M.dark()); eye.add(lid); shadowAll(eye); group.add(eye);
      // neural net
      const net = new THREE.Group(); net.position.set(X[3], 1.6, 0); const layers = [4, 6, 6, 3]; const np = [];
      layers.forEach((n, li) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), M.glow(0xffc93c, 2)); m.position.set((li - 1.5) * .7, (i - (n - 1) / 2) * .32, 0); net.add(m); np.push([li, m.position.clone()]); } });
      const lp = []; np.forEach(([a, p]) => np.forEach(([b, q]) => { if (b === a + 1) lp.push(p.x, p.y, p.z, q.x, q.y, q.z); }));
      net.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)), new THREE.LineBasicMaterial({ color: 0xffc93c, transparent: true, opacity: .35 }))); group.add(net);
      const [sp, st] = spot(0xffffff, 450, V(0, 10, 7), V(0, 0, 0), .9); group.add(sp, st);
      const labels = ['دفاع سيبراني', 'روبوتات ومعدات عسكرية', 'مراقبة', 'تدريب ذكاء خاص بيهم'].map(s => tag(`<span class="pillx">${s}</span>`));
      const keys = ['2:shield', '2:robot', '2:eye', '2:net'];
      return (lt, T) => {
        let idx = -1; keys.forEach((k, i) => { if (T >= CUE[k] - .15) idx = i; });
        dome.rotation.y = lt * .3; core.rotation.y = lt * 1.5;
        s1g.rotation.z = Math.sin(lt * 1.4) * .5; s2g.rotation.z = -.9 + Math.sin(lt * 1.8) * .6; arm.rotation.y = lt * .5;
        eye.rotation.y = Math.sin(lt * 1.3) * .5 - .2; eye.rotation.x = Math.cos(lt * .9) * .2;
        net.children.forEach((m, i) => { if (m.material && m.material.emissiveIntensity !== undefined) m.material.emissiveIntensity = 1 + Math.max(0, Math.sin(lt * 5 - i * .4)) * 3; }); net.rotation.y = Math.sin(lt * .6) * .5;
        if (idx < 0) camMove(clamp(lt / 1.5), V(0, 6, 16), V(0, 4, 13), V(0, 1, 0), V(0, 1, 0), 40);
        else { const t0 = CUE[keys[idx]] - .15, from = idx === 0 ? V(0, 4, 13) : V(X[idx - 1], 2.2, 5), p = clamp((T - t0) / .7); camMove(p, from, V(X[idx], 2.2, 5), idx === 0 ? V(0, 1, 0) : V(X[idx - 1], 1.2, 0), V(X[idx], 1.2, 0), 36); }
        labels.forEach((l, i) => scr(l, 960, 215, i === idx ? clamp((T - CUE[keys[i]]) / .3) : 0, 1.15));
      };
    }
  };
  ['2:shield', '2:robot', '2:eye', '2:net'].forEach(k => S[k] = { continue: true });
  S['2:power'] = {
    build({ group, tag }) {
      const g = floor(0x0a0c08); group.add(g); scene_bg(group);
      const towers = []; for (let i = 0; i < 6; i++) { const t = towerPylon(); t.position.set(-14 + i * 6, 0, -i * 3); t.rotation.y = .45; group.add(t); towers.push(t); } group.updateMatrixWorld(true);
      const wires = []; for (let i = 0; i < 5; i++) for (const s of [-1.6, 1.6]) for (const y of [6.2, 7.4]) { const a = towers[i].localToWorld(V(s, y, 0)), b = towers[i + 1].localToWorld(V(s, y, 0)); group.updateMatrixWorld(); const c = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(b, .5).add(V(0, -.8, 0)), b); const w = new THREE.Mesh(new THREE.TubeGeometry(c, 30, .015, 5), M.dark()); group.add(w); wires.push(c); }
      const sparks = wires.slice(0, 8).map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), M.glow(0x8fd0ff, 8)); group.add(m); return m; });
      group.add(point(0x6aa0ff, 4, V(0, 9, 4), 40)); const moon = new THREE.DirectionalLight(0x9ab0d0, .6); moon.position.set(-5, 10, 8); group.add(moon);
      const gauge = tag('<div style="text-align:center;font-family:Lalezar;line-height:1"><div class="v" style="font-size:150px;color:#fff;text-shadow:0 0 40px #3aa0ff">200</div><div class="u" style="font-family:Cairo;font-weight:900;font-size:50px;color:#8fd0ff">ميجاوات</div><div class="w" style="font-family:Cairo;font-weight:900;font-size:36px;color:#ccc">اللي كان عندهم</div></div>');
      return (lt, T) => {
        sparks.forEach((m, i) => { m.position.copy(wires[i].getPoint(((lt * .35 + i * .13) % 1))); });
        group.children.forEach(c => { if (c.isPointLight) c.intensity = 3 + (Math.sin(lt * 23) > .85 ? 6 : 0); });
        camMove(lt / 8, V(-10, 2.5, 12), V(2, 4, 10), V(-4, 5, -3), V(4, 6, -10), 40);
        const p = clamp((T - CUE['2:power'] - 4.5) / 2); const val = p <= 0 ? 200 : Math.round(lerp(200, 2000, ease.inOut(p)));
        gauge.querySelector('.v').textContent = val >= 1000 ? (val / 1000).toFixed(val === 2000 ? 0 : 1) : val; gauge.querySelector('.u').textContent = val >= 1000 ? 'جيجاوات' : 'ميجاوات';
        gauge.querySelector('.w').textContent = p > .5 ? 'اللي محتاجينه' : 'اللي كان عندهم'; scr(gauge, 960, 330, clamp((lt - 2) / .4));
      };
    }
  };
  S['2:x10'] = {
    key: '<span style="direction:ltr;display:inline-block">×10</span> طاقة', keyTop: 80,
    build({ group }) {
      studio(group, 0x0a0b0e); const tw = [], glows = [];
      for (let i = 0; i < 10; i++) { const c = coolingTower(); c.position.set((i - 4.5) * 2.6, 0, -Math.abs(i - 4.5) * .6); group.add(c); tw.push(c); const gl = new THREE.Mesh(new THREE.CircleGeometry(.95, 32), M.glow(0xffb347, 0)); gl.rotation.x = -PI / 2; gl.position.set(c.position.x, 3.21, c.position.z); group.add(gl); glows.push(gl); }
      const steam = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3000 * 3), 3)), new THREE.PointsMaterial({ color: 0xcfd6de, size: .25, transparent: true, opacity: .25, depthWrite: false })); group.add(steam);
      const [s1, t1] = spot(0xffe7c4, 600, V(-6, 12, 10), V(0, 0, 0), .7); group.add(s1, t1); scene_bg(group);
      return (lt) => {
        const pos = steam.geometry.attributes.position.array; const r = rand(99);
        for (let i = 0; i < 3000; i++) { const tIdx = i % 10, on = clamp((lt - tIdx * .25) / .3); const ph = (r() + lt * .25) % 1; pos[i * 3] = tw[tIdx].position.x + (r() - .5) * (.8 + ph * 2); pos[i * 3 + 1] = on > 0 ? 3.3 + ph * 4 : -50; pos[i * 3 + 2] = tw[tIdx].position.z + (r() - .5) * (.8 + ph * 2); }
        steam.geometry.attributes.position.needsUpdate = true;
        glows.forEach((g, i) => g.material.emissiveIntensity = 3 * clamp((lt - i * .25) / .3));
        camMove(lt / 4, V(0, 3, 17), V(0, 6, 14), V(0, 2, 0), V(0, 2.5, 0), 40);
      };
    }
  };

  // ═════════════ 3 lock ═════════════
  S['3:musk'] = {
    key: '<span style="color:#ff6a5a">إشاعة</span> من إيلون ماسك', keyTop: 70, keyAt: .8,
    build({ group }) {
      const phone = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, .3), new THREE.MeshPhysicalMaterial({ color: 0x15161a, metalness: .8, roughness: .25, clearcoat: 1 })); phone.add(body);
      const card = postCard('إيلون ماسك', '@ منصة X', 'معمل ذكاء اصطناعي\nيمكن يكون كسر\nتشفير البنوك RSA؟!', 2.95); card.position.z = .17; phone.add(card); shadowAll(phone); group.add(phone);
      studio(group, 0x0a0a0d, -3.4); scene_bg(group);
      const bubbles = Array.from({ length: 14 }, (_, i) => { const r = rand(i + 50); const m = new THREE.Mesh(new THREE.CircleGeometry(.22, 32), M.glow(i % 3 ? 0xff3a5a : 0x3aa0ff, 2.5)); m.userData = { x: (r() - .5) * 8, y: (r() - .5) * 5, d: r() * 4 }; group.add(m); return m; });
      const [s1, t1] = spot(0xffffff, 500, V(3, 5, 7), V(0, 0, 0), .5); group.add(s1, t1); group.add(point(0x3a7aff, 5, V(-4, 2, -2)));
      return (lt) => { phone.rotation.y = lerp(.7, -.12, ease.out(lt / 2.5)); phone.rotation.x = -.05; bubbles.forEach(b => { const q = clamp((lt - b.userData.d) / .4); b.scale.setScalar(ease.back(q) * (1 + Math.sin(lt * 4 + b.userData.d) * .1)); b.position.set(b.userData.x, b.userData.y + lt * .15, -1.2); }); camMove(lt / 8, V(0, 0, 11), V(0, .3, 8.6), V(0, 0, 0), V(0, .3, 0), 34); };
    }
  };
  S['3:nope'] = {
    key: 'ما حصلش… <span style="color:#FFD36B">بس اللي حصل أغرب</span>', keyTop: 80, keyAt: 2.2,
    build({ group }) {
      const phone = new THREE.Group(); phone.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, .3), new THREE.MeshPhysicalMaterial({ color: 0x15161a, metalness: .8, roughness: .25, clearcoat: 1 })));
      const card = postCard('إيلون ماسك', '@ منصة X', 'معمل ذكاء اصطناعي\nيمكن يكون كسر\nتشفير البنوك RSA؟!', 2.95); card.position.z = .17; phone.add(card); phone.rotation.y = -.12; shadowAll(phone); group.add(phone);
      const st = stamp('إشاعة'); st.position.set(0, .2, .35); st.rotation.z = -.25; group.add(st); studio(group, 0x0a0a0d, -3.4);
      const [s1, t1] = spot(0xffffff, 500, V(3, 5, 7), V(0, 0, 0), .5); group.add(s1, t1);
      return (lt) => { const p = clamp((lt - .3) / .25); st.scale.setScalar(lerp(3, 1, ease.out(p))); st.material.opacity = p; const sh = p > 0 && p < 1 ? 0 : (lt > .55 && lt < .8 ? Math.sin(lt * 90) * .06 : 0); camera.position.set(sh, .3, 8.6); camera.lookAt(0, .3, 0); fov(34); };
    }
  };
  S['3:vault'] = {
    key: '<span class="pillx">RSA</span><small>القفل اللي بيحمي فلوسك</small>', keyTop: 70, keyDur: 4,
    build({ group, tag }) {
      const v = vaultDoor(); group.add(v);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 20), new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: .8, metalness: .2 })); wall.position.z = -.75; group.add(wall);
      studio(group, 0x111318, -3.3);
      const [s1, t1] = spot(0xfff1d6, 160, V(-3, 5, 8), V(0, 0, 0), .45); group.add(s1, t1); group.add(point(0x5aa0ff, 3, V(5, -2, 4), 14));
      const eq = tag('<div style="font-family:Lalezar;font-size:96px;direction:ltr;text-shadow:0 6px 30px #000"><span style="color:#FFD36B">?</span> × <span style="color:#FFD36B">?</span> = 8 461 027 913 …</div>');
      return (lt) => { v.userData.wheel.rotation.z = Math.sin(lt * .8) * .6; v.userData.dial.rotation.y = lt * .8; camMove(lt / 10, V(3, .6, 12), V(-.8, .2, 9), V(0, 0, 0), V(.3, .2, 0), 34, 32); scr(eq, 960, 520, clamp((lt - 4.5) / .4)); };
    }
  };
  S['3:digits'] = {
    key: 'ملايين <span style="color:#FFD36B">السنين</span>', keyTop: 80,
    build({ group, tag }) {
      const tex = canvasTex(2048, 1024, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.font = '700 46px monospace'; const r = rand(17); for (let y = 40; y < h; y += 52) { let s = ''; for (let i = 0; i < 80; i++) s += Math.floor(r() * 10); c.fillStyle = `rgba(${120 + r() * 100},${200 + r() * 55},255,${.4 + r() * .6})`; c.fillText(s, 10, y); } });
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(24, 12), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0x9fd8ff })); wall.position.z = -2; group.add(wall);
      const pc = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.8, 2.8), new THREE.MeshPhysicalMaterial({ color: 0x1a1c22, metalness: .7, roughness: .3, clearcoat: .7 })); pc.position.set(0, -1.4, 1); group.add(pc); studio(group, 0x050608, -2.8);
      const led = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, .02), M.glow(0x37d67a, 4)); led.position.set(0, -.3, 2.41); group.add(led);
      const ctr = tag('<div style="font-family:Lalezar;font-size:120px;direction:ltr;color:#fff;text-shadow:0 0 40px #3aa0ff"><span class="y">0</span> <span style="font-family:Cairo;font-weight:900;font-size:48px">سنة</span></div>');
      group.add(point(0x3aa0ff, 6, V(0, 0, 4), 14));
      return (lt) => { tex.offset.y = lt * .4; tex.offset.x = lt * .05; led.material.emissiveIntensity = Math.sin(lt * 30) > 0 ? 5 : .5; camMove(lt / 4.2, V(0, 0, 9), V(0, -.4, 7), V(0, 0, 0), V(0, -.6, 0), 40); ctr.querySelector('.y').textContent = Math.round(Math.pow(10, 1 + 5.3 * ease.in(clamp(lt / 3.8)))).toLocaleString('en-US'); scr(ctr, 960, 560, clamp(lt / .3)); };
    }
  };
  function quantumChandelier() {
    const g = new THREE.Group(); const gold = M.gold(); const tiers = [2.2, 1.7, 1.25, .85, .5];
    tiers.forEach((r, i) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .12, 64), gold); d.position.y = -i * 1.1; g.add(d);
      for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2, rr = r * .78; if (i < tiers.length - 1) { const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(Math.cos(a) * rr, -i * 1.1, Math.sin(a) * rr), V(Math.cos(a + .3) * rr * .9, -i * 1.1 - .55, Math.sin(a + .3) * rr * .9), V(Math.cos(a + .5) * tiers[i + 1] * .7, -(i + 1) * 1.1, Math.sin(a + .5) * tiers[i + 1] * .7)]), 16, .025, 6), M.brass()); g.add(c); } } });
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 4.4, 12), gold); const a = i / 3 * PI * 2; r.position.set(Math.cos(a) * 1.9, -2.2, Math.sin(a) * 1.9); g.add(r); }
    const qpu = new THREE.Mesh(new THREE.BoxGeometry(.5, .12, .5), M.glow(0x6fe3ff, 5)); qpu.position.y = -4.6; g.add(qpu);
    return shadowAll(g);
  }
  S['3:quantum'] = {
    key: 'الكمبيوتر <span style="color:#6fe3ff">الكمّي</span>', keyTop: 70,
    build({ group, tag }) {
      const q = quantumChandelier(); q.position.y = 3.2; group.add(q); studio(group, 0x050608, -2.5);
      const mist = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 2500 }, (_, i) => { const r = rand(i + 9); const a = r() * 6.28, d = r() * 3; return [Math.cos(a) * d, -2.3 + r() * .8, Math.sin(a) * d]; }).flat(), 3)), new THREE.PointsMaterial({ color: 0xbfefff, size: .06, transparent: true, opacity: .35, depthWrite: false })); group.add(mist);
      const [s1, t1] = spot(0xfff2dc, 500, V(-4, 8, 6), V(0, 1, 0), .5); group.add(s1, t1); group.add(point(0x6fe3ff, 10, V(0, -1.6, 0), 8));
      const days = tag('<span class="pillx" style="border-color:#6fe3ff;font-size:60px">ملايين السنين ← <b>أيام</b></span>');
      return (lt) => { q.rotation.y = lt * .25; mist.rotation.y = -lt * .05; camMove(lt / 6.5, V(0, -1.5, 7), V(2.5, 1.5, 7.5), V(0, 0, 0), V(0, 1.5, 0), 36); scr(days, 960, 820, clamp((lt - 3.8) / .4)); };
    }
  };
  S['3:lattice'] = {
    build({ group, tag }) {
      const L = latticeModel(5, .85); group.add(L); studio(group, 0x050608, -2.6); scene_bg(group);
      const win = new THREE.Group(); const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, .05), M.dark()); win.add(frame); const scr2 = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 2.05), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(1100, 680, (c, w, h) => { c.fillStyle = '#e9ecf1'; c.fillRect(0, 0, w, h); c.fillStyle = '#d6dae2'; c.fillRect(0, 0, w, 90); ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { c.fillStyle = col; c.beginPath(); c.arc(40 + i * 40, 45, 13, 0, 7); c.fill(); }); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(200, 22, 700, 46, 23); c.fill(); c.fillStyle = '#1a7f37'; c.font = '700 30px Cairo'; c.fillText('🔒  ML-KEM', 230, 55); c.fillStyle = '#222'; c.font = '900 80px Cairo'; c.textAlign = 'center'; c.fillText('Chrome', w / 2, 300); c.font = '700 54px Cairo'; c.fillText('شغال بيه بقاله حوالي سنتين', w / 2, 430); }) })); scr2.position.z = .03; win.add(scr2); win.position.set(3.6, .6, 0); win.rotation.y = -.4; group.add(win);
      group.add(point(0x6fd3ff, 8, V(0, 2, 3), 12)); const [s1, t1] = spot(0xffffff, 300, V(-4, 6, 5), V(0, 0, 0), .5); group.add(s1, t1);
      const nm = tag('<span class="pillx" style="border-color:#6fd3ff;font-size:70px">ML-KEM</span>');
      return (lt) => { L.rotation.y = lt * .25; L.rotation.x = .25; const p = clamp((lt - 5) / .6); win.scale.setScalar(Math.max(.001, ease.back(p))); camMove(lt / 9.4, V(-1, 1, 8), V(1, .8, 7), V(0, 0, 0), V(1.2, .2, 0), 36); scr(nm, 960, 240, clamp((lt - .6) / .4)); };
    }
  };
  S['3:claude'] = {
    key: 'Claude <small>ساعد العلماء يلاقوا نقطة ضعف</small>', keyTop: 60, keyAt: 1.6,
    build({ group }) {
      const L = latticeModel(5, .85); group.add(L); studio(group, 0x050608, -2.6); scene_bg(group);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(.45, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xd97757, emissive: 0xd97757, emissiveIntensity: 1.6, roughness: .2, clearcoat: 1 })); group.add(orb);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(.7, .02, 8, 64), M.glow(0xffb08a, 3)); group.add(halo);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(.9, 3, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb08a, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); group.add(beam);
      const ol = point(0xd97757, 8, V(0, 0, 0), 8); group.add(ol);
      const target = L.userData.nodes[62]; const redM = M.glow(0xff2a1a, 6);
      const cracks = new THREE.Group(); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(Math.cos(a) * .2, Math.sin(a) * .2, .05), V(Math.cos(a + .3) * .42, Math.sin(a + .3) * .42, 0)]), 12, .012, 5), redM); cracks.add(c); } group.add(cracks);
      return (lt) => {
        L.rotation.set(.25, 1.2 + lt * .08, 0); L.updateMatrixWorld(); const tp = target.getWorldPosition(V(0, 0, 0));
        const op = V(Math.sin(lt * .9) * 1.6 + 1.5, 2.2 + Math.sin(lt * 1.3) * .3, 2.4); orb.position.copy(op); halo.position.copy(op); halo.rotation.set(lt * 2, lt, 0);
        beam.position.copy(op.clone().lerp(tp, .5)); beam.lookAt(tp); beam.rotateX(PI / 2); beam.scale.set(.3, op.distanceTo(tp) / 3, .3); ol.position.copy(op);
        const hit = clamp((lt - 3) / .6); target.material = hit > 0 ? redM : L.userData.nodeM; target.scale.setScalar(1 + hit * .8); cracks.position.copy(tp); cracks.lookAt(camera.position); cracks.scale.setScalar(ease.out(hit));
        camMove(lt / 7.2, V(4, 2.5, 7), V(2, 1.2, 5), V(0, 0, 0), tp, 36);
      };
    }
  };
  S['3:calm'] = {
    key: 'اهدى… <span style="color:#37d67a">تليفونك في أمان</span>', keyTop: 70, keyAt: 1,
    build({ group, tag }) {
      const big = latticeModel(6, 3.2); big.position.set(0, 6, -26); group.add(big); scene_bg(group);
      const phone = new THREE.Group(); phone.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.8, .14), new THREE.MeshPhysicalMaterial({ color: 0x15161a, metalness: .8, roughness: .25, clearcoat: 1 })));
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 2.6), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(400, 800, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d3b2a'); g.addColorStop(1, '#06140f'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = '#37d67a'; c.font = '200px "Noto Color Emoji"'; c.textAlign = 'center'; c.fillText('🛡️', w / 2, 420); c.font = '900 56px Cairo'; c.fillText('في أمان', w / 2, 560); }) })); sc.position.z = .075; phone.add(sc); shadowAll(phone); group.add(phone);
      group.add(point(0x37d67a, 5, V(0, 0, 2), 6)); group.add(point(0x6fd3ff, 6, V(0, 6, -18), 30)); studio(group, 0x050608, -1.6);
      const lbl = tag('<span class="pillx" style="border-color:#6fd3ff">بيشتغل بس على أقفال أكبر بكتير جدًا</span>');
      return (lt) => { phone.rotation.y = Math.sin(lt * .8) * .3; phone.position.y = Math.sin(lt * 1.2) * .05; big.rotation.y = lt * .05; camMove(lt / 7.3, V(0, .2, 3.6), V(0, 1.5, 9), V(0, 0, 0), V(0, 2.5, -10), 40, 46); placeTag(lbl, V(0, 13, -26), clamp((lt - 2.5) / .4)); };
    }
  };
  S['3:delay'] = {
    key: 'تأجيل <span style="color:#FFD36B">٦ أسابيع</span> على الأقل<small>عشان الأمان</small>', keyTop: 70, keyAt: 4.5,
    build({ group }) {
      studio(group, 0x07080b); const orb = new THREE.Mesh(new THREE.SphereGeometry(.8, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xd97757, emissive: 0xd97757, emissiveIntensity: 1.2, roughness: .2, clearcoat: 1 })); orb.position.y = 1.6; group.add(orb);
      const cage = new THREE.Group(); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; const b = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 3.4, 8), M.steel()); b.position.set(Math.cos(a) * 1.5, 1.7, Math.sin(a) * 1.5); cage.add(b); } for (const y of [0, 3.4]) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.5, .06, 12, 64), M.steel()); r.rotation.x = PI / 2; r.position.y = y; cage.add(r); } shadowAll(cage); group.add(cage);
      const pause = new THREE.Group(); for (const x of [-.35, .35]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.4, 1.4, .25), M.glow(0xffd36b, 2)); b.position.x = x; pause.add(b); } pause.position.set(0, 1.7, 1.9); group.add(pause);
      group.add(point(0xd97757, 6, V(0, 1.6, 0), 8)); const [s1, t1] = spot(0xffffff, 400, V(3, 8, 6), V(0, 1, 0), .5); group.add(s1, t1);
      return (lt) => { orb.material.emissiveIntensity = 1 + Math.sin(lt * 2) * .4; cage.rotation.y = lt * .1; const p = clamp((lt - 4.5) / .5); pause.scale.setScalar(Math.max(.001, ease.back(p))); camMove(lt / 12, V(0, 2.5, 8), V(0, 2, 6), V(0, 1.6, 0), V(0, 1.7, 0), 36); };
    }
  };

  // ═════════════ 4 spain ═════════════
  S['4:spain'] = {
    key: 'اللغز <span style="color:#FFD36B">٣</span>: إسبانيا', keyTop: 80,
    build({ group }) {
      const gl = globe(); group.add(gl); scene_bg(group); group.add(point(0xffffff, 6, V(5, 3, 6), 30));
      const fl = clothFlag('es', 1.2, .8); group.add(fl);
      return (lt) => { const r = latlonRot(-3.7, 40.4); gl.rotation.y = lerp(r.y + 1.2, r.y, ease.out(lt / 2)); gl.rotation.x = r.x * .9; fl.position.set(0, 1.6, 1.4); fl.userData.wave(lt, .08); camMove(lt / 2.7, V(0, 0, 9), V(0, .5, 5.5), V(0, 0, 0), V(0, .8, 0), 34); };
    }
  };
  S['4:seats'] = {
    build({ group, tag }) {
      studio(group, 0x0a0b0e); const N = 350; const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .11, .08, 16), new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: .8 }), N); im.castShadow = true; group.add(im);
      const rows = 12, pos = []; let k = 0; for (let r = 0; r < rows; r++) { const R = 2.2 + r * .33, n = Math.round(PI * R / .3); for (let i = 0; i < n && pos.length < N; i++) { const a = PI - i / (n - 1) * PI; pos.push([Math.cos(a) * R, Math.sin(a) * R, r, a]); } }
      pos.sort((a, b) => b[3] - a[3]);
      // left→right: PSOE red, Sumar, others, PP blue, Vox green
      const col = i => i < 116 ? 0xe0302a : i < 150 ? 0xd14a8a : i < 166 ? 0x9aa0a8 : i < 302 ? 0x1f6fd6 : 0x5fae2e;
      const sorted = pos.map(p => p);
      sorted.forEach((p, i) => { im.setColorAt(i, new THREE.Color(col(i))); });
      const [s1, t1] = spot(0xffffff, 600, V(0, 12, 6), V(0, 0, -2), .6); group.add(s1, t1);
      const res = tag('<div style="text-align:center;font-family:Lalezar;line-height:1.1;text-shadow:0 6px 30px #000"><span style="font-size:130px;color:#5aa0ff">184</span><div style="font-family:Cairo;font-weight:900;font-size:44px">الحزب الشعبي + فوكس <span style="color:#aaa">(الأغلبية 176)</span></div></div>');
      const d = tag('<span class="pillx">٢٩ نوفمبر</span>');
      return (lt) => {
        sorted.forEach(([x, z], i) => { const p = ease.back(clamp((lt - .3 - i * .006) / .35)); D.position.set(x, .04 + (1 - p) * 1.2, -z + 2); D.rotation.set(0, 0, 0); D.scale.setScalar(Math.max(.001, p)); D.updateMatrix(); im.setMatrixAt(i, D.matrix); });
        im.instanceMatrix.needsUpdate = true; camMove(lt / 7, V(0, 7, 6), V(0, 4.5, 5), V(0, 0, -1.5), V(0, 0, -1.5), 40);
        scr(res, 960, 330, clamp((lt - 3.2) / .4)); scr(d, 960, 180, clamp(lt / .4));
      };
    }
  };
  S['4:cheer'] = {
    build({ group }) {
      const a = postCard('جدعون ساعر', 'وزير خارجية الكيان', 'مبروك… العلاقات\nهترجع تاني', 3.6), b = postCard('دونالد ترامب', 'Truth Social', 'خبر رائع!\nإسبانيا هترجع عظيمة', 3.6);
      a.position.set(-2.1, .6, 0); a.rotation.y = .25; b.position.set(2.1, -.2, .4); b.rotation.y = -.25; group.add(a, b); shadowAll(group);
      const N = 500, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(.08, .14), new THREE.MeshStandardMaterial({ color: 0xE8C46A, metalness: 1, roughness: .3, side: THREE.DoubleSide }), N); group.add(conf); const r = rand(66); const cd = Array.from({ length: N }, () => [(r() - .5) * 12, r() * 6, (r() - .5) * 4, r() * 6, r() * 6]);
      studio(group, 0x0a0a0d, -3); const [s1, t1] = spot(0xffffff, 500, V(0, 6, 8), V(0, 0, 0), .6); group.add(s1, t1);
      return (lt) => { a.position.y = .6 + Math.sin(lt) * .06; b.position.y = -.2 + Math.cos(lt) * .06; const pa = ease.back(clamp(lt / .5)), pb = ease.back(clamp((lt - 2.8) / .5)); a.scale.setScalar(Math.max(.001, pa)); b.scale.setScalar(Math.max(.001, pb));
        cd.forEach(([x, y, z, ra, rb], i) => { D.position.set(x + Math.sin(lt + ra) * .3, 4 - ((y + lt * 1.2) % 7), z); D.rotation.set(ra + lt * 3, rb + lt * 2, 0); D.scale.setScalar(1); D.updateMatrix(); conf.setMatrixAt(i, D.matrix); }); conf.instanceMatrix.needsUpdate = true;
        camMove(lt / 7.2, V(0, .3, 9.5), V(0, .2, 8), V(0, .2, 0), V(0, .2, 0), 36); };
    }
  };
  S['4:why'] = { key: 'ليه <span style="color:#FFD36B">الفرحة</span> دي؟', keyTop: 90, keyDur: 2.2,
    build({ group, tag }) {
      // port scene; also used by ships (continue)
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 60, 60), new THREE.MeshPhysicalMaterial({ color: 0x0a2233, roughness: .15, metalness: .2, clearcoat: 1 })); sea.rotation.x = -PI / 2; group.add(sea); const sp = sea.geometry.attributes.position.array.slice();
      const dock = new THREE.Mesh(new THREE.BoxGeometry(30, 1, 6), M.matte(0x5a5d63)); dock.position.set(0, .3, 6); dock.receiveShadow = true; group.add(dock);
      const r = rand(7); for (let i = 0; i < 24; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.8, .8, .8), M.matte([0xb3261e, 0x1f6fd6, 0xd9a21a, 0x3a8a3a][i % 4])); c.position.set(-10 + (i % 8) * 2, 1.2 + Math.floor(i / 8) * .82, 5 + (r() - .5)); c.castShadow = true; group.add(c); }
      const crane = new THREE.Group(); const cm = M.matte(0xd9a21a); const leg = new THREE.Mesh(new THREE.BoxGeometry(.3, 7, .3), cm); leg.position.y = 3.5; crane.add(leg); const boom = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, 9), cm); boom.position.set(0, 7, -3); crane.add(boom); crane.position.set(8, .8, 6); shadowAll(crane); group.add(crane);
      const ship = new THREE.Group(); const hull = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 2.6), M.matte(0x2a2d33)); hull.position.y = .5; ship.add(hull); const hb = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.6, 3), M.matte(0x2a2d33)); hb.rotation.set(PI / 2, 0, 0); hb.scale.set(1, 1, .6); hb.position.set(6.4, .5, 0); ship.add(hb);
      for (let i = 0; i < 10; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(1, .7, 2.2), M.matte(0x55606a)); c.position.set(-4.5 + i * 1, 1.65, 0); ship.add(c); } const br = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 2), M.matte(0xe8e8e8)); br.position.set(-5, 2.2, 0); ship.add(br); shadowAll(ship); group.add(ship);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.25, .25, 10), new THREE.MeshStandardMaterial({ map: canvasTex(64, 512, (c, w, h) => { for (let y = 0; y < h; y += 64) { c.fillStyle = (y / 64) % 2 ? '#fff' : '#d01010'; c.fillRect(0, y, w, 64); } }) })); bar.geometry.translate(0, 0, -5); bar.position.set(-6, 1.6, 3.2); group.add(bar);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.25, 16, 12), M.glow(0xff2020, 0)); lamp.position.set(-6, 2.2, 3.2); group.add(lamp);
      const sun = new THREE.DirectionalLight(0xffd2a0, 2.2); sun.position.set(-20, 12, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 }); group.add(sun);
      const no = tag('<span class="pillx" style="border-color:#ff4a3a;font-size:60px">⛔ ممنوع سفن السلاح</span>');
      return (lt, T) => {
        scene_sky(); const p = sea.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 3) p[i + 2] = Math.sin(sp[i] * .4 + lt * 1.2) * .08 + Math.cos(sp[i + 1] * .5 + lt) * .06; sea.geometry.attributes.position.needsUpdate = true; sea.geometry.computeVertexNormals();
        const ts = T - CUE['4:ships']; ship.position.set(lerp(-26, -14, ease.out(clamp((ts + 2) / 4))), .2 + Math.sin(lt) * .05, -2);
        bar.rotation.y = lerp(-PI / 2, 0, ease.inOut(clamp((ts - .6) / .8))); lamp.material.emissiveIntensity = ts > 1 ? (Math.sin(lt * 8) > 0 ? 6 : .3) : 0;
        if (ts < 0) camMove(lt / 2.2, V(-2, 6, 18), V(-4, 5, 16), V(-4, 1, 0), V(-6, 1, 0), 40); else camMove(clamp(ts / 2.8), V(-4, 5, 16), V(-2, 3, 12), V(-6, 1, 0), V(-10, 1, 0), 40);
        scr(no, 960, 300, clamp((ts - 1) / .4));
      };
    }
  };
  S['4:ships'] = { continue: true };
  function scene_sky() { k.scene.background.set(0x1a2a3e); k.scene.fog.density = .012; }
  S['4:nato'] = {
    key: 'رفض يزوّد إنفاق <span style="color:#5aa0ff">الناتو</span>', keyTop: 80,
    build({ group, tag }) {
      studio(group, 0x0a0b0e); const stacks = []; const coinG = new THREE.CylinderGeometry(.5, .5, .1, 48), gm = M.gold();
      for (let s = 0; s < 5; s++) { const st = new THREE.Group(); for (let i = 0; i < 6 + s * 3; i++) { const c = new THREE.Mesh(coinG, gm); c.position.y = .05 + i * .105; c.rotation.y = i; st.add(c); } st.position.set((s - 2) * 1.3, 0, 0); shadowAll(st); group.add(st); stacks.push(st); }
      const x = stamp('✗ لأ', '#e0302a'); x.position.set(0, 1.4, 1.2); group.add(x);
      const [s1, t1] = spot(0xffe7c4, 600, V(-3, 8, 6), V(0, 0, 0), .5); group.add(s1, t1);
      return (lt) => { stacks.forEach((s, i) => s.scale.y = Math.max(.001, ease.out(clamp((lt - i * .15) / .5)))); const p = clamp((lt - 1.8) / .25); x.scale.setScalar(lerp(3, 1, ease.out(p))); x.material.opacity = p; camMove(lt / 3.5, V(0, 3, 8), V(0, 2.5, 6.5), V(0, .8, 0), V(0, .9, 0), 36); };
    }
  };
  S['4:iran'] = {
    key: 'رفض يفتح <span style="color:#FFD36B">قواعده وسماه</span>', keyTop: 80,
    build({ group }) {
      const ground = floor(0x1d1f22); group.add(ground); const rw = new THREE.Mesh(new THREE.PlaneGeometry(6, 60), new THREE.MeshStandardMaterial({ map: canvasTex(128, 1024, (c, w, h) => { c.fillStyle = '#2a2c30'; c.fillRect(0, 0, w, h); c.fillStyle = '#eee'; for (let y = 0; y < h; y += 80) c.fillRect(w / 2 - 3, y, 6, 40); }), roughness: .7 })); rw.rotation.x = -PI / 2; rw.position.y = .01; group.add(rw);
      const jet = () => { const j = new THREE.Group(); const m = M.matte(0x7b838c); const b = new THREE.Mesh(new THREE.ConeGeometry(.35, 4, 16), m); b.rotation.x = -PI / 2; j.add(b); const w = new THREE.Mesh(new THREE.BoxGeometry(3.2, .06, 1), m); w.position.z = .3; j.add(w); const t = new THREE.Mesh(new THREE.BoxGeometry(.06, .8, .6), m); t.position.set(0, .4, 1.6); j.add(t); return shadowAll(j); };
      const jets = [jet(), jet(), jet()]; jets.forEach((j, i) => { j.position.set((i - 1) * 4, .5, -6 - i * 2); group.add(j); });
      const gate = new THREE.Mesh(new THREE.BoxGeometry(8, .3, .3), new THREE.MeshStandardMaterial({ map: canvasTex(512, 32, (c, w, h) => { for (let x = 0; x < w; x += 64) { c.fillStyle = (x / 64) % 2 ? '#fff' : '#d01010'; c.fillRect(x, 0, 64, h); } }) })); gate.position.set(0, 1.4, 2); group.add(gate);
      const sun = new THREE.DirectionalLight(0xffcf9a, 2.5); sun.position.set(-10, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15 }); group.add(sun);
      return (lt) => { k.scene.background.set(0x2a1f1a); k.scene.fog.density = .02; gate.rotation.z = 0; camMove(lt / 3.7, V(3, 2.2, 9), V(-2, 1.8, 7), V(0, .8, -4), V(0, .8, -5), 40); };
    }
  };
  S['4:new'] = {
    key: 'فيخو: <span style="color:#5aa0ff">أقرب لواشنطن والكيان</span>', keyTop: 60, keyAt: .4,
    build({ group, tag }) {
      const tb = warTable(); group.add(tb); const [s1, t1] = spot(0xfff0d0, 600, V(2, 12, 6), V(0, 0, 0), .6); group.add(s1, t1);
      const mad = geoPos(-3.7, 40.4), west = geoPos(-12, 46), isr = geoPos(35, 31.8), gib = geoPos(-5.5, 35.9);
      const arc = (a, b, col) => { const c = new THREE.QuadraticBezierCurve3(a.clone().add(V(0, .1, 0)), a.clone().lerp(b, .5).add(V(0, 2.2, 0)), b.clone().add(V(0, .1, 0))); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 80, .035, 8), M.glow(col, 3)); m.geometry.setDrawRange(0, 0); group.add(m); return m; };
      const a1 = arc(mad, west.clone().add(V(-.3, 0, 0)), 0x5aa0ff), a2 = arc(mad, isr, 0x5aa0ff);
      const fl = clothFlag('es', .8, .55); fl.position.copy(mad).add(V(0, .9, 0)); group.add(fl);
      const fence = new THREE.Group(); for (let i = 0; i < 14; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.05, .5, .05), M.steel()); p.position.set(i * .12, .25, 0); fence.add(p); } const wire = new THREE.Mesh(new THREE.BoxGeometry(1.7, .03, .03), M.glow(0xff3a2a, 3)); wire.position.set(.8, .45, 0); fence.add(wire); fence.position.copy(gib).add(V(-.8, 0, .1)); group.add(fence);
      const w1 = tag('<span class="pillx">← واشنطن</span>'), w2 = tag('<span class="pillx">الكيان</span>'), w3 = tag('<span class="pillx" style="border-color:#ff4a3a">أباسكال: حدود المغرب مقفولة</span>');
      return (lt, T) => {
        [a1, a2].forEach((m, i) => { const p = clamp((lt - .6 - i * .8) / 1.4); m.geometry.setDrawRange(0, Math.floor(p * m.geometry.index.count / 3) * 3); }); fl.userData.wave(lt, .08);
        const f = clamp((lt - 4.5) / .8); fence.scale.y = Math.max(.001, ease.back(f));
        if (lt < 4.5) camMove(lt / 4.5, V(-4, 12, 9), V(0, 10, 8), mad, mad.clone().lerp(isr, .4), 40); else camMove(clamp((lt - 4.5) / 2), V(0, 10, 8), V(-5, 4, 6), mad.clone().lerp(isr, .4), gib, 40, 34);
        placeTag(w1, west.clone().add(V(.6, .8, 0)), clamp((lt - 1.6) / .4) * (1 - f)); placeTag(w2, isr.clone().add(V(0, .7, 0)), clamp((lt - 2.4) / .4) * (1 - f)); placeTag(w3, gib.clone().add(V(0, 1, 0)), f);
      };
    }
  };
  S['4:houses'] = {
    build({ group, tag }) {
      studio(group, 0x0e1014); const r = rand(12); const blds = [];
      for (let x = -7; x <= 7; x++) for (let z = -6; z <= 2; z++) { if (r() < .28) continue; const h = 1 + r() * 4; const b = new THREE.Mesh(new THREE.BoxGeometry(.8, h, .8), new THREE.MeshStandardMaterial({ color: 0xd9cdb8, roughness: .8, map: canvasTex(64, 256, (c, w, hh) => { c.fillStyle = '#d9cdb8'; c.fillRect(0, 0, w, hh); for (let y = 8; y < hh; y += 22) for (let xx = 6; xx < w; xx += 16) { c.fillStyle = r() < .3 ? '#ffd58a' : '#3a4048'; c.fillRect(xx, y, 9, 12); } }) })); b.position.set(x * 1.1, h / 2, z * 1.1); b.castShadow = b.receiveShadow = true; group.add(b); blds.push(b); }
      const holes = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.8, 1.5, .8), new THREE.MeshBasicMaterial({ color: 0xff3a2a, wireframe: true, transparent: true })); m.position.set((Math.floor(r() * 15) - 7) * 1.1, .75, (Math.floor(r() * 9) - 6) * 1.1); group.add(m); holes.push(m); }
      const sun = new THREE.DirectionalLight(0xffd2a0, 2.4); sun.position.set(-10, 14, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 }); group.add(sun);
      const ctr = tag('<div style="text-align:center;font-family:Lalezar;line-height:1.1;text-shadow:0 6px 30px #000"><span class="n" style="font-size:140px;color:#ff6a5a">0</span><div style="font-family:Cairo;font-weight:900;font-size:48px">شقة ناقصة</div></div>');
      return (lt) => { k.scene.background.set(0x1d2530); holes.forEach((h, i) => h.material.opacity = Math.sin(lt * 4 + i) > 0 ? 1 : .3); camMove(lt / 7, V(-9, 9, 12), V(6, 6, 10), V(0, 1, -2), V(0, 1, -2), 38); ctr.querySelector('.n').textContent = Math.round(750000 * ease.out(clamp((lt - .3) / 2.5))).toLocaleString('en-US'); scr(ctr, 960, 300, clamp(lt / .4)); };
    }
  };
  S['4:youth'] = {
    key: '<span style="color:#FFD36B">٢ من كل ٣</span> شباب<small>لسه في بيت أهاليهم</small>', keyTop: 60,
    build({ group }) {
      studio(group, 0x0e1014); const house = new THREE.Group(); const wm = M.matte(0xd9cdb8);
      const back = new THREE.Mesh(new THREE.BoxGeometry(5, 3, .2), wm); back.position.set(0, 1.5, -1.5); house.add(back); for (const x of [-2.5, 2.5]) { const s = new THREE.Mesh(new THREE.BoxGeometry(.2, 3, 3), wm); s.position.set(x, 1.5, 0); house.add(s); }
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 3.6, 1.6, 4, 1), M.matte(0xa0402a)); roof.rotation.y = PI / 4; roof.scale.set(1, 1, .7); roof.position.y = 3.8; house.add(roof); shadowAll(house); group.add(house);
      const ppl = [person(0xe08a3a), person(0xe08a3a), person(0x6c7380)]; ppl.forEach(p => { p.scale.setScalar(1.3); group.add(p); });
      const lamp = point(0xffc27a, 6, V(0, 2.4, 0), 8); group.add(lamp); const [s1, t1] = spot(0xffffff, 300, V(4, 8, 8), V(0, 1, 0), .6); group.add(s1, t1);
      return (lt) => { const p = ease.inOut(clamp((lt - .3) / 1.6)); ppl[0].position.set(lerp(-4.5, -1, p), 0, lerp(3, 0, p)); ppl[1].position.set(lerp(-3.5, 1, p), 0, lerp(3.5, 0, p)); ppl[2].position.set(4.2, 0, 2.5); camMove(lt / 2.8, V(0, 3, 10), V(0, 2.6, 8.5), V(0, 1.2, 0), V(0, 1.2, 0), 38); };
    }
  };
  S['4:train'] = {
    key: 'فساد… <span style="color:#ff6a5a">وكارثة قطارات</span>', keyTop: 70,
    build({ group }) {
      const g = floor(0x15171a); group.add(g); const rails = new THREE.Group(); for (const x of [-.7, .7]) { const r = new THREE.Mesh(new THREE.BoxGeometry(.1, .12, 80), M.steel()); r.position.set(x, .06, -20); rails.add(r); } for (let z = 0; z < 80; z += 1) { const s = new THREE.Mesh(new THREE.BoxGeometry(2, .08, .25), M.matte(0x4a3a2a)); s.position.set(0, .02, -z + 20); rails.add(s); } group.add(rails);
      const train = new THREE.Group(); const body = new THREE.Mesh(new THREE.CapsuleGeometry(1, 10, 8, 24), new THREE.MeshPhysicalMaterial({ color: 0xeeeeee, roughness: .2, clearcoat: 1 })); body.rotation.x = PI / 2; body.scale.set(1, 1, .9); body.position.y = 1.2; train.add(body); const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.05, .18, 11), M.matte(0xb3261e)); stripe.position.y = .9; train.add(stripe); const win = new THREE.Mesh(new THREE.BoxGeometry(2.04, .35, 9), new THREE.MeshPhysicalMaterial({ color: 0x0a1a2a, roughness: .05, clearcoat: 1 })); win.position.y = 1.55; train.add(win); shadowAll(train); train.position.z = -6; group.add(train);
      const alarm = point(0xff2020, 0, V(3, 3, 0), 20); group.add(alarm); const moon = new THREE.DirectionalLight(0x9ab0d0, .8); moon.position.set(-5, 10, 8); group.add(moon);
      return (lt) => { k.scene.background.set(0x0b0d12); alarm.intensity = Math.sin(lt * 7) > 0 ? 12 : 0; camMove(lt / 4.8, V(5, 2, 10), V(3.5, 1.6, 6), V(0, 1, -4), V(0, 1, -7), 40); };
    }
  };
  S['4:europe'] = {
    key: 'هل الموجة <span style="color:#FFD36B">هتكمّل</span>؟', keyTop: 70, keyAt: 3.2,
    build({ group, tag }) {
      studio(group, 0x0a0b0e, -2.6); const fls = ['fr', 'it', 'pl'].map((kf, i) => { const f = clothFlag(kf, 2.4, 1.6); f.position.set((i - 1) * 3.6 - 1.2, 1.4, 0); group.add(f); return f; });
      const names = ['فرنسا', 'إيطاليا', 'بولندا'].map(s => tag(`<span class="pillx">${s} ؟</span>`)); const [s1, t1] = spot(0xffffff, 600, V(0, 8, 8), V(0, 0, 0), .7); group.add(s1, t1); group.add(point(0x3a6aff, 4, V(0, 3, -4)));
      return (lt) => { fls.forEach((f, i) => { f.userData.wave(lt + i, .2); f.scale.setScalar(Math.max(.001, ease.back(clamp((lt - 1.6 - i * .5) / .5)))); }); camMove(lt / 7, V(0, 1.6, 12), V(0, 1.2, 10), V(0, 1, 0), V(0, 1, 0), 36); names.forEach((n, i) => placeTag(n, V((i - 1) * 3.6, -.6, 0), clamp((lt - 1.9 - i * .5) / .4))); };
    }
  };

  // ═════════════ 5 recap (chess) ═════════════
  S['5:r1'] = {
    build({ group, tag }) {
      group.add(chessBoard()); studio(group, 0x07080b, -.25);
      const king = chessPiece('king', true); king.scale.setScalar(1.6); king.position.set(0, 0, 0); group.add(king);
      const pawns = []; for (let i = 0; i < 5; i++) { const p = chessPiece(i % 2 ? 'rook' : 'pawn', false); p.position.set(-3.5 + i * 1.75, 0, 2.5); group.add(p); pawns.push(p); }
      const ch = chipModel(); ch.scale.setScalar(.16); ch.position.set(-2.5, .02, -1.5); group.add(ch);
      const lt2 = latticeModel(3, .35); lt2.position.set(0, .8, -2.6); group.add(lt2);
      const mini = new THREE.Group(); for (let i = 0; i < 40; i++) { const a = PI - i / 39 * PI; const s = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .05, 12), M.plastic(i < 13 ? 0xe0302a : i < 34 ? 0x1f6fd6 : 0x5fae2e)); s.position.set(Math.cos(a) * .7, .03, -Math.sin(a) * .7); mini.add(s); } mini.position.set(2.5, 0, -1.2); group.add(mini);
      const med = medallion(); med.scale.setScalar(1.4); med.position.set(0, 4.2, -6); group.add(med);
      const [s1, t1] = spot(0xffe7c4, 450, V(-3, 9, 6), V(0, 0, 0), .55); group.add(s1, t1); group.add(point(0x8b1e1e, 4, V(4, 3, -4)));
      const L = ['شرايح عملاقة جنبنا', 'ذكاء بيكتشف المستخبي', 'حلفاء بيتغيّروا'].map(s => tag(`<span class="pillx" style="font-size:42px">${s}</span>`));
      const P = [ch.position, lt2.position, mini.position];
      return (lt, T) => {
        const s = [CUE['5:r1'], CUE['5:r2'], CUE['5:r3']]; [ch, lt2, mini].forEach((o, i) => { const p = ease.back(clamp((T - s[i]) / .5)); o.visible = p > 0; o.scale.setScalar(Math.max(.001, p) * (i === 0 ? .16 : 1)); });
        lt2.rotation.y = lt * .5; med.rotation.y = Math.sin(lt * .4) * .2;
        const tl = T - CUE['5:lesson']; const fall = clamp((tl - 7) / 1.2); king.rotation.z = ease.in(fall) * 1.45; king.position.x = fall * .9; king.position.y = Math.sin(fall * PI / 2) * .2;
        if (tl < 0) camMove(clamp(lt / 10.8), V(0, 6.5, 9), V(0, 5, 7), V(0, .4, -1), V(0, .4, -1.2), 38);
        else camMove(clamp(tl / 8), V(0, 5, 7), V(2.5, 1.2, 4), V(0, .4, -1.2), V(0, 1.4, 0), 38, 32);
        L.forEach((l, i) => placeTag(l, P[i].clone().add(V(0, 1.4, 0)), tl < 0 ? clamp((T - s[i]) / .4) : 0, .9));
      };
    }
  };
  ['5:r2', '5:r3'].forEach(k2 => S[k2] = { continue: true });
  S['5:lesson'] = { continue: true, key: '<span style="font-family:Amiri;font-size:76px">اللي يسيب التكنولوجيا في إيد غيره…<br><span style="color:#FFD36B">قراره مبقاش في إيده</span></span>', keyTop: 60, keyAt: 3 };

  // ═════════════ 6 outro ═════════════
  S['6:cta'] = {
    build({ group, tag }) {
      studio(group, 0x07080b, -2.2); const med = medallion(); med.position.set(0, .4, -2); group.add(med);
      const bub = new THREE.Group(); const bb = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), M.plastic(0xffffff)); bb.scale.set(1.6, 1, .5); bub.add(bb); const tail = new THREE.Mesh(new THREE.ConeGeometry(.3, .7, 24), M.plastic(0xffffff)); tail.position.set(-.9, -.9, 0); tail.rotation.z = .6; bub.add(tail);
      for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.15, 16, 12), M.matte(0x1a1d24)); d.position.set((i - 1) * .5, 0, .5); bub.add(d); } shadowAll(bub); group.add(bub);
      const book = new THREE.Group(); const cover = new THREE.MeshStandardMaterial({ map: canvasTex(600, 800, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1a2a6a'); g.addColorStop(1, '#0a0f24'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = '#E8C46A'; c.lineWidth = 8; c.strokeRect(30, 30, w - 60, h - 60); c.fillStyle = '#fff'; c.font = '900 84px Cairo'; c.textAlign = 'center'; c.fillText('كتاب', w / 2, 300); c.fillStyle = '#E8C46A'; c.font = '900 72px Cairo'; c.fillText('الذكاء', w / 2, 410); c.fillText('الاصطناعي', w / 2, 500); }), roughness: .5 });
      const bk = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, .35), [M.matte(0xeeeeee), M.matte(0x1a2a6a), M.matte(0xeeeeee), M.matte(0xeeeeee), cover, M.matte(0x1a2a6a)]); book.add(bk); shadowAll(book); group.add(book);
      const btn = new THREE.Group(); const bm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1, .4), new THREE.MeshPhysicalMaterial({ color: 0xd0201a, roughness: .25, clearcoat: 1 })); btn.add(bm); const bt = textPlane('اشترك', 2.6, { font: '900 150px Cairo', w: 1024, h: 260 }); bt.position.z = .21; btn.add(bt); shadowAll(btn); group.add(btn);
      const bell = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.5, 0], [.45, .1], [.4, .6], [.25, .9], [0, .95]].map(([x, y]) => new THREE.Vector2(x, y)), 32), M.gold()); bell.position.set(2.4, -.5, 0); group.add(bell);
      const nm = tag('<div style="text-align:center;text-shadow:0 6px 30px #000"><div style="font-family:Lalezar;font-size:110px">عدنان مجدي</div><div style="font-family:Amiri;font-size:70px;color:#FFD36B">ربنا يستر</div></div>');
      const [s1, t1] = spot(0xffe7c4, 330, V(-3, 7, 7), V(0, 0, 0), .6); group.add(s1, t1); group.add(point(0x8b1e1e, 4, V(4, 2, -4)));
      return (lt, T) => {
        const a = T - CUE['6:cta'], b = T - CUE['6:book'], c = T - CUE['6:sub'], d = T - CUE['6:bye'];
        const show = (o, t0, t1x) => { const p = ease.back(clamp(t0 / .5)) * (t1x < 0 ? 1 : 1 - clamp(t1x / .3)); o.scale.setScalar(Math.max(.001, p)); o.visible = p > .002; };
        bub.position.set(0, .6, 1.5); show(bub, a, b); bub.rotation.y = Math.sin(lt) * .2;
        book.position.set(0, .4, 1.5); show(book, b, c); book.rotation.y = -.4 + Math.sin(lt) * .2;
        btn.position.set(-.6, .2, 1.5); show(btn, c, d); bell.visible = btn.visible; bell.scale.copy(btn.scale); bell.rotation.z = c > 1 ? Math.sin(lt * 18) * .3 * Math.max(0, 1 - (c - 1) / 1.5) : 0;
        bm.material.color.set(c > .9 ? 0x666a70 : 0xd0201a); bm.scale.z = c > .7 && c < .9 ? .6 : 1;
        med.rotation.y = d > 0 ? lerp(0, PI * 2, ease.inOut(clamp(d / 2))) : Math.sin(lt * .5) * .2; med.position.z = d > 0 ? lerp(-2, 0, ease.out(clamp(d / 1.5))) : -2;
        camMove(lt / 14, V(0, 1, 8.5), V(0, .7, 7.5), V(0, .5, 0), V(0, .5, 0), 36);
        scr(nm, 960, 820, clamp((d - .6) / .5));
      };
    }
  };
  ['6:book', '6:sub', '6:bye'].forEach(k2 => S[k2] = { continue: true });
  return S;
}
