import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const W = 1080, H = 1920;
{ const f = new FontFace('Cairo', 'url(./fonts/Cairo.ttf)', { weight: '200 1000' }); await f.load(); document.fonts.add(f); }
const PI = Math.PI;
// ---------- math helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ss = (x) => x * x * (3 - 2 * x);
const sseg = (t, a, b) => ss(seg(t, a, b));
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const easeInOut = (x) => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const noise1 = (t, s = 0) => Math.sin(t * 13.1 + s) * .5 + Math.sin(t * 27.7 + s * 2.3) * .3 + Math.sin(t * 51.3 + s * 4.1) * .2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(38, W / H, 0.05, 400);
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
const renderPass = new RenderPass(new THREE.Scene(), camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.55, 0.55, 0.82);
composer.addPass(bloom); bloom.setSize(W / 2, H / 2);
composer.addPass(new OutputPass());

const out = document.createElement('canvas'); out.width = W; out.height = H;
const ctx = out.getContext('2d');

// ---------- materials ----------
const STD = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .6, metalness: 0, ...o });
const PHY = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .42, clearcoat: .55, clearcoatRoughness: .3, ...o });
const FONT = 'Cairo';

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); }
  return t;
}
function shadowy(m, cast = true, recv = true) { m.castShadow = cast; m.receiveShadow = recv; return m; }
function mesh(geo, mat, cast = true) { return shadowy(new THREE.Mesh(geo, mat), cast, true); }

// ---------- CHARACTER ----------
const geoCache = {};
const G = (key, fn) => geoCache[key] || (geoCache[key] = fn());
function makeChar(o) {
  const c = { o, baseY: 0.98 };
  const root = new THREE.Group(); c.root = root;
  const hips = new THREE.Group(); hips.position.y = c.baseY; root.add(hips); c.hips = hips;
  const spine = new THREE.Group(); hips.add(spine); c.spine = spine;
  const simple = !!o.simple;
  // pelvis
  const pelvis = mesh(G('pelvis', () => new THREE.SphereGeometry(.2, 20, 14)), o.pants); pelvis.scale.set(1.0, .55, .78); pelvis.position.y = .02; hips.add(pelvis);
  if (o.robe) {
    const pts = [[.40, -.94], [.36, -.7], [.29, -.35], [.24, -.05], [.22, .1], [.235, .32], [.245, .5], [.2, .6], [.09, .66]].map(p => new THREE.Vector2(p[0], p[1]));
    const robe = mesh(new THREE.LatheGeometry(pts, 32), o.suit); spine.add(robe); c.robe = robe;
    const sash = mesh(new THREE.TorusGeometry(.228, .035, 10, 32), o.sash); sash.rotation.x = PI / 2; sash.position.y = .12; spine.add(sash);
    const collar = mesh(new THREE.TorusGeometry(.115, .045, 10, 28), o.collar); collar.rotation.x = PI / 2; collar.position.y = .64; spine.add(collar);
    // gold chain
    const chain = mesh(new THREE.TorusGeometry(.2, .012, 6, 30, PI), o.gold); chain.position.set(0, .56, .05); chain.rotation.set(-.5, 0, PI); spine.add(chain);
    const medal = mesh(new THREE.CylinderGeometry(.04, .04, .012, 20), o.gold); medal.rotation.x = PI / 2 - .3; medal.position.set(0, .36, .2); spine.add(medal);
  } else {
    const torso = mesh(G('torso', () => new THREE.CapsuleGeometry(.205, .3, 8, 20)), o.suit); torso.scale.set(1.12, 1, .78); torso.position.y = .32; spine.add(torso);
    // shirt V + tie
    const vShape = new THREE.Shape(); vShape.moveTo(-.075, .62); vShape.lineTo(.075, .62); vShape.lineTo(0, .36); vShape.closePath();
    const shirt = mesh(new THREE.ShapeGeometry(vShape), o.shirt, false); shirt.position.z = .158; spine.add(shirt);
    const tShape = new THREE.Shape(); tShape.moveTo(-.022, .58); tShape.lineTo(.022, .58); tShape.lineTo(.035, .4); tShape.lineTo(0, .33); tShape.lineTo(-.035, .4); tShape.closePath();
    const tie = mesh(new THREE.ShapeGeometry(tShape), o.tie, false); tie.position.z = .162; spine.add(tie);
    const knot = mesh(new THREE.SphereGeometry(.026, 10, 8), o.tie); knot.position.set(0, .592, .158); spine.add(knot);
    if (!simple) {
      for (const y of [.27, .17]) { const b = mesh(new THREE.SphereGeometry(.014, 8, 6), STD(0x111111)); b.position.set(.0, y, .158); spine.add(b); }
      // lapels
      for (const s of [-1, 1]) {
        const ls = new THREE.Shape(); ls.moveTo(0, 0); ls.lineTo(s * .06, -.02); ls.lineTo(s * .005, -.22); ls.closePath();
        const lap = mesh(new THREE.ShapeGeometry(ls), o.lapel || o.suit, false); lap.position.set(s * .075, .62, .163); spine.add(lap);
      }
    }
    c.torso = torso;
  }
  const chest = new THREE.Group(); chest.position.y = .58; spine.add(chest); c.chest = chest;
  const neck = mesh(G('neck', () => new THREE.CylinderGeometry(.07, .08, .14, 14)), o.skin); neck.position.y = .06; chest.add(neck);
  // head
  const head = new THREE.Group(); head.position.y = .32; chest.add(head); c.head = head;
  const HR = o.headR || .25;
  const skull = mesh(G('skull' + HR, () => new THREE.SphereGeometry(HR, 40, 30)), o.skinP); skull.scale.set(1, 1.02, .97); head.add(skull);
  if (!o.faceless) {
    const eyeW = PHY(0xffffff, { roughness: .15, clearcoat: 1 });
    const pupM = PHY(o.iris || 0x2a1a10, { roughness: .1, clearcoat: 1 });
    c.eyes = [];
    for (const s of [-1, 1]) {
      const eg = new THREE.Group(); eg.position.set(s * .088 * HR / .25, .03, HR * .8); head.add(eg);
      const ew = mesh(G('eyew', () => new THREE.SphereGeometry(.058, 22, 16)), eyeW, false); ew.scale.set(1, 1.15, .7); eg.add(ew);
      const pup = new THREE.Group(); eg.add(pup);
      const pm = mesh(G('pup', () => new THREE.SphereGeometry(.03, 16, 12)), pupM, false); pm.position.z = .035; pm.scale.set(1, 1.15, .6); pup.add(pm);
      const hl = new THREE.Mesh(G('hl', () => new THREE.SphereGeometry(.0095, 8, 6)), new THREE.MeshBasicMaterial({ color: 0xffffff })); hl.position.set(.012, .016, .045); pup.add(hl);
      let lid = null;
      if (!simple) {
        lid = mesh(G('lid', () => new THREE.SphereGeometry(.063, 20, 10, 0, PI * 2, 0, PI / 2)), o.skinP, false); lid.scale.set(1.07, 1.2, .98); eg.add(lid);
      }
      const brow = mesh(G('brow', () => new RoundedBoxGeometry(.085, .02, .025, 2, .008)), o.browM || STD(0x1a120c), false);
      brow.position.set(s * .088 * HR / .25, .125, HR * .9); head.add(brow);
      c.eyes.push({ g: eg, pup, lid, brow, s });
    }
    // nose
    if (o.longNose) { const n = mesh(new THREE.ConeGeometry(.033, .1, 14), o.skinP); n.rotation.x = PI / 2 + .25; n.position.set(0, -.03, HR * .98); head.add(n); }
    else { const n = mesh(G('nose', () => new THREE.SphereGeometry(.034, 14, 10)), o.skinP); n.scale.set(1, .9, .9); n.position.set(0, -.035, HR * .97); head.add(n); }
    // mouth
    const mg = new THREE.Group(); mg.position.set(0, -.105, HR * .9); mg.rotation.x = -.38; head.add(mg);
    const mouth = mesh(G('mouth', () => new THREE.TorusGeometry(.055, .012, 8, 24, PI)), STD(0x4a1a1a, { roughness: .4 }), false);
    mg.add(mouth); c.mouth = mouth;
    // ears
    for (const s of [-1, 1]) { const e = mesh(G('ear', () => new THREE.SphereGeometry(.05, 12, 10)), o.skinP); e.scale.set(.45, 1, .8); e.position.set(s * HR * .98, .0, 0); head.add(e); }
  } else {
    // drone eyes
    for (const s of [-1, 1]) { const e = mesh(G('deye', () => new THREE.SphereGeometry(.03, 10, 8)), STD(0x111111, { roughness: .2 }), false); e.scale.set(1, 1.3, .6); e.position.set(s * .07, .03, HR * .95); head.add(e); }
  }
  // hair / hat
  if (o.hair) {
    const hair = mesh(new THREE.SphereGeometry(HR * 1.05, 32, 16, 0, PI * 2, 0, PI * .36), o.hair); hair.rotation.x = -.42; hair.position.y = .012; head.add(hair);
    const tuft = mesh(new THREE.SphereGeometry(.07, 12, 10), o.hair); tuft.scale.set(1.6, .7, 1); tuft.position.set(-.08, .23, .12); tuft.rotation.z = .4; head.add(tuft);
    const back = mesh(new THREE.SphereGeometry(HR * 1.03, 24, 14, PI * 1.2, PI * .6, PI * .2, PI * .4), o.hair); head.add(back);
  }
  if (o.hat) {
    const bob = mesh(new THREE.SphereGeometry(HR * 1.04, 28, 14, PI * 1.02, PI * .96, PI * .3, PI * .42), o.hairM); head.add(bob);
    const band = mesh(new THREE.CylinderGeometry(HR * 1.02, HR * 1.04, .1, 32), o.hat); band.position.y = .16; band.rotation.x = -.12; head.add(band);
    const top = mesh(new THREE.SphereGeometry(HR * 1.1, 32, 14, 0, PI * 2, 0, PI / 2), o.hat); top.scale.set(1.05, .55, 1.05); top.position.y = .2; top.rotation.x = -.12; head.add(top);
    const flap = mesh(new THREE.SphereGeometry(HR * .5, 16, 10), o.hat); flap.scale.set(.9, .35, 1); flap.position.set(0, .28, -.04); head.add(flap);
  }
  // bandage (hidden by default)
  if (o.bandage) {
    const bm = STD(0xf4f1ea, { roughness: .9 });
    const band = new THREE.Group(); head.add(band); for (const r of [.6, -.6]) { const pl = mesh(new RoundedBoxGeometry(.13, .04, .018, 2, .008), STD(0xe8c9a0, { roughness: .8 }), false); pl.rotation.z = r; band.add(pl); } band.position.set(.1, .14, .205); band.rotation.set(-.55, .4, 0);
    const patch = mesh(new RoundedBoxGeometry(.08, .03, .015, 2, .006), STD(0xe8c9a0, { roughness: .8 }), false); patch.position.set(-.13, -.06, .2); patch.rotation.set(-.1, -.55, .4); head.add(patch);
    const red = mesh(new THREE.CircleGeometry(.02, 10), STD(0x5a2a22, { roughness: 1 })); red.position.set(-.06, .19, .2); red.rotation.set(-.6, -.25, 0); head.add(red);
    const dirt = STD(0x4a3a2c, { roughness: 1 });
    const dirts = [];
    for (const [x, y, r] of [[.1, .25, .035], [-.12, .4, .028], [-.05, .12, .03]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 10), dirt); d.position.set(x, y, .17); spine.add(d); dirts.push(d); }
    c.bandage = [band, patch, red, ...dirts]; c.bandage.forEach(m => m.visible = false);
  }
  // arms
  const sleeve = o.sleeve || o.suit;
  function arm(s) {
    const sh = new THREE.Group(); sh.position.set(s * (o.robe ? .25 : .255), -.04, 0); chest.add(sh);
    const shBall = mesh(G('shb', () => new THREE.SphereGeometry(.075, 14, 10)), sleeve); sh.add(shBall);
    const up = mesh(G('uarm', () => new THREE.CapsuleGeometry(.064, .2, 6, 14)), sleeve); up.position.y = -.16; sh.add(up);
    const el = new THREE.Group(); el.position.y = -.31; sh.add(el);
    const lo = mesh(G('larm', () => new THREE.CapsuleGeometry(.057, .18, 6, 14)), sleeve); lo.position.y = -.13; el.add(lo);
    if (o.cuff) { const cf = mesh(G('cuff', () => new THREE.CylinderGeometry(.058, .058, .035, 14)), o.cuff); cf.position.y = -.245; el.add(cf); }
    const hand = new THREE.Group(); hand.position.y = -.3; el.add(hand);
    const hm = mesh(G('hand', () => new THREE.SphereGeometry(.068, 16, 12)), o.skinP); hm.scale.set(.85, 1.1, .75); hand.add(hm);
    const th = mesh(G('thumb', () => new THREE.CapsuleGeometry(.022, .04, 4, 8)), o.skinP); th.position.set(-s * .05, .01, .03); th.rotation.z = -s * .6; hand.add(th);
    return { sh, el, hand };
  }
  const L = arm(1), R = arm(-1);
  c.shL = L.sh; c.elL = L.el; c.handL = L.hand; c.shR = R.sh; c.elR = R.el; c.handR = R.hand;
  function leg(s) {
    const hp = new THREE.Group(); hp.position.set(s * .1, -.04, 0); hips.add(hp);
    const th = mesh(G('thigh', () => new THREE.CapsuleGeometry(.088, .24, 6, 14)), o.pants); th.position.y = -.2; hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -.44; hp.add(kn);
    const sh = mesh(G('shin', () => new THREE.CapsuleGeometry(.076, .24, 6, 14)), o.pants); sh.position.y = -.19; kn.add(sh);
    const shoe = mesh(G('shoe', () => new THREE.SphereGeometry(.1, 18, 12)), o.shoe); shoe.scale.set(.95, .58, 1.55); shoe.position.set(0, -.44, .05); kn.add(shoe);
    return { hp, kn };
  }
  const lL = leg(1), lR = leg(-1);
  c.hipL = lL.hp; c.knL = lL.kn; c.hipR = lR.hp; c.knR = lR.kn;
  // props
  if (o.book) {
    const book = new THREE.Group();
    const cov = mesh(new RoundedBoxGeometry(.17, .23, .05, 2, .01), PHY(0x4a0d10, { roughness: .5 })); book.add(cov);
    const pages = mesh(new THREE.BoxGeometry(.16, .215, .04), STD(0xf0e3c0)); pages.position.x = .006; book.add(pages);
    const emb = mesh(new THREE.BoxGeometry(.09, .012, .052), o.gold); emb.position.y = .05; book.add(emb);
    book.position.set(0, -.05, .06); book.rotation.set(.2, 0, 0); L.hand.add(book); c.book = book;
  }
  if (o.lantern) {
    const lan = new THREE.Group();
    const frame = STD(0x2a2016, { metalness: .8, roughness: .35 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .13, 12), new THREE.MeshBasicMaterial({ color: 0xffc46b, toneMapped: false }));
    glass.position.y = -.17; lan.add(glass);
    const capT = mesh(new THREE.ConeGeometry(.08, .06, 12), frame); capT.position.y = -.08; lan.add(capT);
    const capB = mesh(new THREE.CylinderGeometry(.075, .075, .025, 12), frame); capB.position.y = -.245; lan.add(capB);
    const ring = mesh(new THREE.TorusGeometry(.03, .007, 6, 12), frame); ring.position.y = -.04; lan.add(ring);
    const light = new THREE.PointLight(0xffb45a, 0, 7, 1.6); light.position.y = -.17; lan.add(light);
    R.hand.add(lan); lan.position.y = -.02; c.lantern = lan; c.lanternLight = light; lan.visible = false;
  }
  root.traverse(m => { if (m.isMesh && simple && m.geometry.type !== 'TorusGeometry') m.castShadow = m.castShadow; });
  return c;
}

function resetPose(c) {
  for (const k of ['hips', 'spine', 'chest', 'head', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR', 'handL', 'handR']) c[k].rotation.set(0, 0, 0);
  c.hips.position.set(0, c.baseY, 0);
  c.shL.rotation.z = .1; c.shR.rotation.z = -.1; c.elL.rotation.x = -.15; c.elR.rotation.x = -.15;
  c.root.rotation.set(0, c.root.rotation.y, 0);
}
function walkCycle(c, ph, amp, k = {}) {
  const s = Math.sin(ph), s2 = -s;
  const st = k.stride ?? 1, lift = k.lift ?? 1, aa = k.armAmp ?? 1;
  c.hipL.rotation.x = -s * .5 * amp * st + (k.hipBias || 0);
  c.hipR.rotation.x = -s2 * .5 * amp * st + (k.hipBias || 0);
  c.knL.rotation.x = Math.max(0, Math.sin(ph - 1.3)) * .95 * amp * lift + (k.kneeBias || 0) + .05;
  c.knR.rotation.x = Math.max(0, Math.sin(ph + PI - 1.3)) * .95 * amp * lift + (k.kneeBias || 0) + .05;
  c.shL.rotation.x = s * .55 * amp * aa; c.shR.rotation.x = s2 * .55 * amp * aa;
  const eb = k.run ? -1.2 : -.3;
  c.elL.rotation.x = eb * Math.max(.3, amp); c.elR.rotation.x = eb * Math.max(.3, amp);
  c.hips.position.y = c.baseY + (Math.abs(Math.cos(ph)) - .6) * .045 * amp - (k.crouch || 0);
  c.spine.rotation.x = (k.lean || 0); c.spine.rotation.y = s * .07 * amp;
  c.head.rotation.x = -(k.lean || 0) * .6 + (k.headDown || 0);
}
function setFace(c, f = {}) {
  if (!c.eyes) return;
  const mood = f.mood ?? 0.3, close = f.close ?? 0.15, lx = f.lx ?? 0, ly = f.ly ?? 0, brow = f.brow ?? 0, browY = f.browY ?? 0;
  for (const e of c.eyes) {
    e.pup.position.set(lx * .022, ly * .02, 0);
    if (e.lid) e.lid.rotation.x = lerp(-1.55, 1.25, close);
    e.brow.rotation.z = e.s * brow * .45;
    e.brow.position.y = .125 + browY * .03;
  }
  const m = c.mouth;
  if (mood >= 0) { m.rotation.z = PI; m.scale.set(1, Math.max(.12, mood), 1); m.position.y = .035 * Math.max(.12, mood); }
  else { m.rotation.z = 0; m.scale.set(.85, Math.max(.12, -mood), 1); m.position.y = -.035 * Math.max(.12, -mood); }
}
const blinkAt = (t, seed = 0) => { const p = (t + seed * 1.7) % 3.1; return p < .12 ? Math.sin(p / .12 * PI) : 0; };

// ---------- palette ----------
const skinYou = STD(0xc88a62, { roughness: .55 });
const skinYouP = PHY(0xc88a62, { roughness: .5, clearcoat: .25, sheen: .3 });
const YOU = makeChar({
  skin: skinYou, skinP: skinYouP, suit: PHY(0x1f2d4d, { roughness: .6, clearcoat: .1 }), lapel: PHY(0x18233d, { roughness: .55, clearcoat: .2 }),
  pants: STD(0x262a33), shirt: STD(0xf4f4f0), tie: PHY(0xc4161c, { clearcoat: .4 }), shoe: PHY(0x16100c, { roughness: .25, clearcoat: 1 }),
  hair: PHY(0x17100c, { roughness: .5, clearcoat: .3 }), cuff: STD(0xf4f4f0), bandage: true, iris: 0x3a2412,
});
const MACH = makeChar({
  robe: true, headR: .245, longNose: true, skin: STD(0xe2bf9c), skinP: PHY(0xe2bf9c, { roughness: .5, clearcoat: .2 }),
  suit: PHY(0x7a1018, { roughness: .55, clearcoat: .25, sheen: 1, sheenColor: new THREE.Color(0xff6060), sheenRoughness: .5 }),
  sleeve: PHY(0x7a1018, { roughness: .55, clearcoat: .2, sheen: 1, sheenColor: new THREE.Color(0xff6060) }),
  pants: STD(0x1a1012), shoe: PHY(0x120c0a, { roughness: .3, clearcoat: 1 }), sash: STD(0x111111, { roughness: .4 }),
  collar: STD(0xf3efe6), gold: STD(0xd9a640, { metalness: 1, roughness: .28 }), hat: PHY(0x5e0b12, { roughness: .7, sheen: 1, sheenColor: new THREE.Color(0xff5050) }),
  hairM: PHY(0x120c0a, { roughness: .6 }), cuff: STD(0xf3efe6), book: true, lantern: true, iris: 0x1c1410,
  browM: STD(0x111111),
});
MACH.baseY = 1.0;
// NPC drones
const npcMats = {
  suit: PHY(0x5b5f66, { roughness: .6, clearcoat: .1 }), pants: STD(0x4a4d53), shirt: STD(0xe8e8e8), tie: STD(0xb3121a), shoe: STD(0x111111, { roughness: .3 }),
  skinP: PHY(0xd9d9dc, { roughness: .45, clearcoat: .4 }), skin: STD(0xd9d9dc)
};
function makeNPC(variant = 0) {
  const m = { ...npcMats };
  if (variant === 1) { m.suit = PHY(0x15161a, { roughness: .45, clearcoat: .3 }); m.pants = STD(0x15161a); m.tie = PHY(0xd4a531, { metalness: .6, roughness: .3 }); m.skinP = PHY([0xc58a62, 0x9c6a48, 0xe0b48e][Math.floor(Math.random() * 3)], { roughness: .5, clearcoat: .2 }); }
  return makeChar({ ...m, simple: true, faceless: variant === 0, hair: variant === 1 ? PHY(0x15100c) : null, iris: 0x221510 });
}

// =====================================================================
// SCENE A/B : OFFICE RAT RACE
// =====================================================================
const office = new THREE.Scene();
office.background = new THREE.Color(0x141619);
office.fog = new THREE.Fog(0x141619, 14, 46);
{
  const hemi = new THREE.HemisphereLight(0xcfd8e6, 0x2a2c30, 1.1); office.add(hemi);
  const key = new THREE.DirectionalLight(0xf2f5ff, 2.8); key.position.set(4, 12, 8); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 1, far: 40 }); key.shadow.bias = -.0004; key.shadow.normalBias = .02;
  key.target.position.set(-2, 0, -2); office.add(key, key.target);
  const floorTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#3b3e44'; g.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${r() > .5 ? 255 : 0},${r() > .5 ? 255 : 0},${r() > .5 ? 255 : 0},0.02)`; g.fillRect(r() * w, r() * h, 2, 2); } g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke(); } }, { repeat: [12, 24] });
  const floor = mesh(new THREE.PlaneGeometry(40, 80), STD(0xffffff, { map: floorTex, roughness: .35, metalness: .15 }), false); floor.rotation.x = -PI / 2; floor.position.z = -25; office.add(floor);
  const ceil = mesh(new THREE.PlaneGeometry(40, 80), STD(0x1c1d21), false); ceil.rotation.x = PI / 2; ceil.position.set(0, 7.5, -25); office.add(ceil);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  for (let z = 6; z > -60; z -= 4) for (const x of [-6, -2, 2, 6]) { const l = new THREE.Mesh(new THREE.BoxGeometry(2.6, .05, .18), lightMat); l.position.set(x, 7.45, z); office.add(l); }
  // floor guide lines
  const yl = STD(0xd8b02a, { roughness: .5, emissive: 0x3a2a00 });
  for (const x of [-7.2, 7.2]) { const l = mesh(new THREE.PlaneGeometry(.08, 70), yl, false); l.rotation.x = -PI / 2; l.position.set(x, .006, -25); office.add(l); }
  const l2 = mesh(new THREE.PlaneGeometry(16, .08), yl, false); l2.rotation.x = -PI / 2; l2.position.set(0, .006, 2.6); office.add(l2);
  // walls
  const wallM = STD(0x2c2f35, { roughness: .8 });
  const wl = mesh(new THREE.PlaneGeometry(80, 7.5), wallM, false); wl.rotation.y = PI / 2; wl.position.set(-9, 3.75, -25); office.add(wl);
  const wr = mesh(new THREE.PlaneGeometry(80, 7.5), wallM, false); wr.rotation.y = -PI / 2; wr.position.set(9, 3.75, -25); office.add(wr);
  const wf = mesh(new THREE.PlaneGeometry(18, 7.5), wallM, false); wf.position.set(0, 3.75, -62); office.add(wf);
}
// wheels
const WHEEL_R = 1.05, RUNGS = 26;
const wheelPos = [];
for (let row = 0; row < 12; row++) for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) wheelPos.push({ x, z: -row * 3.4, row });
const wheelMetal = STD(0xb8bcc4, { metalness: .9, roughness: .28 });
const rimGeo = new THREE.TorusGeometry(WHEEL_R, .028, 8, 56);
const rungGeo = new THREE.CylinderGeometry(.014, .014, 1.1, 6);
const rims = new THREE.InstancedMesh(rimGeo, wheelMetal, wheelPos.length * 2); rims.castShadow = true; office.add(rims);
const rungs = new THREE.InstancedMesh(rungGeo, wheelMetal, wheelPos.length * RUNGS); rungs.castShadow = true; office.add(rungs);
const legGeo = new THREE.CylinderGeometry(.03, .03, 1.25, 8);
const legs = new THREE.InstancedMesh(legGeo, STD(0x6c7079, { metalness: .7, roughness: .4 }), wheelPos.length * 4); legs.castShadow = true; office.add(legs);
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  wheelPos.forEach((w, i) => {
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
      e.set(0, 0, (k ? 1 : -1) * .42); q.setFromEuler(e);
      m.compose(V(w.x + (s ? .58 : -.58), .58, w.z + (k ? .42 : -.42) * .55), q, V(1, 1, 1));
      // A-frame legs in yz-plane
      e.set((k ? 1 : -1) * .5, 0, 0); q.setFromEuler(e); m.compose(V(w.x + (s ? .6 : -.6), .55, w.z + (k ? .28 : -.28)), q, V(1, 1, 1));
      legs.setMatrixAt(i * 4 + s * 2 + k, m);
    }
  });
}
// boards
const salaryTex = [];
const salaries = ['8,500', '7,200', '9,100', '6,800', '8,000'];
for (let v = 0; v < 5; v++) salaryTex.push(canvasTex(512, 200, (g, w, h) => {
  g.fillStyle = '#05140a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#29ff7a'; g.shadowColor = '#29ff7a'; g.shadowBlur = 18; g.textAlign = 'center'; g.direction = 'rtl';
  g.font = `800 92px ${FONT}`; g.fillText(salaries[v] + ' ج.م', w / 2, 112);
  g.shadowBlur = 0; g.fillStyle = '#9fe9b8'; g.font = `600 36px ${FONT}`; g.fillText('المرتب الشهري', w / 2, 172);
}));
const boardFrame = STD(0x111214, { metalness: .5, roughness: .4 });
wheelPos.forEach((w, i) => {
  const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .58), new THREE.MeshBasicMaterial({ map: salaryTex[i % 5], toneMapped: false }));
  b.position.set(w.x, 3.5, w.z + .02); office.add(b);
  const f = new THREE.Mesh(new THREE.BoxGeometry(1.6, .68, .06), boardFrame); f.position.set(w.x, 3.5, w.z - .02); office.add(f);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 4.2, 6), boardFrame); pole.position.set(w.x, 5.4, w.z - .03); office.add(pole);
});
function updateWheels(t, youSpin) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  wheelPos.forEach((w, i) => {
    const ang = (w.x === 0 && w.z === 0) ? youSpin : t * 2.4 + i * .7;
    for (let s = 0; s < 2; s++) { e.set(0, PI / 2, 0); q.setFromEuler(e); m.compose(V(w.x + (s ? .55 : -.55), 1.1, w.z), q, V(1, 1, 1)); rims.setMatrixAt(i * 2 + s, m); }
    for (let k = 0; k < RUNGS; k++) {
      const a = ang + k / RUNGS * PI * 2;
      e.set(0, 0, PI / 2); q.setFromEuler(e);
      m.compose(V(w.x, 1.1 + Math.cos(a) * WHEEL_R, w.z + Math.sin(a) * WHEEL_R), q, V(1, 1, 1));
      rungs.setMatrixAt(i * RUNGS + k, m);
    }
  });
  rims.instanceMatrix.needsUpdate = true; rungs.instanceMatrix.needsUpdate = true;
}
// NPC runners
const officeNPC = [];
wheelPos.forEach((w, i) => {
  if (w.x === 0 && w.z === 0) return;
  if (w.row > 6) return;
  const n = makeNPC(0); n.root.position.set(w.x, .06, w.z); office.add(n.root); officeNPC.push({ n, ph: i * 1.3 });
});
// door with sign on left wall
const door = new THREE.Group(); office.add(door);
const DOORZ = 1.7;
{
  const frameM = STD(0x1a1b1e, { metalness: .6, roughness: .35 });
  const fr = mesh(new THREE.BoxGeometry(.25, 2.9, 1.9), frameM); fr.position.set(-8.98, 1.45, DOORZ); door.add(fr);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.6), new THREE.MeshBasicMaterial({ color: 0xfff6e0, toneMapped: false })); glow.rotation.y = PI / 2; glow.position.set(-8.84, 1.3, DOORZ); door.add(glow);
  const hinge = new THREE.Group(); hinge.position.set(-8.8, 0, DOORZ - .75); door.add(hinge);
  const panel = mesh(new RoundedBoxGeometry(.08, 2.58, 1.5, 2, .02), STD(0x8a6a4c, { roughness: .5 })); panel.position.set(0, 1.3, .75); hinge.add(panel);
  const knob = mesh(new THREE.SphereGeometry(.05, 12, 8), STD(0xd9a640, { metalness: 1, roughness: .25 })); knob.position.set(.08, 1.25, 1.35); hinge.add(knob);
  door.userData.hinge = hinge;
  const signTex = canvasTex(1024, 360, (g, w, h) => {
    g.fillStyle = '#2a0406'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ff3b3b'; g.lineWidth = 10; g.shadowColor = '#ff2020'; g.shadowBlur = 25; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = '#fff0ea'; g.textAlign = 'center'; g.direction = 'rtl'; g.font = `900 120px ${FONT}`; g.fillText('البورصة المصرية', w / 2, 165);
    g.font = `700 62px ${FONT}`; g.fillStyle = '#ffb0a8'; g.fillText('⚠ الدخول على مسؤوليتك', w / 2, 290);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .92), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })); sign.rotation.y = PI / 2; sign.position.set(-8.85, 3.45, DOORZ); door.add(sign);
  const doorLight = new THREE.PointLight(0xfff0d0, 0, 14, 1.5); doorLight.position.set(-8.4, 1.6, DOORZ); door.add(doorLight); door.userData.light = doorLight;
  const signLight = new THREE.PointLight(0xff3030, 6, 6, 2); signLight.position.set(-8.2, 3.4, DOORZ); door.add(signLight);
}

// =====================================================================
// SCENE C/D/E : STORM STAIRS
// =====================================================================
const stairs = new THREE.Scene();
const STORM_BG = new THREE.Color(0x3b2e33), GOLD_BG = new THREE.Color(0xe7b77a);
stairs.background = STORM_BG.clone();
stairs.fog = new THREE.FogExp2(0x3b2e33, .045);
const SD = .38, SR = .21, NSTEPS = 90, SW = 4.6;
const stH = (d) => { if (d <= 0) return 0; const u = d / SD; return SR * (Math.floor(u) + ss(clamp(fract(u) / .45))); };
function fract(x) { return x - Math.floor(x); }
const stairsLights = {};
const candles = [];
let tickerMat, tickerRed, tickerGreen, rainMesh, rainCount = 2600, clouds = [];
{
  const hemi = new THREE.HemisphereLight(0xa9b0c4, 0x3a2a24, .9); stairs.add(hemi); stairsLights.hemi = hemi;
  const key = new THREE.DirectionalLight(0xc9d4ff, 1.4); key.position.set(-6, 14, 6); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 50 }); key.shadow.bias = -.0005; key.shadow.normalBias = .02;
  stairs.add(key, key.target); stairsLights.key = key;
  const fillS = new THREE.DirectionalLight(0xffe8d8, .9); fillS.position.set(8, 5, 10); stairs.add(fillS);
  const rim = new THREE.DirectionalLight(0xff4a4a, .9); rim.position.set(3, 6, -12); stairs.add(rim); stairsLights.rim = rim;
  // steps
  const stepTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#9a9ca3'; g.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 2500; i++) { const v = Math.floor(r() * 60); g.fillStyle = `rgba(${v},${v},${v},.08)`; g.fillRect(r() * w, r() * h, 3, 3); } g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, 0, w, 10); });
  const stepM = STD(0xffffff, { map: stepTex, roughness: .7 });
  const stepG = new THREE.BoxGeometry(SW, SR, SD);
  const steps = new THREE.InstancedMesh(stepG, stepM, NSTEPS); steps.castShadow = true; steps.receiveShadow = true;
  const m = new THREE.Matrix4();
  for (let i = 0; i < NSTEPS; i++) { m.makeTranslation(0, (i + .5) * SR, -(i + .5) * SD); steps.setMatrixAt(i, m); }
  stairs.add(steps);
  // under-fill (solid body under steps)
  const len = NSTEPS * SD, hgt = NSTEPS * SR;
  const bodyShape = new THREE.Shape(); bodyShape.moveTo(0, 0); bodyShape.lineTo(len, hgt); bodyShape.lineTo(len, -2); bodyShape.lineTo(0, -2); bodyShape.closePath();
  const bodyG = new THREE.ExtrudeGeometry(bodyShape, { depth: SW + .8, bevelEnabled: false });
  const body = mesh(bodyG, STD(0x6b5446, { roughness: .9 }), false); body.rotation.y = PI / 2; body.position.set(-(SW + .8) / 2, -.001, 0);
  // rotate so shape x→ -z : rotation.y=+PI/2 maps +x to -z
  stairs.add(body);
  // side walls (stringers)
  for (const s of [-1, 1]) {
    const sg = new THREE.ExtrudeGeometry(bodyShape, { depth: .4, bevelEnabled: false });
    const st = mesh(sg, STD(0x7a5a44, { roughness: .8 }), true); st.rotation.y = PI / 2; st.position.set(s * (SW / 2 + .2) - .2, .35, 0); stairs.add(st);
  }
  // handrails
  const gold = STD(0xd9a640, { metalness: .85, roughness: .3 });
  const ang = Math.atan2(SR, SD);
  for (const s of [-1, 1]) {
    const rl = mesh(new THREE.CylinderGeometry(.035, .035, len * 1.0 / Math.cos(ang), 10), gold);
    rl.rotation.x = PI / 2 - ang; rl.rotation.order = 'XYZ';
    rl.position.set(s * (SW / 2 + .1), hgt / 2 + 1.35, -len / 2); stairs.add(rl);
    for (let i = 0; i < NSTEPS; i += 4) { const p = mesh(new THREE.CylinderGeometry(.022, .022, 1.0, 6), gold); p.position.set(s * (SW / 2 + .1), (i + 1) * SR + .9 - .0, -(i + .5) * SD); stairs.add(p); }
  }
  // ground before stairs
  const gnd = mesh(new THREE.PlaneGeometry(60, 30), STD(0x4a3d38, { roughness: .9 }), false); gnd.rotation.x = -PI / 2; gnd.position.z = 12; stairs.add(gnd);
  // giant candlesticks
  const r = rng(42);
  const cg = new RoundedBoxGeometry(1, 1, 1, 2, .06);
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (3.4 + r() * 6.5), d = -4 + i * 1.25 + r() * 2, hh = 3 + r() * 8;
    const baseY = stH(Math.max(0, d)) - 3 + r() * 5;
    const mat = STD(0xe0232f, { emissive: 0x7a0a10, emissiveIntensity: .6, roughness: .35 });
    const g = new THREE.Group();
    const bodyC = mesh(cg, mat); bodyC.scale.set(1.1, hh, 1.1); g.add(bodyC);
    const wick = mesh(new THREE.BoxGeometry(.12, hh + 3 + r() * 3, .12), mat); g.add(wick);
    g.position.set(x, baseY + hh / 2, -d - 6); stairs.add(g);
    candles.push({ g, mat, d, sw: r() * .6, by: baseY + hh / 2, ph: r() * 6 });
  }
  // ticker
  const mk = (txt, sub, col) => canvasTex(1024, 420, (g, w, h) => {
    g.fillStyle = '#06080a'; g.fillRect(0, 0, w, h); g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#dfe6ee'; g.textAlign = 'center'; g.font = `800 96px ${FONT}`; g.fillText('EGX30', w / 2, 130);
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 30; g.font = `900 150px ${FONT}`; g.fillText(txt, w / 2, 300);
    g.shadowBlur = 0; g.font = `700 50px ${FONT}`; g.fillStyle = '#9aa4b0'; g.direction = 'rtl'; g.fillText(sub, w / 2, 385);
  });
  tickerRed = mk('▼ 7.4%', 'البورصة المصرية', '#ff3344'); tickerGreen = mk('▲ 12.6%', 'البورصة المصرية', '#27ff86');
  tickerMat = new THREE.MeshBasicMaterial({ map: tickerRed, toneMapped: false });
  const tk = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.62), tickerMat); tk.position.set(0, stH(34) + 6.5, -34); stairs.add(tk);
  const tkf = mesh(new THREE.BoxGeometry(6.7, 2.9, .3), STD(0x111111, { metalness: .6, roughness: .4 })); tkf.position.set(0, stH(34) + 6.5, -34.2); stairs.add(tkf);
  // rain
  const rg = new THREE.PlaneGeometry(.008, .5);
  rainMesh = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xc9d4e6, transparent: true, opacity: .45, depthWrite: false }), rainCount);
  rainMesh.frustumCulled = false; stairs.add(rainMesh);
  // clouds
  const cloudTex = canvasTex(256, 256, (g, w, h) => { const r2 = rng(5); for (let i = 0; i < 40; i++) { const x = w / 2 + (r2() - .5) * w * .55, y = h / 2 + (r2() - .5) * h * .3, rr = 30 + r2() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); } });
  const cr = rng(8);
  for (let i = 0; i < 14; i++) {
    const sm = new THREE.SpriteMaterial({ map: cloudTex, color: 0x6a6068, transparent: true, depthWrite: false, opacity: .85 });
    const sp = new THREE.Sprite(sm); const sc = 12 + cr() * 14; sp.scale.set(sc, sc * .6, 1);
    const d = 8 + i * 3; sp.position.set((cr() - .5) * 26, stH(d) + 7 + cr() * 4, -d); stairs.add(sp); clouds.push({ sp, sm, x0: sp.position.x, v: (cr() - .5) * .6 });
  }
}
// boulders
const rockTex = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#77736d'; g.fillRect(0, 0, w, h); const r = rng(77); for (let i = 0; i < 3000; i++) { const v = 60 + Math.floor(r() * 120); g.fillStyle = `rgba(${v},${v - 5},${v - 10},.25)`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, 7); g.fill(); } });
function makeBoulder(word, rad, seed) {
  const geo = new THREE.IcosahedronGeometry(rad, 3);
  const p = geo.attributes.position; const r = rng(seed);
  const offs = Array.from({ length: 8 }, () => [V(r() - .5, r() - .5, r() - .5).normalize(), (r() - .3) * .22]);
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)); const n = v.clone().normalize(); let k = 1; for (const [d, a] of offs) k += a * Math.pow(Math.max(0, n.dot(d)), 3); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const rock = mesh(geo, STD(0xffffff, { map: rockTex, roughness: .95, flatShading: false })); g.add(rock);
  const lt = canvasTex(512, 220, (c, w, h) => { c.textAlign = 'center'; c.direction = 'rtl'; c.font = `900 150px ${FONT}`; c.lineWidth = 22; c.strokeStyle = '#000'; c.lineJoin = 'round'; c.strokeText(word, w / 2, 165); c.fillStyle = '#fff'; c.fillText(word, w / 2, 165); });
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt, transparent: true, depthTest: true, color: 0xbfbfbf }));
  label.scale.set(rad * 2.0, rad * 2.0 * 220 / 512, 1); label.renderOrder = 10; g.add(label);
  stairs.add(g); g.visible = false;
  return { g, rock, label, rad };
}
const B1 = makeBoulder('خسارة', .85, 11), B2 = makeBoulder('ذعر', .6, 12), B3 = makeBoulder('شائعات', .65, 13), B4 = makeBoulder('طمع', .7, 14);
function placeBoulder(b, t, t0, t1, d0, d1, x0, x1) {
  if (t < t0 || t > t1 + .01) { b.g.visible = false; return; }
  b.g.visible = true;
  const k = seg(t, t0, t1); const d = lerp(d0, d1, k), x = lerp(x0, x1, k);
  const bounce = Math.abs(Math.sin(k * 26)) * .25;
  b.g.position.set(x, stH(Math.max(0, d)) + b.rad * .9 + bounce, -d);
  b.rock.rotation.x = -(d0 - d) / b.rad; b.rock.rotation.z = k * 1.2;
  b.label.position.set(0, b.rad * .1, b.rad * 1.08);
}
function updateRain(t, amount) {
  rainMesh.material.opacity = .32 * amount; rainMesh.visible = amount > .01;
  if (!rainMesh.visible) return;
  const r = rng(1234); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const cp = camera.position; const yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]);
  e.set(0, yaw, .12); q.setFromEuler(e);
  for (let i = 0; i < rainCount; i++) {
    const x = (r() - .5) * 12, zz = -(r() * 14 + 2.8), y0 = r() * 14, sp = 12 + r() * 5;
    const y = ((y0 - t * sp) % 14 + 14) % 14 - 5;
    const fx = cp.x + x + y * .12, fy = cp.y + y, fz = cp.z + zz;
    m.compose(V(fx, fy, fz), q, V(1, 1, 1)); rainMesh.setMatrixAt(i, m);
  }
  rainMesh.instanceMatrix.needsUpdate = true;
}

// =====================================================================
// SCENE F : TOP / VICTORY
// =====================================================================
const top = new THREE.Scene();
const crowd = [];
const confetti = { mesh: null, n: 500 };
{
  const skyTex = canvasTex(32, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2c2f63'); gr.addColorStop(.38, '#8a5a8a'); gr.addColorStop(.52, '#f08a52'); gr.addColorStop(.6, '#ffd08a'); gr.addColorStop(1, '#ffe7b8'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: true }));
  top.add(sky);
  top.fog = new THREE.Fog(0xf2b47a, 30, 140);
  const hemi = new THREE.HemisphereLight(0xffe2c0, 0x8a6040, 1.15); top.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc48a, 3.2); sun.position.set(-8, 7, -14); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 60 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
  top.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xbfd2ff, 1.2); fill.position.set(4, 5, 10); top.add(fill);
  const sunDisk = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshBasicMaterial({ color: 0xffe9b0, toneMapped: false, fog: false })); sunDisk.position.set(-10, 14, -150); top.add(sunDisk);
  const plat = mesh(new THREE.BoxGeometry(40, 1, 30), STD(0xe8d2ad, { roughness: .8 }), false); plat.position.set(0, -.5, -5); plat.receiveShadow = true; top.add(plat);
  // marble tiles lines
  const tileTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#efe0c4'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,90,60,.25)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); } }, { repeat: [10, 8] });
  const tile = mesh(new THREE.PlaneGeometry(40, 30), STD(0xffffff, { map: tileTex, roughness: .35, metalness: .05 }), false); tile.rotation.x = -PI / 2; tile.position.set(0, .002, -5); top.add(tile);
  // skyline
  const winTex = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#c9a27a'; g.fillRect(0, 0, w, h); const r = rng(21); for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 14) { g.fillStyle = r() > .6 ? '#ffe6a0' : '#6a5a6a'; g.fillRect(x, y, 8, 10); } }, { repeat: [1, 1] });
  const r = rng(31);
  for (let i = 0; i < 26; i++) {
    const w = 3 + r() * 5, h = 8 + r() * 26, x = -42 + i * 3.4 + r() * 2, z = -45 - r() * 25;
    if (Math.abs(x) < 4 && h > 20) continue;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), STD(0xffffff, { map: winTex, roughness: .6, emissive: 0x332010 })); b.position.set(x, h / 2 - 1, z); top.add(b);
  }
  // Cairo tower
  const tower = new THREE.Group();
  const lat = new THREE.LatheGeometry([[0, 0], [1.4, 0], [.9, 4], [.75, 22], [.9, 23], [1.6, 24], [1.7, 26], [.4, 27.5], [.15, 30], [0, 30]].map(p => new THREE.Vector2(p[0], p[1])), 20);
  tower.add(new THREE.Mesh(lat, STD(0xb07a5a, { roughness: .7 }))); tower.position.set(13, -1, -60); top.add(tower);
  // pyramids
  for (const [x, z, s] of [[-26, -95, 22], [-6, -110, 26], [16, -100, 16]]) { const p = new THREE.Mesh(new THREE.ConeGeometry(s, s * .95, 4), STD(0xd99a5a, { roughness: .9 })); p.rotation.y = PI / 4; p.position.set(x, s * .95 / 2 - 2, z); top.add(p); }
  // palms
  const trunkM = STD(0x7a5a3a, { roughness: .9 }), leafM = STD(0x3f7a3a, { roughness: .7, side: THREE.DoubleSide });
  for (const [x, z] of [[-7, -9], [7.5, -8], [-11, -16], [11, -15]]) {
    const p = new THREE.Group(); const tr = mesh(new THREE.CylinderGeometry(.14, .22, 5, 8), trunkM); tr.position.y = 2.5; tr.rotation.z = .08; p.add(tr);
    for (let k = 0; k < 8; k++) { const lf = mesh(new THREE.ConeGeometry(.35, 2.6, 4), leafM); lf.scale.set(1, 1, .15); lf.position.y = 5; lf.rotation.set(0, k / 8 * PI * 2, 0); const piv = new THREE.Group(); piv.add(lf); lf.position.set(0, 1.1, 0); piv.position.y = 5; piv.rotation.order = 'YXZ'; piv.rotation.y = k / 8 * PI * 2; piv.rotation.x = 1.9; p.add(piv); }
    p.position.set(x, 0, z); top.add(p);
  }
  // green ticker
  const gt = canvasTex(1024, 300, (g, w, h) => { g.fillStyle = '#04100a'; g.fillRect(0, 0, w, h); g.fillStyle = '#27ff86'; g.shadowColor = '#27ff86'; g.shadowBlur = 25; g.textAlign = 'center'; g.font = `900 130px ${FONT}`; g.fillText('EGX30 ▲ 12.6%', w / 2, 190); });
  const tk = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.05), new THREE.MeshBasicMaterial({ map: gt, toneMapped: false })); tk.position.set(0, 8.6, -14); top.add(tk);
  const tkf = mesh(new THREE.BoxGeometry(7.3, 2.3, .3), STD(0x111111, { metalness: .6, roughness: .4 })); tkf.position.set(0, 8.6, -14.2); top.add(tkf);
  for (const s of [-1, 1]) { const pl = mesh(new THREE.CylinderGeometry(.08, .08, 7, 8), STD(0x222222, { metalness: .7 })); pl.position.set(s * 3, 4, -14.3); top.add(pl); }
  // crowd
  const cr = rng(55);
  for (let i = 0; i < 14; i++) {
    const n = makeNPC(1); const row = i < 7 ? 0 : 1; const k = row ? i - 7 : i;
    const x = (k - 3) * 1.05 + (row ? .5 : 0) + (cr() - .5) * .2, z = -3.0 - row * 1.4 - Math.abs(k - 3) * -.25;
    if (Math.abs(x) < .4 && row === 0) n.root.position.set(x + .6, 0, z); else n.root.position.set(x, 0, z);
    n.root.rotation.y = -x * .08; top.add(n.root); crowd.push({ n, ph: cr() * 6 });
  }
  // confetti
  const cg = new THREE.PlaneGeometry(.07, .12);
  const cm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .4, metalness: .3, vertexColors: false });
  confetti.mesh = new THREE.InstancedMesh(cg, cm, confetti.n); confetti.mesh.frustumCulled = false;
  const cols = [0x27ff86, 0xffd24a, 0xffffff, 0x1fbf6a];
  for (let i = 0; i < confetti.n; i++) confetti.mesh.setColorAt(i, new THREE.Color(cols[i % 4]));
  top.add(confetti.mesh);
}
function updateConfetti(t, t0) {
  const on = t > t0; confetti.mesh.visible = on; if (!on) return;
  const r = rng(99); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); const dt = t - t0;
  for (let i = 0; i < confetti.n; i++) {
    const x0 = (r() - .5) * 10, z0 = -r() * 6 + 1, y0 = 6 + r() * 5, sp = .9 + r() * .8, delay = r() * 1.5;
    const tt = Math.max(0, dt - delay);
    const y = y0 - tt * sp * 1.6; const x = x0 + Math.sin(tt * 2 + i) * .4;
    e.set(tt * 5 + i, tt * 3 + i * .3, i); q.setFromEuler(e);
    const s = tt > 0 && y > 0 ? 1 : 0;
    m.compose(V(x, y, z0), q, V(s, s, s)); confetti.mesh.setMatrixAt(i, m);
  }
  confetti.mesh.instanceMatrix.needsUpdate = true;
}

// =====================================================================
// 2D OVERLAYS
// =====================================================================
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function project(obj, off = .48) {
  const p = new THREE.Vector3(); obj.getWorldPosition(p); p.y += off;
  const v = p.clone().project(camera);
  return { x: (v.x * .5 + .5) * W, y: (-v.y * .5 + .5) * H, vis: v.z < 1 && v.z > -1, dist: camera.position.distanceTo(p) };
}
function tag(text, pos, alpha = 1, scale = 1, col = '#fff') {
  if (!pos.vis || alpha <= 0) return;
  const s = clamp(5.2 / pos.dist, .55, 1.25) * scale;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(pos.x, pos.y); ctx.scale(s, s);
  ctx.font = `800 40px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 46, h = 62;
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  rr(ctx, -w / 2, -h - 14, w, h, 22); ctx.fillStyle = col; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(0, 0); ctx.lineTo(12, -16); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
  ctx.fillStyle = col; ctx.fillRect(-14, -20, 28, 7);
  ctx.fillStyle = '#111'; ctx.fillText(text, 0, -h / 2 - 12);
  ctx.restore();
}
function wrap(text, maxW) {
  const words = text.split(' '); const lines = []; let cur = '';
  for (const w of words) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW && cur) { lines.push(cur); cur = w; } else cur = tst; }
  if (cur) lines.push(cur); return lines;
}
function caption(text, t, t0, t1, y = 330, size = 74, color = '#fff', accent = null) {
  if (t < t0 || t > t1) return;
  const kin = seg(t, t0, t0 + .28), kout = seg(t, t1 - .25, t1);
  const sc = .6 + .4 * easeOutBack(kin); const a = kin * (1 - kout);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, y - kout * 30); ctx.scale(sc, sc);
  ctx.font = `900 ${size}px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = wrap(text, 940);
  lines.forEach((ln, i) => {
    const yy = (i - (lines.length - 1) / 2) * size * 1.25;
    ctx.lineJoin = 'round'; ctx.lineWidth = size * .2; ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.strokeText(ln, 0, yy);
    ctx.fillStyle = color; ctx.fillText(ln, 0, yy);
  });
  ctx.restore();
}
function bubble(text, pos, t, t0, t1, side = 1) {
  if (t < t0 || t > t1 || !pos.vis) return;
  const kin = seg(t, t0, t0 + .25), kout = seg(t, t1 - .2, t1); const a = kin * (1 - kout); const sc = .5 + .5 * easeOutBack(kin);
  ctx.save(); ctx.font = `800 48px ${FONT}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = wrap(text, 640); const lw = Math.max(...lines.map(l => ctx.measureText(l).width));
  const bw = lw + 70, bh = lines.length * 64 + 46;
  const bx = clamp(pos.x + side * 120, bw / 2 + 30, W - bw / 2 - 30), by = Math.max(bh + 60, pos.y - 40);
  ctx.globalAlpha = a; ctx.translate(bx, by); ctx.scale(sc, sc);
  ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
  rr(ctx, -bw / 2, -bh, bw, bh, 34); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.lineWidth = 6; ctx.strokeStyle = '#2a0a0c'; ctx.stroke();
  const tx = clamp(pos.x - bx, -bw / 2 + 50, bw / 2 - 50);
  ctx.beginPath(); ctx.moveTo(tx - 22, -3); ctx.lineTo(tx - side * 10, 48); ctx.lineTo(tx + 22, -3); ctx.closePath(); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.stroke();
  ctx.fillRect(tx - 26, -12, 52, 10);
  ctx.fillStyle = '#2a0a0c';
  lines.forEach((l, i) => ctx.fillText(l, 0, -bh + 23 + 32 + i * 64));
  ctx.restore();
}
function vignette(strength = .55, color = '0,0,0') {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .75);
  g.addColorStop(0, `rgba(${color},0)`); g.addColorStop(1, `rgba(${color},${strength})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function flash(a, col = '255,255,255') { if (a <= 0) return; ctx.fillStyle = `rgba(${col},${clamp(a)})`; ctx.fillRect(0, 0, W, H); }

// =====================================================================
// TIMELINE
// =====================================================================
const T_B = 6.6, T_C = 10.7, T_D = 19, T_E = 25, T_F = 31, T_END = 38.5;
function camLook(pos, tgt, fov = 38, roll = 0) {
  camera.position.copy(pos); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(tgt);
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
}
function shake(t, amp) { return V(noise1(t, 1) * amp, noise1(t, 2) * amp, noise1(t, 3) * amp * .5); }
function place(c, scene, x, y, z, ry) { if (c.root.parent !== scene) scene.add(c.root); c.root.position.set(x, y, z); c.root.rotation.set(0, ry, 0); }
function faceTo(from, to) { return Math.atan2(to.x - from.x, to.z - from.z); }

let overlays = [];
function renderAt(t) {
  let scene; overlays = [];
  YOU.bandage.forEach(m => m.visible = t > 15.0);
  MACH.lantern.visible = false; MACH.lanternLight.intensity = 0;
  if (t < T_C) scene = shotOffice(t);
  else if (t < T_F) scene = shotStairs(t);
  else scene = shotTop(t);
  renderPass.scene = scene;
  composer.render();
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(renderer.domElement, 0, 0);
  for (const f of overlays) f();
  // global transitions
  flash(sseg(t, 10.05, 10.6) * (1 - seg(t, 10.7, 11.2)));       // door glare
  flash(sseg(t, 30.4, 30.95) * (1 - seg(t, 31.0, 31.6)), '255,244,220');
  flash(1 - seg(t, 0, .35), '0,0,0');
  flash(seg(t, T_END - .45, T_END), '0,0,0');
  return out;
}

// ---------------- OFFICE ----------------
function shotOffice(t) {
  // wheel / YOU
  const stopK = sseg(t, 4.5, 5.2);
  const youSpin = t * 2.6 * (1 - stopK) - stopK * 0 + (t > 5.2 ? 0 : 0);
  // integrate spin with deceleration: approx angle
  const spinAng = (t < 4.5 ? t * 2.6 : 4.5 * 2.6 + (Math.min(t, 5.2) - 4.5) * 2.6 * .5);
  updateWheels(t, -spinAng);
  for (const { n, ph } of officeNPC) { resetPose(n); walkCycle(n, t * 9 + ph, 1, { run: true, lean: .3, stride: 1.2 }); n.head.rotation.x = .25; }
  // door
  const dOpen = sseg(t, 9.55, 10.2); door.userData.hinge.rotation.y = -dOpen * 1.6; door.userData.light.intensity = dOpen * 40;
  // characters
  resetPose(YOU); resetPose(MACH);
  YOU.root.scale.setScalar(1); MACH.root.scale.setScalar(1);
  let yx = 0, yz = 0, yry = 0, yy = .06;
  if (t < 4.6) { walkCycle(YOU, t * 9.5, 1, { run: true, lean: .32, stride: 1.2 }); setFace(YOU, { mood: -.55, close: .45 - blinkAt(t) * .5, brow: .5, ly: -.3 }); YOU.head.rotation.x = .1; }
  else if (t < 5.2) { const k = seg(t, 4.6, 5.2); walkCycle(YOU, 4.6 * 9.5 + k * 4, 1 - k * .7, { run: true, lean: .32 * (1 - k) }); YOU.spine.rotation.z = Math.sin(k * 9) * .12; setFace(YOU, { mood: -.2, close: .05, brow: -.4, browY: 1, lx: .6 }); YOU.head.rotation.y = k * .6; }
  else if (t < 6.0) { const k = sseg(t, 5.2, 6.0); yz = k * 1.45; yx = k * .2; yy = .06 * (1 - k); walkCycle(YOU, t * 7, .8, {}); yry = k * .5; setFace(YOU, { mood: .1, close: .05, brow: -.5, browY: 1, lx: .8 }); YOU.head.rotation.y = .3; }
  else { yz = 1.45 + (t - 6) * 0; yx = .2; const k = seg(t, 6.0, 6.6); yry = lerp(.5, -PI / 2, sseg(t, 6.1, 6.6)); walkCycle(YOU, t * 7, k * .6, {}); setFace(YOU, { mood: .35, close: .1, brow: -.3, browY: .5, lx: -.5 }); }
  // machiavelli path: enters from right
  let mx, mz = 1.4, mry = -PI / 2;
  if (t < 3.3) { mx = 9; }
  else if (t < 4.4) { const k = seg(t, 3.3, 4.4); mx = lerp(4.6, 1.4, k); walkCycle(MACH, t * 7.5, 1, { stride: .9 }); }
  else { mx = 1.4; }
  // B walk
  if (t >= T_B) {
    const k = (t - T_B);
    const xs = (x0) => Math.max(-7.4, x0 - Math.max(0, k - .1) * 2.35);
    yx = xs(.2); mx = xs(1.35) - .35;
    yz = 1.45; mz = 2.15; yry = -PI / 2; mry = -PI / 2;
    const walking = yx > -7.35;
    walkCycle(YOU, k * 8.6, walking ? 1 : 0, {}); walkCycle(MACH, k * 8.6 + 1, walking ? 1 : 0, { stride: .9 });
    setFace(YOU, { mood: .5, close: .1 - blinkAt(t) * .1, lx: 0 });
    if (!walking) { yry = lerp(-PI / 2, -PI / 2 - .3, seg(t, 9.6, 10)); setFace(YOU, { mood: .9, close: 0, brow: -.6, browY: 1.2 }); }
  }
  if (t < T_B && t >= 4.4) {
    // machiavelli gestures: tap wheel 4.4-5, point to door 5.8-6.6
    mry = lerp(-PI / 2, -PI / 2 - .25, sseg(t, 4.4, 4.7));
    const tap = sseg(t, 4.35, 4.6) * (1 - sseg(t, 5.0, 5.4));
    MACH.shR.rotation.x = -1.2 * tap; MACH.elR.rotation.x = -.3 * tap;
    const pt = sseg(t, 5.8, 6.2);
    if (pt > 0) { mry = lerp(mry, -PI * .62, pt); MACH.shL.rotation.x = -1.45 * pt; MACH.shL.rotation.z = .1 + .35 * pt; MACH.elL.rotation.x = -.05; }
  }
  MACH.book.visible = true;
  setFace(MACH, { mood: .45, close: .35 - blinkAt(t, 3) * .65, brow: .25, lx: -.3 });
  place(YOU, office, yx, t < 5.2 ? yy : 0, yz, yry);
  place(MACH, office, mx, 0, mz, mry);
  // camera
  let cp, ct, fov = 38;
  if (t < 3.0) { const k = easeInOut(seg(t, 0, 3.0)); cp = V(lerp(0, 1.5, k), lerp(8.5, 1.75, k), lerp(14, 3.9, k)); ct = V(lerp(0, 0.4, k), lerp(0, 1.45, k), lerp(-16, 0, k)); }
  else if (t < T_B) { const k = easeInOut(seg(t, 3.0, 4.6)); cp = V(lerp(1.5, 1.05, k), lerp(1.75, 1.8, k), lerp(3.9, 5.6, k)); ct = V(lerp(.4, .75, k), lerp(1.45, 1.3, k), lerp(0, .8, k)); if (t > 5.9) { const p = sseg(t, 5.9, T_B); ct.x -= p * .8; cp.x -= p * .3; } }
  else if (t < 8.7) { const mid = (yx + mx) / 2; const k = seg(t, T_B, 8.7); cp = V(mid - 3.4 + k * .3, 1.65, 4.9); ct = V(mid - .2, 1.35, 1.8); fov = 36; }
  else { const mid = (yx + mx) / 2; const k0 = 1; const push = sseg(t, 9.85, 10.7); cp = V(mid + 3.3, 1.95, 2.6); ct = V(mid - 2, 1.4, 1.8); cp.lerp(V(-6.6, 1.6, 1.8), push * .75); ct.lerp(V(-9, 1.4, 1.75), push); fov = lerp(38, 34, push); }
  camLook(cp, ct, fov);
  overlays.push(() => {
    vignette(.55);
    const ty = project(YOU.head), tm = project(MACH.head, .62);
    const youA = seg(t, 1.8, 2.3); tag('أنت', ty, youA * (1 - seg(t, 10.2, 10.4)), 1);
    tag('ميكافيلي', tm, seg(t, 3.7, 4.0) * (1 - seg(t, 10.2, 10.4)), 1, '#ffe3a0');
    caption('كل يوم… نفس الدايرة', t, .35, 3.1, 250);
    caption('لحد ما ظهر ميكافيلي', t, 3.5, 6.4, 250, 74, '#ffd36b');
    caption('الطريق للحرية المالية', t, 6.9, 9.6, 250);
  });
  return office;
}

// ---------------- STAIRS ----------------
function shotStairs(t) {
  // storm amount & green progress
  const green = sseg(t, 28.2, 30.2);
  const rain = 1 - sseg(t, 28.5, 30.5);
  stairs.background.copy(STORM_BG).lerp(GOLD_BG, green);
  stairs.fog.color.copy(stairs.background); stairs.fog.density = lerp(.045, .02, green);
  // lightning
  let lit = 0; for (const lt of [11.4, 14.25, 16.6, 18.4, 26.0]) { const d = t - lt; if (d > 0 && d < .45) lit = Math.max(lit, (d < .06 ? 1 : d < .12 ? .35 : d < .18 ? .8 : 0) * (1 - d / .45)); }
  stairsLights.hemi.intensity = lerp(.9, 1.5, green) + lit * 3;
  stairsLights.hemi.color.set(0xa9b0c4).lerp(new THREE.Color(0xffe4c0), green);
  stairsLights.key.intensity = lerp(1.4, 3.0, green) + lit * 2;
  stairsLights.key.color.set(0xc9d4ff).lerp(new THREE.Color(0xffd0a0), green);
  stairsLights.rim.intensity = .9 * (1 - green);
  tickerMat.map = t > 28.6 ? tickerGreen : tickerRed;
  for (const cd of candles) {
    const sw = clamp((t - (28.0 + cd.d / 60 * 1.8 + cd.sw)) / .35);
    cd.mat.color.set(0xe0232f).lerp(new THREE.Color(0x1ed66e), sw); cd.mat.emissive.set(0x7a0a10).lerp(new THREE.Color(0x0a5a28), sw);
    cd.g.position.y = cd.by + Math.sin(t * .8 + cd.ph) * .3 - (1 - sw) * (t - 10) * .12 + sw * (t - 28) * .6;
  }
  for (const c of clouds) { c.sp.position.x = c.x0 + t * c.v; c.sm.opacity = .85 * (1 - green * .8); c.sm.color.set(0x6a6068).lerp(new THREE.Color(0xffe0c0), green); }
  resetPose(YOU); resetPose(MACH);
  let yd, yxp = .45, yry = PI, md, mxp = -.7, mry = PI;
  let cp, ct, fov = 40;
  let shakeAmp = 0;
  // --- C: eager climb
  const fallT = 14.25;
  if (t < fallT) {
    const k = t - T_C; yd = .5 + k * 1.55;
    walkCycle(YOU, k * 10.5, 1, { run: true, lean: .38, lift: 1.6, stride: 1.1, hipBias: -.25 });
    setFace(YOU, { mood: .9, close: .0, brow: -.5, browY: 1 });
    md = -1.5 + k * .85; walkCycle(MACH, k * 6.5, 1, { lift: 1.2, hipBias: -.15, stride: .8 });
    if (t > 13.6) { const kk = seg(t, 13.6, fallT); setFace(YOU, { mood: -.6 * kk + .9 * (1 - kk), close: 0, brow: .8 * kk, browY: 1.5 * kk }); YOU.head.rotation.x = -.3 * kk; YOU.shL.rotation.x = -1.6 * kk; YOU.shR.rotation.x = -1.6 * kk; YOU.elL.rotation.x = -1.2 * kk; YOU.elR.rotation.x = -1.2 * kk; }
  } else if (t < 15.3) {
    // tumble down
    const k = seg(t, fallT, 15.3); const e = 1 - Math.pow(1 - k, 2);
    yd = lerp(.5 + (fallT - T_C) * 1.55, 3.6, e); yxp = lerp(.45, -.55, e);
    YOU.root.rotation.x = 0;
    resetPose(YOU);
    YOU.spine.rotation.x = -PI * 2 * e; // tumble
    YOU.hipL.rotation.x = -1.4; YOU.hipR.rotation.x = -1.2; YOU.knL.rotation.x = 1.5; YOU.knR.rotation.x = 1.2;
    YOU.shL.rotation.x = -2.5; YOU.shR.rotation.x = -2.1;
    YOU.hips.position.y = lerp(.9, .5, e) + Math.sin(k * PI) * .5;
    yry = lerp(PI, PI * 2, e);
    setFace(YOU, { mood: -.9, close: .8, brow: .9, browY: 1 });
    md = -1.5 + (t - T_C) * .85; mxp = -.7 - seg(t, fallT, 15.3) * 1.3; walkCycle(MACH, (t - T_C) * 6.5, .4, { hipBias: -.15 });
    shakeAmp = .12 * (1 - k);
  } else {
    yd = 3.6;
  }
  // defeated sitting & D: help
  if (t >= 15.3 && t < T_E) {
    yry = 0; yxp = -.55;
    const standK = sseg(t, 21.8, 22.9);
    // sit pose
    const sitY = .45;
    YOU.hips.position.y = lerp(sitY, YOU.baseY, standK);
    YOU.hipL.rotation.x = lerp(-1.45, 0, standK); YOU.hipR.rotation.x = lerp(-1.35, 0, standK);
    YOU.knL.rotation.x = lerp(1.25, .05, standK); YOU.knR.rotation.x = lerp(1.15, .05, standK);
    YOU.hipL.rotation.z = lerp(.18, 0, standK); YOU.hipR.rotation.z = lerp(-.18, 0, standK);
    YOU.spine.rotation.x = lerp(.5, 0, standK);
    YOU.head.rotation.x = lerp(.45, -.05, sseg(t, 20.0, 21.0));
    YOU.shL.rotation.x = lerp(-.7, 0, standK); YOU.shR.rotation.x = lerp(-.7, 0, standK); YOU.elL.rotation.x = lerp(-.9, -.15, standK); YOU.elR.rotation.x = lerp(-.9, -.15, standK);
    YOU.shL.rotation.z = .25; YOU.shR.rotation.z = -.25;
    // look up at mach
    const lookUp = sseg(t, 20.0, 20.8);
    YOU.head.rotation.y = lookUp * -.35; yry = -.55 * sseg(t, 19.2, 20.2);
    // reach hand (right hand → x negative side)
    const reach = sseg(t, 20.9, 21.5) * (1 - sseg(t, 23.0, 23.5));
    YOU.shR.rotation.x = lerp(YOU.shR.rotation.x, -1.5, reach); YOU.shR.rotation.z = lerp(-.25, .2, reach); YOU.elR.rotation.x = lerp(YOU.elR.rotation.x, -.1, reach);
    const mood = lerp(-.85, .55, sseg(t, 22.4, 23.6));
    setFace(YOU, { mood, close: lerp(.55, .05, lookUp) - blinkAt(t, 1) * .4, brow: lerp(.8, -.2, sseg(t, 21.5, 23)), browY: lerp(1, 0, lookUp), ly: lerp(-.6, .5, lookUp), lx: lookUp * -.6 });
    // Machiavelli approaches
    const ap = sseg(t, 18.6, 20.2);
    md = lerp(-1.5 + (15.3 - T_C) * .85 + (Math.min(t, 18.6) - 15.3) * .1, 2.75, ap);
    if (t < 20.2) walkCycle(MACH, t * 6.5, t < 18.6 ? .5 : 1, { hipBias: .0, stride: .8 });
    mxp = lerp(-2.0, -1.5, ap); mry = lerp(PI, PI * 0.62, sseg(t, 19.8, 20.4));
    if (t > 20.2) mry = faceTo(V(mxp, 0, -2.75), V(yxp, 0, -yd)) + .35;
    const offer = sseg(t, 20.5, 21.0) * (1 - sseg(t, 23.0, 23.6));
    MACH.shR.rotation.x = -1.15 * offer; MACH.elR.rotation.x = -.2 * offer; MACH.shR.rotation.z = -.1 - .1 * offer;
    MACH.spine.rotation.x = .18 * offer;
    // pull
    const pull = sseg(t, 21.8, 22.9) * (1 - sseg(t, 23.0, 23.6));
    MACH.spine.rotation.x -= .25 * pull;
    setFace(MACH, { mood: .55, close: .3 - blinkAt(t, 2) * .7, brow: .2, lx: .4, ly: -.3 });
    // book raise when speaking second line
    const bookUp = sseg(t, 23.4, 23.9) * (1 - sseg(t, 24.6, 25));
    MACH.shL.rotation.x = -1.0 * bookUp; MACH.elL.rotation.x = -.9 * bookUp;
    if (t > 23.6) { YOU.root.rotation.y = 0; }
  }
  // --- E: climb together
  if (t >= T_E) {
    const k = t - T_E - .3;
    const start = sseg(t, T_E, T_E + .6);
    yd = 3.6 + Math.max(0, k) * 1.45; md = 2.75 + Math.max(0, k) * 1.45 - .15;
    yry = lerp(0, PI, start); mry = lerp(MACH.root.rotation.y || PI * .6, PI, start);
    // dodge
    const dodge = sseg(t, 27.05, 27.4) * (1 - sseg(t, 28.0, 28.6));
    yxp = lerp(-.55, .45, start) + dodge * 1.05; mxp = lerp(-1.5, -.65, start);
    walkCycle(YOU, k * 8.5, k > 0 ? 1 : 0, { lift: 1.5, hipBias: -.22, lean: .18 });
    walkCycle(MACH, k * 8.5 + 1.2, k > 0 ? 1 : 0, { lift: 1.3, hipBias: -.15, stride: .85 });
    if (dodge > 0 && dodge < 1) YOU.hips.position.y += Math.sin(dodge * PI) * .35;
    MACH.lantern.visible = true; MACH.lanternLight.intensity = 6 * (1 - green * .6);
    MACH.shR.rotation.x = -.55; MACH.elR.rotation.x = -.7;
    setFace(YOU, { mood: .5, close: .1, brow: -.2 }); setFace(MACH, { mood: .5, close: .3 });
    if (t > 28.9) { YOU.head.rotation.x = -.35 * sseg(t, 28.9, 29.4); MACH.head.rotation.x = -.3 * sseg(t, 29, 29.5); }
  }
  // boulders
  placeBoulder(B1, t, 12.55, 14.25, 22, yd0(fallT), .45, .45);
  if (t > 14.25) placeBoulder(B1, t, 14.25, 15.6, 6.8, -4, .45, 3.8);
  placeBoulder(B2, t, 15.4, 17.6, 22, -3, 1.6, 1.9);
  placeBoulder(B3, t, 16.3, 18.6, 22, -3, -1.5, -1.8);
  placeBoulder(B4, t, 25.9, 28.4, 24, -3, .45, .45);
  // characters
  if (t < 15.3 && t >= fallT) YOU.root.rotation.x = 0;
  place(YOU, stairs, yxp, stH(yd), -yd, yry);
  place(MACH, stairs, mxp, stH(Math.max(md, -3)), -md, mry);
  // camera
  if (t < fallT) {
    const k = t - T_C; const d = .5 + k * 1.55;
    cp = V(1.0, stH(d - 3.4) + 1.15, -(d - 3.6)); ct = V(.1, stH(d + 2.5) + 1.2, -(d + 2.5)); fov = 42;
    if (t < 11.6) { const kk = easeInOut(seg(t, T_C, 11.6)); cp.y += (1 - kk) * 2.5; cp.z += (1 - kk) * 2; }
  } else if (t < T_D - .1) {
    const k = sseg(t, fallT, 15.6);
    const a = V(1.0, stH(3.5 - 3.4) + 1.15, -(3.5 - 3.6) + 3), b = V(.3, stH(3.6) + 1.15, -.15);
    cp = a.lerp(b, k); ct = V(-.45, stH(3.6) + .75, -3.6); fov = lerp(42, 34, k);
    cp.add(V(0, 0, -sseg(t, 15.6, 19) * .4));
  } else if (t < T_E) {
    // D: side two-shot
    const k = easeInOut(seg(t, T_D - .1, 20.4));
    const side = V(1.75, stH(3.2) + 1.55, -.25), front = V(.3, stH(3.6) + 1.15, -.55);
    cp = front.clone().lerp(side, k); ct = V(-1.12, stH(3.2) + lerp(.8, 1.05, k), -3.15); fov = lerp(34, 38, k);
    cp.add(V(0, sseg(t, 21.8, 23) * .25, -sseg(t, 20.4, 25) * .35));
  } else {
    const k = Math.max(0, t - T_E - .3); const d = 3.6 + k * 1.45;
    const intro = easeInOut(seg(t, T_E, T_E + 1.2));
    const behind = V(-.05, stH(d - 5.4) + 2.0, -(d - 5.6)), tg = V(-.05, stH(d + 3) + 1.1, -(d + 3));
    const prev = V(1.45, stH(3.2) + 1.8, -.6);
    cp = prev.lerp(behind, intro); ct = V(-1.0, stH(3.2) + 1.0, -3.2).lerp(tg, intro); fov = 42;
    if (t > 28.8) { const u = sseg(t, 28.8, 30.8); ct.y += u * 4; fov = 42 + u * 6; }
  }
  if (shakeAmp > 0) cp.add(shake(t, shakeAmp));
  if (lit > .5) cp.add(shake(t, .02 * lit));
  camLook(cp, ct, fov);
  updateRain(t, rain);
  overlays.push(() => {
    vignette(lerp(.6, .3, green), green > .5 ? '60,30,0' : '0,0,0');
    if (lit > 0) flash(lit * .35, '220,225,255');
    const ty = project(YOU.head, t > 15.3 && t < 22.5 ? .42 : .5), tm = project(MACH.head, .62);
    const tagA = seg(t, 11.2, 11.6) * (1 - seg(t, 30.3, 30.6));
    tag('أنت', ty, tagA); tag('ميكافيلي', tm, tagA * (t > 13 && t < 18.5 ? .0 : 1), 1, '#ffe3a0');
    caption('حماس… من غير خطة', t, 11.2, 13.9);
    caption('أول خسارة… أول صدمة', t, 14.5, 18.6, 330, 78, '#ff6b6b');
    bubble('قوم… الخسارة درس، مش نهاية', tm, t, 20.3, 22.6, -1);
    bubble('السوق بيكافئ اللي عنده خطة وصبر', tm, t, 22.8, 24.9, -1);
    caption('خطوة بخطوة… بعقل مش بعاطفة', t, 25.5, 28.2);
    caption('والصبر بيقلب الأحمر أخضر', t, 28.5, 30.5, 330, 74, '#5dff9e');
  });
  return stairs;
}
function yd0(fallT) { return .5 + (fallT - T_C) * 1.55; }

// ---------------- TOP ----------------
function shotTop(t) {
  resetPose(YOU); resetPose(MACH);
  const k = t - T_F;
  // arrive walking forward 31-32.6
  const arr = sseg(t, T_F, 32.8);
  const yz = lerp(-1.6, .4, arr), mz = lerp(-1.9, .1, arr);
  if (t < 32.8) { walkCycle(YOU, k * 7.5, 1 - arr * .8, {}); walkCycle(MACH, k * 7.5 + 1, 1 - arr * .8, { stride: .85 }); }
  setFace(YOU, { mood: lerp(.4, 1, sseg(t, 33, 33.6)), close: .05 - blinkAt(t) * .2, brow: -.3, browY: .6 });
  setFace(MACH, { mood: .7, close: .35 - blinkAt(t, 5) * .6, brow: .3, lx: .5 });
  // victory fist 33.4+
  const fist = sseg(t, 33.3, 33.8);
  YOU.shR.rotation.x = -2.9 * fist; YOU.shR.rotation.z = -.1 - .15 * fist; YOU.elR.rotation.x = -.35 * fist;
  YOU.hips.position.y += Math.sin(seg(t, 33.3, 33.9) * PI) * .15;
  // mach hand on shoulder
  const hand = sseg(t, 33.6, 34.2);
  MACH.shL.rotation.x = -.9 * hand; MACH.shL.rotation.z = .1 - .55 * hand; MACH.elL.rotation.x = -.4 * hand;
  MACH.head.rotation.y = .35 * hand; MACH.head.rotation.x = Math.sin(seg(t, 34.2, 35) * PI * 2) * .12;
  MACH.book.visible = false;
  place(YOU, top, .45, 0, yz, 0); place(MACH, top, -.5, 0, mz, .1 * hand);
  for (const { n, ph } of crowd) {
    resetPose(n); const cl = Math.abs(Math.sin(t * 11 + ph));
    n.shL.rotation.x = -1.05; n.shR.rotation.x = -1.05; n.shL.rotation.z = -.3 - cl * .25; n.shR.rotation.z = .3 + cl * .25; n.elL.rotation.x = -1.0; n.elR.rotation.x = -1.0;
    setFace(n, { mood: .8, close: .1 });
    n.hips.position.y += Math.abs(Math.sin(t * 5 + ph)) * .03;
  }
  updateConfetti(t, 33.4);
  // camera
  const ck = easeInOut(seg(t, T_F, 34.6));
  let cp = V(lerp(.4, 0, ck), lerp(1.35, 1.75, ck), lerp(9.0, 5.3, ck)), ct = V(0, lerp(2.4, 1.55, ck), lerp(-3, 0, ck));
  if (t > 34.6) { const u = easeInOut(seg(t, 34.6, T_END)); cp = V(lerp(0, -.3, u), lerp(1.75, 2.3, u), lerp(5.3, 7.2, u)); ct = V(0, lerp(1.55, 2.2, u), 0); }
  camLook(cp, ct, 38);
  overlays.push(() => {
    vignette(.35, '50,20,0');
    const ty = project(YOU.head), tm = project(MACH.head, .62);
    const ta = seg(t, 31.6, 32) * (1 - seg(t, 34.9, 35.2));
    tag('أنت', ty, ta); tag('ميكافيلي', tm, ta, 1, '#ffe3a0');
    caption('من الخسارة… للمكسب', t, 31.4, 34.8, 560, 80, '#5dff9e');
    // title card
    const tk = seg(t, 35.0, 35.5);
    if (tk > 0) {
      const g = ctx.createLinearGradient(0, H * .45, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(10,4,2,${.8 * tk})`); ctx.fillStyle = g; ctx.fillRect(0, H * .45, W, H * .55);
      ctx.save(); ctx.globalAlpha = tk; ctx.translate(W / 2, H * .78); const s = .7 + .3 * easeOutBack(tk); ctx.scale(s, s);
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 170px ${FONT}`; ctx.lineJoin = 'round'; ctx.lineWidth = 26; ctx.strokeStyle = '#1a0606'; ctx.strokeText('ميكافيلي', 0, 0);
      const gg = ctx.createLinearGradient(0, -80, 0, 80); gg.addColorStop(0, '#fff3c4'); gg.addColorStop(.5, '#f2c14e'); gg.addColorStop(1, '#b8801f'); ctx.fillStyle = gg; ctx.fillText('ميكافيلي', 0, 0);
      ctx.font = `800 56px ${FONT}`; ctx.lineWidth = 12; ctx.strokeText('مساعدك في رحلة البورصة المصرية', 0, 140); ctx.fillStyle = '#ffffff'; ctx.fillText('مساعدك في رحلة البورصة المصرية', 0, 140);
      ctx.restore();
    }
  });
  return top;
}

// boot
window.T_END = T_END;
window.renderAt = (t) => renderAt(t);
window.frameJPEG = (t, q = .92) => { renderAt(t); return out.toDataURL('image/jpeg', q); };
window.READY = true;
