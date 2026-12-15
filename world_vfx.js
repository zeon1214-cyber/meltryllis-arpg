// =========================================================================
// [MODULE: WORLD & VFX v25] 褐色樹幹獨立樹木 + 障礙物避讓查詢 + 樓梯入口引導座標
// =========================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG, FLOOR_THEMES, SoundFX } from './config_audio.js';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(FLOOR_THEMES[0].bg);
scene.fog = new THREE.FogExp2(FLOOR_THEMES[0].fog, 0.0115);

export const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 260);
export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

export const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.45,
  0.35,
  0.96
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

scene.add(new THREE.HemisphereLight(0xf2f8ff, 0x2a457a, 1.32));
export const dirLight = new THREE.DirectionalLight(0xfffcf8, 1.25);
dirLight.position.set(12, 28, 16);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(1024, 1024);
const shadowBound = 26;
dirLight.shadow.camera.left = -shadowBound; dirLight.shadow.camera.right = shadowBound;
dirLight.shadow.camera.top = shadowBound; dirLight.shadow.camera.bottom = -shadowBound;
scene.add(dirLight);

const rimLight = new THREE.DirectionalLight(0x66e3ff, 1.0);
rimLight.position.set(-10, 10, -12);
scene.add(rimLight);

// =========================================================================
// [1] 賽璐珞階調與外輪廓描邊共用工具
// =========================================================================
function createWorldToonGradient() {
  const colors = new Uint8Array([
    138, 146, 172, 255,
    208, 216, 234, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

const worldToonGradient = createWorldToonGradient();

function attachWorldOutline(mesh, thickness = 0.03, colorHex = 0x0b132b) {
  const geo = mesh.geometry.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const sx = mesh.scale.x || 1;
  const sy = mesh.scale.y || 1;
  const sz = mesh.scale.z || 1;

  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + (norm.getX(i) * thickness) / sx,
      pos.getY(i) + (norm.getY(i) * thickness) / sy,
      pos.getZ(i) + (norm.getZ(i) * thickness) / sz
    );
  }
  const outlineMat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.BackSide });
  const outlineMesh = new THREE.Mesh(geo, outlineMat);
  mesh.add(outlineMesh);
  return outlineMesh;
}

function createFacetedRockGeometry(seed = 1) {
  const geo = new THREE.IcosahedronGeometry(1.15, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n = Math.sin(x * 4.3 + seed * 7.1) * Math.cos(z * 3.7 - seed * 5.3);
    const facetScale = 0.78 + Math.abs(n) * 0.42;
    x *= facetScale;
    z *= facetScale * (y > 0 ? 0.88 : 1.06);
    y = y > 0 ? y * (0.72 + Math.abs(n) * 0.35) : y * 0.65;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createStoneSurfaceTexture(baseHex = '#4b6388', accentHex = '#7da2d4') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 2 + Math.random() * 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(8,15,32,0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackdropBuildingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#18325e';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#0e2040';
  for (let y = 0; y < 256; y += 42) {
    ctx.fillRect(0, y, 256, 6);
  }
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 5; col++) {
      const wx = 18 + col * 46;
      const wy = 14 + row * 42;
      const lit = (row + col) % 3 !== 0;
      ctx.fillStyle = lit ? 'rgba(125, 235, 255, 0.58)' : 'rgba(10, 22, 46, 0.75)';
      ctx.fillRect(wx, wy, 22, 20);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmoothRampTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.88)');
  grad.addColorStop(0.5, 'rgba(37, 99, 235, 0.84)');
  grad.addColorStop(1.0, 'rgba(125, 211, 252, 0.90)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(224, 242, 254, 0.96)';
  ctx.fillRect(0, 0, 10, 256);
  ctx.fillRect(246, 0, 10, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================================
// [2] 程序化特效貼圖塗層庫
// =========================================================================
function createSlashBrushTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  const radGrad = ctx.createLinearGradient(0, 0, 0, 128);
  radGrad.addColorStop(0.00, 'rgba(255, 255, 255, 1.0)');
  radGrad.addColorStop(0.14, 'rgba(235, 252, 255, 0.92)');
  radGrad.addColorStop(0.45, 'rgba(180, 235, 255, 0.48)');
  radGrad.addColorStop(0.82, 'rgba(120, 200, 255, 0.12)');
  radGrad.addColorStop(1.00, 'rgba(120, 200, 255, 0.0)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 42; i++) {
    const y = Math.pow(Math.random(), 1.5) * 110;
    const xStart = Math.random() * 140;
    const len = 40 + Math.random() * 110;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.18 + Math.random() * 0.45})`;
    ctx.lineWidth = 1 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(xStart, y);
    ctx.lineTo(Math.min(256, xStart + len), y);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'destination-in';
  const alphaMask = ctx.createLinearGradient(0, 0, 256, 0);
  alphaMask.addColorStop(0.00, 'rgba(0,0,0,0)');
  alphaMask.addColorStop(0.32, 'rgba(0,0,0,0.65)');
  alphaMask.addColorStop(0.86, 'rgba(0,0,0,1.0)');
  alphaMask.addColorStop(1.00, 'rgba(0,0,0,0)');
  ctx.fillStyle = alphaMask;
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createScrollingPlasmaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const coreGrad = ctx.createLinearGradient(0, 0, 128, 0);
  coreGrad.addColorStop(0.0, 'rgba(255, 30, 86, 0.0)');
  coreGrad.addColorStop(0.25, 'rgba(255, 60, 120, 0.65)');
  coreGrad.addColorStop(0.5, 'rgba(255, 250, 210, 1.0)');
  coreGrad.addColorStop(0.75, 'rgba(255, 60, 120, 0.65)');
  coreGrad.addColorStop(1.0, 'rgba(255, 30, 86, 0.0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 160, 60, 0.35)';
    ctx.fillRect(28, y, 72, 6);
  }

  ctx.strokeStyle = 'rgba(255, 245, 180, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let y = 0; y <= 256; y += 16) {
    const x = 64 + Math.sin((y / 256) * Math.PI * 4) * 24;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOpaqueWaterTornadoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0.00, '#7CEBFF');
  bgGrad.addColorStop(0.25, '#0EA5E9');
  bgGrad.addColorStop(0.65, '#0369A1');
  bgGrad.addColorStop(1.00, '#1E3A8A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 48; i++) {
    const y = (i / 48) * 512;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(240, 252, 255, 0.88)' : 'rgba(125, 225, 255, 0.62)';
    ctx.lineWidth = i % 3 === 0 ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y - 36, 340, y + 36, 512, y - 18);
    ctx.stroke();
  }

  for (let b = 0; b < 320; b++) {
    const bx = Math.random() * 512;
    const by = Math.random() * 512;
    const br = 1.5 + Math.random() * 4.5;
    ctx.fillStyle = Math.random() > 0.35 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(186, 242, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRippleRingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128, cy = 128;
  const grad = ctx.createRadialGradient(cx, cy, 42, cx, cy, 126);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  grad.addColorStop(0.55, 'rgba(180, 240, 255, 0.25)');
  grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.90, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGroundWaterScarTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128, cy = 128;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 118);
  glow.addColorStop(0.0, 'rgba(200, 252, 255, 0.85)');
  glow.addColorStop(0.35, 'rgba(60, 190, 255, 0.45)');
  glow.addColorStop(1.0, 'rgba(20, 90, 220, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + (i % 2) * 0.15;
    const maxR = 65 + (i % 3) * 22;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(240, 254, 255, 0.9)' : 'rgba(130, 230, 255, 0.75)';
    ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const midR = maxR * 0.5;
    const bend = (i % 2 === 0 ? 0.14 : -0.14);
    ctx.lineTo(cx + Math.cos(ang + bend) * midR, cy + Math.sin(ang + bend) * midR);
    ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRibbonRuneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0D0812';
  ctx.fillRect(0, 0, 128, 256);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(114, 0, 14, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 3;
  for (let y = 16; y < 256; y += 64) {
    ctx.strokeRect(36, y, 56, 32);
    ctx.beginPath();
    ctx.moveTo(64, y - 12);
    ctx.lineTo(64, y + 44);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOrbCoronaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const cx = 64, cy = 64;
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(180, 245, 255, 0.85)');
  grad.addColorStop(0.65, 'rgba(100, 200, 255, 0.35)');
  grad.addColorStop(1.0, 'rgba(100, 200, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 60, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(cx, cy, 3.2, 60, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBlackHoleVortexTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128, cy = 128;
  const ringGrad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 124);
  ringGrad.addColorStop(0.00, 'rgba(4, 2, 12, 1.0)');
  ringGrad.addColorStop(0.22, 'rgba(12, 6, 32, 0.96)');
  ringGrad.addColorStop(0.34, 'rgba(56, 189, 248, 0.85)');
  ringGrad.addColorStop(0.55, 'rgba(139, 92, 246, 0.52)');
  ringGrad.addColorStop(0.82, 'rgba(79, 70, 229, 0.22)');
  ringGrad.addColorStop(1.00, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = ringGrad;
  ctx.fillRect(0, 0, 256, 256);

  for (let arm = 0; arm < 4; arm++) {
    ctx.strokeStyle = arm % 2 === 0 ? 'rgba(125, 211, 252, 0.7)' : 'rgba(192, 132, 252, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.04) {
      const r = 26 + t * 92;
      const ang = (arm * Math.PI / 2) + t * Math.PI * 2.2;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (t === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBubbleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const grad = ctx.createRadialGradient(32, 32, 14, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(165, 243, 252, 0.08)');
  grad.addColorStop(0.72, 'rgba(125, 211, 252, 0.35)');
  grad.addColorStop(0.92, 'rgba(224, 242, 254, 0.85)');
  grad.addColorStop(1.0, 'rgba(224, 242, 254, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.ellipse(22, 21, 5, 3, -Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDenseMistTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
  grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.25)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const VFXTextures = {
  slashBrush: createSlashBrushTexture(),
  scrollingPlasma: createScrollingPlasmaTexture(),
  waterTornado: createOpaqueWaterTornadoTexture(),
  smoothRamp: createSmoothRampTexture(),
  rippleRing: createRippleRingTexture(),
  waterScar: createGroundWaterScarTexture(),
  ribbonRune: createRibbonRuneTexture(),
  orbCorona: createOrbCoronaTexture(),
  blackHoleVortex: createBlackHoleVortexTexture(),
  bubble: createBubbleTexture(),
  denseMist: createDenseMistTexture()
};

// =========================================================================
// [3] 海底電脳世界遠景天際線
// =========================================================================
const deepSeaSkyline = new THREE.Group();
scene.add(deepSeaSkyline);

let ferrisWheelRim = null;
const bubbleCount = 190;
const bubbleGeo = new THREE.BufferGeometry();
const bubblePos = new Float32Array(bubbleCount * 3);
const bubbleSpeeds = new Float32Array(bubbleCount);
for (let i = 0; i < bubbleCount; i++) {
  bubblePos[i * 3] = (Math.random() - 0.5) * 85;
  bubblePos[i * 3 + 1] = Math.random() * 26;
  bubblePos[i * 3 + 2] = (Math.random() - 0.5) * 85;
  bubbleSpeeds[i] = 1.2 + Math.random() * 2.4;
}
bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
const bubbleField = new THREE.Points(
  bubbleGeo,
  new THREE.PointsMaterial({
    map: VFXTextures.bubble,
    size: 0.65,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
scene.add(bubbleField);

function buildDeepSeaBackdrop() {
  const bldgTex = createBackdropBuildingTexture();
  const bldgMat = new THREE.MeshToonMaterial({
    map: bldgTex,
    gradientMap: worldToonGradient
  });
  const roofMat = new THREE.MeshToonMaterial({
    color: 0x2a4d8f,
    gradientMap: worldToonGradient
  });
  const pillarBackdropMat = new THREE.MeshToonMaterial({
    map: createStoneSurfaceTexture('#55739e', '#8fb5e6'),
    gradientMap: worldToonGradient
  });
  const trunkMat = new THREE.MeshToonMaterial({
    color: 0x6b4226,
    gradientMap: worldToonGradient
  });
  const windowGlowMat = new THREE.MeshBasicMaterial({ color: 0x7cebff });
  const coralTreeMat = new THREE.MeshToonMaterial({
    color: 0x1b6b63,
    gradientMap: worldToonGradient
  });

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(74, 22, -28);
  wheelGroup.rotation.y = Math.PI * 0.36;

  const legMat = new THREE.MeshToonMaterial({ color: 0x60a5fa, gradientMap: worldToonGradient });
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 28, 8), legMat);
  legL.position.set(-7.5, -11, 0);
  legL.rotation.z = -0.28;
  attachWorldOutline(legL, 0.08, 0x091326);

  const legR = legL.clone();
  legR.position.set(7.5, -11, 0);
  legR.rotation.z = 0.28;
  attachWorldOutline(legR, 0.08, 0x091326);
  wheelGroup.add(legL, legR);

  ferrisWheelRim = new THREE.Group();
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(21, 0.45, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0x93f5ff })
  );
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(15, 0.28, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xff70c8 })
  );
  ferrisWheelRim.add(outerRing, innerRing);

  for (let s = 0; s < 16; s++) {
    const ang = (s / 16) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.16, 42, 0.16), legMat);
    spoke.rotation.z = ang;
    ferrisWheelRim.add(spoke);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.9, 1.7),
      new THREE.MeshToonMaterial({
        color: s % 2 === 0 ? 0xffd54f : 0x5ce1e6,
        gradientMap: worldToonGradient
      })
    );
    cabin.position.set(Math.cos(ang) * 21, Math.sin(ang) * 21, 0);
    attachWorldOutline(cabin, 0.06, 0x091326);
    ferrisWheelRim.add(cabin);
  }
  wheelGroup.add(ferrisWheelRim);
  deepSeaSkyline.add(wheelGroup);

  for (let i = 0; i < 36; i++) {
    const ang = (i / 36) * Math.PI * 2;
    const dist = 72 + (i % 4) * 8;
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;

    if (i % 4 === 0) {
      const tower = new THREE.Group();
      tower.position.set(bx, -4, bz);
      tower.lookAt(0, -4, 0);

      const base = new THREE.Mesh(new THREE.BoxGeometry(10, 12, 8), bldgMat);
      base.position.y = 6;
      attachWorldOutline(base, 0.09, 0x091224);

      const roof1 = new THREE.Mesh(new THREE.ConeGeometry(8.5, 3.2, 4), roofMat);
      roof1.rotation.y = Math.PI / 4;
      roof1.position.y = 13.5;
      attachWorldOutline(roof1, 0.09, 0x091224);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(6.5, 7, 5.5), bldgMat);
      upper.position.y = 17.5;
      attachWorldOutline(upper, 0.08, 0x091224);

      const roof2 = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.8, 4), roofMat);
      roof2.rotation.y = Math.PI / 4;
      roof2.position.y = 22.2;
      attachWorldOutline(roof2, 0.08, 0x091224);

      const winStrip = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.6, 8.2), windowGlowMat);
      winStrip.position.y = 9.5;
      tower.add(base, roof1, upper, roof2, winStrip);
      deepSeaSkyline.add(tower);

    } else if (i % 4 === 1) {
      const ruin = new THREE.Group();
      ruin.position.set(bx, -4, bz);
      ruin.lookAt(0, -4, 0);
      for (let c = -2; c <= 2; c++) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.05, 22, 12), pillarBackdropMat);
        col.position.set(c * 3.2, 11, 0);
        attachWorldOutline(col, 0.08, 0x091224);
        ruin.add(col);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(16, 1.6, 2.6), roofMat);
      lintel.position.y = 22.5;
      attachWorldOutline(lintel, 0.08, 0x091224);
      ruin.add(lintel);
      deepSeaSkyline.add(ruin);

    } else if (i % 4 === 2) {
      const tree = new THREE.Group();
      tree.position.set(bx, -3, bz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.15, 9, 8), trunkMat);
      trunk.position.y = 4.5;
      attachWorldOutline(trunk, 0.08, 0x1c0f06);

      const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(4.8, 1), coralTreeMat);
      canopy1.position.y = 11;
      attachWorldOutline(canopy1, 0.09, 0x072624);

      const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), coralTreeMat);
      canopy2.position.set(2.4, 9.5, 1.5);
      attachWorldOutline(canopy2, 0.08, 0x072624);

      tree.add(trunk, canopy1, canopy2);
      deepSeaSkyline.add(tree);

    } else {
      const h = 14 + (i % 5) * 5;
      const sky = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7), bldgMat);
      sky.position.set(bx, h / 2 - 4, bz);
      attachWorldOutline(sky, 0.09, 0x091224);

      const neonBand = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 7.2), windowGlowMat);
      neonBand.position.set(bx, h - 6, bz);
      deepSeaSkyline.add(sky, neonBand);
    }
  }

  const rayMat = new THREE.MeshBasicMaterial({
    color: 0x5ce1e6,
    transparent: true,
    opacity: 0.055,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  for (let r = 0; r < 6; r++) {
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 9.5, 55, 12, 1, true), rayMat);
    ray.position.set((r - 2.5) * 18, 22, (r % 2 === 0 ? -15 : 15));
    ray.rotation.z = 0.22;
    deepSeaSkyline.add(ray);
  }
}
buildDeepSeaBackdrop();

// =========================================================================
// [4] 動態樓層階段架構（獨立樹木 + 障礙物碰撞查詢 + 樓梯入口引導座標）
// =========================================================================
export function createArcadeGridTexture(fillStyle = 'rgba(22, 92, 178, 0.62)') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = fillStyle;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(175, 242, 255, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 128; i < 512; i += 128) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 110, 210, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(256, 0); ctx.lineTo(256, 512); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 256); ctx.lineTo(512, 256); ctx.stroke();

  ctx.strokeStyle = 'rgba(210, 250, 255, 0.96)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 506);

  return new THREE.CanvasTexture(canvas);
}

export const sharedMaterials = {
  walkway: new THREE.MeshStandardMaterial({
    map: createArcadeGridTexture(FLOOR_THEMES[0].tileFill),
    transparent: true,
    opacity: 0.92,
    roughness: 0.25,
    metalness: 0.15,
    emissive: new THREE.Color(FLOOR_THEMES[0].tileEmissive),
    emissiveIntensity: 0.52
  }),
  rampMat: new THREE.MeshStandardMaterial({
    map: VFXTextures.smoothRamp,
    transparent: true,
    opacity: 0.96,
    roughness: 0.18,
    metalness: 0.22,
    emissive: new THREE.Color(0x2563eb),
    emissiveIntensity: 0.68
  }),
  marbleStone: new THREE.MeshToonMaterial({
    map: createStoneSurfaceTexture('#6c84a8', '#9ec2f0'),
    gradientMap: worldToonGradient
  }),
  cragRock: new THREE.MeshToonMaterial({
    map: createStoneSurfaceTexture('#323d52', '#6980a8'),
    gradientMap: worldToonGradient
  }),
  woodTrunk: new THREE.MeshToonMaterial({
    map: createStoneSurfaceTexture('#6b4226', '#8c5835'),
    gradientMap: worldToonGradient
  }),
  pagodaBody: new THREE.MeshToonMaterial({
    map: createBackdropBuildingTexture(),
    gradientMap: worldToonGradient
  }),
  pagodaRoof: new THREE.MeshToonMaterial({
    color: 0x254b8a,
    gradientMap: worldToonGradient
  }),
  treeLeaf: new THREE.MeshToonMaterial({
    color: 0x15803d,
    gradientMap: worldToonGradient
  }),
  barrierFill: new THREE.MeshBasicMaterial({
    color: FLOOR_THEMES[0].wallColor,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide
  }),
  barrierEdge: new THREE.LineBasicMaterial({
    color: FLOOR_THEMES[0].wallEdge
  }),
  pinkCrystal: new THREE.MeshStandardMaterial({
    color: 0xff4da6,
    emissive: 0xff1e8a,
    emissiveIntensity: 1.45,
    roughness: 0.2
  }),
  sakuraShard: new THREE.MeshStandardMaterial({
    color: 0xff85c0,
    emissive: 0xff2a85,
    emissiveIntensity: 1.75,
    roughness: 0.15,
    metalness: 0.25
  }),
  redGate: new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    emissive: 0xff1e42,
    emissiveIntensity: 1.45,
    transparent: true,
    opacity: 0.88
  })
};

export function applyFloorTheme(floorNum) {
  const theme = FLOOR_THEMES[(floorNum - 1) % FLOOR_THEMES.length];
  scene.background.setHex(theme.bg);
  scene.fog.color.setHex(theme.fog);
  sharedMaterials.walkway.map = createArcadeGridTexture(theme.tileFill);
  sharedMaterials.walkway.needsUpdate = true;
  sharedMaterials.walkway.emissive.setHex(theme.tileEmissive);
  sharedMaterials.barrierFill.color.setHex(theme.wallColor);
  sharedMaterials.barrierEdge.color.setHex(theme.wallEdge);
}

const starCount = 340;
const starGeo = new THREE.BufferGeometry();
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  starPos[i * 3] = (Math.random() - 0.5) * 120;
  starPos[i * 3 + 1] = 8 + Math.random() * 42;
  starPos[i * 3 + 2] = (Math.random() - 0.5) * 120;
}
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
export const starField = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0x80f4ff, size: 0.16, transparent: true, opacity: 0.72 })
);
scene.add(starField);

const activeChunks = new Map();
const floatingCrystals = [];
export const healingFountains = [];
export const sakuraShards = [];

const stageRegions = [];
const stageRampCells = new Map();
let currentUnlockedStage = 0;
let currentStageFloorY = 0;
let lastExitDir = { dx: 0, dz: 0 };
export let activeBridgeEntrancePos = null; // 供 HUD 箭頭引導玩家前往新開啟的樓梯入口

const cellGeo = new THREE.BoxGeometry(CONFIG.CELL_SIZE, 0.24, CONFIG.CELL_SIZE);
const pillarGeo = new THREE.CylinderGeometry(0.45, 0.55, 7.2, 12);
const archGeo = new THREE.BoxGeometry(3.8, 0.65, 1.2);
const rockGeoFaceted1 = createFacetedRockGeometry(1.4);
const rockGeoFaceted2 = createFacetedRockGeometry(3.8);
const crystalGeo = new THREE.OctahedronGeometry(0.55, 0);

function createExactSlopeGeometry(size, hStart, hEnd, dirX, dirZ) {
  const half = size * 0.5;
  const minH = Math.min(hStart, hEnd);
  const base = minH - 0.42;

  function heightAtLocal(lx, lz) {
    let t = 0.5;
    if (dirZ === -1) t = (half - lz) / size;
    else if (dirZ === 1) t = (lz + half) / size;
    else if (dirX === 1) t = (lx + half) / size;
    else if (dirX === -1) t = (half - lx) / size;
    return hStart + Math.max(0, Math.min(1, t)) * (hEnd - hStart);
  }

  const hNW = heightAtLocal(-half, -half);
  const hNE = heightAtLocal( half, -half);
  const hSW = heightAtLocal(-half,  half);
  const hSE = heightAtLocal( half,  half);

  const positions = new Float32Array([
    -half, hNW, -half,
     half, hNE, -half,
    -half, hSW,  half,
     half, hSE,  half,
    -half, base, -half,
     half, base, -half,
    -half, base,  half,
     half, base,  half
  ]);
  const uvs = new Float32Array([
    0, 1,  1, 1,  0, 0,  1, 0,
    0, 1,  1, 1,  0, 0,  1, 0
  ]);
  const indices = [
    0, 2, 1,  1, 2, 3,
    4, 5, 6,  5, 7, 6,
    2, 6, 3,  3, 6, 7,
    1, 5, 0,  0, 5, 4,
    0, 4, 2,  2, 4, 6,
    3, 7, 1,  1, 7, 5
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function rebuildAllChunks() {
  for (const [, data] of activeChunks.entries()) {
    scene.remove(data.group);
    data.chunkCrystals.forEach(c => {
      const idx = floatingCrystals.indexOf(c);
      if (idx !== -1) floatingCrystals.splice(idx, 1);
    });
    if (data.chunkFountains) {
      data.chunkFountains.forEach(f => {
        scene.remove(f.group);
        const idx = healingFountains.indexOf(f);
        if (idx !== -1) healingFountains.splice(idx, 1);
      });
    }
  }
  activeChunks.clear();
}

function isRegionProtectedRoad(reg, gx, gz) {
  const cGx = Math.round((reg.minGx + reg.maxGx) * 0.5);
  const cGz = Math.round((reg.minGz + reg.maxGz) * 0.5);
  if (Math.abs(gx - cGx) <= 1 || Math.abs(gz - cGz) <= 1) return true;
  if (reg.entryGx !== undefined && Math.abs(gx - reg.entryGx) <= 1 && Math.abs(gz - reg.entryGz) <= 1) return true;
  return false;
}

export function resetDynamicStageWorld() {
  stageRegions.length = 0;
  stageRampCells.clear();
  currentUnlockedStage = 0;
  currentStageFloorY = 0;
  lastExitDir = { dx: 0, dz: 0 };
  activeBridgeEntrancePos = null;

  stageRegions.push({
    stageId: 0,
    minGx: -6, maxGx: 6,
    minGz: -6, maxGz: 6,
    floorY: 0,
    entryGx: 0, entryGz: 0
  });
  rebuildAllChunks();
}

export function lockCurrentPlatformAndRetirePrevious() {
  const latestReg = stageRegions[stageRegions.length - 1];
  for (const [k, r] of stageRampCells.entries()) {
    if (r.stageId <= latestReg.stageId) {
      stageRampCells.delete(k);
    }
  }
  while (stageRegions.length > 1) {
    stageRegions.shift();
  }
  activeBridgeEntrancePos = null;
  rebuildAllChunks();
}

export function unlockNextStageBridgeAndPlatform(playerPos) {
  const curRegion = stageRegions[stageRegions.length - 1];
  const nextStageId = curRegion.stageId + 1;

  stageRampCells.clear();
  while (stageRegions.length > 1) {
    stageRegions.shift();
  }

  const deltas = [6.0, -6.0, 12.0].filter(d => {
    const targetY = curRegion.floorY + d;
    return targetY >= -6.0 && targetY <= 18.0;
  });
  const deltaY = deltas[Math.floor(Math.random() * deltas.length)];
  const targetFloorY = curRegion.floorY + deltaY;

  const allDirs = [
    { dx: 0, dz: -1, name: '北方' },
    { dx: 1, dz:  0, name: '東方' },
    { dx: 0, dz:  1, name: '南方' },
    { dx: -1, dz: 0, name: '西方' }
  ];
  const validDirs = allDirs.filter(d => !(d.dx === -lastExitDir.dx && d.dz === -lastExitDir.dz));
  const dir1 = validDirs[Math.floor(Math.random() * validDirs.length)];

  const cGx = Math.round((curRegion.minGx + curRegion.maxGx) * 0.5);
  const cGz = Math.round((curRegion.minGz + curRegion.maxGz) * 0.5);

  let startGx = cGx;
  let startGz = cGz;
  if (dir1.dz === -1) startGz = curRegion.minGz - 1;
  else if (dir1.dz === 1) startGz = curRegion.maxGz + 1;
  else if (dir1.dx === 1) startGx = curRegion.maxGx + 1;
  else if (dir1.dx === -1) startGx = curRegion.minGx - 1;

  activeBridgeEntrancePos = new THREE.Vector3(startGx * CONFIG.CELL_SIZE, curRegion.floorY, startGz * CONFIG.CELL_SIZE);

  const turnOptions = allDirs.filter(d => (d.dx * dir1.dx + d.dz * dir1.dz) === 0 && !(d.dx === -lastExitDir.dx && d.dz === -lastExitDir.dz));
  const dir2 = turnOptions.length > 0 ? turnOptions[Math.floor(Math.random() * turnOptions.length)] : dir1;
  lastExitDir = { dx: dir2.dx, dz: dir2.dz };

  const totalSteps = Math.abs(deltaY) >= 12 ? 24 : 18;
  const turnStep = Math.floor(totalSteps * 0.55);

  let cx = startGx;
  let cz = startGz;
  for (let s = 0; s < totalSteps; s++) {
    const curDir = s < turnStep ? dir1 : dir2;
    const h0 = curRegion.floorY + (s / totalSteps) * deltaY;
    const h1 = curRegion.floorY + ((s + 1) / totalSteps) * deltaY;
    stageRampCells.set(`${cx},${cz}`, {
      stageId: nextStageId,
      startY: h0,
      endY: h1,
      dirX: curDir.dx,
      dirZ: curDir.dz
    });
    if (s < totalSteps - 1) {
      const nextDir = (s + 1) < turnStep ? dir1 : dir2;
      cx += nextDir.dx;
      cz += nextDir.dz;
    }
  }

  const entryGx = cx + dir2.dx;
  const entryGz = cz + dir2.dz;
  const platCenterGx = cx + dir2.dx * 7;
  const platCenterGz = cz + dir2.dz * 7;

  const newRegion = {
    stageId: nextStageId,
    minGx: platCenterGx - 6,
    maxGx: platCenterGx + 6,
    minGz: platCenterGz - 6,
    maxGz: platCenterGz + 6,
    floorY: targetFloorY,
    entryGx,
    entryGz
  };
  stageRegions.push(newRegion);
  currentUnlockedStage = nextStageId;

  rebuildAllChunks();

  return {
    stageId: nextStageId,
    dirName: `${dir1.name}（中段轉往${dir2.name}）`,
    deltaY,
    targetFloorY,
    entryWorldPos: new THREE.Vector3(entryGx * CONFIG.CELL_SIZE, targetFloorY, entryGz * CONFIG.CELL_SIZE)
  };
}

export function getActiveStageRegion() {
  return stageRegions[stageRegions.length - 1];
}

// 取得當前進入的區域平台入口安全座標（供角色陣亡重生使用，避免傳回已被移除的 (0,0,0) 虛空）
export function getCurrentPlatformSpawnPos() {
  const reg = getActiveStageRegion();
  if (!reg) return new THREE.Vector3(0, 0, 0);
  const gx = reg.entryGx !== undefined ? reg.entryGx : Math.round((reg.minGx + reg.maxGx) * 0.5);
  const gz = reg.entryGz !== undefined ? reg.entryGz : Math.round((reg.minGz + reg.maxGz) * 0.5);
  const wx = gx * CONFIG.CELL_SIZE;
  const wz = gz * CONFIG.CELL_SIZE;
  return new THREE.Vector3(wx, reg.floorY, wz);
}

export function getActiveStageId() {
  return currentUnlockedStage;
}

export function getCellTerrainInfo(gx, gz) {
  const rampKey = `${gx},${gz}`;
  if (stageRampCells.has(rampKey)) {
    const r = stageRampCells.get(rampKey);
    return { type: 'ramp', ...r };
  }

  for (let i = stageRegions.length - 1; i >= 0; i--) {
    const reg = stageRegions[i];
    if (gx >= reg.minGx && gx <= reg.maxGx && gz >= reg.minGz && gz <= reg.maxGz) {
      if (!isRegionProtectedRoad(reg, gx, gz) && hash2D(gx * 7.3 + reg.stageId * 13, gz * 11.9) < 0.24) {
        return { type: 'void', floorY: reg.floorY, stageId: reg.stageId, isInteriorVoid: true };
      }
      return { type: 'flat', floorY: reg.floorY, stageId: reg.stageId, isProtected: isRegionProtectedRoad(reg, gx, gz) };
    }
  }

  return { type: 'void', floorY: 0, stageId: -1, isInteriorVoid: false };
}

export function isCorridorRampCell(gx, gz) {
  return stageRampCells.has(`${gx},${gz}`);
}

export function isCellWalkable(gx, gz) {
  return getCellTerrainInfo(gx, gz).type !== 'void';
}

export function isWorldWalkable(x, z) {
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  return isCellWalkable(gx, gz);
}

export function getGroundHeightAt(x, z) {
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const info = getCellTerrainInfo(gx, gz);

  if (info.type === 'ramp') {
    const half = CONFIG.CELL_SIZE * 0.5;
    const lx = x - gx * CONFIG.CELL_SIZE;
    const lz = z - gz * CONFIG.CELL_SIZE;
    let t = 0.5;
    if (info.dirZ === -1) t = (half - lz) / CONFIG.CELL_SIZE;
    else if (info.dirZ === 1) t = (lz + half) / CONFIG.CELL_SIZE;
    else if (info.dirX === 1) t = (lx + half) / CONFIG.CELL_SIZE;
    else if (info.dirX === -1) t = (half - lx) / CONFIG.CELL_SIZE;
    return info.startY + Math.max(0, Math.min(1, t)) * (info.endY - info.startY);
  }

  return info.floorY;
}

export function getPlayerPlatformStageId(x, z) {
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const info = getCellTerrainInfo(gx, gz);
  return info.type === 'flat' ? info.stageId : -1;
}

function resolveObstacles(pos, radius = 0.55, obstacles = []) {
  for (const ob of obstacles) {
    if (ob.type === 'circle') {
      const dx = pos.x - ob.x;
      const dz = pos.z - ob.z;
      const distSq = dx * dx + dz * dz;
      const minDist = ob.r + radius;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = (minDist - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      }
    } else if (ob.type === 'box') {
      const halfW = ob.hw + radius;
      const halfD = ob.hd + radius;
      const dx = pos.x - ob.x;
      const dz = pos.z - ob.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const penX = halfW - Math.abs(dx);
        const penZ = halfD - Math.abs(dz);
        if (penX < penZ) pos.x += dx >= 0 ? penX : -penX;
        else pos.z += dz >= 0 ? penZ : -penZ;
      }
    }
  }
}

function getNearbyObstacles(x, z) {
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const centerCx = Math.floor((gx + 1) / 3);
  const centerCz = Math.floor((gz + 1) / 3);
  const list = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const c = activeChunks.get(`${centerCx + dx},${centerCz + dz}`);
      if (c) list.push(...c.obstacles);
    }
  }
  return list;
}

// 供櫻花碎片與怪物生成時檢查：確保不會生成在任何障礙物（岩石/牆壁/閣樓/樹木）內部
export function isPositionClearOfObstacles(x, z, clearance = 1.65) {
  const obsList = getNearbyObstacles(x, z);
  for (const ob of obsList) {
    if (ob.type === 'circle') {
      if (Math.hypot(x - ob.x, z - ob.z) < ob.r + clearance) return false;
    } else if (ob.type === 'box') {
      if (Math.abs(x - ob.x) < ob.hw + clearance && Math.abs(z - ob.z) < ob.hd + clearance) return false;
    }
  }
  return true;
}

export function moveEntitySafely(pos, dx, dz, radius = 0.5) {
  const curH = getGroundHeightAt(pos.x, pos.z);
  const nextX = pos.x + dx;
  const nextZ = pos.z + dz;

  if (isWorldWalkable(nextX, pos.z)) {
    const hX = getGroundHeightAt(nextX, pos.z);
    if (Math.abs(hX - curH) <= 0.65) {
      pos.x = nextX;
    }
  }

  const updatedH = getGroundHeightAt(pos.x, pos.z);
  if (isWorldWalkable(pos.x, nextZ)) {
    const hZ = getGroundHeightAt(pos.x, nextZ);
    if (Math.abs(hZ - updatedH) <= 0.65) {
      pos.z = nextZ;
    }
  }

  resolveObstacles(pos, radius, getNearbyObstacles(pos.x, pos.z));
  pos.y = getGroundHeightAt(pos.x, pos.z);
}

// 建構平台內部獨立裝飾物（小型羅馬柱 / 迷你日式閣樓 / 褐色樹幹綠葉樹木，絕不與岩石重疊）
function createPlatformScenicProp(wx, surfY, wz, rng, obstacles) {
  const propGroup = new THREE.Group();
  propGroup.position.set(wx, surfY, wz);

  if (rng < 0.34) {
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 4.2, 10), sharedMaterials.marbleStone);
    p1.position.set(-1.1, 2.1, 0);
    attachWorldOutline(p1, 0.02, 0x0b1224);
    const p2 = p1.clone();
    p2.position.set(1.1, 2.1, 0);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 1.1), sharedMaterials.marbleStone);
    lintel.position.set(0, 4.35, 0);
    attachWorldOutline(lintel, 0.02, 0x0b1224);
    propGroup.add(p1, p2, lintel);
    obstacles.push({ type: 'box', x: wx, z: wz, hw: 1.5, hd: 0.6 });
  } else if (rng < 0.68) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.6), sharedMaterials.pagodaBody);
    body.position.y = 1.2;
    attachWorldOutline(body, 0.025, 0x0b1224);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 1.2, 4), sharedMaterials.pagodaRoof);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.95;
    attachWorldOutline(roof, 0.025, 0x0b1224);
    propGroup.add(body, roof);
    obstacles.push({ type: 'box', x: wx, z: wz, hw: 1.4, hd: 1.4 });
  } else {
    // 獨立樹木：褐色木紋樹幹 + 雙層綠葉樹冠
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 2.6, 8), sharedMaterials.woodTrunk);
    trunk.position.y = 1.3;
    attachWorldOutline(trunk, 0.02, 0x1c0f06);
    const crownLow = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 1), sharedMaterials.treeLeaf);
    crownLow.position.y = 3.1;
    attachWorldOutline(crownLow, 0.025, 0x052e16);
    const crownTop = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), sharedMaterials.treeLeaf);
    crownTop.position.set(0.35, 4.1, 0.25);
    attachWorldOutline(crownTop, 0.02, 0x052e16);
    propGroup.add(trunk, crownLow, crownTop);
    obstacles.push({ type: 'circle', x: wx, z: wz, r: 1.15 });
  }

  return propGroup;
}

function createHealingFountainMesh(wx, surfY, wz) {
  const fGroup = new THREE.Group();
  fGroup.position.set(wx, surfY, wz);

  // 噴泉底座改為岩石材質，與場景岩塊風格統一
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.62, 0.48, 12), sharedMaterials.cragRock);
  basin.position.y = 0.24;
  attachWorldOutline(basin, 0.025, 0x0b1224);

  const rimStone = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.12, 8, 16), sharedMaterials.marbleStone);
  rimStone.rotation.x = Math.PI / 2;
  rimStone.position.y = 0.48;
  attachWorldOutline(rimStone, 0.02, 0x0b1224);

  const waterPool = new THREE.Mesh(
    new THREE.CircleGeometry(1.24, 24),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.82 })
  );
  waterPool.rotation.x = -Math.PI / 2;
  waterPool.position.y = 0.49;

  const waterJet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.54, 2.5, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  waterJet.position.y = 1.7;

  const healRing = new THREE.Mesh(
    new THREE.RingGeometry(1.68, 1.98, 32),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending
    })
  );
  healRing.rotation.x = -Math.PI / 2;
  healRing.position.y = 0.08;

  fGroup.add(basin, rimStone, waterPool, waterJet, healRing);
  scene.add(fGroup);

  return {
    group: fGroup,
    waterJet,
    healRing,
    pos: new THREE.Vector3(wx, surfY, wz),
    healCooldown: 0
  };
}

export function spawnSakuraShardAt(wx, wy, wz, id) {
  const sGroup = new THREE.Group();
  sGroup.position.set(wx, wy + 1.05, wz);

  const petalGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), sharedMaterials.sakuraShard);
  petalGem.scale.set(1.15, 1.35, 0.55);
  attachWorldOutline(petalGem, 0.02, 0x4a0428);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.76, 6),
    new THREE.MeshBasicMaterial({
      color: 0xffb3d9,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending
    })
  );

  sGroup.add(petalGem, halo);
  scene.add(sGroup);

  const shard = {
    id,
    group: sGroup,
    petalGem,
    halo,
    pos: new THREE.Vector3(wx, wy, wz),
    lifeTimer: 0,
    collected: false
  };
  sakuraShards.push(shard);
  return shard;
}

export function clearSakuraShards() {
  for (const s of sakuraShards) {
    scene.remove(s.group);
  }
  sakuraShards.length = 0;
}

export function hash2D(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildChunk(cx, cz, onChunkSpawnEnemies) {
  const key = `${cx},${cz}`;
  if (activeChunks.has(key)) return;

  const group = new THREE.Group();
  const obstacles = [];
  const chunkCrystals = [];
  const chunkFountains = [];
  const baseGx = cx * 3 - 1;
  const baseGz = cz * 3 - 1;

  for (let ix = 0; ix < 3; ix++) {
    for (let iz = 0; iz < 3; iz++) {
      const gx = baseGx + ix;
      const gz = baseGz + iz;
      const wx = gx * CONFIG.CELL_SIZE;
      const wz = gz * CONFIG.CELL_SIZE;
      const info = getCellTerrainInfo(gx, gz);

      if (info.type !== 'void') {
        if (info.type === 'ramp') {
          const slopeGeo = createExactSlopeGeometry(CONFIG.CELL_SIZE, info.startY, info.endY, info.dirX, info.dirZ);
          const ramp = new THREE.Mesh(slopeGeo, sharedMaterials.rampMat);
          ramp.position.set(wx, 0, wz);
          ramp.receiveShadow = true;
          group.add(ramp);
        } else {
          const tile = new THREE.Mesh(cellGeo, sharedMaterials.walkway);
          tile.position.set(wx, info.floorY - 0.12, wz);
          tile.receiveShadow = true;
          group.add(tile);
        }

        const isSpawnSafe = Math.abs(gx) <= 1 && Math.abs(gz) <= 1;
        const isRamp = info.type === 'ramp';
        const isProtected = info.isProtected;
        const rng = hash2D(gx * 11.3, gz * 17.9);
        const surfY = info.floorY;

        if (!isSpawnSafe && !isRamp && healingFountains.length < 2 && hash2D(gx * 5.3, gz * 9.1) > 0.962 && ix === 1 && iz === 1) {
          const fObj = createHealingFountainMesh(wx, surfY, wz);
          healingFountains.push(fObj);
          chunkFountains.push(fObj);
          obstacles.push({ type: 'circle', x: wx, z: wz, r: 1.35 });
        } else if (!isSpawnSafe && !isRamp && !isProtected) {
          if (rng > 0.80) {
            const sizeRoll = hash2D(gx * 3.7, gz * 9.3);
            let sx = 1.0, sz = 1.0, obsR = 1.15;
            if (sizeRoll > 0.82) {
              sx = 2.25; sz = 2.25; obsR = 2.35;
            } else if (sizeRoll > 0.52) {
              const horiz = hash2D(gx, gz) > 0.5;
              sx = horiz ? 2.1 : 1.05;
              sz = horiz ? 1.05 : 2.1;
              obsR = 1.6;
            } else {
              const s1 = 0.85 + hash2D(gx, gz) * 0.35;
              sx = s1; sz = s1; obsR = 1.15 * s1;
            }

            const rockGeo = sizeRoll > 0.5 ? rockGeoFaceted2 : rockGeoFaceted1;
            const rock = new THREE.Mesh(rockGeo, sharedMaterials.cragRock);
            rock.scale.set(sx, 0.82 + hash2D(gz, gx) * 0.35, sz);
            rock.position.set(wx, surfY + 0.52 * rock.scale.y, wz);
            rock.rotation.y = rng * Math.PI * 2;
            rock.castShadow = true;
            rock.receiveShadow = true;
            attachWorldOutline(rock, 0.025, 0x0b1224);
            group.add(rock);
            obstacles.push({ type: 'circle', x: wx, z: wz, r: obsR });
          } else if (rng > 0.64) {
            const rotY = rng > 0.72 ? 0 : Math.PI / 2;
            const wallW = 4.2, wallH = 1.9, wallD = 0.18;
            const wallGeo = new THREE.BoxGeometry(wallW, wallH, wallD);
            const wallMesh = new THREE.Mesh(wallGeo, sharedMaterials.barrierFill);
            wallMesh.position.set(wx, surfY + wallH / 2, wz);
            wallMesh.rotation.y = rotY;
            const edges = new THREE.LineSegments(new THREE.EdgesGeometry(wallGeo), sharedMaterials.barrierEdge);
            wallMesh.add(edges);
            group.add(wallMesh);
            obstacles.push({
              type: 'box',
              x: wx, z: wz,
              hw: rotY === 0 ? wallW / 2 : wallD / 2,
              hd: rotY === 0 ? wallD / 2 : wallW / 2
            });
          } else if (rng > 0.48) {
            group.add(createPlatformScenicProp(wx, surfY, wz, hash2D(gx * 2.3, gz * 4.1), obstacles));
          }
        }
      } else {
        // 淵谷裝飾：獨立的羅馬石柱、日式閣樓、褐色樹幹綠葉樹木，各自獨立不重疊
        const decoRoll = hash2D(gx + 19, gz + 23);
        const baseY = currentStageFloorY - 2.4 + (hash2D(gx, gz) - 0.5) * 2.2;

        if (decoRoll > 0.78) {
          const colonnade = new THREE.Group();
          colonnade.position.set(wx, baseY, wz);
          colonnade.rotation.y = Math.floor(hash2D(gz, gx) * 4) * (Math.PI / 2);

          const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.7, 2.2), sharedMaterials.marbleStone);
          plinth.position.y = -3.6;
          attachWorldOutline(plinth, 0.025, 0x0b1224);
          colonnade.add(plinth);

          [-2.1, -0.7, 0.7, 2.1].forEach(px => {
            const p = new THREE.Mesh(pillarGeo, sharedMaterials.marbleStone);
            p.position.set(px, 0, 0);
            attachWorldOutline(p, 0.025, 0x0b1224);
            colonnade.add(p);
          });

          const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.75, 2.2), sharedMaterials.marbleStone);
          topBeam.position.y = 3.75;
          attachWorldOutline(topBeam, 0.025, 0x0b1224);
          colonnade.add(topBeam);
          group.add(colonnade);

          if (hash2D(gx + 7, gz + 11) > 0.55) {
            const cry = new THREE.Mesh(crystalGeo, sharedMaterials.pinkCrystal);
            cry.position.set(wx, baseY + 6.5, wz);
            group.add(cry);
            chunkCrystals.push(cry);
            floatingCrystals.push(cry);
          }
        } else if (decoRoll > 0.64) {
          const pagoda = new THREE.Group();
          pagoda.position.set(wx, baseY - 1.5, wz);
          const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.2, 4.4), sharedMaterials.pagodaBody);
          body.position.y = 2.6;
          attachWorldOutline(body, 0.03, 0x0b1224);
          const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.8, 4), sharedMaterials.pagodaRoof);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = 6.0;
          attachWorldOutline(roof, 0.03, 0x0b1224);
          pagoda.add(body, roof);
          group.add(pagoda);
        } else if (decoRoll > 0.50) {
          // 淵谷獨立樹木（褐色木紋樹幹 + 綠葉樹冠，不與岩石黏在一起）
          const valleyTree = new THREE.Group();
          valleyTree.position.set(wx, baseY - 1.5, wz);
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 4.8, 8), sharedMaterials.woodTrunk);
          trunk.position.y = 2.4;
          attachWorldOutline(trunk, 0.03, 0x1c0f06);
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 1), sharedMaterials.treeLeaf);
          crown.position.y = 5.6;
          attachWorldOutline(crown, 0.03, 0x052e16);
          valleyTree.add(trunk, crown);
          group.add(valleyTree);
        }
      }
    }
  }

  scene.add(group);
  activeChunks.set(key, { group, obstacles, chunkCrystals, chunkFountains });
  if (onChunkSpawnEnemies) {
    onChunkSpawnEnemies(baseGx, baseGz);
  }
}

export function updateWorldChunks(playerX, playerZ, onChunkSpawnEnemies) {
  currentStageFloorY = getActiveStageRegion().floorY;
  const gx = Math.floor((playerX + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((playerZ + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const centerCx = Math.floor((gx + 1) / 3);
  const centerCz = Math.floor((gz + 1) / 3);

  const needed = new Set();
  for (let dx = -CONFIG.VIEW_CHUNKS; dx <= CONFIG.VIEW_CHUNKS; dx++) {
    for (let dz = -CONFIG.VIEW_CHUNKS; dz <= CONFIG.VIEW_CHUNKS; dz++) {
      const cx = centerCx + dx;
      const cz = centerCz + dz;
      const key = `${cx},${cz}`;
      needed.add(key);
      if (!activeChunks.has(key)) buildChunk(cx, cz, onChunkSpawnEnemies);
    }
  }
  for (const [key, data] of activeChunks.entries()) {
    if (!needed.has(key)) {
      scene.remove(data.group);
      data.chunkCrystals.forEach(c => {
        const idx = floatingCrystals.indexOf(c);
        if (idx !== -1) floatingCrystals.splice(idx, 1);
      });
      if (data.chunkFountains) {
        data.chunkFountains.forEach(f => {
          scene.remove(f.group);
          const idx = healingFountains.indexOf(f);
          if (idx !== -1) healingFountains.splice(idx, 1);
        });
      }
      activeChunks.delete(key);
    }
  }

  deepSeaSkyline.position.set(playerX, currentStageFloorY, playerZ);
  bubbleField.position.set(playerX, currentStageFloorY, playerZ);
}

// =========================================================================
// [5] 通用曲線與極座標刀光幾何生成器
// =========================================================================
export function createTaperedRibbonGeometry(points, rStart, rEnd, tubularSegs = 20, radialSegs = 10, scaleX = 1.25, scaleZ = 0.28) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const P = curve.getPointAt(u);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const taper = u < 0.62
      ? (1 - u * 0.2)
      : (1 - 0.62 * 0.2) * Math.pow(1 - (u - 0.62) / 0.38, 0.85);
    const r = Math.max(0.0018, rStart * taper + rEnd * u);

    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(v) * scaleZ;
      const cos = Math.cos(v) * scaleX;

      positions.push(
        P.x + r * (cos * N.x + sin * B.x),
        P.y + r * (cos * N.y + sin * B.y),
        P.z + r * (cos * N.z + sin * B.z)
      );
      uvs.push(j / radialSegs, u);
    }
  }

  for (let j = 1; j <= tubularSegs; j++) {
    for (let i = 1; i <= radialSegs; i++) {
      const a = (radialSegs + 1) * (j - 1) + (i - 1);
      const b = (radialSegs + 1) * j + (i - 1);
      const c = (radialSegs + 1) * j + i;
      const d = (radialSegs + 1) * (j - 1) + i;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createPolarArcGeometry(innerR = 0.85, outerR = 2.15, startAngle = -Math.PI * 0.48, arcAngle = Math.PI * 0.96, segs = 28) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const theta = startAngle + u * arcAngle;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const dynamicInner = innerR + (1 - u) * 0.35;

    positions.push(cos * dynamicInner, sin * dynamicInner, 0);
    uvs.push(u, 0);

    positions.push(cos * outerR, sin * outerR, 0);
    uvs.push(u, 1);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2 + 1;
    const d = (i + 1) * 2;
    indices.push(a, b, d, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// =========================================================================
// [6] 筆刷塗層雙層刀尖光軌（DualBladeTrail）
// =========================================================================
export class DualBladeTrail {
  constructor(coreHex, outerHex) {
    this.maxPts = 20;
    this.history = [];
    this.coreMesh = this._buildRibbon(coreHex, 0.96);
    this.outerMesh = this._buildRibbon(outerHex, 0.68);
  }

  _buildRibbon(colorHex, opacity) {
    const positions = new Float32Array(this.maxPts * 2 * 3);
    const uvs = new Float32Array(this.maxPts * 2 * 2);
    for (let i = 0; i < this.maxPts; i++) {
      const u = 1 - i / (this.maxPts - 1);
      uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 1;
      uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    const indices = [];
    for (let i = 0; i < this.maxPts - 1; i++) {
      const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
    geo.setIndex(indices);

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      map: VFXTextures.slashBrush,
      side: THREE.DoubleSide,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  }

  update(tipObj, midObj, active) {
    if (!active) {
      if (this.history.length > 0) this.history.pop();
    } else {
      const pTip = new THREE.Vector3();
      const pMid = new THREE.Vector3();
      tipObj.getWorldPosition(pTip);
      midObj.getWorldPosition(pMid);
      const pOuterTip = pTip.clone().lerp(pMid, -0.38);
      this.history.unshift({ tip: pTip, mid: pMid, outer: pOuterTip });
      if (this.history.length > this.maxPts) this.history.pop();
    }

    if (this.history.length < 2) {
      this.coreMesh.visible = false;
      this.outerMesh.visible = false;
      return;
    }
    this.coreMesh.visible = true;
    this.outerMesh.visible = true;

    const cAttr = this.coreMesh.geometry.attributes.position;
    const oAttr = this.outerMesh.geometry.attributes.position;
    for (let i = 0; i < this.maxPts; i++) {
      const item = this.history[Math.min(i, this.history.length - 1)];
      cAttr.setXYZ(i * 2, item.tip.x, item.tip.y, item.tip.z);
      cAttr.setXYZ(i * 2 + 1, item.mid.x, item.mid.y, item.mid.z);
      oAttr.setXYZ(i * 2, item.outer.x, item.outer.y, item.outer.z);
      oAttr.setXYZ(i * 2 + 1, item.mid.x, item.mid.y, item.mid.z);
    }
    cAttr.needsUpdate = true;
    oAttr.needsUpdate = true;
  }
}

// =========================================================================
// [7] 寶具專屬：多層不透明水龍捲控制器（npTornado）
// =========================================================================
export const npTornado = (() => {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    map: VFXTextures.waterTornado,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: true
  });
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.6, 9.2, 32, 1, true), innerMat);
  innerWall.position.y = 4.6;

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xbaf2ff,
    map: VFXTextures.waterTornado,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 2.2, 9.8, 32, 1, true), outerMat);
  outerWall.position.y = 4.9;

  const ribbons = [];
  for (let r = 0; r < 3; r++) {
    const pts = [];
    for (let s = 0; s <= 28; s++) {
      const t = s / 28;
      const rad = 1.9 + t * 1.9;
      const ang = (r * Math.PI * 2 / 3) + t * Math.PI * 4.5;
      pts.push(new THREE.Vector3(Math.cos(ang) * rad, t * 9.5, Math.sin(ang) * rad));
    }
    const rMesh = new THREE.Mesh(
      createTaperedRibbonGeometry(pts, 0.35, 0.08, 28, 6, 1.5, 0.25),
      new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    group.add(rMesh);
    ribbons.push(rMesh);
  }

  const foamBase = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 5.6, 40),
    new THREE.MeshBasicMaterial({
      color: 0x7cebff,
      map: VFXTextures.rippleRing,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  foamBase.rotation.x = -Math.PI / 2;
  foamBase.position.y = 0.12;

  group.add(innerWall, outerWall, foamBase);

  return {
    group,
    setVisible(v) { group.visible = v; },
    setPosition(pos) {
      const gy = getGroundHeightAt(pos.x, pos.z);
      group.position.set(pos.x, gy, pos.z);
    },
    update(dt, scaleMult = 1.0) {
      if (!group.visible) return;
      group.scale.set(scaleMult, Math.min(1.15, scaleMult * 1.05), scaleMult);
      innerWall.rotation.y += dt * 6.5;
      outerWall.rotation.y -= dt * 8.5;
      foamBase.rotation.z += dt * 4.0;
      ribbons.forEach((rb, i) => { rb.rotation.y += dt * (i % 2 === 0 ? 7.5 : -6.0); });

      VFXTextures.waterTornado.offset.x += dt * 1.8;
      VFXTextures.waterTornado.offset.y -= dt * 2.4;
    }
  };
})();

// =========================================================================
// [8] 多層複合特效生成器
// =========================================================================
const activeVFX = [];
const enemyProjectiles = [];
const enemyBeams = [];
const blackHoles = [];

const slashArcGeo = createPolarArcGeometry(0.85, 2.25, -Math.PI * 0.48, Math.PI * 0.96, 28);
const ripplePlaneGeo = new THREE.PlaneGeometry(2.6, 2.6);
const sparkNeedleGeo = new THREE.OctahedronGeometry(0.055, 0);
sparkNeedleGeo.scale(0.65, 3.6, 0.65);
const orbGeo = new THREE.SphereGeometry(0.26, 14, 14);
const domeGeo = new THREE.SphereGeometry(1.0, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);
const debrisChunkGeo = new THREE.DodecahedronGeometry(0.28, 0);

export function spawnCrossGlint(pos, color = 0x80f4ff, scale = 3.2, dur = 0.45) {
  const mat = new THREE.SpriteMaterial({
    map: VFXTextures.orbCorona,
    color,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.copy(pos);
  sprite.scale.set(scale * 0.4, scale * 0.4, 1);
  scene.add(sprite);

  activeVFX.push({
    type: 'glint',
    mesh: sprite,
    materials: [mat],
    targetScale: scale,
    life: dur,
    maxLife: dur
  });
}

export function clearBlackHoles() {
  for (const bh of blackHoles) {
    bh.materials.forEach(m => m.dispose());
    scene.remove(bh.group);
  }
  blackHoles.length = 0;
}

export function spawnWaterFountainVFX(pos) {
  spawnSlamImpactVFX(pos, 0x38bdf8, 16.0);
  const gy = getGroundHeightAt(pos.x, pos.z);
  spawnCrossGlint(new THREE.Vector3(pos.x, gy + 1.4, pos.z), 0xffffff, 6.5, 0.65);
  for (let i = 0; i < 36; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * 4.5;
    const spawnPos = new THREE.Vector3(pos.x + Math.cos(ang) * rad, gy + 0.3, pos.z + Math.sin(ang) * rad);
    spawnSparks(spawnPos, 2, i % 2 === 0 ? 0x80f4ff : 0xe0f7ff, 6, 16);
  }
}

export function spawnBlackHoleField(pos, duration = 5.0, pullRadius = 12.5, pullStrength = 4.8) {
  const gy = getGroundHeightAt(pos.x, pos.z);
  const group = new THREE.Group();
  group.position.set(pos.x, gy + 0.18, pos.z);

  const diskMat = new THREE.MeshBasicMaterial({
    map: VFXTextures.blackHoleVortex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: false
  });
  const disk = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6), diskMat);
  disk.rotation.x = -Math.PI / 2;

  const coreMat = new THREE.MeshBasicMaterial({ color: 0x05020d });
  const singularity = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 20), coreMat);
  singularity.position.y = 0.45;

  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending
  });
  const eventHorizonRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 32), rimMat);
  eventHorizonRing.rotation.x = Math.PI / 2;
  eventHorizonRing.position.y = 0.45;

  group.add(disk, singularity, eventHorizonRing);
  scene.add(group);

  spawnShockwave(pos, 0x38bdf8, 6.5, 0.55);
  blackHoles.push({
    group,
    disk,
    eventHorizonRing,
    materials: [diskMat, coreMat, rimMat],
    pos: new THREE.Vector3(pos.x, gy, pos.z),
    pullRadius,
    pullStrength,
    tickTimer: 0,
    life: duration,
    maxLife: duration
  });
}

export function spawnSlamImpactVFX(pos, color = 0xff1e56, maxScale = 14.5) {
  const gy = getGroundHeightAt(pos.x, pos.z);
  const domeMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const domeMesh = new THREE.Mesh(domeGeo, domeMat);
  domeMesh.position.set(pos.x, gy + 0.05, pos.z);
  scene.add(domeMesh);
  activeVFX.push({ type: 'dome', mesh: domeMesh, materials: [domeMat], maxRadius: maxScale * 0.55, life: 0.55, maxLife: 0.55 });

  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.25;
    const spd = 6.5 + Math.random() * 6.5;
    const chunkMat = new THREE.MeshStandardMaterial({
      color: 0x1e1626,
      emissive: color,
      emissiveIntensity: 0.55,
      roughness: 0.7
    });
    const chunk = new THREE.Mesh(debrisChunkGeo, chunkMat);
    chunk.position.set(pos.x + Math.cos(ang) * 1.4, gy + 0.4, pos.z + Math.sin(ang) * 1.4);
    chunk.scale.set(0.8 + Math.random() * 0.9, 0.7 + Math.random() * 0.8, 0.8 + Math.random() * 0.9);
    scene.add(chunk);

    activeVFX.push({
      type: 'debris',
      mesh: chunk,
      materials: [chunkMat],
      floorY: gy + 0.15,
      vel: new THREE.Vector3(Math.cos(ang) * spd, 6.5 + Math.random() * 5.5, Math.sin(ang) * spd),
      rotVel: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
      life: 0.85 + Math.random() * 0.25,
      maxLife: 1.1
    });
  }

  spawnShockwave(pos, color, maxScale, 0.68);
  spawnShockwave(pos, 0xff9e00, maxScale * 0.75, 0.54);
  spawnGroundWaterScar(pos, color, maxScale * 0.48, 2.2);
  spawnSparks(new THREE.Vector3(pos.x, gy + 0.6, pos.z), 34, 0xffd166, 12, 10);
}

// 高濃度半不透光雲霧特效（用於英靈退去金霧、魔神柱崩壞紫霧，約可遮蔽 50% 體積）
export function spawnDenseMistCloud(pos, colorHex = 0xfbbf24, count = 4, spreadR = 1.2, scaleBase = 2.4, opaqueRatio = 0.6) {
  for (let i = 0; i < count; i++) {
    const isOpaque = Math.random() < opaqueRatio;
    const mat = new THREE.SpriteMaterial({
      map: VFXTextures.denseMist,
      color: colorHex,
      transparent: true,
      opacity: isOpaque ? 0.86 : 0.72,
      blending: isOpaque ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * spreadR;
    sprite.position.set(
      pos.x + Math.cos(ang) * rad,
      pos.y + Math.random() * 1.4,
      pos.z + Math.sin(ang) * rad
    );
    const s = scaleBase * (0.75 + Math.random() * 0.65);
    sprite.scale.set(s, s, 1);
    scene.add(sprite);

    const vel = new THREE.Vector3(
      Math.cos(ang) * (0.6 + Math.random() * 1.2),
      1.2 + Math.random() * 1.8,
      Math.sin(ang) * (0.6 + Math.random() * 1.2)
    );
    activeVFX.push({
      type: 'mist',
      mesh: sprite,
      materials: [mat],
      vel,
      baseOpacity: mat.opacity,
      life: 0.75 + Math.random() * 0.45,
      maxLife: 1.2
    });
  }
}

export function spawnGroundWaterScar(pos, color = 0x5ce1e6, scale = 3.2, dur = 1.4) {
  const gy = getGroundHeightAt(pos.x, pos.z);
  const mat = new THREE.MeshBasicMaterial({
    color,
    map: VFXTextures.waterScar,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(ripplePlaneGeo, mat);
  mesh.position.set(pos.x, gy + 0.05, pos.z);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = Math.random() * Math.PI * 2;
  mesh.scale.setScalar(scale * 0.45);
  scene.add(mesh);

  activeVFX.push({
    type: 'waterScar',
    mesh,
    materials: [mat],
    targetScale: scale,
    life: dur,
    maxLife: dur
  });
}

export function spawnSlashWave(pos, yaw, rollAngle = 0, color = 0x80f4ff, scale = 1.15) {
  const group = new THREE.Group();
  group.position.copy(pos).add(new THREE.Vector3(0, 1.05, 0));
  group.rotation.order = 'YXZ';
  group.rotation.y = yaw - Math.PI / 2;
  group.rotation.x = Math.PI / 2 + rollAngle;
  group.scale.setScalar(scale);

  const outerMat = new THREE.MeshBasicMaterial({
    color,
    map: VFXTextures.slashBrush,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerArc = new THREE.Mesh(slashArcGeo, outerMat);

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: VFXTextures.slashBrush,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerArc = new THREE.Mesh(slashArcGeo, innerMat);
  innerArc.scale.set(0.88, 0.88, 1);
  innerArc.position.z = 0.03;

  group.add(outerArc, innerArc);
  scene.add(group);

  if (scale >= 1.35) {
    const scarPos = pos.clone().add(new THREE.Vector3(Math.sin(yaw) * 1.4, 0, Math.cos(yaw) * 1.4));
    spawnGroundWaterScar(scarPos, color, 2.8, 1.15);
  }

  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  activeVFX.push({
    type: 'slash',
    mesh: group,
    materials: [outerMat, innerMat],
    vel: forward.multiplyScalar(8.2),
    life: 0.28,
    maxLife: 0.28
  });
}

export function spawnShockwave(pos, color = 0x8b5cf6, maxScale = 7.5, dur = 0.48) {
  const gy = getGroundHeightAt(pos.x, pos.z);
  const mat1 = new THREE.MeshBasicMaterial({
    color,
    map: VFXTextures.rippleRing,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh1 = new THREE.Mesh(ripplePlaneGeo, mat1);
  mesh1.position.set(pos.x, gy + 0.12, pos.z);
  mesh1.rotation.x = -Math.PI / 2;
  scene.add(mesh1);
  activeVFX.push({ type: 'shock', mesh: mesh1, materials: [mat1], maxScale: maxScale * 0.55, life: dur, maxLife: dur });

  const mat2 = new THREE.MeshBasicMaterial({
    color: 0xd8ffff,
    map: VFXTextures.rippleRing,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh2 = new THREE.Mesh(ripplePlaneGeo, mat2);
  mesh2.position.set(pos.x, gy + 0.16, pos.z);
  mesh2.rotation.x = -Math.PI / 2;
  scene.add(mesh2);
  activeVFX.push({ type: 'shock', mesh: mesh2, materials: [mat2], maxScale: maxScale * 0.38, life: dur * 0.82, maxLife: dur * 0.82 });

  if (maxScale >= 4.0) {
    spawnGroundWaterScar(pos, color, maxScale * 0.52, 1.5);
  }
}

const upAxis = new THREE.Vector3(0, 1, 0);
export function spawnSparks(pos, count = 10, color = 0x5ce1e6, speed = 6.5, upward = 3.5) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(sparkNeedleGeo, mat);
    mesh.position.copy(pos);
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.45 + Math.random() * 0.85) * speed;
    const vel = new THREE.Vector3(Math.cos(angle) * spd, (Math.random() * 0.8 + 0.25) * upward, Math.sin(angle) * spd);
    mesh.quaternion.setFromUnitVectors(upAxis, vel.clone().normalize());
    scene.add(mesh);
    activeVFX.push({ type: 'spark', mesh, materials: [mat], vel, life: 0.32 + Math.random() * 0.2, maxLife: 0.48 });
  }
}

export function spawnShapeshifterRibbonCage(targetPos, edgeHex = 0xfbbf24, damage = 58, playerPos, onPlayerHit) {
  const gy = getGroundHeightAt(targetPos.x, targetPos.z);
  const cageGroup = new THREE.Group();
  cageGroup.position.set(targetPos.x, gy, targetPos.z);

  const ribbonMat = new THREE.MeshBasicMaterial({
    color: edgeHex,
    map: VFXTextures.ribbonRune,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95
  });

  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI / 2) + 0.4;
    const ribbonPivot = new THREE.Group();
    ribbonPivot.position.set(Math.cos(angle) * 1.15, 0, Math.sin(angle) * 1.15);
    ribbonPivot.rotation.y = -angle;
    ribbonPivot.rotation.z = 0.46;

    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 6.4), ribbonMat);
    strip.position.y = 3.1;
    const stripCross = strip.clone();
    stripCross.rotation.y = Math.PI / 2;
    ribbonPivot.add(strip, stripCross);
    cageGroup.add(ribbonPivot);
  }

  scene.add(cageGroup);
  spawnShockwave(targetPos, edgeHex, 4.4, 0.42);
  spawnSparks(new THREE.Vector3(targetPos.x, gy + 0.5, targetPos.z), 14, edgeHex, 6, 6);
  SoundFX.playHit(true);

  if (playerPos && onPlayerHit && playerPos.distanceTo(targetPos) < 2.2) {
    onPlayerHit(damage);
  }

  activeVFX.push({ type: 'ribbonCage', mesh: cageGroup, materials: [ribbonMat], life: 0.6, maxLife: 0.6 });
}

export function spawnDemonOrb(startPos, targetPos, damage = 65, options = {}) {
  const { isSplitParent = false, speed = 11.5, scale = 1.0, coreColor = 0xfff8d6, ringColor = 0xff2a6d } = options;
  const group = new THREE.Group();
  group.position.copy(startPos);
  group.scale.setScalar(isSplitParent ? 1.45 : scale);

  const core = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: isSplitParent ? 0xffccd5 : coreColor }));
  const shell = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.045, 6, 18),
    new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
  );
  const corona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: VFXTextures.orbCorona,
      color: isSplitParent ? 0xff1e56 : ringColor,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending
    })
  );
  corona.scale.set(1.65, 1.65, 1);

  group.add(core, shell, corona);
  scene.add(group);

  const dir = targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)).sub(startPos).normalize();
  enemyProjectiles.push({
    group,
    shell,
    vel: dir.multiplyScalar(speed),
    damage,
    isSplitParent,
    splitTimer: isSplitParent ? 0.92 : 0,
    trailTimer: 0,
    life: 3.4
  });
}

export function spawnDemonEyeBeam(eyeObj, targetGroundPos, damage = 95, customSweepVec = null) {
  const startPos = new THREE.Vector3();
  eyeObj.getWorldPosition(startPos);

  const endPos = targetGroundPos.clone();
  endPos.y = getGroundHeightAt(endPos.x, endPos.z) + 0.25;
  const diff = endPos.clone().sub(startPos);
  const len = diff.length();

  const beamGroup = new THREE.Group();
  beamGroup.position.copy(startPos);
  beamGroup.lookAt(endPos);

  const outerGeo = new THREE.CylinderGeometry(0.24, 0.42, len, 14, 1, true);
  outerGeo.translate(0, len / 2, 0);
  outerGeo.rotateX(Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff2a6d,
    map: VFXTextures.scrollingPlasma,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);

  const coreGeo = new THREE.CylinderGeometry(0.08, 0.16, len, 10);
  coreGeo.translate(0, len / 2, 0);
  coreGeo.rotateX(Math.PI / 2);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.96 });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);

  const helixPts = [];
  const helixSteps = 22;
  for (let i = 0; i <= helixSteps; i++) {
    const t = i / helixSteps;
    const r = 0.28 + t * 0.16;
    const ang = t * Math.PI * 6;
    helixPts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, t * len));
  }
  const helixGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helixPts), 24, 0.035, 6, false);
  const helixMat = new THREE.MeshBasicMaterial({
    color: 0xff9e00,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending
  });
  const helixMesh = new THREE.Mesh(helixGeo, helixMat);

  beamGroup.add(outerMesh, coreMesh, helixMesh);
  scene.add(beamGroup);

  spawnShockwave(endPos, 0xff2a6d, 4.2, 0.4);
  spawnSparks(endPos, 14, 0xff9e00, 7, 6);

  const fallbackAng = (Math.random() - 0.5) * 1.4;
  const sweepVel = customSweepVec
    ? customSweepVec.clone()
    : new THREE.Vector3(Math.cos(fallbackAng) * 4.5, 0, Math.sin(fallbackAng) * 4.5);

  enemyBeams.push({
    mesh: beamGroup,
    helixMesh,
    materials: [outerMat, coreMat, helixMat],
    eyeObj,
    endPos,
    sweepVel,
    damage,
    hasHit: false,
    life: 0.56,
    maxLife: 0.56
  });
}

export function spawnDamageNumber(worldPos, amount, color = '#80f4ff', isCrit = false) {
  const vec = worldPos.clone().add(new THREE.Vector3(0, 1.6, 0));
  vec.project(camera);
  if (vec.z > 1) return;
  const x = (vec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-vec.y * 0.5 + 0.5) * window.innerHeight;
  const el = document.createElement('div');
  el.className = 'dmg-num';
  el.textContent = amount;
  el.style.left = `${x + (Math.random() - 0.5) * 32}px`;
  el.style.top = `${y + (Math.random() - 0.5) * 16}px`;
  el.style.fontSize = isCrit ? '26px' : '18px';
  el.style.color = color;
  document.getElementById('damage-layer').appendChild(el);
  setTimeout(() => el.remove(), 780);
}

// =========================================================================
// [9] 每幀動態更新
// =========================================================================
export function updateVFXAndProjectiles(dt, elapsedTime, playerPos, onPlayerHit, onPlayerHeal, onShardExpired) {
  const playerHeadTarget = playerPos.clone().add(new THREE.Vector3(0, 1.15, 0));

  VFXTextures.scrollingPlasma.offset.y -= dt * 7.5;
  VFXTextures.ribbonRune.offset.y -= dt * 3.8;

  if (ferrisWheelRim) {
    ferrisWheelRim.rotation.z += dt * 0.14;
  }

  for (const f of healingFountains) {
    f.healRing.rotation.z += dt * 1.8;
    f.waterJet.rotation.y += dt * 3.2;
    if (f.healCooldown > 0) f.healCooldown -= dt;

    // 噴泉柱體合計 5 層高度（+0.55m / +1.05m / +1.55m / +2.05m / +2.55m）立體噴灑水珠
    const isHealingNow = playerPos.distanceTo(f.pos) < 2.65;
    if (Math.random() < (isHealingNow ? 0.95 : 0.65)) {
      const tiers = [0.55, 1.05, 1.55, 2.05, 2.55];
      tiers.forEach((hOff, tIdx) => {
        const nozzlePos = new THREE.Vector3(f.pos.x, f.pos.y + hOff, f.pos.z);
        const col = isHealingNow ? (tIdx % 2 === 0 ? 0x34d399 : 0xa7f3d0) : (tIdx % 2 === 0 ? 0x7cebff : 0xe0f2fe);
        const radialSpd = 6.2 - tIdx * 0.45;
        const upSpd = 1.6 + tIdx * 0.75;
        spawnSparks(nozzlePos, isHealingNow ? 2 : 1, col, radialSpd, upSpd);
      });
    }

    if (isHealingNow && f.healCooldown <= 0) {
      f.healCooldown = 0.8;
      if (onPlayerHeal) onPlayerHeal(85, 30, f.pos);
      spawnShockwave(f.pos, 0x34d399, 3.6, 0.45);
      spawnSparks(new THREE.Vector3(f.pos.x, f.pos.y + 0.8, f.pos.z), 10, 0x34d399, 5, 6);
    }
  }

  for (let i = sakuraShards.length - 1; i >= 0; i--) {
    const s = sakuraShards[i];
    if (s.collected) continue;
    s.petalGem.rotation.y += dt * 2.2;
    s.halo.rotation.z -= dt * 1.6;
    s.group.position.y = s.pos.y + 1.05 + Math.sin(elapsedTime * 3.2 + s.id) * 0.16;

    s.lifeTimer += dt;
    const distToPlayer = playerPos.distanceTo(s.pos);
    if (distToPlayer > 52 || s.lifeTimer > 55) {
      scene.remove(s.group);
      sakuraShards.splice(i, 1);
      if (onShardExpired) onShardExpired();
    }
  }

  const bAttr = bubbleField.geometry.attributes.position;
  for (let i = 0; i < bubbleCount; i++) {
    let by = bAttr.getY(i) + bubbleSpeeds[i] * dt;
    if (by > 26) by = 0.2;
    const bx = bAttr.getX(i) + Math.sin(elapsedTime * 1.5 + i) * 0.35 * dt;
    bAttr.setXY(i, bx, by);
  }
  bAttr.needsUpdate = true;

  for (let i = blackHoles.length - 1; i >= 0; i--) {
    const bh = blackHoles[i];
    bh.life -= dt;
    bh.disk.rotation.z -= dt * 2.8;
    bh.eventHorizonRing.rotation.z += dt * 4.5;

    const toHole = bh.pos.clone().sub(playerPos).setY(0);
    const dist = toHole.length();
    if (dist > 0.4 && dist < bh.pullRadius) {
      toHole.normalize();
      const pullFactor = 1 - (dist / bh.pullRadius) * 0.45;
      moveEntitySafely(playerPos, toHole.x * bh.pullStrength * pullFactor * dt, toHole.z * bh.pullStrength * pullFactor * dt, 0.5);

      if (Math.random() < 0.35) {
        const sparkPos = playerPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.6, (Math.random() - 0.5) * 1.5));
        spawnSparks(sparkPos, 1, 0x38bdf8, 3, 2);
      }
    }

    if (dist < 1.65) {
      bh.tickTimer += dt;
      if (bh.tickTimer >= 0.65) {
        bh.tickTimer = 0;
        onPlayerHit(32);
      }
    }

    if (bh.life <= 0) {
      bh.materials.forEach(m => m.dispose());
      scene.remove(bh.group);
      blackHoles.splice(i, 1);
    }
  }

  for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
    const p = enemyProjectiles[i];
    p.life -= dt;
    p.group.position.addScaledVector(p.vel, dt);
    p.shell.rotation.x += dt * 7.5;
    p.shell.rotation.y += dt * 5.5;

    p.trailTimer += dt;
    if (p.trailTimer >= 0.06) {
      p.trailTimer = 0;
      spawnSparks(p.group.position, 1, 0xff5400, 2.2, 1.5);
    }

    if (p.isSplitParent) {
      p.splitTimer -= dt;
      const distToPlayer = p.group.position.distanceTo(playerHeadTarget);
      const localGround = getGroundHeightAt(p.group.position.x, p.group.position.z);
      const isLowEnough = p.group.position.y <= localGround + 2.35;
      if ((isLowEnough && p.splitTimer <= 0.35) || distToPlayer < 6.0 || p.splitTimer <= 0) {
        const splitOrigin = p.group.position.clone();
        const groundSpot = new THREE.Vector3(splitOrigin.x, localGround, splitOrigin.z);
        spawnShockwave(groundSpot, 0xbe123c, 6.2, 0.48);
        spawnSparks(splitOrigin, 16, 0xff4d6d, 7, 5);
        SoundFX.playHit(false);

        const dx = playerPos.x - splitOrigin.x;
        const dz = playerPos.z - splitOrigin.z;
        const horizDist = Math.max(4.5, Math.hypot(dx, dz));
        const baseYaw = Math.atan2(dx, dz);

        for (let s = -2; s <= 2; s++) {
          const ang = baseYaw + s * 0.20;
          const subTarget = new THREE.Vector3(
            splitOrigin.x + Math.sin(ang) * horizDist,
            playerPos.y + 0.05,
            splitOrigin.z + Math.cos(ang) * horizDist
          );
          spawnDemonOrb(splitOrigin, subTarget, Math.round(p.damage * 0.68), { isSplitParent: false, speed: 13.0, scale: 0.74 });
        }

        scene.remove(p.group);
        enemyProjectiles.splice(i, 1);
        continue;
      }
    }

    if (p.group.position.distanceTo(playerHeadTarget) < 1.15) {
      spawnShockwave(p.group.position, 0xff1e56, 3.4, 0.35);
      spawnSparks(p.group.position, 12, 0xffd166, 6, 4);
      onPlayerHit(p.damage);
      scene.remove(p.group);
      enemyProjectiles.splice(i, 1);
      continue;
    }
    if (p.life <= 0) {
      scene.remove(p.group);
      enemyProjectiles.splice(i, 1);
    }
  }

  for (let i = enemyBeams.length - 1; i >= 0; i--) {
    const bm = enemyBeams[i];
    bm.life -= dt;
    const ratio = Math.max(0, bm.life / bm.maxLife);
    bm.helixMesh.rotation.z += dt * 18.0;
    bm.materials.forEach(m => { m.opacity = ratio * 0.94; });

    bm.endPos.addScaledVector(bm.sweepVel, dt);
    bm.endPos.y = getGroundHeightAt(bm.endPos.x, bm.endPos.z) + 0.25;
    bm.mesh.lookAt(bm.endPos);

    if (!bm.hasHit && playerPos.distanceTo(bm.endPos) < 1.35) {
      bm.hasHit = true;
      onPlayerHit(bm.damage);
    }

    if (bm.life <= 0) {
      bm.materials.forEach(m => m.dispose());
      scene.remove(bm.mesh);
      enemyBeams.splice(i, 1);
    }
  }

  for (const cry of floatingCrystals) {
    cry.rotation.y += dt * 1.4;
    cry.position.y += Math.sin(elapsedTime * 2 + cry.position.x) * 0.004;
  }

  for (let i = activeVFX.length - 1; i >= 0; i--) {
    const v = activeVFX[i];
    v.life -= dt;
    const ratio = Math.max(0, v.life / v.maxLife);

    if (v.type === 'slash') {
      v.mesh.position.addScaledVector(v.vel, dt);
      v.mesh.scale.addScalar(dt * 2.5);
      v.materials.forEach(m => { m.opacity = ratio * 0.94; });
    } else if (v.type === 'shock') {
      const s = 0.6 + (1 - ratio) * v.maxScale;
      v.mesh.scale.set(s, s, 1);
      v.materials.forEach(m => { m.opacity = ratio * 0.92; });
    } else if (v.type === 'dome') {
      const r = 1.2 + (1 - ratio) * v.maxRadius;
      v.mesh.scale.set(r, r * 0.65, r);
      v.materials.forEach(m => { m.opacity = ratio * 0.72; });
    } else if (v.type === 'glint') {
      const s = v.targetScale * (0.4 + Math.sin((1 - ratio) * Math.PI) * 0.9);
      v.mesh.scale.set(s, s, 1);
      v.mesh.material.opacity = ratio;
    } else if (v.type === 'debris') {
      v.mesh.position.addScaledVector(v.vel, dt);
      v.vel.y -= 22.0 * dt;
      v.mesh.rotation.x += v.rotVel.x * dt;
      v.mesh.rotation.y += v.rotVel.y * dt;
      v.mesh.rotation.z += v.rotVel.z * dt;
      const minY = v.floorY || 0.15;
      if (v.mesh.position.y < minY && v.vel.y < 0) {
        v.mesh.position.y = minY;
        v.vel.y *= -0.35;
        v.vel.x *= 0.65;
        v.vel.z *= 0.65;
      }
      v.mesh.scale.multiplyScalar(0.985);
    } else if (v.type === 'waterScar') {
      const s = v.targetScale * (0.65 + (1 - ratio) * 0.35);
      v.mesh.scale.set(s, s, 1);
      v.mesh.material.opacity = Math.pow(ratio, 0.85) * 0.88;
    } else if (v.type === 'spark') {
      v.mesh.position.addScaledVector(v.vel, dt);
      v.vel.y -= 14 * dt;
      const spd = v.vel.length();
      if (spd > 0.1) v.mesh.quaternion.setFromUnitVectors(upAxis, v.vel.clone().normalize());
      v.mesh.scale.set(ratio, ratio * Math.min(2.2, 0.6 + spd * 0.15), ratio);
      v.mesh.material.opacity = ratio;
    } else if (v.type === 'ribbonCage') {
      const grow = Math.min(1, (1 - ratio) * 4.5);
      v.mesh.scale.set(1, grow, 1);
      v.materials.forEach(m => { m.opacity = ratio * 0.94; });
    } else if (v.type === 'mist') {
      v.mesh.position.addScaledVector(v.vel, dt);
      v.mesh.scale.multiplyScalar(1 + dt * 0.85);
      v.mesh.material.opacity = ratio * v.baseOpacity;
    }

    if (v.life <= 0) {
      if (v.materials) v.materials.forEach(m => m.dispose());
      else if (v.mesh.material) v.mesh.material.dispose();
      scene.remove(v.mesh);
      activeVFX.splice(i, 1);
    }
  }
}