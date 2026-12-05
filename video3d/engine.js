// Deterministic 3D renderer: window.render(t) draws frame at time t (seconds).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildShots } from './shots.js';

const TL = window.TL;
const W = 1920, H = 1080;
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
const PR = +(new URLSearchParams(location.search).get('pr') || 1);
renderer.setPixelRatio(PR); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = .35;
scene.background = new THREE.Color(0x05060a);
scene.fog = new THREE.FogExp2(0x05060a, 0.018);
const camera = new THREE.PerspectiveCamera(35, W / H, 0.05, 400);

const composer = new EffectComposer(renderer); composer.setPixelRatio(PR);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.45, 0.5, 0.9);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 1.0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec4 c=texture2D(tDiffuse,vUv);
      vec2 d=vUv-.5; float v=smoothstep(.85,.25,length(d*vec2(1.,.8)))*.55+.45; c.rgb*=mix(1.,v,uVig);
      c.rgb+= (h(vUv*vec2(1920.,1080.)+uTime*61.)-.5)*.035;
      c.rgb = mix(c.rgb, c.rgb*vec3(1.04,1.0,.94), .6);
      gl_FragColor=c; }`
});
composer.addPass(grade);
composer.addPass(new OutputPass());

// ───────── kit ─────────
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = {
  out: x => 1 - Math.pow(1 - clamp(x), 3),
  inOut: x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
  back: x => { x = clamp(x); const c = 1.7, c3 = c + 1; return 1 + c3 * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); },
  in: x => Math.pow(clamp(x), 3),
};
const lerp = (a, b, p) => a + (b - a) * p;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rand(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function textTex(text, o = {}) {
  const { font = '900 120px Cairo', color = '#fff', bg = null, w = 1024, h = 256, align = 'center', stroke = null, lines = null, lh = 1.25, pad = 0 } = o;
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.direction = 'rtl';
    const ls = lines || [text]; const fs = parseInt(font.match(/(\d+)px/)[1]);
    ls.forEach((l, i) => {
      const y = h / 2 + (i - (ls.length - 1) / 2) * fs * lh;
      const x = align === 'center' ? w / 2 : align === 'right' ? w - pad : pad;
      if (stroke) { g.lineWidth = stroke[1]; g.strokeStyle = stroke[0]; g.strokeText(l, x, y); }
      g.fillText(l, x, y);
    });
  });
}
function textPlane(text, width, o = {}) {
  const tex = textTex(text, o); const aspect = (o.h || 256) / (o.w || 1024);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * aspect),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  return m;
}
const M = {
  gold: () => new THREE.MeshStandardMaterial({ color: 0xE8B54A, metalness: 1, roughness: .22 }),
  brass: () => new THREE.MeshStandardMaterial({ color: 0xB8862E, metalness: 1, roughness: .35 }),
  steel: () => new THREE.MeshStandardMaterial({ color: 0xB9C0C8, metalness: 1, roughness: .28 }),
  dark: () => new THREE.MeshStandardMaterial({ color: 0x1a1d24, metalness: .6, roughness: .4 }),
  matte: (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0, roughness: .65 }),
  plastic: (c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: .3, clearcoat: .8, clearcoatRoughness: .2 }),
  glow: (c, i = 3) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: c, emissiveIntensity: i }),
  glass: (c = 0x9fd8ff) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: .05, transparent: true, opacity: .35, clearcoat: 1, envMapIntensity: 2 }),
  leather: (c = 0x2a1a14) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .55, sheen: 1, sheenColor: new THREE.Color(0x553322), clearcoat: .3 }),
};
function floor(color = 0x0b0d13, size = 200, rough = .32) {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color, metalness: .35, roughness: rough }));
  f.rotation.x = -Math.PI / 2; f.receiveShadow = true; return f;
}
function spot(color, intensity, pos, target, angle = .5, shadow = true) {
  const s = new THREE.SpotLight(color, intensity * .12, 0, angle, .55, 1.4); s.position.copy(pos); s.target.position.copy(target);
  if (shadow) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.bias = -0.0004; s.shadow.radius = 4; }
  return [s, s.target];
}
function shadowAll(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; }
// camera move: from/to positions & look targets with easing over [0,1]
function camMove(p, a, b, la, lb, fovA = 35, fovB = fovA) {
  const e = ease.inOut(p);
  camera.position.lerpVectors(a, b, e);
  const l = new THREE.Vector3().lerpVectors(la, lb, e); camera.lookAt(l);
  if (camera.fov !== lerp(fovA, fovB, e)) { camera.fov = lerp(fovA, fovB, e); camera.updateProjectionMatrix(); }
}
// 3D-anchored HTML labels
const tagsEl = document.getElementById('tags');
function tag3(html, cls = '') { const d = document.createElement('div'); d.className = 'tag3 ' + cls; d.innerHTML = html; tagsEl.appendChild(d); return d; }
const _v = new THREE.Vector3();
function placeTag(el, world, op = 1, scale = 1) {
  camera.updateMatrixWorld(); _v.copy(world).project(camera);
  const x = (_v.x * .5 + .5) * W, y = (-_v.y * .5 + .5) * H;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  el.style.transform = `translate(-50%,-50%) scale(${scale})`;
  el.style.opacity = _v.z < 1 ? op : 0;
}

function scr(el, x, y, op = 1, scale = 1) { el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.transform = `translate(-50%,-50%) scale(${scale})`; el.style.opacity = op; }
const kit = { scr, THREE, scene, camera, renderer, bloom, grade, clamp, ease, lerp, V, rand, canvasTex, textTex, textPlane, M, floor, spot, shadowAll, camMove, tag3, placeTag };

// ───────── shots ─────────
const cues = TL.cues.slice().sort((a, b) => a.t - b.t);
const SH = buildShots(kit);
const shots = cues.map((c, i) => {
  const key = c.scene + ':' + c.tag;
  const def = SH[key];
  if (!def) console.warn('no shot', key);
  const t0 = i === 0 ? 0 : c.t - 0.15;
  const t1 = i + 1 < cues.length ? cues[i + 1].t - 0.15 : TL.duration;
  return { key, def, t0, t1, built: null };
});
// merged shots: a def may say {continue:true} to reuse the previous shot's group (no cut)
for (let i = 1; i < shots.length; i++) if (shots[i].def && shots[i].def.continue) { shots[i].parent = shots[i - 1].parent || shots[i - 1]; }

function getBuilt(s) {
  const owner = s.parent || s;
  if (!owner.built) {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    const tags = [];
    const ctx = { group: g, tag: (h, c) => { const e = tag3(h, c); tags.push(e); return e; } };
    owner.built = { g, tags, upd: owner.def ? owner.def.build(ctx) : (() => {}) };
  }
  return owner.built;
}

// ───────── overlay ─────────
const capEl = document.getElementById('cap'), keyEl = document.getElementById('key'), chapEl = document.getElementById('chap'), flashEl = document.getElementById('flash');
const CHAP = ['', 'اللغز الأول: إنفيديا', 'اللغز الأول: الصفقة', 'اللغز التاني: القفل', 'اللغز التالت: إسبانيا', 'الخلاصة', ''];
let lastPhrase = -1;
function overlay(T, shot) {
  // captions with active word
  const ph = TL.phrases.findIndex(p => T >= p[0].s - .15 && T <= p[p.length - 1].e + .35);
  if (ph < 0) { capEl.style.opacity = 0; }
  else {
    const p = TL.phrases[ph];
    if (ph !== lastPhrase) { capEl.innerHTML = p.map(w => `<span>${w.w}</span>`).join(' '); lastPhrase = ph; }
    capEl.style.opacity = 1;
    [...capEl.children].forEach((s, i) => { const w = p[i]; s.className = T >= w.s && T <= w.e + .05 ? 'on' : T > w.e ? 'done' : ''; });
  }
  // big keyword (from shot def)
  const k = shot.def && shot.def.key;
  if (k && T - shot.t0 < (shot.def.keyDur || 99)) {
    const p = clamp((T - shot.t0 - (shot.def.keyAt || .15)) / .35);
    if (keyEl.dataset.k !== shot.key) { keyEl.innerHTML = k; keyEl.dataset.k = shot.key; }
    keyEl.style.opacity = p; keyEl.style.transform = `scale(${.7 + .3 * ease.back(p)})`;
    keyEl.style.top = (shot.def.keyTop ?? 110) + 'px';
  } else keyEl.style.opacity = 0;
  // chapter tag
  const sc = TL.scenes.find(s => T >= s.start - .5 && T < s.end + .5);
  const ct = sc ? CHAP[sc.scene] : '';
  chapEl.textContent = ct; chapEl.style.opacity = ct ? 1 : 0;
  // cut flash: dip to black over 3 frames on hard cuts
  const since = T - shot.t0;
  flashEl.style.opacity = shot.parent ? 0 : clamp(1 - since / .12) * .85;
}

function disposeOwner(o) {
  const bt = o.built; if (!bt) return;
  bt.g.traverse(m => {
    if (m.geometry) m.geometry.dispose();
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(mt => { for (const k in mt) { const v = mt[k]; if (v && v.isTexture) v.dispose(); } mt.dispose(); });
    if (m.isLight && m.shadow && m.shadow.map) m.shadow.map.dispose();
    if (m.dispose && m.isInstancedMesh) m.dispose();
  });
  scene.remove(bt.g); bt.tags.forEach(e => e.remove()); o.built = null;
}
let lastOwner = null;
window.render = function (T) {
  const shot = shots.find(s => T >= s.t0 && T < s.t1) || shots[shots.length - 1];
  const own = shot.parent || shot;
  if (lastOwner && lastOwner !== own) disposeOwner(lastOwner);
  lastOwner = own;
  const b = getBuilt(shot);
  scene.children.forEach(c => { if (c.isGroup) c.visible = (c === b.g); });
  document.querySelectorAll('.tag3').forEach(e => { if (!b.tags.includes(e)) e.style.opacity = 0; });
  const owner = shot.parent || shot;
  // defaults each frame
  scene.background.set(0x05060a); scene.fog.density = 0.018; bloom.strength = 0.45; bloom.threshold = 0.9; renderer.toneMappingExposure = 0.9; scene.environmentIntensity = .35; grade.uniforms.uVig.value = 1;
  b.upd(T - owner.t0, T, { t0: owner.t0, t1: shots.filter(s => (s.parent || s) === owner).slice(-1)[0].t1, shotT: T - shot.t0, shotKey: shot.key });
  grade.uniforms.uTime.value = T;
  overlay(T, shot);
  composer.render();
};
await Promise.all(['900 40px Cairo','700 40px Cairo','40px Lalezar','700 40px Amiri'].map(f => document.fonts.load(f, 'اختبار abc')));
window.READY = true;
