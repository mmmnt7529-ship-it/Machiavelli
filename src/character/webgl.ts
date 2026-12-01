import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ch, MOOD_RIM } from './state';

export interface ShamaRenderer {
  setSize(w: number, h: number): void;
  setRunning(on: boolean): void;
  dispose(): void;
}

interface Options {
  mobile: boolean;
  tier: 'high' | 'low';
  reduced: () => boolean;
  onLost: () => void;
}

const BODY_W = 1.1;
const BODY_H = 2.3;
const BODY_D = 0.82;
const FRONT = BODY_D / 2;

export function createShama(canvas: HTMLCanvasElement, opts: Options): ShamaRenderer {
  const { mobile, tier } = opts;
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: tier === 'high',
    powerPreference: mobile ? 'low-power' : 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const maxDpr = mobile ? 1.25 : 1.5;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    opts.onLost();
  });

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new PerspectiveCamera(26, 0.7, 0.1, 50);
  camera.position.set(0, 0.05, 8.9);
  camera.lookAt(0, 0.05, 0);

  // warm ivory key + cool graphite fill
  const key = new DirectionalLight(new Color('#FFF4E2'), 1.6);
  key.position.set(-3, 4, 5);
  const fill = new DirectionalLight(new Color('#9FB3C8'), 0.5);
  fill.position.set(4, -1, 3);
  scene.add(key, fill, new AmbientLight(0xffffff, 0.15));

  /* ---------------- materials ---------------- */
  const rimUniforms = {
    rimColor: { value: new Color(MOOD_RIM.neutral.color) },
    rimStrength: { value: MOOD_RIM.neutral.strength },
  };
  const bodyMat = new MeshPhysicalMaterial({
    color: new Color('#2E3238'),
    metalness: 1,
    roughness: 0.17,
    clearcoat: tier === 'high' ? 0.7 : 0,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.05,
    emissive: new Color('#00C77B'),
    emissiveIntensity: 0.0,
  });
  bodyMat.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.rimColor = rimUniforms.rimColor;
    shader.uniforms.rimStrength = rimUniforms.rimStrength;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;')
      .replace(
        '#include <opaque_fragment>',
        `float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
outgoingLight += rimColor * rimF * rimStrength;
#include <opaque_fragment>`,
      );
  };

  const wickMat = new MeshPhysicalMaterial({ color: new Color('#A5ABB3'), metalness: 1, roughness: 0.28 });
  const ringMat = new MeshPhysicalMaterial({ color: new Color('#7B828C'), metalness: 1, roughness: 0.22 });
  const frameMat = new MeshPhysicalMaterial({ color: new Color('#D9DDE2'), metalness: 1, roughness: 0.12 });
  const eyeMat = new MeshPhysicalMaterial({
    color: new Color('#040405'),
    metalness: 0.1,
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.4,
  });
  const glintMat = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const mouthMat = new MeshBasicMaterial({ color: new Color('#050506') });
  const glassesMat = new MeshPhysicalMaterial({ color: new Color('#0B0B0D'), metalness: 1, roughness: 0.1, clearcoat: 1 });

  /* ---------------- geometry (procedural, tiny) ---------------- */
  const seg = tier === 'high' ? 5 : 3;
  const root = new Group();
  root.position.y = -BODY_H / 2;
  scene.add(root);

  const bodyGroup = new Group();
  bodyGroup.position.y = BODY_H / 2;
  root.add(bodyGroup);

  const body = new Mesh(new RoundedBoxGeometry(BODY_W, BODY_H, BODY_D, seg, 0.17), bodyMat);
  bodyGroup.add(body);

  // wicks — the upper one doubles as an eyebrow
  const wickGeo = new CylinderGeometry(0.032, 0.032, 0.52, 10);
  const upperHinge = new Group();
  upperHinge.position.y = BODY_H / 2 - 0.02;
  const upper = new Mesh(wickGeo, wickMat);
  upper.position.y = 0.26;
  upperHinge.add(upper);
  const lower = new Mesh(wickGeo, wickMat);
  lower.position.y = -BODY_H / 2 - 0.24;
  bodyGroup.add(upperHinge, lower);

  // face
  const face = new Group();
  bodyGroup.add(face);
  const eyeGeo = new SphereGeometry(0.112, 24, 16);
  const ringGeo = new TorusGeometry(0.128, 0.008, 8, 36);
  const glintGeo = new SphereGeometry(0.019, 10, 8);
  const eyes: { group: Group; glint: Mesh }[] = [];
  for (const side of [-1, 1]) {
    const ring = new Mesh(ringGeo, ringMat);
    ring.position.set(side * 0.235, 0.52, FRONT + 0.001);
    ring.scale.set(1, 1.22, 1);
    const g = new Group();
    g.position.set(side * 0.235, 0.52, FRONT - 0.01);
    const eye = new Mesh(eyeGeo, eyeMat);
    eye.scale.set(1, 1.22, 0.42);
    const glint = new Mesh(glintGeo, glintMat);
    glint.position.set(0.028, 0.045, 0.05);
    g.add(eye, glint);
    face.add(ring, g);
    eyes.push({ group: g, glint });
  }

  const mouth = new Mesh(new CapsuleGeometry(0.017, 0.18, 4, 10), mouthMat);
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, 0.13, FRONT + 0.004);
  face.add(mouth);

  // internal price line / waveform panel
  const panelCanvas = document.createElement('canvas');
  panelCanvas.width = 256;
  panelCanvas.height = 176;
  const pctx = panelCanvas.getContext('2d')!;
  const panelTex = new CanvasTexture(panelCanvas);
  panelTex.colorSpace = SRGBColorSpace;
  const panel = new Mesh(
    new PlaneGeometry(0.8, 0.55),
    new MeshBasicMaterial({ map: panelTex, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  panel.position.set(0, -0.5, FRONT + 0.003);
  face.add(panel);

  // glasses (easter egg)
  const glasses = new Group();
  const lensGeo = new RoundedBoxGeometry(0.34, 0.2, 0.04, 2, 0.05);
  const rimGeo = new RoundedBoxGeometry(0.375, 0.235, 0.03, 2, 0.06);
  const shineGeo = new PlaneGeometry(0.2, 0.022);
  const shineMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, toneMapped: false });
  for (const side of [-1, 1]) {
    const rimMesh = new Mesh(rimGeo, frameMat);
    rimMesh.position.set(side * 0.235, 0, -0.012);
    const lens = new Mesh(lensGeo, glassesMat);
    lens.position.x = side * 0.235;
    const shine = new Mesh(shineGeo, shineMat);
    shine.position.set(side * 0.235 + 0.03, 0.05, 0.022);
    shine.rotation.z = 0.35;
    glasses.add(rimMesh, lens, shine);
  }
  const bridge = new Mesh(new BoxGeometry(0.16, 0.03, 0.03), frameMat);
  bridge.position.y = 0.04;
  glasses.add(bridge);
  glasses.position.set(0, 0.52, FRONT + 0.05);
  glasses.visible = false;
  bodyGroup.add(glasses);

  /* ---------------- per-frame ---------------- */
  const d = { gazeX: ch.gazeX, gazeY: ch.gazeY, open: ch.mouthOpen, wide: ch.mouthWide, speak: 0, rim: 0.3 };
  const rimTarget = new Color();
  let time = 0;
  let last = performance.now();
  let accum = 0;
  const frameBudget = mobile ? 1 / 30 : 0;
  let panelFrame = 0;

  function drawPanel(t: number, speak: number, awake: number) {
    const w = panelCanvas.width;
    const h = panelCanvas.height;
    pctx.clearRect(0, 0, w, h);
    if (awake < 0.02) {
      panelTex.needsUpdate = true;
      return;
    }
    const pulse = 0.55 + 0.25 * Math.sin(t * 1.4);
    // soft internal glow
    const g = pctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.55);
    g.addColorStop(0, `rgba(0,199,123,${0.09 * pulse * awake})`);
    g.addColorStop(1, 'rgba(0,199,123,0)');
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, w, h);

    pctx.lineWidth = 4;
    pctx.lineCap = 'round';
    pctx.lineJoin = 'round';
    pctx.strokeStyle = `rgba(67,230,161,${(0.55 + 0.35 * pulse) * awake})`;
    pctx.beginPath();
    const n = 48;
    for (let i = 0; i <= n; i++) {
      const x = 16 + (i / n) * (w - 32);
      // price line (calm walk)
      const base = h * 0.58 - Math.sin(i * 0.33 + 0.6) * 14 - (i / n) * 26 + Math.sin(i * 1.7) * 4;
      // waveform when speaking
      const env = Math.sin((i / n) * Math.PI);
      const wave = Math.sin(i * 0.9 + t * 22) * Math.sin(i * 0.37 + t * 9) * 52 * speak * env;
      const y = base * (1 - speak) + (h * 0.5 + wave) * speak;
      if (i === 0) pctx.moveTo(x, y);
      else pctx.lineTo(x, y);
    }
    pctx.stroke();
    panelTex.needsUpdate = true;
  }

  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (frameBudget) {
      accum += dt;
      if (accum < frameBudget) return;
      accum = 0;
    }
    const step = frameBudget || dt;
    time += step;
    const reduced = opts.reduced();
    const k = (rate: number) => 1 - Math.exp(-rate * step);

    d.gazeX += (ch.gazeX - d.gazeX) * k(9);
    d.gazeY += (ch.gazeY - d.gazeY) * k(9);
    d.open += (ch.mouthOpen - d.open) * k(28);
    d.wide += (ch.mouthWide - d.wide) * k(28);
    d.speak += (ch.speak - d.speak) * k(14);

    // body pose
    root.rotation.y = ch.rotY + d.gazeX * 0.16;
    root.rotation.x = d.gazeY * 0.05;
    root.rotation.z = ch.lean;
    root.position.y = -BODY_H / 2 + ch.lift;
    const sq = Math.max(-1, Math.min(1, ch.squash));
    root.scale.set(1 - sq * 0.025, 1 + sq * 0.05, 1 - sq * 0.025);

    // face
    const awake = ch.awake;
    face.visible = awake > 0.01;
    eyes.forEach((e, i) => {
      const lid = Math.max(0.06, ch.eyes * (i === 1 ? 1 - ch.wink * 0.94 : 1));
      e.group.scale.set(awake, lid * awake, awake);
      e.glint.position.x = 0.026 + d.gazeX * 0.04;
      e.glint.position.y = 0.045 - d.gazeY * 0.035;
      e.glint.visible = lid > 0.4;
    });
    mouth.scale.set(1 + d.open * 3.6, (0.55 + d.wide * 0.6) * awake, 1);
    mouth.position.y = 0.13 - d.open * 0.02;

    // eyebrow wick
    const brow = ch.brow;
    upperHinge.position.y = BODY_H / 2 - 0.02 + Math.max(0, brow) * 0.07;
    upperHinge.rotation.z = Math.max(0, brow) * 0.14;
    upperHinge.rotation.x = Math.min(0, brow) * -0.32;

    // glasses
    glasses.visible = ch.glasses > 0.01;
    if (glasses.visible) {
      glasses.position.y = 0.52 + (1 - ch.glasses) * 0.8;
      glasses.scale.setScalar(0.6 + ch.glasses * 0.4);
    }

    // market-state rim
    const rim = MOOD_RIM[ch.mood];
    rimTarget.set(rim.color);
    rimUniforms.rimColor.value.lerp(rimTarget, k(5));
    const pulse = rim.pulse && !reduced ? 0.55 + 0.45 * Math.sin(time * 3.2) : 1;
    d.rim += (rim.strength * pulse - d.rim) * k(6);
    rimUniforms.rimStrength.value = d.rim;
    bodyMat.emissiveIntensity = awake * (reduced ? 0.006 : 0.004 + 0.005 * Math.sin(time * 1.4));

    panelFrame++;
    if (d.speak > 0.02 || panelFrame % (mobile ? 2 : 3) === 0) drawPanel(time, d.speak, awake);

    renderer.render(scene, camera);
  }

  let running = false;
  return {
    setSize(w, h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!running) renderer.render(scene, camera);
    },
    setRunning(on) {
      if (on === running) return;
      running = on;
      last = performance.now();
      renderer.setAnimationLoop(on ? frame : null);
    },
    dispose() {
      renderer.setAnimationLoop(null);
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
      });
      envTex.dispose();
      panelTex.dispose();
      renderer.dispose();
    },
  };
}
