/* Everything drawn in 3D. main.js decides the pose, this file only shows it. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SCALES, scaleTexture } from "./colours.js";
import { OUTER, createRing, studio } from "./ring.js";
import * as code from "./shaders.js";

const SIZE = [176, 164, 136];
const HALF = [1.06, 0.9877, 0.8191];
const HEIGHTS = [-0.3, -0.1, 0.12, 0.34, 0.56];
const FOV = 28;
const FAR = 9;
const VIEW = 2 * FAR * Math.tan(((FOV / 2) * Math.PI) / 180);
const SLICES = HEIGHTS.length;

async function loadScan(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`Could not load the scan (${answer.status})`);
  const stream = answer.body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function volumeTexture(raw) {
  const count = raw.length / 2;
  const both = new Uint8Array(raw.length);
  for (let i = 0; i < count; i++) {
    both[i * 2] = raw[i];
    both[i * 2 + 1] = raw[count + i];
  }
  const texture = new THREE.Data3DTexture(both, ...SIZE);
  texture.format = THREE.RGFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Points scattered over the surface of the scan. */
function surfacePoints(raw, wanted) {
  const [w, h, d] = SIZE;
  const shell = [];
  for (let z = 1; z < d - 1; z++)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1, i = x + w * (y + h * z); x < w - 1; x++, i++)
        if (raw[i] > 123 && raw[i] < 130) shell.push(i);
  const place = new Float32Array(wanted * 3);
  const seed = new Float32Array(wanted * 4).map(() => Math.random());
  for (let n = 0; n < wanted; n++) {
    const i = shell[Math.floor(Math.random() * shell.length)];
    const cell = [i % w, Math.floor(i / w) % h, Math.floor(i / (w * h))];
    cell.forEach((c, k) => { place[n * 3 + k] = ((c + Math.random()) / SIZE[k] - 0.5) * 2 * HALF[k]; });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(place, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  return geometry;
}

function digits() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 128;
  const c = canvas.getContext("2d");
  c.fillStyle = "#000";
  c.fillRect(0, 0, 640, 128);
  c.fillStyle = "#fff";
  c.font = "104px 'Wide', sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (let i = 0; i < 5; i++) c.fillText(String(i + 1), 64 + i * 128, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  return texture;
}

const u = (value) => ({ value });
const mix = (a, b, t) => a + (b - a) * t;

export async function createWorld(canvas, { small }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NoToneMapping;
  const raw = await loadScan("art/scan.bin");
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 30);
  camera.position.z = FAR;

  const scale = new THREE.DataTexture(scaleTexture(), 256, SCALES.length, THREE.RGBAFormat, THREE.FloatType);
  scale.minFilter = scale.magFilter = THREE.LinearFilter;
  scale.needsUpdate = true;
  const shared = { uVol: u(volumeTexture(raw)), uPal: u(scale), uPick: u(0.5 / SCALES.length), uTime: u(0) };

  const word = new THREE.CanvasTexture(document.createElement("canvas"));
  word.minFilter = THREE.LinearFilter;
  const back = {
    ...shared, uWord: u(word), uBack: u(new THREE.Color()), uInk: u(new THREE.Color()), uRect: u(new THREE.Vector4()),
    uView: u(new THREE.Vector2()), uCentre: u(new THREE.Vector2()), uPointer: u(new THREE.Vector2(-999, -999)),
    uGlowing: u(1), uScale: u(500), uIntro: u(0), uPoke: u(0),
  };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: back, vertexShader: code.backVertex, fragmentShader: code.backFragment, depthWrite: false, depthTest: false,
  }));
  wall.frustumCulled = false;
  wall.renderOrder = -10;
  scene.add(wall);

  const body = new THREE.Group();
  scene.add(body);

  const inside = { ...shared, uEye: u(new THREE.Vector3()), uLight: u(new THREE.Vector3()), uClip: u(new THREE.Matrix4()), uPlane: u(0), uSolid: u(1), uLift: u(0), uPixel: u(0.001) };
  const brain = new THREE.Mesh(new THREE.BoxGeometry(...HALF.map((v) => v * 2)), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: inside, vertexShader: code.brainVertex, fragmentShader: code.brainFragment, side: THREE.BackSide, transparent: true,
  }));
  brain.renderOrder = 1;

  const loose = { ...shared, uPlane: inside.uPlane, uFuzz: u(0), uSize: u(1), uAmount: u(1), uCover: u(0) };
  const fuzz = new THREE.Points(surfacePoints(raw, small ? 15000 : 42000), new THREE.ShaderMaterial({
    uniforms: loose, vertexShader: code.fuzzVertex, fragmentShader: code.fuzzFragment, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  fuzz.frustumCulled = false;
  fuzz.renderOrder = 5;

  const numbers = u(digits());
  const label = { uRight: u(new THREE.Vector2(0, 1)), uUp: u(new THREE.Vector2(-1, 0)), uCorner: u(new THREE.Vector2(0.64, 0.86)) };
  const card = new THREE.PlaneGeometry(2.3, 1.86);
  const sheet = (index, fragmentShader, extra) => {
    const uniforms = { ...shared, ...label, uDigits: numbers, uIndex: u(index), uShow: u(0), uWrong: u(0), ...extra };
    const mesh = new THREE.Mesh(card, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, vertexShader: code.sliceVertex, fragmentShader, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    }));
    mesh.rotation.x = Math.PI / 2;
    body.add(mesh);
    return { mesh, uniforms };
  };
  const slices = HEIGHTS.map((y, i) => sheet(i, code.sliceFragment, { uY: u(y), uGlow: u(0), uPlates: u(0) }));
  const masks = HEIGHTS.map((_, i) => sheet(i, code.maskFragment, {}));

  const ring = createRing();
  body.add(brain, fuzz, ring.group);
  const sun = new THREE.DirectionalLight("#fff", 0.5);
  sun.position.set(-3, 5, 6);
  scene.add(sun);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.7, 0.6);
  const finish = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: u(null), uTime: shared.uTime, uShift: u(0), uView: back.uView }, vertexShader: code.finishVertex, fragmentShader: code.finishFragment,
  }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(finish);

  const rooms = [];
  let width = 1, height = 1, sharp = 1, picked = -1;

  function resize(w, h, ratio = sharp) {
    [width, height, sharp] = [w, h, ratio];
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    back.uView.value.set(w, h);
    loose.uSize.value = h * ratio * 0.052;
    inside.uPixel.value = VIEW / FAR / (h * ratio);
  }

  /** Copies the page's own heading into a picture, letter for letter. */
  function drawWord(heading) {
    const box = heading.getBoundingClientRect();
    const k = Math.min(devicePixelRatio, 2);
    const canvasWord = document.createElement("canvas");
    canvasWord.width = Math.ceil(box.width * k);
    canvasWord.height = Math.ceil(box.height * k);
    const c = canvasWord.getContext("2d");
    const style = getComputedStyle(heading);
    c.scale(k, k);
    c.fillStyle = "#fff";
    c.font = `${style.fontSize} Wide`;
    c.letterSpacing = style.letterSpacing;
    c.textBaseline = "alphabetic";
    for (const line of heading.children) {
      const at = line.getBoundingClientRect();
      const m = c.measureText(line.textContent);
      const rise = (at.height - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
      c.fillText(line.textContent, at.left - box.left, at.top - box.top + rise);
    }
    word.dispose();
    word.image = canvasWord;
    word.needsUpdate = true;
  }

  function pick(index) {
    if (index === picked) return;
    picked = index;
    const row = scaleTexture().slice(index * 1024, index * 1024 + 1024);
    const colour = (t) => [...row.slice(Math.round(t * 255) * 4, Math.round(t * 255) * 4 + 3)];
    rooms[index] ??= studio(renderer, [colour(0.3), colour(0.5), colour(0.8)]);
    scene.environment = rooms[index];
    ring.light.color.setRGB(...colour(0.8)).multiplyScalar(2.6);
  }

  const eye = new THREE.Vector3(), turn = new THREE.Quaternion();
  function pose(s) {
    const px = VIEW / height;
    body.position.set((s.x - width / 2) * px, (height / 2 - s.y) * px, 0);
    body.scale.setScalar((s.size * px) / (OUTER * 2));
    body.quaternion.copy(s.turn);
    body.updateMatrixWorld();
    turn.copy(s.turn).invert();

    ring.group.position.y = s.ring;
    ring.group.rotation.y = s.dial;
    ring.group.visible = s.ringShow > 0.01;
    ring.group.scale.setScalar(Math.max(s.ringShow, 0.01));
    const plane = s.spread > 0.001 ? -2 : s.ring;
    inside.uPlane.value = plane;
    inside.uSolid.value = s.solid;
    brain.visible = s.solid > 0.001 && s.spread < 0.35 && s.ring > -1;
    if (s.spread > 0.001) inside.uPlane.value = 2;
    inside.uLift.value = s.light;
    eye.copy(camera.position);
    body.worldToLocal(eye);
    inside.uEye.value.copy(eye);
    inside.uLight.value.set(-0.45, 0.75, 0.6).normalize().applyQuaternion(turn);
    inside.uClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(body.matrixWorld);

    loose.uFuzz.value = s.fuzz;
    loose.uAmount.value = s.dust;
    loose.uCover.value = s.light;
    fuzz.visible = s.dust > 0.01;

    label.uRight.value.set(...(s.upright ? [1, 0] : [0, 1]));
    label.uUp.value.set(...(s.upright ? [0, -1] : [-1, 0]));
    label.uCorner.value.set(...(s.upright ? [0.86, 0.64] : [0.64, 0.86]));
    const line = (slot) => {
      const low = Math.floor(slot), k = slot - low;
      const rest = mix(HEIGHTS[low], HEIGHTS[Math.min(low + 1, SLICES - 1)], k);
      return mix(rest, (slot - (SLICES - 1) / 2) * s.gap, s.spread);
    };
    const side = eye.y < 0 ? -1 : 1;
    slices.forEach(({ mesh, uniforms }, i) => {
      const y = line(i);
      mesh.position.y = y;
      uniforms.uShow.value = s.slices * (s.spread > 0.001 ? 1 : +(y > s.ring));
      mesh.visible = uniforms.uShow.value > 0.01;
      uniforms.uPlates.value = s.plates;
      uniforms.uWrong.value = s.wrong[i];
      uniforms.uGlow.value = Math.exp(-((s.ring - y) ** 2) * 14) * s.sweep;
    });
    masks.forEach(({ mesh, uniforms }, i) => {
      const m = s.masks[i];
      mesh.position.set(s.upright ? m.lift : -m.lift, line(m.slot) + side * 0.05, 0);
      uniforms.uShow.value = m.show;
      uniforms.uWrong.value = m.wrong;
      mesh.visible = m.show > 0.01;
    });

    back.uCentre.value.set(s.x, s.y);
    back.uScale.value = s.size * 0.62;
    back.uGlowing.value = 1 - s.light;
    back.uBack.value.setRGB(...s.page);
    back.uInk.value.setRGB(...s.ink);
    back.uRect.value.set(s.word.left, s.word.top, s.word.width, s.word.height);
    back.uIntro.value = s.intro;
    back.uPoke.value = s.poke;
    back.uPointer.value.set(s.pointer.x, s.pointer.y);
    shared.uPick.value = (s.scale + 0.5) / SCALES.length;
    bloom.threshold = mix(1.02, 1.8, s.light);
    bloom.strength = mix(0.34, 0.12, s.light);
    finish.uniforms.uShift.value = s.shift;
  }

  scene.environmentIntensity = 1.55;

  return {
    parts: { brain, fuzz, wall, bloom, ring: ring.group },
    resize, drawWord, pick, pose,
    draw(time) {
      shared.uTime.value = time;
      composer.render();
    },
  };
}
