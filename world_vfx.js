// =========================================================================
// [MODULE: WORLD & VFX v26] SE.RA.PH 4 階段 360° 遠景天幕 + 外部天空盒優先載入 + 金色蓮池
// =========================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG, FLOOR_THEMES, SoundFX, IS_MOBILE_TOUCH } from './config_audio.js';

export const scene = new THREE.Scene();
scene.background = new THREE.Color(FLOOR_THEMES[0].bg);
scene.fog = new THREE.FogExp2(FLOOR_THEMES[0].fog, FLOOR_THEMES[0].fogDensity || 0.0088);

export const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 520);
export const renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE_TOUCH, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE_TOUCH ? 1.35 : 1.5));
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

const hemiLight = new THREE.HemisphereLight(0xf2f8ff, 0x2a457a, 1.32);
scene.add(hemiLight);
export const dirLight = new THREE.DirectionalLight(0xfffcf8, 1.25);
dirLight.position.set(12, 28, 16);
dirLight.castShadow = true;
const shadowRes = IS_MOBILE_TOUCH ? 512 : 1024;
dirLight.shadow.mapSize.set(shadowRes, shadowRes);
const shadowBound = 26;
dirLight.shadow.camera.left = -shadowBound; dirLight.shadow.camera.right = shadowBound;
dirLight.shadow.camera.top = shadowBound; dirLight.shadow.camera.bottom = -shadowBound;
scene.add(dirLight);

const rimLight = new THREE.DirectionalLight(0x66e3ff, 1.0);
rimLight.position.set(-10, 10, -12);
scene.add(rimLight);

// 閃避殘影預載物件池共用容器與開局著色器預編譯（Shader Warm-up），徹底消除首次閃避卡幀
export const afterimagePoolGroup = new THREE.Group();
afterimagePoolGroup.name = 'AfterimageObjectPoolGroup';
scene.add(afterimagePoolGroup);

export function warmUpAfterimagePool(slots) {
  if (!slots || slots.length === 0) return;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || !slot.root) continue;
    slot.root.visible = true;
    if (slot.mat) slot.mat.opacity = 0.001;
    slot.root.updateMatrixWorld(true);
    if (slot.skeletons) {
      for (let s = 0; s < slot.skeletons.length; s++) {
        slot.skeletons[s].update();
      }
    }
  }
  // 於模型載入完成當下預編譯 SkinnedMesh + MeshBasicMaterial 半透明著色器
  try {
    renderer.compile(scene, camera);
  } catch (e) {}
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || !slot.root) continue;
    slot.root.visible = false;
    if (slot.mat) slot.mat.opacity = 0;
  }
}

// 通用預載著色器預編譯工具（於背景預載 3D 模型完成時執行一次，消除召喚／轉階段瞬間卡幀）
export function warmUpMeshInScene(obj) {
  if (!obj) return;
  const prevParent = obj.parent;
  const prevVis = obj.visible;
  const prevPos = obj.position.clone();
  try {
    if (!prevParent) {
      obj.position.set(0, -9999, 0);
      scene.add(obj);
    }
    obj.visible = true;
    obj.updateMatrixWorld(true);
    obj.traverse((child) => {
      if (child && child.isSkinnedMesh && child.skeleton) {
        child.skeleton.update();
      }
    });
    renderer.compile(scene, camera);
  } catch (e) {}
  obj.visible = prevVis;
  obj.position.copy(prevPos);
  if (!prevParent && obj.parent === scene) {
    scene.remove(obj);
  }
}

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
const bubbleCount = IS_MOBILE_TOUCH ? 90 : 190;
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
// [3B] SE.RA.PH 4 階段 360° 環形遠景天幕（外部 assets/sky/*.jpg 優先 + 程式繪製回退）
//      以及各主題專屬 3D 遠景裝飾（廢棄立方體山丘／櫻花瓣／中樞光帶／金色蓮池外環）
// =========================================================================
// 放大並將 360° 全景天幕垂直中心上抬 +22 單位，讓巨型神像上半身、天守閣頂與大日佛環落於黃金仰視區
const SKY_DOME_Y_OFFSET = 22;
const skyDomeGeo = new THREE.SphereGeometry(255, 56, 32);
skyDomeGeo.scale(-1, 1, 1);
const skyDomeMat = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  fog: false,
  depthWrite: false
});
const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
skyDomeMesh.renderOrder = -10;
skyDomeMesh.frustumCulled = false;
skyDomeMesh.position.set(0, SKY_DOME_Y_OFFSET, 0);
scene.add(skyDomeMesh);

// =========================================================================
// [3C] 實體不透明地面下層基底遮罩（depthWrite = true，徹底杜絕俯視穿透見底穿幫）
// =========================================================================
const underFloorTexCache = new Map();
function createUnderFloorBaseTexture(themeId) {
  if (underFloorTexCache.has(themeId)) return underFloorTexCache.get(themeId);

  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');

  if (themeId === 'heel') {
    // Theme 1：深藍海床岩石與數據微粒基底
    ctx.fillStyle = '#041229';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 65; i++) {
      const rx = (i * 97) % s;
      const ry = (i * 151) % s;
      const rr = 26 + (i % 5) * 18;
      const g = ctx.createRadialGradient(rx, ry, 4, rx, ry, rr);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(18, 56, 112, 0.72)' : 'rgba(8, 28, 62, 0.85)');
      g.addColorStop(1, 'rgba(4, 18, 41, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < s; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
    }
    for (let p = 0; p < 160; p++) {
      const px = (p * 173) % s;
      const py = (p * 109) % s;
      ctx.fillStyle = p % 3 === 0 ? 'rgba(125, 211, 252, 0.55)' : 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect(px, py, 3, 3);
    }
  } else if (themeId === 'castle') {
    // Theme 2：暗紅木質與深色夜水波平台基底
    ctx.fillStyle = '#180914';
    ctx.fillRect(0, 0, s, s);
    // 暗紅漆木板紋理與深夜水波反光
    for (let y = 0; y < s; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(48, 16, 30, 0.82)' : 'rgba(26, 14, 34, 0.86)';
      ctx.fillRect(0, y, s, 30);
      ctx.fillStyle = 'rgba(12, 26, 56, 0.45)';
      ctx.fillRect(0, y + 30, s, 2);
    }
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.18)';
    ctx.lineWidth = 2;
    for (let w = 0; w < 14; w++) {
      const wy = (w * 37) % s;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) {
        const dy = Math.sin((x / s) * Math.PI * 4 + w) * 6;
        if (x === 0) ctx.moveTo(x, wy + dy);
        else ctx.lineTo(x, wy + dy);
      }
      ctx.stroke();
    }
  } else if (themeId === 'body') {
    // Theme 3：深邃藍紫電子數據雲霧底層
    ctx.fillStyle = '#0c1232';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 48; i++) {
      const cx = (i * 113) % s;
      const cy = (i * 179) % s;
      const cr = 44 + (i % 4) * 26;
      const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, cr);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(79, 70, 229, 0.34)' : 'rgba(56, 189, 248, 0.28)');
      g.addColorStop(1, 'rgba(12, 18, 50, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.22)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < s; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
    }
  } else {
    // Theme 4：不透明金色雲海、蓮池水面與金色數據基底
    ctx.fillStyle = '#5c3307';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 56; i++) {
      const cx = (i * 127) % s;
      const cy = (i * 83) % s;
      const cr = 36 + (i % 5) * 20;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, cr);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(253, 224, 71, 0.48)' : 'rgba(217, 119, 6, 0.55)');
      g.addColorStop(1, 'rgba(92, 51, 7, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.28)';
    ctx.lineWidth = 2;
    for (let w = 0; w < 12; w++) {
      const wy = (w * 43) % s;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) {
        const dy = Math.sin((x / s) * Math.PI * 4 + w) * 5;
        if (x === 0) ctx.moveTo(x, wy + dy);
        else ctx.lineTo(x, wy + dy);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.24)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < s; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.needsUpdate = true;
  underFloorTexCache.set(themeId, tex);
  return tex;
}

// 逐格可通行地板專用不透明下層基底材質（空洞格保持透明深淵，不再以整片長方形底板遮蓋坑洞）
const underFloorMat = new THREE.MeshStandardMaterial({
  map: createUnderFloorBaseTexture('heel'),
  color: 0xffffff,
  transparent: false,
  opacity: 1.0,
  depthWrite: true,
  roughness: 0.72,
  metalness: 0.12,
  emissive: new THREE.Color(0x09244f),
  emissiveIntensity: 0.45
});

// 空洞深淵全息警戒紋理（外緣斜紋警戒框＋同心深淵數據波紋，中央完全透明可透視深淵）
function createVoidHazardRippleTexture() {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, s, s);

  // 外緣警示光帶與斜紋警戒線
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, s - 10, s - 10);

  ctx.beginPath();
  ctx.rect(8, 8, s - 16, s - 16);
  ctx.rect(24, 24, s - 48, s - 48);
  ctx.clip('evenodd');
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 7;
  for (let i = -s; i < s * 2; i += 22) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s, s);
    ctx.stroke();
  }
  ctx.restore();

  // 四角全息鎖定括號
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.lineWidth = 5;
  const b = 34;
  [[14, 14, 1, 1], [s - 14, 14, -1, 1], [14, s - 14, 1, -1], [s - 14, s - 14, -1, -1]].forEach(([x, y, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(x + dx * b, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * b);
    ctx.stroke();
  });

  // 內部半透明同心數據波紋（中央保留深淵穿透視野）
  const cx = s / 2;
  const cy = s / 2;
  [92, 66, 40].forEach((r, idx) => {
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.42 - idx * 0.10})`;
    ctx.lineWidth = idx === 0 ? 3 : 2;
    ctx.setLineDash(idx === 1 ? [10, 8] : []);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // 微弱對角虛線準星
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(28, 28); ctx.lineTo(s - 28, s - 28);
  ctx.moveTo(s - 28, 28); ctx.lineTo(28, s - 28);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const voidHazardRippleTex = createVoidHazardRippleTexture();
const voidHazardRippleMat = new THREE.MeshBasicMaterial({
  map: voidHazardRippleTex,
  color: 0xff3b7f,
  transparent: true,
  opacity: 0.72,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide
});
const voidHazardRimMat = new THREE.MeshBasicMaterial({
  color: 0xff2a6d,
  transparent: true,
  opacity: 0.88,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});
const voidHazardPlaneGeo = new THREE.PlaneGeometry(CONFIG.CELL_SIZE - 0.14, CONFIG.CELL_SIZE - 0.14);
voidHazardPlaneGeo.rotateX(-Math.PI / 2);
const voidHazardBarLongGeo = new THREE.BoxGeometry(CONFIG.CELL_SIZE - 0.08, 0.07, 0.09);
const voidHazardBarSideGeo = new THREE.BoxGeometry(0.09, 0.07, CONFIG.CELL_SIZE - 0.08);

const skyTexLoader = new THREE.TextureLoader();
const proceduralSkyCache = new Map();
const externalSkyCache = new Map();
const externalSkyTried = new Set();

function createSeraphSkyPanoramaTexture(themeId) {
  if (proceduralSkyCache.has(themeId)) return proceduralSkyCache.get(themeId);

  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const horizonY = h * 0.52;

  if (themeId === 'heel') {
    // [Theme 1｜廢棄之踵 Bottom Heel] 深海暗藍穹頂 + 海面穿透光束 + 遠方弧形數據網格 + 發光青藍立方體山丘
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.00, '#072a5e');
    bgGrad.addColorStop(0.18, '#051c42');
    bgGrad.addColorStop(0.48, '#04122b');
    bgGrad.addColorStop(0.62, '#030d21');
    bgGrad.addColorStop(1.00, '#010712');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 頂部海面波紋光暈與穿透光束（God Rays）
    const surfaceGlow = ctx.createRadialGradient(w * 0.5, 0, 20, w * 0.5, 0, w * 0.48);
    surfaceGlow.addColorStop(0.0, 'rgba(125, 211, 252, 0.55)');
    surfaceGlow.addColorStop(0.45, 'rgba(56, 189, 248, 0.22)');
    surfaceGlow.addColorStop(1.0, 'rgba(5, 24, 54, 0)');
    ctx.fillStyle = surfaceGlow;
    ctx.fillRect(0, 0, w, h * 0.45);

    ctx.save();
    for (let i = 0; i < 24; i++) {
      const rx = (i / 24) * w + (Math.sin(i * 4.3) * 35);
      const rw = 26 + (i % 5) * 18;
      const tilt = -110 + (i % 7) * 34;
      const rayGrad = ctx.createLinearGradient(rx, 0, rx + tilt, horizonY + 90);
      rayGrad.addColorStop(0.0, 'rgba(147, 233, 255, 0.26)');
      rayGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.09)');
      rayGrad.addColorStop(1.0, 'rgba(14, 116, 144, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rx - rw * 0.4, 0);
      ctx.lineTo(rx + rw * 0.4, 0);
      ctx.lineTo(rx + tilt + rw * 1.9, horizonY + 90);
      ctx.lineTo(rx + tilt - rw * 0.9, horizonY + 90);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 遠方弧形藍色數據網格
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1.6;
    for (let y = 90; y <= horizonY + 140; y += 44) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 32) {
        const arcOff = Math.sin((x / w) * Math.PI * 4) * 16;
        if (x === 0) ctx.moveTo(x, y + arcOff);
        else ctx.lineTo(x, y + arcOff);
      }
      ctx.stroke();
    }
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 70);
      ctx.quadraticCurveTo(x + Math.sin(x * 0.01) * 40, horizonY * 0.65, x, horizonY + 120);
      ctx.stroke();
    }

    // 360° 堆疊發光的青藍色立方體廢棄物山丘
    for (let layer = 0; layer < 3; layer++) {
      const baseY = horizonY + 25 + layer * 28;
      const cubeCount = 65 - layer * 10;
      for (let i = 0; i < cubeCount; i++) {
        const cx = ((i * 97 + layer * 313) % w);
        const hillH = 42 + Math.abs(Math.sin((cx / w) * Math.PI * 6 + layer * 1.4)) * (135 - layer * 28);
        const cw = 26 + ((i * 17) % 34);
        const ch = 22 + ((i * 29) % 38);
        const stackN = Math.max(1, Math.floor(hillH / (ch * 0.72)));
        for (let s = 0; s < stackN; s++) {
          const bx = cx + Math.sin(s * 2.1 + i) * 14;
          const by = baseY - s * (ch * 0.75) - ch;
          const glow = layer === 2 ? 0.85 : (layer === 1 ? 0.55 : 0.34);
          ctx.fillStyle = `rgba(${10 + layer * 8}, ${48 + layer * 26}, ${96 + layer * 36}, ${0.58 + layer * 0.14})`;
          ctx.fillRect(bx, by, cw, ch);
          ctx.strokeStyle = `rgba(103, 232, 249, ${glow})`;
          ctx.lineWidth = layer === 2 ? 2.2 : 1.3;
          ctx.strokeRect(bx, by, cw, ch);
          if ((i + s) % 3 === 0) {
            ctx.fillStyle = `rgba(56, 189, 248, ${0.22 + glow * 0.25})`;
            ctx.fillRect(bx + 4, by + 4, cw - 8, 5);
          }
        }
      }
    }

    // 地平線深海冷霧與上升氣泡光點
    const fogBand = ctx.createLinearGradient(0, horizonY - 60, 0, horizonY + 140);
    fogBand.addColorStop(0.0, 'rgba(6, 26, 62, 0)');
    fogBand.addColorStop(0.5, 'rgba(14, 90, 165, 0.35)');
    fogBand.addColorStop(1.0, 'rgba(3, 14, 34, 0.88)');
    ctx.fillStyle = fogBand;
    ctx.fillRect(0, horizonY - 60, w, 200);

    for (let b = 0; b < 140; b++) {
      const bx = (b * 173.7) % w;
      const by = (b * 89.3) % (h * 0.72);
      const r = 1.5 + (b % 5) * 1.4;
      ctx.fillStyle = 'rgba(165, 243, 252, 0.55)';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }

  } else if (themeId === 'castle') {
    // [Theme 2｜和風電腦都市] 深藍海底夜空 + 日式天守閣剪影 + 霓虹摩天輪 + 遠方青白發光女性身軀剪影 + 櫻花瓣
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.00, '#040d24');
    bgGrad.addColorStop(0.32, '#091f4d');
    bgGrad.addColorStop(0.54, '#0f3972');
    bgGrad.addColorStop(0.70, '#081e44');
    bgGrad.addColorStop(1.00, '#030b1f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 細緻電腦星點與斜向水光
    for (let i = 0; i < 240; i++) {
      const sx = (i * 211.3) % w;
      const sy = (i * 97.1) % (horizonY - 20);
      ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 160, 220, 0.72)' : 'rgba(165, 243, 252, 0.68)';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.2 + (i % 3) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 遠方地平線浮現半透明青白發光女性身軀剪影（SE.RA.PH 巨神像）
    const figX = w * 0.50;
    const figHalo = ctx.createRadialGradient(figX, horizonY - 90, 20, figX, horizonY - 90, 320);
    figHalo.addColorStop(0.0, 'rgba(224, 249, 255, 0.65)');
    figHalo.addColorStop(0.45, 'rgba(56, 189, 248, 0.28)');
    figHalo.addColorStop(1.0, 'rgba(14, 52, 108, 0)');
    ctx.fillStyle = figHalo;
    ctx.beginPath();
    ctx.arc(figX, horizonY - 90, 320, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.fillStyle = 'rgba(210, 247, 255, 0.34)';
    ctx.strokeStyle = 'rgba(224, 252, 255, 0.72)';
    ctx.lineWidth = 3;
    // 頭頸
    ctx.beginPath();
    ctx.ellipse(figX, horizonY - 255, 26, 32, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // 優雅雙肩、腰身與延展雙臂剪影
    ctx.beginPath();
    ctx.moveTo(figX - 18, horizonY - 224);
    ctx.bezierCurveTo(figX - 95, horizonY - 205, figX - 185, horizonY - 120, figX - 240, horizonY + 30);
    ctx.lineTo(figX - 145, horizonY + 30);
    ctx.bezierCurveTo(figX - 98, horizonY - 68, figX - 65, horizonY - 115, figX - 52, horizonY - 132);
    ctx.bezierCurveTo(figX - 60, horizonY - 60, figX - 92, horizonY - 5, figX - 115, horizonY + 45);
    ctx.lineTo(figX + 115, horizonY + 45);
    ctx.bezierCurveTo(figX + 92, horizonY - 5, figX + 60, horizonY - 60, figX + 52, horizonY - 132);
    ctx.bezierCurveTo(figX + 65, horizonY - 115, figX + 98, horizonY - 68, figX + 145, horizonY + 30);
    ctx.lineTo(figX + 240, horizonY + 30);
    ctx.bezierCurveTo(figX + 185, horizonY - 120, figX + 95, horizonY - 205, figX + 18, horizonY - 224);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // 巨大霓虹摩天輪剪影（於多處遠景出現）
    [w * 0.24, w * 0.78].forEach((wx, wi) => {
      const wy = horizonY - (wi === 0 ? 115 : 90);
      const wr = wi === 0 ? 118 : 88;
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(wx, wy, wr, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(wx, wy, wr * 0.72, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.lineWidth = 1.6;
      for (let s = 0; s < 16; s++) {
        const a = (s / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + Math.cos(a) * wr, wy + Math.sin(a) * wr);
        ctx.stroke();
        ctx.fillStyle = s % 2 === 0 ? '#fde047' : '#67e8f9';
        ctx.fillRect(wx + Math.cos(a) * wr - 4, wy + Math.sin(a) * wr - 4, 8, 8);
      }
      // 支架
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(wx, wy); ctx.lineTo(wx - wr * 0.48, horizonY + 55);
      ctx.moveTo(wx, wy); ctx.lineTo(wx + wr * 0.48, horizonY + 55);
      ctx.stroke();
    });

    // 日式天守閣剪影與亮青窗燈（環繞 360°）
    for (let c = 0; c < 11; c++) {
      const cx = (c / 11) * w + 40;
      if (Math.abs(cx - figX) < 165) continue;
      const tiers = 3 + (c % 2);
      let curY = horizonY + 38;
      let curW = 105 + (c % 3) * 28;
      for (let t = 0; t < tiers; t++) {
        const th = 32 - t * 3;
        ctx.fillStyle = '#071a3d';
        ctx.fillRect(cx - curW * 0.42, curY - th, curW * 0.84, th);
        // 窗戶霓虹光
        ctx.fillStyle = t % 2 === 0 ? 'rgba(125, 249, 255, 0.85)' : 'rgba(253, 224, 71, 0.80)';
        for (let wx = -curW * 0.30; wx <= curW * 0.30; wx += 14) {
          ctx.fillRect(cx + wx - 3, curY - th + 10, 6, 10);
        }
        // 翹角屋簷
        ctx.fillStyle = '#0c2c66';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(cx - curW * 0.64, curY - th + 3);
        ctx.quadraticCurveTo(cx - curW * 0.45, curY - th - 6, cx - curW * 0.34, curY - th - 15);
        ctx.lineTo(cx + curW * 0.34, curY - th - 15);
        ctx.quadraticCurveTo(cx + curW * 0.45, curY - th - 6, cx + curW * 0.64, curY - th + 3);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        curY -= (th + 12);
        curW *= 0.72;
      }
    }

    // 飄落粉櫻花瓣光點
    for (let p = 0; p < 120; p++) {
      const px = (p * 197.3) % w;
      const py = 80 + ((p * 73.9) % (horizonY + 60));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p * 0.7);
      ctx.fillStyle = 'rgba(255, 168, 214, 0.82)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

  } else if (themeId === 'body') {
    // [Theme 3｜中樞軀幹領域] 巨型青白發光女性身軀環繞空間 + 流動光帶 + 銀白冰藍電腦格線
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.00, '#091b3a');
    bgGrad.addColorStop(0.28, '#173d70');
    bgGrad.addColorStop(0.50, '#59a6e0');
    bgGrad.addColorStop(0.64, '#1b477d');
    bgGrad.addColorStop(1.00, '#07152e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 環繞全景的巨型青白發光女性身軀光影（雙側面與正前方宏大身軀輪廓）
    [w * 0.25, w * 0.75].forEach((cx, idx) => {
      const torsoGlow = ctx.createRadialGradient(cx, horizonY - 50, 30, cx, horizonY - 50, 420);
      torsoGlow.addColorStop(0.0, 'rgba(240, 250, 255, 0.72)');
      torsoGlow.addColorStop(0.45, 'rgba(125, 211, 252, 0.34)');
      torsoGlow.addColorStop(1.0, 'rgba(15, 42, 84, 0)');
      ctx.fillStyle = torsoGlow;
      ctx.beginPath();
      ctx.arc(cx, horizonY - 50, 420, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = 'rgba(240, 252, 255, 0.78)';
      ctx.fillStyle = 'rgba(219, 244, 255, 0.28)';
      ctx.lineWidth = 4;
      // 鎖骨、胸腹與修長腰臀剪影（巨神體內電腦空間）
      ctx.beginPath();
      ctx.moveTo(cx - 260, horizonY - 340);
      ctx.bezierCurveTo(cx - 170, horizonY - 210, cx - 125, horizonY - 120, cx - 108, horizonY - 20);
      ctx.bezierCurveTo(cx - 145, horizonY + 80, cx - 220, horizonY + 180, cx - 260, horizonY + 300);
      ctx.lineTo(cx + 260, horizonY + 300);
      ctx.bezierCurveTo(cx + 220, horizonY + 180, cx + 145, horizonY + 80, cx + 108, horizonY - 20);
      ctx.bezierCurveTo(cx + 125, horizonY - 120, cx + 170, horizonY - 210, cx + 260, horizonY - 340);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // 內部電腦光脈線條
      ctx.strokeStyle = idx === 0 ? 'rgba(186, 230, 253, 0.65)' : 'rgba(248, 250, 252, 0.65)';
      ctx.lineWidth = 2;
      for (let r = -3; r <= 3; r++) {
        ctx.beginPath();
        ctx.moveTo(cx + r * 36, horizonY - 310);
        ctx.bezierCurveTo(cx + r * 22, horizonY - 80, cx + r * 42, horizonY + 60, cx + r * 58, horizonY + 280);
        ctx.stroke();
      }
      ctx.restore();
    });

    // 橫貫 360° 的銀白與冰藍流動光帶
    for (let rib = 0; rib < 10; rib++) {
      const baseY = 170 + rib * 68;
      const amp = 32 + (rib % 3) * 22;
      const ribGrad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + amp);
      ribGrad.addColorStop(0.0, 'rgba(248, 250, 252, 0)');
      ribGrad.addColorStop(0.5, rib % 2 === 0 ? 'rgba(224, 247, 255, 0.52)' : 'rgba(125, 211, 252, 0.44)');
      ribGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
      ctx.strokeStyle = ribGrad;
      ctx.lineWidth = 10 + (rib % 3) * 8;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = baseY + Math.sin((x / w) * Math.PI * 4 + rib * 0.9) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 細緻六角電腦網格
    ctx.strokeStyle = 'rgba(240, 249, 255, 0.16)';
    ctx.lineWidth = 1.2;
    for (let y = 80; y < h - 80; y += 52) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let x = 0; x < w; x += 80) {
      ctx.beginPath(); ctx.moveTo(x, 60); ctx.lineTo(x, h - 60); ctx.stroke();
    }

  } else {
    // [Theme 4｜魔性菩薩・金色蓮花天國] 萬丈金光放射狀天空盒 + 祥雲 + 懸浮魔性菩薩巨大剪影 + 石柱剪影
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.00, '#fff7cc');
    bgGrad.addColorStop(0.24, '#facc15');
    bgGrad.addColorStop(0.50, '#f59e0b');
    bgGrad.addColorStop(0.68, '#b45309');
    bgGrad.addColorStop(1.00, '#451a03');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 萬丈金光放射狀光束（以中央魔性菩薩為光源）
    const sunX = w * 0.5;
    const sunY = horizonY - 125;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 720);
    sunGlow.addColorStop(0.0, 'rgba(255, 255, 245, 0.98)');
    sunGlow.addColorStop(0.28, 'rgba(254, 240, 138, 0.75)');
    sunGlow.addColorStop(0.65, 'rgba(245, 158, 11, 0.25)');
    sunGlow.addColorStop(1.0, 'rgba(180, 83, 9, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const rayCount = 48;
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rayCount) * 0.65;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 251, 214, 0.34)' : 'rgba(253, 224, 71, 0.18)';
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(a0) * 1400, sunY + Math.sin(a0) * 1400);
      ctx.lineTo(sunX + Math.cos(a1) * 1400, sunY + Math.sin(a1) * 1400);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 層疊金色祥雲
    for (let c = 0; c < 34; c++) {
      const cx = (c * 149 + 60) % w;
      const cy = 110 + (c % 6) * 62;
      const cw = 90 + (c % 4) * 45;
      const ch = 22 + (c % 3) * 12;
      const cloudGrad = ctx.createLinearGradient(cx, cy - ch, cx, cy + ch);
      cloudGrad.addColorStop(0.0, 'rgba(255, 253, 232, 0.72)');
      cloudGrad.addColorStop(1.0, 'rgba(245, 158, 11, 0.12)');
      ctx.fillStyle = cloudGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.45, cy + 6, cw * 0.55, ch * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.45, cy + 6, cw * 0.55, ch * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 遠方石柱剪影（環繞聖殿外圈）
    for (let p = 0; p < 18; p++) {
      const px = (p / 18) * w;
      if (Math.abs(px - sunX) < 230) continue;
      const pw = 24 + (p % 3) * 10;
      const ph = 155 + (p % 4) * 45;
      ctx.fillStyle = 'rgba(120, 53, 15, 0.62)';
      ctx.fillRect(px - pw * 0.5, horizonY + 45 - ph, pw, ph);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.58)';
      ctx.fillRect(px - pw * 0.68, horizonY + 45 - ph - 8, pw * 1.36, 10);
      ctx.fillRect(px - pw * 0.42, horizonY + 45 - ph, 4, ph);
    }

    // 遠方中央懸浮發光的「魔性菩薩」巨大剪影與多層佛光背環
    ctx.save();
    [225, 178, 128].forEach((r, idx) => {
      ctx.strokeStyle = idx === 0 ? 'rgba(255, 251, 220, 0.85)' : 'rgba(253, 224, 71, 0.75)';
      ctx.lineWidth = idx === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.arc(sunX, sunY, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    // 菩薩雙角頭冠、頭部、多臂蓮華印與坐蓮剪影
    ctx.fillStyle = 'rgba(255, 252, 232, 0.90)';
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.75)';
    ctx.lineWidth = 3;
    // 魔性雙角冠飾
    ctx.beginPath();
    ctx.moveTo(sunX - 18, sunY - 122);
    ctx.quadraticCurveTo(sunX - 78, sunY - 188, sunX - 38, sunY - 216);
    ctx.quadraticCurveTo(sunX - 40, sunY - 165, sunX - 6, sunY - 135);
    ctx.moveTo(sunX + 18, sunY - 122);
    ctx.quadraticCurveTo(sunX + 78, sunY - 188, sunX + 38, sunY - 216);
    ctx.quadraticCurveTo(sunX + 40, sunY - 165, sunX + 6, sunY - 135);
    ctx.fill(); ctx.stroke();
    // 頭與身軀
    ctx.beginPath();
    ctx.ellipse(sunX, sunY - 102, 26, 32, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sunX - 16, sunY - 72);
    ctx.bezierCurveTo(sunX - 78, sunY - 52, sunX - 165, sunY - 10, sunX - 210, sunY - 58);
    ctx.bezierCurveTo(sunX - 145, sunY + 18, sunX - 75, sunY + 12, sunX - 46, sunY + 22);
    ctx.bezierCurveTo(sunX - 70, sunY + 75, sunX - 120, sunY + 112, sunX - 150, sunY + 145);
    ctx.lineTo(sunX + 150, sunY + 145);
    ctx.bezierCurveTo(sunX + 120, sunY + 112, sunX + 70, sunY + 75, sunX + 46, sunY + 22);
    ctx.bezierCurveTo(sunX + 75, sunY + 12, sunX + 145, sunY + 18, sunX + 210, sunY - 58);
    ctx.bezierCurveTo(sunX + 165, sunY - 10, sunX + 78, sunY - 52, sunX + 16, sunY - 72);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // 腳下巨大粉金蓮座
    for (let lp = -4; lp <= 4; lp++) {
      const lx = sunX + lp * 36;
      const ly = sunY + 158 - Math.abs(lp) * 4;
      ctx.fillStyle = lp % 2 === 0 ? 'rgba(249, 168, 212, 0.85)' : 'rgba(253, 224, 71, 0.82)';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 36, 18, lp * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 地平線暖粉蓮霞光帶
    const lotusMist = ctx.createLinearGradient(0, horizonY - 25, 0, horizonY + 120);
    lotusMist.addColorStop(0.0, 'rgba(244, 114, 182, 0)');
    lotusMist.addColorStop(0.45, 'rgba(251, 207, 232, 0.35)');
    lotusMist.addColorStop(1.0, 'rgba(120, 53, 15, 0.65)');
    ctx.fillStyle = lotusMist;
    ctx.fillRect(0, horizonY - 25, w, 145);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  proceduralSkyCache.set(themeId, tex);
  return tex;
}

// Theme 1 專屬 3D 遠景：發光青藍立方體廢棄山丘與深海光柱
const heelPropsGroup = new THREE.Group();
scene.add(heelPropsGroup);
function buildHeel3DProps() {
  const cubeGeo = new THREE.BoxGeometry(1, 1, 1);
  const edgesGeo = new THREE.EdgesGeometry(cubeGeo);
  const bodyMat = new THREE.MeshBasicMaterial({
    color: 0x0c3d7a,
    transparent: true,
    opacity: 0.58
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });

  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    const dist = 74 + (i % 4) * 10;
    const stack = 1 + (i % 4);
    for (let s = 0; s < stack; s++) {
      const sz = 4.8 + ((i * 7 + s * 3) % 5) * 1.4;
      const box = new THREE.Mesh(cubeGeo, bodyMat);
      box.scale.set(sz, sz, sz);
      box.position.set(
        Math.cos(ang) * dist + Math.sin(s * 2 + i) * 3,
        -6 + s * (sz * 0.85) + sz * 0.5,
        Math.sin(ang) * dist + Math.cos(s * 2 + i) * 3
      );
      box.rotation.set((s % 2) * 0.14, ang + s * 0.4, 0);
      const wire = new THREE.LineSegments(edgesGeo, edgeMat);
      box.add(wire);
      heelPropsGroup.add(box);
    }
  }
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  for (let r = 0; r < 10; r++) {
    const ang = (r / 10) * Math.PI * 2;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 6.2, 68, 8, 1, true), rayMat);
    cone.position.set(Math.cos(ang) * 62, 26, Math.sin(ang) * 62);
    cone.rotation.z = (r % 2 === 0 ? 1 : -1) * 0.18;
    heelPropsGroup.add(cone);
  }
}
buildHeel3DProps();

// 程式化生成 64×64 柔邊櫻花花瓣貼圖（場景 2 和風電腦都市）＆ 柔和徑向光球 Bokeh 貼圖（場景 4 金粉與全場景光點）
const sakuraPetalPointTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(-0.35);
  // 繪製經典櫻花單瓣（頂端帶微缺口、柔和粉白漸層與發光羽化邊緣）
  ctx.shadowColor = 'rgba(255, 168, 214, 0.85)';
  ctx.shadowBlur = 7;
  const grad = ctx.createRadialGradient(0, 6, 3, 0, -2, 24);
  grad.addColorStop(0.0, 'rgba(255, 245, 250, 0.98)');
  grad.addColorStop(0.45, 'rgba(255, 192, 224, 0.92)');
  grad.addColorStop(0.85, 'rgba(255, 130, 194, 0.72)');
  grad.addColorStop(1.0, 'rgba(255, 120, 185, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.bezierCurveTo(-17, 14, -20, -10, -7, -21);
  ctx.quadraticCurveTo(-2, -16, 0, -13);
  ctx.quadraticCurveTo(2, -16, 7, -21);
  ctx.bezierCurveTo(20, -10, 17, 14, 0, 22);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

const softGlowBokehTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.24, 'rgba(255, 255, 255, 0.90)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.34)');
  grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

// Theme 2 & Theme 4 共用環境粒子（Theme 2 柔邊粉櫻花瓣飄落 / Theme 4 溫暖電子金粉 Bokeh 緩升）
const petalCount = IS_MOBILE_TOUCH ? 85 : 180;
const petalGeo = new THREE.BufferGeometry();
const petalPos = new Float32Array(petalCount * 3);
const petalSpeeds = new Float32Array(petalCount);
for (let i = 0; i < petalCount; i++) {
  petalPos[i * 3] = (Math.random() - 0.5) * 76;
  petalPos[i * 3 + 1] = Math.random() * 24;
  petalPos[i * 3 + 2] = (Math.random() - 0.5) * 76;
  petalSpeeds[i] = 1.4 + Math.random() * 1.9;
}
petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
const sakuraPetalMat = new THREE.PointsMaterial({
  map: sakuraPetalPointTex,
  color: 0xffc4e1,
  size: 0.82,
  transparent: true,
  opacity: 0.86,
  alphaTest: 0.01,
  depthWrite: false,
  blending: THREE.NormalBlending
});
const sakuraPetalField = new THREE.Points(petalGeo, sakuraPetalMat);
sakuraPetalField.visible = false;
scene.add(sakuraPetalField);

// Theme 3 專屬 3D 遠景：中樞軀幹領域的銀白與冰藍流動光帶
const coreTorsoPropsGroup = new THREE.Group();
coreTorsoPropsGroup.visible = false;
scene.add(coreTorsoPropsGroup);
const coreOrbitRings = [];
function buildCoreTorso3DProps() {
  for (let i = 0; i < 4; i++) {
    const r = 64 + i * 11;
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.35 + (i % 2) * 0.2, 8, 72),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xe0f2fe : 0x7dd3fc,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    torus.position.y = 10 + i * 7;
    torus.rotation.x = Math.PI * 0.5 + (i % 2 === 0 ? 0.14 : -0.18);
    torus.rotation.y = i * 0.6;
    coreTorsoPropsGroup.add(torus);
    coreOrbitRings.push({ mesh: torus, speed: (i % 2 === 0 ? 1 : -1) * (0.14 + i * 0.04) });
  }
}
buildCoreTorso3DProps();

// Theme 4 專屬 3D 裝飾：戰場外圍發光粉紅蓮花與碧綠蓮葉環
const lotusPerimeterGroup = new THREE.Group();
lotusPerimeterGroup.visible = false;
scene.add(lotusPerimeterGroup);
const lotusBlossoms = [];
function buildGoldenLotusPerimeter() {
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x047857,
    emissiveIntensity: 0.42,
    roughness: 0.38,
    side: THREE.DoubleSide
  });
  const petalOuterMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xdb2777,
    emissiveIntensity: 0.68,
    roughness: 0.25,
    side: THREE.DoubleSide
  });
  const petalInnerMat = new THREE.MeshStandardMaterial({
    color: 0xfbcfe8,
    emissive: 0xf472b6,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    side: THREE.DoubleSide
  });
  const coreGoldMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const leafGeo = new THREE.CircleGeometry(1, 18, 0.18, Math.PI * 1.88);
  leafGeo.rotateX(-Math.PI / 2);
  const petalGeoShape = new THREE.ConeGeometry(0.42, 1.35, 5);
  petalGeoShape.translate(0, 0.65, 0);
  const coreGeo = new THREE.SphereGeometry(0.36, 10, 8);

  function createLotusCluster(scale = 1.0) {
    const g = new THREE.Group();
    // 碧綠蓮葉（主葉＋副葉）
    const pad1 = new THREE.Mesh(leafGeo, leafMat);
    pad1.scale.setScalar(2.6 * scale);
    pad1.position.y = 0.06;
    pad1.rotation.y = Math.random() * Math.PI * 2;
    g.add(pad1);

    const pad2 = new THREE.Mesh(leafGeo, leafMat);
    pad2.scale.setScalar(1.75 * scale);
    pad2.position.set(1.65 * scale, 0.03, 1.25 * scale);
    pad2.rotation.y = Math.random() * Math.PI * 2;
    g.add(pad2);

    // 3 層綻放發光粉紅蓮瓣
    const flower = new THREE.Group();
    flower.position.y = 0.15;
    const tiers = [
      { count: 8, tilt: 1.08, s: 1.12 * scale, mat: petalOuterMat },
      { count: 7, tilt: 0.72, s: 0.90 * scale, mat: petalInnerMat },
      { count: 5, tilt: 0.38, s: 0.66 * scale, mat: petalInnerMat }
    ];
    tiers.forEach((tier, ti) => {
      for (let k = 0; k < tier.count; k++) {
        const ang = (k / tier.count) * Math.PI * 2 + ti * 0.4;
        const pHolder = new THREE.Group();
        pHolder.rotation.y = ang;
        const pMesh = new THREE.Mesh(petalGeoShape, tier.mat);
        pMesh.scale.set(tier.s, tier.s * 1.15, tier.s * 0.45);
        pMesh.rotation.x = tier.tilt;
        pHolder.add(pMesh);
        flower.add(pHolder);
      }
    });
    const core = new THREE.Mesh(coreGeo, coreGoldMat);
    core.scale.setScalar(scale);
    core.position.y = 0.35 * scale;
    flower.add(core);
    g.add(flower);
    return { group: g, flower, baseY: 0, phase: Math.random() * Math.PI * 2 };
  }

  // 沿著標準 13x13 平台（半寬 52 單位）外圍 4 邊放置 28 朵發光蓮花與蓮葉，外加 4 個角落巨型主蓮
  const edgeOffset = 54.0;
  const steps = [-44, -29, -14, 0, 14, 29, 44];
  const placements = [];
  steps.forEach(s => {
    placements.push({ x: s, z: -edgeOffset, sc: 1.25 + (Math.abs(s) % 3) * 0.18 });
    placements.push({ x: s, z: edgeOffset, sc: 1.25 + (Math.abs(s) % 3) * 0.18 });
    placements.push({ x: -edgeOffset, z: s, sc: 1.25 + (Math.abs(s) % 3) * 0.18 });
    placements.push({ x: edgeOffset, z: s, sc: 1.25 + (Math.abs(s) % 3) * 0.18 });
  });
  [[-55, -55], [55, -55], [-55, 55], [55, 55]].forEach(([cx, cz]) => {
    placements.push({ x: cx, z: cz, sc: 2.15 });
  });

  placements.forEach(p => {
    const c = createLotusCluster(p.sc);
    c.group.position.set(p.x, -0.15, p.z);
    c.baseY = -0.15;
    lotusPerimeterGroup.add(c.group);
    lotusBlossoms.push(c);
  });
}
buildGoldenLotusPerimeter();

// =========================================================================
// [4] 動態樓層階段架構（獨立樹木 + 障礙物碰撞查詢 + 樓梯入口引導座標）
// =========================================================================
export function createArcadeGridTexture(themeOrFill = FLOOR_THEMES[0]) {
  const isObj = themeOrFill && typeof themeOrFill === 'object';
  const themeId = isObj ? themeOrFill.id : 'heel';
  const fillStyle = isObj ? themeOrFill.tileFill : themeOrFill;
  const gridColor = isObj && themeOrFill.tileGrid ? themeOrFill.tileGrid : 'rgba(175, 242, 255, 0.42)';
  const crossColor = isObj && themeOrFill.tileCross ? themeOrFill.tileCross : 'rgba(255, 110, 210, 0.72)';
  const borderColor = isObj && themeOrFill.tileBorder ? themeOrFill.tileBorder : 'rgba(210, 250, 255, 0.96)';

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // 先鋪設 100% 不透明實體底色，防止任何地板格穿透見底
  const opaqueBases = {
    heel: '#061a3b',
    castle: '#1c0c18',
    body: '#11193d',
    bodhisattva: '#5e3508'
  };
  ctx.fillStyle = opaqueBases[themeId] || '#061a3b';
  ctx.fillRect(0, 0, 512, 512);

  // 疊加各主題細緻地表基底質感（海床微粒／木紋夜水／藍紫數據雲／金色蓮池雲海）
  if (themeId === 'castle') {
    for (let y = 0; y < 512; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(56, 18, 34, 0.55)' : 'rgba(14, 24, 52, 0.45)';
      ctx.fillRect(0, y, 512, 30);
    }
  } else if (themeId === 'bodhisattva') {
    const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 360);
    g.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
    g.addColorStop(1, 'rgba(120, 53, 15, 0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }

  ctx.fillStyle = fillStyle;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 2;
  for (let i = 128; i < 512; i += 128) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }

  ctx.strokeStyle = crossColor;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(256, 0); ctx.lineTo(256, 512); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 256); ctx.lineTo(512, 256); ctx.stroke();

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 506);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const sharedMaterials = {
  walkway: new THREE.MeshStandardMaterial({
    map: createArcadeGridTexture(FLOOR_THEMES[0]),
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    roughness: 0.28,
    metalness: 0.16,
    emissive: new THREE.Color(FLOOR_THEMES[0].tileEmissive),
    emissiveIntensity: 0.48
  }),
  rampMat: new THREE.MeshStandardMaterial({
    map: VFXTextures.smoothRamp,
    transparent: false,
    opacity: 1.0,
    depthWrite: true,
    roughness: 0.20,
    metalness: 0.22,
    emissive: new THREE.Color(0x2563eb),
    emissiveIntensity: 0.62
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

let currentThemeIndex = 0;

export function getThemeIndexForFloor(floorNum) {
  const f = Math.max(1, floorNum || 1);
  if (f <= 2) return 0; // Floor 1-2：廢棄之踵 Bottom Heel
  if (f <= 4) return 1; // Floor 3-4：和風電腦都市
  if (f <= 6) return 2; // Floor 5-6：中樞軀幹領域
  return 3;             // Floor 7+ / Boss 決戰層：魔性菩薩・金色蓮花天國
}

export function getCurrentThemeInfo() {
  return { index: currentThemeIndex, theme: FLOOR_THEMES[currentThemeIndex] };
}

function updateSkyDomeForTheme(themeIdx) {
  const theme = FLOOR_THEMES[themeIdx];
  // 1. 立即套用已快取的外部圖片或高解析度程式繪製全景，確保零破圖與零延遲
  if (externalSkyCache.has(theme.id)) {
    skyDomeMat.map = externalSkyCache.get(theme.id);
    skyDomeMat.needsUpdate = true;
    return;
  }

  skyDomeMat.map = createSeraphSkyPanoramaTexture(theme.id);
  skyDomeMat.needsUpdate = true;

  // 2. 優先嘗試非同步載入 ./assets/sky/<skyFile>，若存在則無縫替換原畫
  if (!externalSkyTried.has(theme.id) && theme.skyFile) {
    externalSkyTried.add(theme.id);
    const url = `./assets/sky/${theme.skyFile}`;
    skyTexLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        externalSkyCache.set(theme.id, tex);
        if (currentThemeIndex === themeIdx) {
          skyDomeMat.map = tex;
          skyDomeMat.needsUpdate = true;
        }
      },
      undefined,
      () => {
        // 圖片尚未放入 assets/sky/ 時靜默維持程式繪製遠景
      }
    );
  }
}

export function applySceneThemeByIndex(themeIdx) {
  const idx = ((themeIdx % FLOOR_THEMES.length) + FLOOR_THEMES.length) % FLOOR_THEMES.length;
  currentThemeIndex = idx;
  const theme = FLOOR_THEMES[idx];

  scene.background.setHex(theme.bg);
  scene.fog.color.setHex(theme.fog);
  scene.fog.density = theme.fogDensity ?? 0.0082;

  if (theme.hemiSky) hemiLight.color.setHex(theme.hemiSky);
  if (theme.hemiGround) hemiLight.groundColor.setHex(theme.hemiGround);
  if (theme.dirColor) dirLight.color.setHex(theme.dirColor);
  if (theme.rimColor) rimLight.color.setHex(theme.rimColor);

  if (sharedMaterials.walkway.map) sharedMaterials.walkway.map.dispose();
  sharedMaterials.walkway.map = createArcadeGridTexture(theme);
  sharedMaterials.walkway.needsUpdate = true;
  sharedMaterials.walkway.emissive.setHex(theme.tileEmissive);
  if (theme.rampEmissive) sharedMaterials.rampMat.emissive.setHex(theme.rampEmissive);
  sharedMaterials.barrierFill.color.setHex(theme.wallColor);
  sharedMaterials.barrierEdge.color.setHex(theme.wallEdge);

  if (starField && starField.material && theme.starColor) {
    starField.material.color.setHex(theme.starColor);
  }

  // 切換 360° 天幕貼圖（外部 assets/sky/*.jpg 優先）與實體不透明地面下層基底
  updateSkyDomeForTheme(idx);
  underFloorMat.map = createUnderFloorBaseTexture(theme.id);
  const underEmissives = [0x09244f, 0x240b1c, 0x1a164a, 0x854d0e];
  underFloorMat.emissive.setHex(underEmissives[idx] || 0x09244f);
  underFloorMat.emissiveIntensity = idx === 3 ? 0.62 : 0.45;
  underFloorMat.needsUpdate = true;

  // 切換 4 階段專屬 3D 遠景與粒子氛圍
  heelPropsGroup.visible = (idx === 0);
  deepSeaSkyline.visible = (idx === 1);
  coreTorsoPropsGroup.visible = (idx === 2);
  lotusPerimeterGroup.visible = (idx === 3);

  bubbleField.visible = (idx === 0 || idx === 1 || idx === 2);
  if (bubbleField.material) {
    bubbleField.material.color.setHex(idx === 2 ? 0xe0f2fe : (idx === 1 ? 0x93f5ff : 0x7dd3fc));
    bubbleField.material.opacity = idx === 2 ? 0.65 : 0.85;
  }

  sakuraPetalField.visible = (idx === 1 || idx === 3);
  if (idx === 3) {
    // Theme 4：魔性菩薩・金色蓮花天國 — 柔和金色徑向光球（AdditiveBlending）緩緩上升
    sakuraPetalMat.map = softGlowBokehTex;
    sakuraPetalMat.color.setHex(0xfde047);
    sakuraPetalMat.size = 0.78;
    sakuraPetalMat.opacity = 0.72;
    sakuraPetalMat.blending = THREE.AdditiveBlending;
  } else {
    // Theme 2：和風電腦都市 — 柔邊淡粉櫻花花瓣飄落
    sakuraPetalMat.map = sakuraPetalPointTex;
    sakuraPetalMat.color.setHex(0xffc4e1);
    sakuraPetalMat.size = 0.84;
    sakuraPetalMat.opacity = 0.88;
    sakuraPetalMat.blending = THREE.NormalBlending;
  }
  sakuraPetalMat.needsUpdate = true;

  // 同步空洞深淵警戒框線與波紋色調
  const voidEdgeColors = [0x38bdf8, 0xff4d94, 0xe879f9, 0xf59e0b];
  const voidRippleColors = [0xff2a6d, 0xff66c4, 0xc084fc, 0xfbbf24];
  voidHazardRimMat.color.setHex(voidEdgeColors[idx] || 0xff2a6d);
  voidHazardRippleMat.color.setHex(voidRippleColors[idx] || 0xff3b7f);

  // 若世界已初始化，立即重建區塊讓場地物件與可攀爬地形同步切換至新主題
  if (typeof stageRegions !== 'undefined' && stageRegions.length > 0) {
    rebuildAllChunks();
  }

  return theme;
}

export function applyFloorTheme(floorNum) {
  return applySceneThemeByIndex(getThemeIndexForFloor(floorNum));
}

export function cycleSceneTheme() {
  const nextIdx = (currentThemeIndex + 1) % FLOOR_THEMES.length;
  const theme = applySceneThemeByIndex(nextIdx);
  return { index: nextIdx, theme };
}

// 殺生院祈荒 Phase 2 巨型化專屬：暖金色之海燈光、金霧、金色蓮池與「真實女性手掌戰鬥平台」
export const palmArenaState = {
  active: false,
  centerX: 0,
  centerZ: 0,
  floorY: 44.2,       // 較原本金色海面 (42.0) 抬升 2.2 單位，讓手掌與角色穩立於海面之上
  halfW: 7.4,         // 配合手掌縮小 26.5% 同步收緊可行走空氣牆寬度，營造緊湊掌上決戰
  halfD: 6.4,
  cloudSeaOffsetY: -8.8 // 動態對齊手掌底部之金色海洋平面高度偏移
};

function createPalmMandalaTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  // 溫潤象牙金肌膚光澤基底（掌心紋理）
  const base = ctx.createRadialGradient(cx, cy, 20, cx, cy, 250);
  base.addColorStop(0.0, '#fff7e6');
  base.addColorStop(0.62, '#f5d9b8');
  base.addColorStop(0.92, '#d4a373');
  base.addColorStop(1.0, '#a16207');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // 掌心淡金蓮華曼荼羅法紋
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 215, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 175, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(217, 70, 239, 0.25)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.quadraticCurveTo(42, -110, 0, -172);
    ctx.quadraticCurveTo(-42, -110, 0, -40);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGoldenCloudSeaTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
  grad.addColorStop(0.0, '#fef08a');
  grad.addColorStop(0.32, '#f59e0b');
  grad.addColorStop(0.68, '#92400e');
  grad.addColorStop(1.0, '#3a2208');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 42; i++) {
    const x = (Math.sin(i * 19.3) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 13.7) * 0.5 + 0.5) * size;
    const r = 18 + (i % 5) * 9;
    const cg = ctx.createRadialGradient(x, y, 2, x, y, r);
    cg.addColorStop(0, 'rgba(255, 248, 214, 0.34)');
    cg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 透明底「金色蓮花電子法陣」紋理（輕柔貼合於真實手掌 female_hand.glb 掌心表面）
function createPalmCyberLotusTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);

  // 柔和金色中心光暈
  const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 238);
  glow.addColorStop(0.0, 'rgba(254, 240, 138, 0.28)');
  glow.addColorStop(0.55, 'rgba(251, 191, 36, 0.14)');
  glow.addColorStop(0.86, 'rgba(255, 118, 196, 0.16)');
  glow.addColorStop(1.0, 'rgba(251, 191, 36, 0.0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 238, 0, Math.PI * 2); ctx.fill();

  // 外圈雙層電子刻度環
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(0, 0, 224, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 8]);
  ctx.beginPath(); ctx.arc(0, 0, 206, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // 24 等分電子刻度與節點
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r0 = i % 3 === 0 ? 194 : 202;
    const r1 = 222;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 250, 210, 0.90)' : 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = i % 3 === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // 8 瓣盛開金色蓮華花紋
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
    ctx.fillStyle = 'rgba(253, 224, 71, 0.10)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(46, -110, 0, -184);
    ctx.quadraticCurveTo(-46, -110, 0, -34);
    ctx.fill();
    ctx.stroke();

    // 內層粉金細瓣
    ctx.strokeStyle = 'rgba(255, 138, 210, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.quadraticCurveTo(22, -74, 0, -124);
    ctx.quadraticCurveTo(-22, -74, 0, -24);
    ctx.stroke();
    ctx.restore();
  }

  // 中央六芒電子幾何與核心花蕊
  ctx.strokeStyle = 'rgba(255, 245, 200, 0.72)';
  ctx.lineWidth = 2.2;
  for (let tri = 0; tri < 2; tri++) {
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3 + (tri === 0 ? -Math.PI / 2 : Math.PI / 2);
      const px = Math.cos(a) * 96;
      const py = Math.sin(a) * 96;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Moon Cell（月球超級電腦）多層放射狀光芒與青藍／白粉光暈貼片（無需外部貼圖，零 PointLight）
function createMoonCellRadianceTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // 1. 柔和青藍 → 白粉微光徑向暈光（於金色蓮花天國中營造強烈冷暖對比）
  const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, 248);
  aura.addColorStop(0.00, 'rgba(255, 255, 255, 1.00)');
  aura.addColorStop(0.14, 'rgba(221, 248, 255, 0.92)');
  aura.addColorStop(0.28, 'rgba(255, 222, 246, 0.58)'); // 細膩白粉微光層
  aura.addColorStop(0.50, 'rgba(79, 214, 255, 0.36)');
  aura.addColorStop(0.76, 'rgba(42, 111, 184, 0.14)');
  aura.addColorStop(1.00, 'rgba(27, 75, 138, 0.00)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  // 2. 放射狀星芒光束（12 道主光束 ＋ 24 道細芒）
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 36; i++) {
    const isMajor = (i % 3 === 0);
    const angle = (i / 36) * Math.PI * 2;
    const len = isMajor ? 244 : (148 + (i % 2) * 34);
    const halfW = isMajor ? 10 : 4;
    ctx.save();
    ctx.rotate(angle);
    const beamGrad = ctx.createLinearGradient(0, 0, len, 0);
    beamGrad.addColorStop(0.0, 'rgba(235, 252, 255, 0.95)');
    beamGrad.addColorStop(0.32, isMajor ? 'rgba(255, 228, 248, 0.55)' : 'rgba(122, 226, 255, 0.45)');
    beamGrad.addColorStop(0.70, 'rgba(79, 214, 255, 0.16)');
    beamGrad.addColorStop(1.0, 'rgba(79, 214, 255, 0.00)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, -halfW);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // 3. 柔和電子光環點綴
  ctx.strokeStyle = 'rgba(186, 244, 255, 0.36)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Phase 2 專屬背景物件：Moon Cell（藍色階梯狀缺角立方體 ＋ 青白運算核心與網格 ＋ 放射光暈）
let moonCellGroup = null;
function createMoonCellGroup() {
  const grp = new THREE.Group();
  grp.name = 'Phase2MoonCellAutomaton';

  // 共用幾何體與材質（低面數、零 PointLight）
  const cellStep = 3.55;
  const unitGeo = new THREE.BoxGeometry(3.38, 3.38, 3.38);
  const unitEdgesGeo = new THREE.EdgesGeometry(unitGeo);
  const subGeo = new THREE.BoxGeometry(1.88, 1.88, 1.88);
  const subEdgesGeo = new THREE.EdgesGeometry(subGeo);

  const shellDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1b4b8a,
    emissive: 0x0e3a73,
    emissiveIntensity: 0.46,
    metalness: 0.68,
    roughness: 0.28
  });
  const shellBrightMat = new THREE.MeshStandardMaterial({
    color: 0x2a6fb8,
    emissive: 0x1b6ca8,
    emissiveIntensity: 0.56,
    metalness: 0.62,
    roughness: 0.24
  });
  const edgeCyanMat = new THREE.LineBasicMaterial({
    color: 0x4fd6ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  // 旋轉主體容器（傾斜展示右上前側階梯缺角與內部發光核心）
  const spinPivot = new THREE.Group();
  spinPivot.rotation.set(0.36, -0.58, 0.22);
  grp.add(spinPivot);

  // 1. 外層 3x3x3 藍色階梯狀缺角立方體（挖空右上／前側 4 格形成經典 Moon Cell 階梯內凹）
  for (let ix = -1; ix <= 1; ix++) {
    for (let iy = -1; iy <= 1; iy++) {
      for (let iz = -1; iz <= 1; iz++) {
        const isCutoutCorner = (ix === 1 && iy === 1 && iz === 1);
        const isCutoutStep =
          (ix === 0 && iy === 1 && iz === 1) ||
          (ix === 1 && iy === 0 && iz === 1) ||
          (ix === 1 && iy === 1 && iz === 0);
        const isCoreCenter = (ix === 0 && iy === 0 && iz === 0);
        if (isCutoutCorner || isCutoutStep || isCoreCenter) continue;

        const mat = ((ix + iy + iz) & 1) === 0 ? shellDarkMat : shellBrightMat;
        const block = new THREE.Mesh(unitGeo, mat);
        block.position.set(ix * cellStep, iy * cellStep, iz * cellStep);
        const wire = new THREE.LineSegments(unitEdgesGeo, edgeCyanMat);
        block.add(wire);
        spinPivot.add(block);
      }
    }
  }

  // 內凹台階點綴小型階梯方塊（強化 Moon Cell 階梯切面建築層次）
  const terraceOffsets = [
    [ 0.15,  2.75,  2.75],
    [ 2.75,  0.15,  2.75],
    [ 2.75,  2.75,  0.15]
  ];
  for (let i = 0; i < terraceOffsets.length; i++) {
    const t = terraceOffsets[i];
    const subBlock = new THREE.Mesh(subGeo, shellBrightMat);
    subBlock.position.set(t[0], t[1], t[2]);
    subBlock.add(new THREE.LineSegments(subEdgesGeo, edgeCyanMat));
    spinPivot.add(subBlock);
  }

  // 2. 內層核心光核與超級電腦高速運算細線網格（集中於中心與內凹腔體）
  const corePivot = new THREE.Group();
  corePivot.position.set(1.15, 1.15, 1.15);
  spinPivot.add(corePivot);

  const coreBall = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.10, 1),
    new THREE.MeshBasicMaterial({ color: 0xddf8ff })
  );
  const coreShell = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.95, 0),
    new THREE.MeshBasicMaterial({
      color: 0x7ae2ff,
      transparent: true,
      opacity: 0.68,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  corePivot.add(coreBall, coreShell);

  // 交錯亮青色運算網格（單一 LineSegments 合併所有線段，僅 1 次 Draw Call）
  const gridVerts = [];
  const gSpan = 3.4;
  const gDiv = 3;
  for (let i = -gDiv; i <= gDiv; i++) {
    const p = (i / gDiv) * gSpan;
    // XY 網格面
    gridVerts.push(-gSpan, p, 0, gSpan, p, 0, p, -gSpan, 0, p, gSpan, 0);
    // YZ 網格面
    gridVerts.push(0, -gSpan, p, 0, gSpan, p, 0, p, -gSpan, 0, p, gSpan);
    // XZ 網格面
    gridVerts.push(-gSpan, 0, p, gSpan, 0, p, p, 0, -gSpan, p, 0, gSpan);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridVerts, 3));
  const coreGrid = new THREE.LineSegments(
    gridGeo,
    new THREE.LineBasicMaterial({
      color: 0x7ae2ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  corePivot.add(coreGrid);

  // 3. 永遠面向鏡頭（Billboard Sprite）的多層青藍／白粉放射狀光暈貼片
  const haloTex = createMoonCellRadianceTexture();
  const haloOuterMat = new THREE.SpriteMaterial({
    map: haloTex,
    color: 0xdcf8ff,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const haloOuterSprite = new THREE.Sprite(haloOuterMat);
  haloOuterSprite.position.set(0, 0, -2.5);
  haloOuterSprite.scale.set(46, 46, 1);

  const haloInnerMat = new THREE.SpriteMaterial({
    map: haloTex,
    color: 0xffe4f7,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const haloInnerSprite = new THREE.Sprite(haloInnerMat);
  haloInnerSprite.position.set(0.8, 0.8, 1.5);
  haloInnerSprite.scale.set(25, 25, 1);
  grp.add(haloOuterSprite, haloInnerSprite);

  // 放置於巨型殺生院右後上方高空（與殺生院巨角並立、絕不遮擋臉部與角色視線）
  const basePos = { x: 28.5, y: 34.5, z: -54.0 };
  grp.position.set(basePos.x, basePos.y, basePos.z);
  grp.userData = {
    basePos,
    spinPivot,
    corePivot,
    coreShell,
    haloOuterSprite,
    haloOuterMat,
    haloInnerSprite,
    haloInnerMat
  };
  grp.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  return grp;
}

// 巨型手掌戰鬥平台（全域唯一預建，優先掛載真實女性手掌 female_hand.glb 並隱藏舊方塊手掌）
let palmLotusDiscMesh = null;
const femaleHandCache = {
  loading: false,
  loaded: false,
  failed: false,
  promise: null,
  root: null,
  sourceScene: null
};

const palmArenaGroup = (() => {
  const grp = new THREE.Group();
  grp.visible = false;
  grp.position.set(palmArenaState.centerX, palmArenaState.floorY, palmArenaState.centerZ);

  // 真實 3D 手掌模型掛載容器（female_hand.glb 預載完成後直接掛入）
  const realHandHolder = new THREE.Group();
  realHandHolder.name = 'KiaraRealFemaleHandHolder';
  grp.add(realHandHolder);

  // 掌心表面「金色蓮花電子法陣」薄層貼片（輕柔貼合真實手掌掌心，且不遮擋女神手掌細節）
  const lotusDiscMat = new THREE.MeshBasicMaterial({
    map: createPalmCyberLotusTexture(),
    color: 0xfff5cc,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  palmLotusDiscMesh = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 12.8), lotusDiscMat);
  palmLotusDiscMesh.rotation.x = -Math.PI / 2;
  palmLotusDiscMesh.position.set(0, 0.06, 0);
  grp.add(palmLotusDiscMesh);

  // 掌緣柔和發光金框（薄光邊標示空氣牆可行走範圍，保留清晰邊界感）
  const hw = palmArenaState.halfW + 0.30;
  const hd = palmArenaState.halfD + 0.30;
  const goldTrimMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const borderLongGeo = new THREE.BoxGeometry(hw * 2, 0.06, 0.12);
  const borderSideGeo = new THREE.BoxGeometry(0.12, 0.06, hd * 2);
  [-hd, hd].forEach(bz => {
    const bar = new THREE.Mesh(borderLongGeo, goldTrimMat);
    bar.position.set(0, 0.05, bz);
    grp.add(bar);
  });
  [-hw, hw].forEach(bx => {
    const bar = new THREE.Mesh(borderSideGeo, goldTrimMat);
    bar.position.set(bx, 0.05, 0);
    grp.add(bar);
  });

  // 靠殺生院一側（-Z）的紫金受擊弱點光帶提示（告知玩家此處可穩定斬擊命中二階段本體）
  const frontStrikeRail = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 0.16, 0.36),
    new THREE.MeshBasicMaterial({
      color: 0xff66c4,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  frontStrikeRail.position.set(0, 0.09, -hd + 0.28);
  grp.add(frontStrikeRail);

  // 舊款方塊碰撞體外型（預設完全隱藏，僅在 female_hand.glb 載入徹底失敗時作為最後備援）
  const legacyBoxHand = new THREE.Group();
  legacyBoxHand.visible = false;
  const palmSkinMat = new THREE.MeshStandardMaterial({
    map: createPalmMandalaTexture(),
    color: 0xfff5e4,
    emissive: 0x452208,
    emissiveIntensity: 0.28,
    roughness: 0.52,
    metalness: 0.10
  });
  const palmDeck = new THREE.Mesh(new THREE.BoxGeometry(16.0, 1.5, 14.0), palmSkinMat);
  palmDeck.position.y = -0.78;
  legacyBoxHand.add(palmDeck);
  grp.add(legacyBoxHand);

  // 腳下遼闊金色雲海（精準貼齊手掌底部之下，確保整隻手掌與手指關節完整浮出金色海面之上）
  const cloudSea = new THREE.Mesh(
    new THREE.CircleGeometry(195, 40),
    new THREE.MeshBasicMaterial({
      map: createGoldenCloudSeaTexture(),
      color: 0xffdf80,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide
    })
  );
  cloudSea.rotation.x = -Math.PI / 2;
  cloudSea.position.set(0, palmArenaState.cloudSeaOffsetY, -14);
  grp.add(cloudSea);

  // 雲海表層柔光霧層（柔化巨型殺生院胸口與金色海洋的銜接線，不遮擋手掌與角色）
  const horizonMist = new THREE.Mesh(
    new THREE.PlaneGeometry(155, 28),
    new THREE.MeshBasicMaterial({
      map: createGoldenCloudSeaTexture(),
      color: 0xfef08a,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  horizonMist.position.set(0, palmArenaState.cloudSeaOffsetY + 6.6, -26.5);
  grp.add(horizonMist);

  // Phase 2 專屬高空背景：Moon Cell（藍色階梯缺角立方體＋青白核心＋放射光暈，隨 Phase 2 一同顯示／隱藏）
  moonCellGroup = createMoonCellGroup();
  grp.add(moonCellGroup);

  grp.userData = { realHandHolder, legacyBoxHand, cloudSea, horizonMist, moonCellGroup };
  grp.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  scene.add(grp);
  return grp;
})();

// 預載真實女性手掌模型 assets/models/female_hand.glb（支援 KHR_materials_pbrSpecularGlossiness 自動轉標準材質）
export function preloadFemaleHandModel() {
  if (femaleHandCache.loaded && femaleHandCache.root) return Promise.resolve(femaleHandCache.root);
  if (femaleHandCache.promise) return femaleHandCache.promise;

  femaleHandCache.loading = true;
  femaleHandCache.promise = new Promise((resolve) => {
    try {
      const loader = new GLTFLoader();
      // 註冊 KHR_materials_pbrSpecularGlossiness 相容轉換外掛（Three.js r160 已移除內建支援）
      loader.register((parser) => ({
        name: 'KHR_materials_pbrSpecularGlossiness',
        getMaterialType() {
          return THREE.MeshStandardMaterial;
        },
        extendMaterialParams(materialIndex, materialParams) {
          const matDef = parser.json.materials && parser.json.materials[materialIndex];
          const ext = matDef && matDef.extensions && matDef.extensions.KHR_materials_pbrSpecularGlossiness;
          if (!ext) return Promise.resolve();
          const pending = [];
          if (Array.isArray(ext.diffuseFactor)) {
            materialParams.color = new THREE.Color(
              ext.diffuseFactor[0],
              ext.diffuseFactor[1],
              ext.diffuseFactor[2]
            );
            if (ext.diffuseFactor[3] !== undefined && ext.diffuseFactor[3] < 1.0) {
              materialParams.opacity = ext.diffuseFactor[3];
              materialParams.transparent = true;
            }
          }
          if (ext.diffuseTexture && ext.diffuseTexture.index !== undefined) {
            pending.push(
              parser.getDependency('texture', ext.diffuseTexture.index).then((tex) => {
                if (tex) {
                  tex.colorSpace = THREE.SRGBColorSpace;
                  materialParams.map = tex;
                }
              })
            );
          }
          materialParams.metalness = 0.0;
          materialParams.roughness = 0.65;
          return Promise.all(pending);
        }
      }));

      loader.load(
        './assets/models/female_hand.glb',
        (gltf) => {
          const handScene = gltf.scene;
          const handPivot = new THREE.Group();
          handPivot.name = 'KiaraRealFemaleHandPivot';

          // 將原本直立的手掌放平為「掌心水平攤平、手指端自然微上翹約 12°」的承托姿態，並加入微幅 Roll 校正讓左右完全平齊
          handScene.rotation.set(-Math.PI / 2, 0, 0);
          handPivot.add(handScene);
          handPivot.rotation.set(-0.21, Math.PI, 0.025);
          handPivot.scale.setScalar(2.00);

          // 二次元白皙膚色打亮與柔光校色（與後方殺生院祈荒膚色統一，減輕寫實皺紋與暗部陰影）
          const rimMeshes = [];
          handScene.traverse((obj) => {
            if (!obj.isMesh) return;
            obj.castShadow = false;
            obj.receiveShadow = false;
            obj.frustumCulled = false;

            const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
            const stdMat = (srcMat && srcMat.isMeshStandardMaterial)
              ? srcMat
              : new THREE.MeshStandardMaterial({
                  map: srcMat ? srcMat.map : null,
                  normalMap: srcMat ? srcMat.normalMap : null,
                  aoMap: srcMat ? srcMat.aoMap : null
                });
            // 1. 提亮並校色為明亮白皙粉膚色（克服寫實貼圖偏暗偏黃褐）
            stdMat.color.setRGB(1.38, 1.28, 1.25);
            // 2. 加入柔和淡暖粉白自發光與柔霧質感（二次元溫潤打光）
            stdMat.emissive.setHex(0xffdcd0);
            stdMat.emissiveIntensity = 0.34;
            stdMat.roughness = 0.65;
            stdMat.metalness = 0.0;
            stdMat.side = THREE.DoubleSide;
            // 3. 減輕寫實暗部陰影與細紋對比
            if (stdMat.aoMap) stdMat.aoMapIntensity = 0.28;
            if (stdMat.normalMap && stdMat.normalScale) stdMat.normalScale.set(0.38, 0.38);
            stdMat.needsUpdate = true;
            obj.material = stdMat;

            // 柔和香檳金邊緣輪廓光（反面微放大疊加，零 PointLight 負擔）
            const rimMat = new THREE.MeshBasicMaterial({
              color: 0xfff3c4,
              transparent: true,
              opacity: 0.16,
              side: THREE.BackSide,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            });
            const rimMesh = new THREE.Mesh(obj.geometry, rimMat);
            rimMesh.scale.setScalar(1.011);
            rimMesh.castShadow = false;
            rimMesh.receiveShadow = false;
            rimMesh.userData.isPhase2Rim = true;
            rimMeshes.push({ parent: obj, rimMesh });
          });
          for (let i = 0; i < rimMeshes.length; i++) {
            rimMeshes[i].parent.add(rimMeshes[i].rimMesh);
          }

          femaleHandCache.sourceScene = handScene;

          // 使用 Box3 精準計算微仰角放平後手掌邊界框與掌心中央實際表面高度，同步貼合玩家站立面與金色蓮花法陣
          handPivot.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(handPivot);
          const centerX = (box.min.x + box.max.x) * 0.5;
          const palmTargetZ = box.min.z + (box.max.z - box.min.z) * 0.44;
          handPivot.position.set(-centerX + 0.6, 0, -palmTargetZ);
          handPivot.updateMatrixWorld(true);

          // 取樣掌心中央 (|x| < 3.0, |z| < 3.0) 頂點 Y 之 85 分位值作為實際站立平面，確保雙腳與金色蓮花法陣精準貼合掌心
          const centerYs = [];
          const _v = new THREE.Vector3();
          handScene.traverse((obj) => {
            if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
            const pos = obj.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) {
              _v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
              if (Math.abs(_v.x) < 3.0 && Math.abs(_v.z) < 3.0) {
                centerYs.push(_v.y);
              }
            }
          });
          if (centerYs.length > 0) {
            centerYs.sort((a, b) => a - b);
            const palmCenterTopY = centerYs[Math.floor(centerYs.length * 0.85)];
            handPivot.position.y = -palmCenterTopY - 0.04;
          } else {
            handPivot.position.y = -box.max.y + 1.4;
          }
          handPivot.updateMatrixWorld(true);

          // 依對齊後的最終 Box3 自動校準金色海洋高度，讓手腕自然探出金色海面、整隻掌心與微翹手指清晰浮出海面之上
          const alignedBox = new THREE.Box3().setFromObject(handPivot);
          const seaOffsetY = Math.max(-12.5, Math.min(-9.2, alignedBox.min.y + 7.2));
          palmArenaState.cloudSeaOffsetY = seaOffsetY;
          if (palmArenaGroup.userData.cloudSea) {
            palmArenaGroup.userData.cloudSea.position.y = seaOffsetY;
          }
          if (palmArenaGroup.userData.horizonMist) {
            palmArenaGroup.userData.horizonMist.position.y = seaOffsetY + 7.6;
          }

          const holder = palmArenaGroup.userData.realHandHolder;
          while (holder.children.length > 0) holder.remove(holder.children[0]);
          holder.add(handPivot);

          // 隱藏舊方塊手掌模型
          palmArenaGroup.userData.legacyBoxHand.visible = false;

          femaleHandCache.root = handPivot;
          femaleHandCache.loaded = true;
          femaleHandCache.loading = false;

          // 預先編譯真實手掌著色器，確保進入 Phase 2 瞬間零掉幀
          warmUpMeshInScene(handPivot);
          console.log('[Kiara PalmArena] 已預載真實女性手掌模型 assets/models/female_hand.glb 並完成材質轉換');
          resolve(handPivot);
        },
        undefined,
        (err) => {
          femaleHandCache.loading = false;
          femaleHandCache.failed = true;
          palmArenaGroup.userData.legacyBoxHand.visible = true;
          console.error('[Kiara PalmArena] 載入 assets/models/female_hand.glb 失敗，改用備援平台：', err);
          resolve(null);
        }
      );
    } catch (err) {
      femaleHandCache.loading = false;
      femaleHandCache.failed = true;
      palmArenaGroup.userData.legacyBoxHand.visible = true;
      console.error('[Kiara PalmArena] 初始化 female_hand.glb 載入器異常：', err);
      resolve(null);
    }
  });
  return femaleHandCache.promise;
}

export function activateKiaraPalmArena(enable = true) {
  palmArenaState.active = !!enable;
  palmArenaGroup.visible = !!enable;
  if (enable && !femaleHandCache.loaded && !femaleHandCache.loading) {
    preloadFemaleHandModel();
  }
  applyKiaraPhase2Atmosphere(!!enable);
  return palmArenaState;
}

// Phase 1 殺生院專屬：複用記憶體快取 female_hand.glb 建立左右鏡像「純白發光＋亮黑尖銳指甲」雙手捧持群組
const KIARA_P1_HAND_SHARED = (() => {
  const nailGeo = new THREE.ConeGeometry(0.46, 2.05, 6);
  nailGeo.scale(0.86, 1.0, 0.34);
  nailGeo.translate(0, 0.85, 0);
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0x150a14,
    emissive: 0x5c114f,
    emissiveIntensity: 0.48,
    roughness: 0.14,
    metalness: 0.58,
    side: THREE.DoubleSide
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf7ebff,
    emissiveIntensity: 0.70,
    roughness: 0.42,
    metalness: 0.04,
    side: THREE.DoubleSide
  });
  // 依 female_hand.glb 實測 5 根指尖座標（NODE[0] 轉置後座標空間）精準配置黑色尖甲
  const fingerTips = [
    { pos: [-3.60, 20.55, 5.52], rot: [0.42,  0.00,  0.18], sc: 0.78 }, // 小指
    { pos: [-1.42, 23.02, 5.60], rot: [0.38,  0.00,  0.06], sc: 0.90 }, // 無名指
    { pos: [ 0.45, 24.70, 4.02], rot: [0.34,  0.00,  0.00], sc: 0.98 }, // 中指
    { pos: [ 3.52, 23.85, 3.30], rot: [0.32,  0.00, -0.10], sc: 0.92 }, // 食指
    { pos: [ 7.22, 17.08, 2.15], rot: [0.24,  0.22, -0.58], sc: 0.94 }  // 大拇指
  ];
  return { nailGeo, nailMat, whiteMat, fingerTips, matSynced: false };
})();

function buildOneWhiteCradlingHand(sourceScene, isMirroredLeft) {
  const S = KIARA_P1_HAND_SHARED;
  const handWrap = new THREE.Group();
  const handFlatPivot = new THREE.Group();
  const handUpright = new THREE.Group();

  // 共享快取幾何體（零重載、零重新解析 GLB），套用純白發光材質（aoMapIntensity = 0.1）
  sourceScene.traverse((obj) => {
    if (!obj.isMesh || (obj.userData && obj.userData.isPhase2Rim)) return;
    if (!S.matSynced) {
      const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (srcMat && srcMat.normalMap) {
        S.whiteMat.normalMap = srcMat.normalMap;
        S.whiteMat.normalScale = new THREE.Vector2(0.22, 0.22);
      }
      if (srcMat && srcMat.aoMap) {
        S.whiteMat.aoMap = srcMat.aoMap;
        S.whiteMat.aoMapIntensity = 0.10;
      }
      S.whiteMat.needsUpdate = true;
      S.matSynced = true;
    }
    const cloneMesh = new THREE.Mesh(obj.geometry, S.whiteMat);
    cloneMesh.castShadow = false;
    cloneMesh.receiveShadow = false;
    cloneMesh.frustumCulled = false;
    // 套用 NODE[0] 之直立手掌基底轉置（與 gltf.scene 一致）
    cloneMesh.rotation.x = -Math.PI / 2;
    handUpright.add(cloneMesh);
  });

  // 在五根指尖掛載亮黑尖銳指甲片（#150A14 ＋ 微微紫紅邊緣光澤），精準鎖定於直立手掌指尖座標
  for (let i = 0; i < S.fingerTips.length; i++) {
    const f = S.fingerTips[i];
    const nail = new THREE.Mesh(S.nailGeo, S.nailMat);
    nail.position.set(f.pos[0], f.pos[1], f.pos[2]);
    nail.rotation.set(f.rot[0], f.rot[1], f.rot[2]);
    nail.scale.setScalar(f.sc);
    nail.castShadow = false;
    nail.receiveShadow = false;
    handUpright.add(nail);
  }

  // 直接複用 Phase 2 手掌平台之「掌心朝上、五指微張略為上翹 (~13°)」水平放平旋轉角
  handUpright.rotation.set(-Math.PI / 2, 0, 0);
  handFlatPivot.add(handUpright);
  handFlatPivot.rotation.set(-0.23, Math.PI, 0.025);

  // 縮放至適配 Phase 1 蓮花托盤比例（約 2.15 單位長），左手執行 scale.x *= -1 鏡像並以 DoubleSide 防破面
  const sc = 0.088;
  handFlatPivot.scale.set(isMirroredLeft ? -sc : sc, sc, sc);
  handWrap.add(handFlatPivot);

  // 左右手腕靠近殺生院腳下正中央，指尖對稱朝向左右兩側微微外展與上翹（宛如一對純白蓮花托盤承托著她）
  const side = isMirroredLeft ? -1 : 1;
  handWrap.position.set(side * 0.14, 0.14, -0.18);
  handWrap.rotation.set(0.0, side * Math.PI * 0.36, 0.0);
  handWrap.userData = {
    baseX: side * 0.14,
    baseY: 0.14,
    baseZ: -0.18,
    baseRx: 0.0,
    baseRy: side * Math.PI * 0.36,
    baseRz: 0.0,
    side
  };
  return handWrap;
}

export function createKiaraCradlingHandsPair() {
  const pairGroup = new THREE.Group();
  pairGroup.name = 'KiaraPhase1CradlingHands';
  const state = {
    group: pairGroup,
    leftHand: null,
    rightHand: null,
    ready: false
  };

  const populate = () => {
    if (state.ready || !femaleHandCache.sourceScene) return;
    const leftHand = buildOneWhiteCradlingHand(femaleHandCache.sourceScene, true);
    const rightHand = buildOneWhiteCradlingHand(femaleHandCache.sourceScene, false);
    pairGroup.add(leftHand, rightHand);
    state.leftHand = leftHand;
    state.rightHand = rightHand;
    state.ready = true;
  };

  if (femaleHandCache.loaded && femaleHandCache.sourceScene) {
    populate();
  } else {
    preloadFemaleHandModel().then(() => populate());
  }
  return state;
}

export function applyKiaraPhase2Atmosphere(enable = true) {
  if (!enable) {
    palmArenaState.active = false;
    palmArenaGroup.visible = false;
    const theme = FLOOR_THEMES[currentThemeIndex] || FLOOR_THEMES[0];
    scene.background.setHex(theme.bg);
    scene.fog.color.setHex(theme.fog);
    scene.fog.density = theme.fogDensity ?? 0.0082;
    if (theme.hemiSky) hemiLight.color.setHex(theme.hemiSky);
    if (theme.hemiGround) hemiLight.groundColor.setHex(theme.hemiGround);
    if (theme.dirColor) dirLight.color.setHex(theme.dirColor);
    if (theme.rimColor) rimLight.color.setHex(theme.rimColor);
    dirLight.intensity = 1.25;
    hemiLight.intensity = 1.32;
    updateSkyDomeForTheme(currentThemeIndex);
    lotusPerimeterGroup.visible = (currentThemeIndex === 3);
    return;
  }

  scene.background.setHex(0x3a2208);
  scene.fog.color.setHex(0x6e4310);
  scene.fog.density = 0.0052;
  hemiLight.color.setHex(0xfff1b8);
  hemiLight.groundColor.setHex(0x66360a);
  hemiLight.intensity = 1.62;
  dirLight.color.setHex(0xffe07d);
  dirLight.intensity = 1.72;
  rimLight.color.setHex(0xff8ee0);
  updateSkyDomeForTheme(3); // 切換至魔性菩薩・金色蓮花天國天幕
  heelPropsGroup.visible = false;
  deepSeaSkyline.visible = false;
  coreTorsoPropsGroup.visible = false;
  lotusPerimeterGroup.visible = true;
  sakuraPetalField.visible = true;
  sakuraPetalMat.map = softGlowBokehTex;
  sakuraPetalMat.color.setHex(0xfde047);
  sakuraPetalMat.size = 0.82;
  sakuraPetalMat.opacity = 0.74;
  sakuraPetalMat.blending = THREE.AdditiveBlending;
  sakuraPetalMat.needsUpdate = true;
}

const starCount = IS_MOBILE_TOUCH ? 170 : 340;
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
  new THREE.PointsMaterial({
    map: softGlowBokehTex,
    color: 0x80f4ff,
    size: 0.42,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  })
);
scene.add(starField);

const activeChunks = new Map();
const floatingCrystals = [];
const animatedSceneProps = [];
export const healingFountains = [];
export const sakuraShards = [];
export const coverWalls = []; // 快取掩體清單（半透明電子矮牆＋實體障礙柱 AABB，僅生成／換層時更新）
const flashingCoverWalls = [];

// 電子牆共用幾何體與受擊局部瞬閃材質（0.15s 亮青提亮，共用單一材質零額外分配）
const sharedBarrierWallGeo = new THREE.BoxGeometry(4.0, 1.85, 0.18);
const sharedBarrierWallEdgesGeo = new THREE.EdgesGeometry(sharedBarrierWallGeo);
const sharedBarrierFlashMat = new THREE.MeshBasicMaterial({
  color: 0xaef6ff,
  transparent: true,
  opacity: 0.92,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});

function triggerCoverWallFlash(cw) {
  if (!cw || !cw.isBarrier || !cw.wallMesh) return;
  if (cw.flashTimer <= 0) {
    flashingCoverWalls.push(cw);
  }
  cw.flashTimer = 0.15;
  cw.wallMesh.material = sharedBarrierFlashMat;
}

const _vfxImpactPos = new THREE.Vector3();

// 純數值線段 vs AABB 掩體相交判定（零配置、防高速子彈穿牆）
function testSegmentHitCoverWalls(x0, y0, z0, x1, y1, z1, pad = 0.22) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const segMinX = x0 < x1 ? x0 : x1;
  const segMaxX = x0 > x1 ? x0 : x1;
  const segMinZ = z0 < z1 ? z0 : z1;
  const segMaxZ = z0 > z1 ? z0 : z1;

  let bestT = 2.0;
  let bestWall = null;

  for (let i = 0; i < coverWalls.length; i++) {
    const cw = coverWalls[i];
    const minX = cw.minX - pad;
    const maxX = cw.maxX + pad;
    if (segMaxX < minX || segMinX > maxX) continue;
    const minZ = cw.minZ - pad;
    const maxZ = cw.maxZ + pad;
    if (segMaxZ < minZ || segMinZ > maxZ) continue;
    const minY = cw.minY - pad;
    const maxY = cw.maxY + pad;
    if ((y0 < minY && y1 < minY) || (y0 > maxY && y1 > maxY)) continue;

    let tmin = 0.0;
    let tmax = 1.0;

    // X slab
    if (Math.abs(dx) < 1e-6) {
      if (x0 < minX || x0 > maxX) continue;
    } else {
      let t1 = (minX - x0) / dx;
      let t2 = (maxX - x0) / dx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Z slab
    if (Math.abs(dz) < 1e-6) {
      if (z0 < minZ || z0 > maxZ) continue;
    } else {
      let t1 = (minZ - z0) / dz;
      let t2 = (maxZ - z0) / dz;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    // Y slab
    if (Math.abs(dy) < 1e-6) {
      if (y0 < minY || y0 > maxY) continue;
    } else {
      let t1 = (minY - y0) / dy;
      let t2 = (maxY - y0) / dy;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) continue;
    }

    if (tmin < bestT) {
      bestT = tmin;
      bestWall = cw;
    }
  }

  if (!bestWall) return null;
  _vfxImpactPos.set(x0 + dx * bestT, y0 + dy * bestT, z0 + dz * bestT);
  return bestWall;
}

const stageRegions = [];
const stageRampCells = new Map();
let currentUnlockedStage = 0;
let currentStageFloorY = 0;
let lastExitDir = { dx: 0, dz: 0 };
export let activeBridgeEntrancePos = null; // 供 HUD 箭頭引導玩家前往新開啟的樓梯入口

applySceneThemeByIndex(0);

const cellGeo = new THREE.BoxGeometry(CONFIG.CELL_SIZE, 0.24, CONFIG.CELL_SIZE);
const cellBaseGeo = new THREE.BoxGeometry(CONFIG.CELL_SIZE, 0.36, CONFIG.CELL_SIZE);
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
    if (data.chunkAnimated) {
      data.chunkAnimated.forEach(a => {
        const idx = animatedSceneProps.indexOf(a);
        if (idx !== -1) animatedSceneProps.splice(idx, 1);
      });
    }
    if (data.chunkFountains) {
      data.chunkFountains.forEach(f => {
        scene.remove(f.group);
        const idx = healingFountains.indexOf(f);
        if (idx !== -1) healingFountains.splice(idx, 1);
      });
    }
  }
  activeChunks.clear();
  coverWalls.length = 0;
  flashingCoverWalls.length = 0;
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

  // 將平台間光橋／樓梯長度縮短約 40%（原 18/24 格 -> 11/15 格，並保持轉折步數 >= 7 確保兩房間零重疊）
  const totalSteps = Math.abs(deltaY) >= 12 ? 15 : 11;
  const turnStep = Math.max(7, Math.floor(totalSteps * 0.55));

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
  if (palmArenaState.active) {
    return new THREE.Vector3(palmArenaState.centerX, palmArenaState.floorY, palmArenaState.centerZ + 2.5);
  }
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
  if (palmArenaState.active) {
    return Math.abs(x - palmArenaState.centerX) <= palmArenaState.halfW &&
           Math.abs(z - palmArenaState.centerZ) <= palmArenaState.halfD;
  }
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  return isCellWalkable(gx, gz);
}

export function getGroundHeightAt(x, z) {
  if (palmArenaState.active) {
    return palmArenaState.floorY;
  }
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const info = getCellTerrainInfo(gx, gz);

  let baseY = info.floorY;
  if (info.type === 'ramp') {
    const half = CONFIG.CELL_SIZE * 0.5;
    const lx = x - gx * CONFIG.CELL_SIZE;
    const lz = z - gz * CONFIG.CELL_SIZE;
    let t = 0.5;
    if (info.dirZ === -1) t = (half - lz) / CONFIG.CELL_SIZE;
    else if (info.dirZ === 1) t = (lz + half) / CONFIG.CELL_SIZE;
    else if (info.dirX === 1) t = (lx + half) / CONFIG.CELL_SIZE;
    else if (info.dirX === -1) t = (half - lx) / CONFIG.CELL_SIZE;
    baseY = info.startY + Math.max(0, Math.min(1, t)) * (info.endY - info.startY);
  }

  // 疊加場內可攀爬地形（如 Theme 1 廢棄之踵階梯式數據方塊山丘）
  const climbables = getNearbyClimbables(x, z);
  for (let i = 0; i < climbables.length; i++) {
    const pad = climbables[i];
    if (Math.abs(x - pad.x) <= pad.hw && Math.abs(z - pad.z) <= pad.hd && pad.topY > baseY) {
      baseY = pad.topY;
    }
  }

  return baseY;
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

function getNearbyClimbables(x, z) {
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const centerCx = Math.floor((gx + 1) / 3);
  const centerCz = Math.floor((gz + 1) / 3);
  const list = [];
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const c = activeChunks.get(`${centerCx + dx},${centerCz + dz}`);
      if (c && c.climbables) list.push(...c.climbables);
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
  if (palmArenaState.active) {
    const minX = palmArenaState.centerX - palmArenaState.halfW + radius;
    const maxX = palmArenaState.centerX + palmArenaState.halfW - radius;
    const minZ = palmArenaState.centerZ - palmArenaState.halfD + radius;
    const maxZ = palmArenaState.centerZ + palmArenaState.halfD - radius;
    pos.x = Math.max(minX, Math.min(maxX, pos.x + dx));
    pos.z = Math.max(minZ, Math.min(maxZ, pos.z + dz));
    pos.y = palmArenaState.floorY;
    return;
  }

  const curH = getGroundHeightAt(pos.x, pos.z);
  const nextX = pos.x + dx;
  const nextZ = pos.z + dz;

  // 支援爬上階梯式數據方塊（單階最大落差 <= 0.78）以及由高處自然躍落地面（下降落差 <= 2.4）
  if (isWorldWalkable(nextX, pos.z)) {
    const hX = getGroundHeightAt(nextX, pos.z);
    const diffX = hX - curH;
    if (diffX <= 0.78 && diffX >= -2.4) {
      pos.x = nextX;
    }
  }

  const updatedH = getGroundHeightAt(pos.x, pos.z);
  if (isWorldWalkable(pos.x, nextZ)) {
    const hZ = getGroundHeightAt(pos.x, nextZ);
    const diffZ = hZ - updatedH;
    if (diffZ <= 0.78 && diffZ >= -2.4) {
      pos.z = nextZ;
    }
  }

  resolveObstacles(pos, radius, getNearbyObstacles(pos.x, pos.z));
  pos.y = getGroundHeightAt(pos.x, pos.z);
}

// =========================================================================
// [4.5] 四階段 SE.RA.PH 專屬精緻場景物件與 Theme 1 可攀爬數據方塊山丘
// =========================================================================
function createDataCubeTexture() {
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#072448');
  g.addColorStop(0.5, '#0b3a6e');
  g.addColorStop(1, '#061b3a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, s - 20, s - 20);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.30)';
  ctx.lineWidth = 1.5;
  for (let i = 32; i < s; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 12); ctx.lineTo(i, s - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, i); ctx.lineTo(s - 12, i); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(125, 249, 255, 0.72)';
  ctx.fillRect(22, 22, 36, 8);
  ctx.fillRect(s - 58, s - 30, 36, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const dataCubeTex = createDataCubeTexture();
const themePropMats = {
  // Theme 1：廢棄之踵（數據方塊、全息伺服器、發光冰晶）
  dataCubeLow: new THREE.MeshStandardMaterial({
    map: dataCubeTex, color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.42,
    roughness: 0.25, metalness: 0.35
  }),
  dataCubeMid: new THREE.MeshStandardMaterial({
    map: dataCubeTex, color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.55,
    roughness: 0.20, metalness: 0.38
  }),
  dataCubeTop: new THREE.MeshStandardMaterial({
    map: dataCubeTex, color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.78,
    roughness: 0.14, metalness: 0.42
  }),
  dataCubeEdge: new THREE.LineBasicMaterial({ color: 0x7df9ff }),
  serverChassis: new THREE.MeshStandardMaterial({
    color: 0x152238, emissive: 0x09162a, emissiveIntensity: 0.25,
    roughness: 0.42, metalness: 0.65
  }),
  serverHolo: new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.56,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  serverLedCyan: new THREE.MeshBasicMaterial({ color: 0x7df9ff }),
  serverLedAmber: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  iceCrystal: IS_MOBILE_TOUCH
    ? new THREE.MeshStandardMaterial({
        color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.48,
        roughness: 0.14, metalness: 0.15, transparent: true, opacity: 0.84
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.48,
        roughness: 0.10, metalness: 0.12, clearcoat: 1.0,
        transparent: true, opacity: 0.84
      }),

  // Theme 2：和風電腦都市（朱紅鳥居、發光粉櫻、石燈籠、霓虹亭台）
  toriiRed: new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.48,
    roughness: 0.32, metalness: 0.14
  }),
  toriiBlack: new THREE.MeshStandardMaterial({
    color: 0x111827, emissive: 0x1e1b4b, emissiveIntensity: 0.22,
    roughness: 0.45, metalness: 0.35
  }),
  toriiGold: new THREE.MeshStandardMaterial({
    color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.72,
    roughness: 0.22, metalness: 0.65
  }),
  sakuraBark: new THREE.MeshStandardMaterial({
    color: 0x3b222c, emissive: 0x1f0c16, emissiveIntensity: 0.18, roughness: 0.85
  }),
  sakuraBlossomOuter: new THREE.MeshStandardMaterial({
    color: 0xf9a8d4, emissive: 0xdb2777, emissiveIntensity: 0.46, roughness: 0.42
  }),
  sakuraBlossomInner: new THREE.MeshStandardMaterial({
    color: 0xfce7f3, emissive: 0xf472b6, emissiveIntensity: 0.58, roughness: 0.35
  }),
  lanternStone: new THREE.MeshStandardMaterial({
    color: 0x64748b, emissive: 0x1e293b, emissiveIntensity: 0.20, roughness: 0.78
  }),
  lanternGlow: new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  neonCyan: new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
  neonPink: new THREE.MeshBasicMaterial({ color: 0xf472b6 }),

  // Theme 3：中樞軀幹／心臟領域（青白水晶柱、粉紫神經節點與光管、懸浮數據方尖碑）
  bodyCrystal: IS_MOBILE_TOUCH
    ? new THREE.MeshStandardMaterial({
        color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.46,
        roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.78
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.46,
        roughness: 0.08, metalness: 0.12, clearcoat: 1.0,
        transparent: true, opacity: 0.78
      }),
  neuralOrbShared: new THREE.MeshStandardMaterial({
    color: 0xf0abfc, emissive: 0xd946ef, emissiveIntensity: 1.1,
    roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.88
  }),
  bodyCoreWhite: new THREE.MeshBasicMaterial({
    color: 0xf0f9ff, transparent: true, opacity: 0.90,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  neuralNodeBase: new THREE.MeshStandardMaterial({
    color: 0x2a1448, emissive: 0x581c87, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.45
  }),
  neuralConduit: new THREE.MeshBasicMaterial({
    color: 0xe879f9, transparent: true, opacity: 0.78,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  obeliskSilver: new THREE.MeshStandardMaterial({
    color: 0xe2e8f0, emissive: 0x38bdf8, emissiveIntensity: 0.36,
    roughness: 0.20, metalness: 0.62
  }),

  // Theme 4：魔性菩薩・金色蓮花天國（雕花金黃石柱、佛光燈座、盛開粉紅蓮花台座）
  goldStone: new THREE.MeshStandardMaterial({
    color: 0xd99b26, emissive: 0x78350f, emissiveIntensity: 0.38,
    roughness: 0.34, metalness: 0.52
  }),
  goldTrim: new THREE.MeshStandardMaterial({
    color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.68,
    roughness: 0.18, metalness: 0.78
  }),
  buddhaHalo: new THREE.MeshBasicMaterial({
    color: 0xfef08a, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  lotusPetalOut: new THREE.MeshStandardMaterial({
    color: 0xf472b6, emissive: 0xdb2777, emissiveIntensity: 0.56,
    roughness: 0.26, side: THREE.DoubleSide
  }),
  lotusPetalIn: new THREE.MeshStandardMaterial({
    color: 0xfbcfe8, emissive: 0xf472b6, emissiveIntensity: 0.72,
    roughness: 0.22, side: THREE.DoubleSide
  }),
  lotusLeaf: new THREE.MeshStandardMaterial({
    color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.42,
    roughness: 0.38, side: THREE.DoubleSide
  })
};

function createVoidHazardCell(wx, floorY, wz) {
  const g = new THREE.Group();
  g.position.set(wx, floorY, wz);

  // 空洞內部保留透明深淵視野，疊加微光警戒數據波紋層
  const ripple = new THREE.Mesh(voidHazardPlaneGeo, voidHazardRippleMat);
  ripple.position.y = -0.08;
  g.add(ripple);

  // 四邊發光電子警戒框線（Neon Hazard Border）
  const half = CONFIG.CELL_SIZE * 0.5 - 0.05;
  const barN = new THREE.Mesh(voidHazardBarLongGeo, voidHazardRimMat);
  barN.position.set(0, 0.015, -half);
  const barS = new THREE.Mesh(voidHazardBarLongGeo, voidHazardRimMat);
  barS.position.set(0, 0.015, half);
  const barW = new THREE.Mesh(voidHazardBarSideGeo, voidHazardRimMat);
  barW.position.set(-half, 0.015, 0);
  const barE = new THREE.Mesh(voidHazardBarSideGeo, voidHazardRimMat);
  barE.position.set(half, 0.015, 0);
  g.add(barN, barS, barW, barE);

  return g;
}

// 共用幾何體快取（避免換區生成 Chunk 時重複建立 BoxGeometry / EdgesGeometry 觸發 GC 與掉幀）
const _cachedBoxAndEdges = new Map();
function getCachedBoxAndEdges(w, h, d) {
  const key = `${w}_${h}_${d}`;
  let entry = _cachedBoxAndEdges.get(key);
  if (!entry) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const edgeGeo = new THREE.EdgesGeometry(geo);
    entry = { geo, edgeGeo };
    _cachedBoxAndEdges.set(key, entry);
  }
  return entry;
}

const _serverSharedGeos = (() => {
  const holoGeo = new THREE.PlaneGeometry(1.65, 1.05);
  return {
    rack1: new THREE.BoxGeometry(1.15, 2.8, 0.85),
    rack2: new THREE.BoxGeometry(0.95, 1.65, 0.8),
    led: new THREE.BoxGeometry(0.75, 0.06, 0.04),
    holo: holoGeo,
    holoEdge: new THREE.EdgesGeometry(holoGeo),
    neuralSocket: new THREE.CylinderGeometry(0.82, 1.15, 0.36, 10),
    neuralOrb: new THREE.IcosahedronGeometry(0.68, IS_MOBILE_TOUCH ? 1 : 2)
  };
})();

function addCubeWithNeonEdge(parent, w, h, d, x, y, z, mat) {
  const { geo, edgeGeo } = getCachedBoxAndEdges(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = !IS_MOBILE_TOUCH;
  mesh.receiveShadow = true;
  const edge = new THREE.LineSegments(edgeGeo, themePropMats.dataCubeEdge);
  mesh.add(edge);
  parent.add(mesh);
  return mesh;
}

// [Theme 1] 可攀爬「階梯式數據方塊廢棄物山丘」：外圍兩層可走上／跳上（+0.55 / +1.10），頂端方塊作為掩體
function createHeelClimbableDataMound(wx, surfY, wz, rng, obstacles, climbables) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  // 第一階外圍寬闊平台（高 0.55，可直接走上）
  addCubeWithNeonEdge(g, 3.6, 0.55, 3.6, 0, 0.275, 0, themePropMats.dataCubeLow);
  climbables.push({ x: wx, z: wz, hw: 1.82, hd: 1.82, topY: surfY + 0.55 });

  // 第二階偏心階梯方塊（高 1.10，從外圍階梯踏上進行高低差戰鬥）
  const dirX = rng > 0.5 ? 1 : -1;
  const dirZ = (rng * 3.7) % 1 > 0.5 ? 1 : -1;
  const midOx = dirX * 0.45;
  const midOz = dirZ * 0.45;
  addCubeWithNeonEdge(g, 2.2, 0.55, 2.2, midOx, 0.55 + 0.275, midOz, themePropMats.dataCubeMid);
  climbables.push({ x: wx + midOx, z: wz + midOz, hw: 1.12, hd: 1.12, topY: surfY + 1.10 });

  // 頂端高掩體數據核心方塊（總高 2.35，作為戰術掩體）
  const topOx = midOx + dirX * 0.48;
  const topOz = midOz + dirZ * 0.48;
  addCubeWithNeonEdge(g, 1.08, 1.25, 1.08, topOx, 1.10 + 0.625, topOz, themePropMats.dataCubeTop);
  obstacles.push({ type: 'box', x: wx + topOx, z: wz + topOz, hw: 0.56, hd: 0.56 });

  // 角落點綴散落小方塊（視覺層次）
  addCubeWithNeonEdge(g, 0.58, 0.42, 0.58, -dirX * 1.25, 0.55 + 0.21, -dirZ * 1.25, themePropMats.dataCubeMid);

  return g;
}

// [Theme 1] 殘破全息伺服器殘骸
function createHeelServerWreckage(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);
  g.rotation.y = rng * Math.PI * 2;

  const rack1 = new THREE.Mesh(_serverSharedGeos.rack1, themePropMats.serverChassis);
  rack1.position.set(-0.35, 1.32, 0);
  rack1.rotation.z = 0.14;
  rack1.castShadow = !IS_MOBILE_TOUCH;
  if (!IS_MOBILE_TOUCH) attachWorldOutline(rack1, 0.022, 0x050b18);
  g.add(rack1);

  const ledCount = IS_MOBILE_TOUCH ? 2 : 4;
  for (let i = 0; i < ledCount; i++) {
    const led = new THREE.Mesh(
      _serverSharedGeos.led,
      i === 1 ? themePropMats.serverLedAmber : themePropMats.serverLedCyan
    );
    led.position.set(0, -0.7 + i * 0.52, 0.43);
    rack1.add(led);
  }

  const rack2 = new THREE.Mesh(_serverSharedGeos.rack2, themePropMats.serverChassis);
  rack2.position.set(0.68, 0.72, 0.25);
  rack2.rotation.set(0.22, 0.4, -0.32);
  if (!IS_MOBILE_TOUCH) attachWorldOutline(rack2, 0.02, 0x050b18);
  g.add(rack2);

  // 破損浮空全息數據面板（複用共用幾何體與線框）
  const holo = new THREE.Mesh(_serverSharedGeos.holo, themePropMats.serverHolo);
  holo.position.set(0.15, 2.35, 0.58);
  holo.rotation.set(-0.08, 0.25, 0.08);
  const holoEdge = new THREE.LineSegments(_serverSharedGeos.holoEdge, themePropMats.dataCubeEdge);
  holo.add(holoEdge);
  g.add(holo);

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 1.25 });
  return g;
}

// [Theme 1] 發光冰晶簇
function createHeelIceCrystalCluster(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);
  g.rotation.y = rng * Math.PI * 2;

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.35, 0.32, 6), themePropMats.serverChassis);
  base.position.y = 0.16;
  g.add(base);

  const spires = [
    { r: 0.42, h: 3.1, x: 0, z: 0, rx: 0.05, rz: -0.06 },
    { r: 0.30, h: 2.2, x: 0.55, z: 0.22, rx: 0.24, rz: -0.35 },
    { r: 0.28, h: 1.9, x: -0.52, z: 0.28, rx: 0.22, rz: 0.38 },
    { r: 0.24, h: 1.6, x: 0.12, z: -0.56, rx: -0.34, rz: 0.12 }
  ];
  spires.forEach(sp => {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(sp.r, sp.h, 5), themePropMats.iceCrystal);
    mesh.position.set(sp.x, sp.h * 0.48, sp.z);
    mesh.rotation.set(sp.rx, rng * 4, sp.rz);
    g.add(mesh);
  });

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 1.15 });
  return g;
}

// [Theme 2] 朱紅色發光鳥居
function createCastleToriiGate(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);
  const rotY = rng > 0.5 ? 0 : Math.PI / 2;
  g.rotation.y = rotY;

  [-1.35, 1.35].forEach(px => {
    const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 10), themePropMats.toriiBlack);
    stoneBase.position.set(px, 0.225, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.1, 10), themePropMats.toriiRed);
    pillar.position.set(px, 2.2, 0);
    pillar.castShadow = true;
    attachWorldOutline(pillar, 0.018, 0x2a0710);
    g.add(stoneBase, pillar);
  });

  // 下橫樑貫（Nuki）與發光金匾額
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.26, 0.24), themePropMats.toriiRed);
  nuki.position.set(0, 3.45, 0);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.28), themePropMats.toriiGold);
  plaque.position.set(0, 3.82, 0);
  // 上橫樑笠木（Kasagi）與黑金翹簷
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.26, 0.42), themePropMats.toriiRed);
  kasagi.position.set(0, 4.18, 0);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(4.38, 0.16, 0.50), themePropMats.toriiBlack);
  cap.position.set(0, 4.36, 0);
  g.add(nuki, plaque, kasagi, cap);

  // 兩側石柱碰撞，中央門洞留空視覺更有氣勢
  if (rotY === 0) {
    obstacles.push({ type: 'circle', x: wx - 1.35, z: wz, r: 0.42 });
    obstacles.push({ type: 'circle', x: wx + 1.35, z: wz, r: 0.42 });
  } else {
    obstacles.push({ type: 'circle', x: wx, z: wz - 1.35, r: 0.42 });
    obstacles.push({ type: 'circle', x: wx, z: wz + 1.35, r: 0.42 });
  }
  return g;
}

// [Theme 2] 粉色發光櫻花樹
function createCastleSakuraTree(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);
  g.rotation.y = rng * Math.PI * 2;

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.40, 2.75, 9), themePropMats.sakuraBark);
  trunk.position.y = 1.35;
  trunk.rotation.z = 0.08;
  trunk.castShadow = true;
  attachWorldOutline(trunk, 0.018, 0x1a0812);
  g.add(trunk);

  // 枝幹分岔
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.45, 7), themePropMats.sakuraBark);
  b1.position.set(0.45, 2.55, 0.15);
  b1.rotation.z = -0.58;
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.35, 7), themePropMats.sakuraBark);
  b2.position.set(-0.48, 2.45, -0.2);
  b2.rotation.z = 0.62;
  g.add(b1, b2);

  // 多層蓬鬆發光櫻花冠
  const puffs = [
    { x: 0, y: 3.45, z: 0, rx: 1.55, ry: 0.92, rz: 1.45, mat: themePropMats.sakuraBlossomOuter },
    { x: 0.92, y: 3.05, z: 0.38, rx: 1.05, ry: 0.72, rz: 1.02, mat: themePropMats.sakuraBlossomInner },
    { x: -0.88, y: 2.95, z: -0.35, rx: 1.10, ry: 0.74, rz: 1.05, mat: themePropMats.sakuraBlossomOuter },
    { x: 0.15, y: 4.05, z: -0.25, rx: 1.02, ry: 0.68, rz: 0.98, mat: themePropMats.sakuraBlossomInner }
  ];
  puffs.forEach(p => {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), p.mat);
    m.position.set(p.x, p.y, p.z);
    m.scale.set(p.rx, p.ry, p.rz);
    g.add(m);
  });

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 0.95 });
  return g;
}

// [Theme 2] 和風石燈籠 & 霓虹遊樂園亭台
function createCastleLanternOrPavilion(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  if (rng < 0.52) {
    // 和風石燈籠（Toro）
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.34, 6), themePropMats.lanternStone);
    base.position.y = 0.17;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 1.35, 8), themePropMats.lanternStone);
    shaft.position.y = 0.98;
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.36, 0.24, 6), themePropMats.lanternStone);
    mid.position.y = 1.72;
    const firebox = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.56, 6), themePropMats.lanternGlow);
    firebox.position.y = 2.10;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.52, 6), themePropMats.lanternStone);
    roof.position.y = 2.62;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), themePropMats.toriiGold);
    finial.position.y = 2.94;
    g.add(base, shaft, mid, firebox, roof, finial);
    obstacles.push({ type: 'circle', x: wx, z: wz, r: 0.75 });
  } else {
    // 霓虹遊樂園和風亭台
    const dais = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.28, 2.8), themePropMats.toriiBlack);
    dais.position.y = 0.14;
    g.add(dais);
    [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.55, 8), themePropMats.toriiRed);
      col.position.set(px, 1.45, pz);
      g.add(col);
    });
    const neonBand = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.16, 2.95), themePropMats.neonCyan);
    neonBand.position.y = 2.68;
    const roof1 = new THREE.Mesh(new THREE.ConeGeometry(2.45, 0.95, 4), themePropMats.toriiBlack);
    roof1.rotation.y = Math.PI / 4;
    roof1.position.y = 3.22;
    const roofTrim = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.05, 6, 4), themePropMats.neonPink);
    roofTrim.rotation.x = Math.PI / 2;
    roofTrim.position.y = 3.68;
    g.add(neonBand, roof1, roofTrim);
    obstacles.push({ type: 'box', x: wx, z: wz, hw: 1.45, hd: 1.45 });
  }
  return g;
}

// [Theme 3] 半透明青白水晶柱
function createBodyCrystalPillar(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);
  g.rotation.y = rng * Math.PI * 2;

  const h = 3.8 + (rng * 1.4);
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.64, h, 6), themePropMats.bodyCrystal);
  outer.position.y = h * 0.5;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 6), themePropMats.bodyCrystal);
  tip.position.y = h + 0.475;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, h * 0.92, 6), themePropMats.bodyCoreWhite);
  core.position.y = h * 0.5;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 8, 6), themePropMats.bodyCoreWhite);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = h * 0.65;

  g.add(outer, tip, core, collar);
  obstacles.push({ type: 'circle', x: wx, z: wz, r: 0.82 });
  return g;
}

// [Theme 3] 呼吸脈動粉紫神經節點與發光神經光管
function createBodyNeuralNode(wx, surfY, wz, rng, obstacles, chunkAnimated) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  const socket = new THREE.Mesh(_serverSharedGeos.neuralSocket, themePropMats.neuralNodeBase);
  socket.position.y = 0.18;
  g.add(socket);

  // 複用共用材質避免換區觸發著色器重編譯（保留縮放呼吸脈動）
  const orbMat = themePropMats.neuralOrbShared;
  const orb = new THREE.Mesh(_serverSharedGeos.neuralOrb, orbMat);
  orb.position.y = 1.65;
  g.add(orb);

  // 4 條弧形發光神經光管連接地面與核心球體
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + rng * 2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 1.18, 0.12, Math.sin(ang) * 1.18),
      new THREE.Vector3(Math.cos(ang) * 0.92, 1.15, Math.sin(ang) * 0.92),
      new THREE.Vector3(Math.cos(ang) * 0.25, 1.65, Math.sin(ang) * 0.25)
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.065, 6, false), themePropMats.neuralConduit);
    g.add(tube);
  }

  const animEntry = { kind: 'neuralPulse', mesh: orb, mat: orbMat, baseY: 1.65, phase: rng * Math.PI * 2 };
  chunkAnimated.push(animEntry);
  animatedSceneProps.push(animEntry);

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 1.05 });
  return g;
}

// [Theme 3] 懸浮數據方尖碑
function createBodyDataObelisk(wx, surfY, wz, rng, obstacles, chunkAnimated) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 6), themePropMats.bodyCoreWhite);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);

  const floater = new THREE.Group();
  floater.position.y = 2.05;
  const upper = new THREE.Mesh(new THREE.ConeGeometry(0.48, 2.15, 4), themePropMats.obeliskSilver);
  upper.position.y = 0.72;
  const lower = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.15, 4), themePropMats.bodyCrystal);
  lower.rotation.x = Math.PI;
  lower.position.y = -0.92;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.04, 6, 4), themePropMats.neonCyan);
  band.rotation.x = Math.PI / 2;
  floater.add(upper, lower, band);
  g.add(floater);

  const animEntry = { kind: 'floatSpin', mesh: floater, baseY: 2.05, phase: rng * Math.PI * 2, spinSpeed: 1.25 };
  chunkAnimated.push(animEntry);
  animatedSceneProps.push(animEntry);

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 0.92 });
  return g;
}

// [Theme 4] 莊嚴雕花金黃石柱
function createBodhisattvaGoldenPillar(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, 1.75), themePropMats.goldStone);
  plinth1.position.y = 0.17;
  const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.36, 12), themePropMats.goldTrim);
  plinth2.position.y = 0.52;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 4.2, 12), themePropMats.goldStone);
  shaft.position.y = 2.75;
  shaft.castShadow = true;
  attachWorldOutline(shaft, 0.02, 0x3f1d04);

  // 柱身雕花金環
  [1.45, 2.75, 4.05].forEach(ry => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.075, 8, 16), themePropMats.goldTrim);
    band.rotation.x = Math.PI / 2;
    band.position.y = ry;
    g.add(band);
  });

  const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.52, 0.52, 12), themePropMats.goldTrim);
  capital.position.y = 5.05;
  const crown = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 1.55), themePropMats.goldStone);
  crown.position.y = 5.42;

  g.add(plinth1, plinth2, shaft, capital, crown);
  obstacles.push({ type: 'circle', x: wx, z: wz, r: 0.95 });
  return g;
}

// [Theme 4] 金色佛光燈座
function createBodhisattvaBuddhaLantern(wx, surfY, wz, rng, obstacles, chunkAnimated) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.02, 0.48, 8), themePropMats.goldStone);
  base.position.y = 0.24;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 1.45, 8), themePropMats.goldTrim);
  stem.position.y = 1.18;
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.28, 0.34, 8), themePropMats.goldTrim);
  cup.position.y = 2.02;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), themePropMats.lanternGlow);
  orb.position.y = 2.52;

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.055, 8, 24), themePropMats.buddhaHalo);
  halo.position.y = 2.52;
  halo.rotation.y = rng * Math.PI;
  g.add(base, stem, cup, orb, halo);

  const animEntry = { kind: 'haloSpin', mesh: halo, spinSpeed: 1.55 };
  chunkAnimated.push(animEntry);
  animatedSceneProps.push(animEntry);

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 0.92 });
  return g;
}

// [Theme 4] 場內盛開粉紅蓮花台座
function createBodhisattvaLotusPedestal(wx, surfY, wz, rng, obstacles) {
  const g = new THREE.Group();
  g.position.set(wx, surfY, wz);

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.38, 0.36, 12), themePropMats.goldTrim);
  dais.position.y = 0.18;
  const pad = new THREE.Mesh(new THREE.CircleGeometry(1.42, 16), themePropMats.lotusLeaf);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.38;
  g.add(dais, pad);

  const petalGeo = new THREE.ConeGeometry(0.32, 1.05, 5);
  petalGeo.translate(0, 0.52, 0);
  [
    { n: 8, tilt: 1.08, s: 1.02, mat: themePropMats.lotusPetalOut },
    { n: 6, tilt: 0.62, s: 0.78, mat: themePropMats.lotusPetalIn }
  ].forEach((tier, ti) => {
    for (let k = 0; k < tier.n; k++) {
      const ang = (k / tier.n) * Math.PI * 2 + ti * 0.4 + rng;
      const h = new THREE.Group();
      h.position.y = 0.42;
      h.rotation.y = ang;
      const p = new THREE.Mesh(petalGeo, tier.mat);
      p.scale.set(tier.s, tier.s * 1.1, tier.s * 0.45);
      p.rotation.x = tier.tilt;
      h.add(p);
      g.add(h);
    }
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), themePropMats.lanternGlow);
  core.position.y = 0.72;
  g.add(core);

  obstacles.push({ type: 'circle', x: wx, z: wz, r: 1.25 });
  return g;
}

// 依當前 SE.RA.PH 主題生成場內專屬場景物件（全面取代舊版綠球樹與方塊屋）
function createThemedPlatformProp(themeIdx, wx, surfY, wz, rng, obstacles, climbables, chunkAnimated) {
  if (themeIdx === 0) {
    // Theme 1（廢棄之踵）：優先生成可攀爬數據方塊山丘、殘破全息伺服器、發光冰晶簇
    if (rng < 0.46) return createHeelClimbableDataMound(wx, surfY, wz, rng * 2.1, obstacles, climbables);
    if (rng < 0.76) return createHeelServerWreckage(wx, surfY, wz, rng, obstacles);
    return createHeelIceCrystalCluster(wx, surfY, wz, rng, obstacles);
  }
  if (themeIdx === 1) {
    // Theme 2（和風電腦都市）：朱紅發光鳥居、粉色櫻花樹、石燈籠／霓虹亭台
    if (rng < 0.34) return createCastleToriiGate(wx, surfY, wz, rng, obstacles);
    if (rng < 0.68) return createCastleSakuraTree(wx, surfY, wz, rng, obstacles);
    return createCastleLanternOrPavilion(wx, surfY, wz, (rng - 0.68) / 0.32, obstacles);
  }
  if (themeIdx === 2) {
    // Theme 3（中樞軀幹／心臟領域）：青白水晶柱、呼吸脈動粉紫神經節點與光管、懸浮數據方尖碑
    if (rng < 0.36) return createBodyCrystalPillar(wx, surfY, wz, rng, obstacles);
    if (rng < 0.70) return createBodyNeuralNode(wx, surfY, wz, rng, obstacles, chunkAnimated);
    return createBodyDataObelisk(wx, surfY, wz, rng, obstacles, chunkAnimated);
  }
  // Theme 4（魔性菩薩・金色蓮花天國）：雕花金黃石柱、金色佛光燈座、盛開粉紅蓮花台座
  if (rng < 0.38) return createBodhisattvaGoldenPillar(wx, surfY, wz, rng, obstacles);
  if (rng < 0.70) return createBodhisattvaBuddhaLantern(wx, surfY, wz, rng, obstacles, chunkAnimated);
  return createBodhisattvaLotusPedestal(wx, surfY, wz, rng, obstacles);
}

// 平台外圍淵谷遠景建築（同樣依 4 大主題專屬建構，絕不出現舊版綠球樹）
function createThemedValleyProp(themeIdx, wx, baseY, wz, decoRoll, chunkCrystals) {
  const g = new THREE.Group();
  g.position.set(wx, baseY, wz);

  if (themeIdx === 0) {
    // 廢棄之踵淵谷：巨型堆疊發光數據立方體廢棄塔
    const h1 = 3.2 + (decoRoll * 4.5);
    addCubeWithNeonEdge(g, 3.6, h1, 3.6, 0, h1 * 0.5 - 2.0, 0, themePropMats.dataCubeLow);
    addCubeWithNeonEdge(g, 2.4, 2.2, 2.4, 0.5, h1 - 0.9, -0.4, themePropMats.dataCubeMid);
    if (decoRoll > 0.72) {
      addCubeWithNeonEdge(g, 1.5, 1.5, 1.5, -0.4, h1 + 0.9, 0.3, themePropMats.dataCubeTop);
    }
  } else if (themeIdx === 1) {
    // 和風電腦都市淵谷：大型霓虹閣樓與櫻花剪影
    if (decoRoll > 0.68) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.6, 4.0), themePropMats.toriiBlack);
      body.position.y = 1.6;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 4.2), themePropMats.neonCyan);
      trim.position.y = 3.9;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.7, 4), themePropMats.toriiRed);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.9;
      g.add(body, trim, roof);
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.65, 4.4, 8), themePropMats.sakuraBark);
      trunk.position.y = 1.2;
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 1), themePropMats.sakuraBlossomOuter);
      crown.scale.set(1.25, 0.78, 1.25);
      crown.position.y = 4.2;
      g.add(trunk, crown);
    }
  } else if (themeIdx === 2) {
    // 中樞軀幹淵谷：巨型透明水晶尖塔與浮空數據晶體
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.45, 8.2, 6), themePropMats.bodyCrystal);
    spire.position.y = 2.6;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 7.0, 6), themePropMats.bodyCoreWhite);
    core.position.y = 2.2;
    g.add(spire, core);
    if (decoRoll > 0.74) {
      const cry = new THREE.Mesh(crystalGeo, themePropMats.neuralConduit);
      cry.position.set(0, 7.4, 0);
      chunkCrystals.push(cry);
      floatingCrystals.push(cry);
      g.add(cry);
    }
  } else {
    // 魔性菩薩淵谷：宏偉金色神殿柱與懸浮光環
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.08, 8.6, 12), themePropMats.goldStone);
    col.position.y = 2.2;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.95, 0.85, 12), themePropMats.goldTrim);
    cap.position.y = 6.7;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.08, 8, 24), themePropMats.buddhaHalo);
    ring.position.y = 7.8;
    g.add(col, cap, ring);
  }
  return g;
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

// =========================================================================
// [7.5] 櫻花碎片（Sakura Shard）共用幾何與材質：雙層立體五瓣櫻花 + 柔和法陣 + 細光柱
// =========================================================================
function createSingleSakuraPetalGeometry(scale = 1.0, depth = 0.032) {
  const s = new THREE.Shape();
  // 經典櫻花缺口心形五瓣花瓣輪廓（低多邊形折面感）
  s.moveTo(0, 0.03 * scale);
  s.quadraticCurveTo(0.19 * scale, 0.16 * scale, 0.16 * scale, 0.42 * scale);
  s.lineTo(0.06 * scale, 0.56 * scale);
  s.lineTo(0, 0.46 * scale); // 花瓣頂端招牌 V 字小缺口
  s.lineTo(-0.06 * scale, 0.56 * scale);
  s.lineTo(-0.16 * scale, 0.42 * scale);
  s.quadraticCurveTo(-0.19 * scale, 0.16 * scale, 0, 0.03 * scale);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: false,
    curveSegments: 4
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function createFivePetalBlossomGeometry(scale = 1.0, cupAngle = 0.24, depth = 0.032) {
  const basePetal = createSingleSakuraPetalGeometry(scale, depth);
  const srcPos = basePetal.attributes.position;
  const srcNorm = basePetal.attributes.normal;
  const perCount = srcPos.count;
  const totalCount = perCount * 5;
  const positions = new Float32Array(totalCount * 3);
  const normals = new Float32Array(totalCount * 3);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  const rotCup = new THREE.Matrix4().makeRotationX(cupAngle);
  const rotZ = new THREE.Matrix4();
  const normMat = new THREE.Matrix3();

  for (let p = 0; p < 5; p++) {
    rotZ.makeRotationZ((p * Math.PI * 2) / 5);
    mat.copy(rotZ).multiply(rotCup);
    normMat.getNormalMatrix(mat);
    const offset = p * perCount * 3;
    for (let i = 0; i < perCount; i++) {
      v.fromBufferAttribute(srcPos, i).applyMatrix4(mat);
      n.fromBufferAttribute(srcNorm, i).applyMatrix3(normMat).normalize();
      positions[offset + i * 3] = v.x;
      positions[offset + i * 3 + 1] = v.y;
      positions[offset + i * 3 + 2] = v.z;
      normals[offset + i * 3] = n.x;
      normals[offset + i * 3 + 1] = n.y;
      normals[offset + i * 3 + 2] = n.z;
    }
  }
  basePetal.dispose();
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

function createSakuraShardGroundTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);
  ctx.translate(cx, cy);

  // 清爽友方感：柔粉白 ＋ 淺青外光暈（與敵方深紫紅緩速陣明確區分）
  const bg = ctx.createRadialGradient(0, 0, 8, 0, 0, 122);
  bg.addColorStop(0.0, 'rgba(255, 209, 227, 0.36)');
  bg.addColorStop(0.58, 'rgba(255, 194, 217, 0.16)');
  bg.addColorStop(0.86, 'rgba(128, 244, 255, 0.26)');
  bg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, 124, 0, Math.PI * 2);
  ctx.fill();

  // 外圈淺青粉白雙環
  ctx.strokeStyle = 'rgba(186, 246, 255, 0.88)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 209, 227, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.stroke();

  // 延伸 Sakura Hand 的五瓣幾何櫻花紋樣（柔和粉白色系）
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.strokeStyle = '#FFD1E3';
    ctx.fillStyle = 'rgba(255, 194, 217, 0.24)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(22, -58);
    ctx.lineTo(0, -92);
    ctx.lineTo(-22, -58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -96);
    ctx.lineTo(0, -114);
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShardBeamGradientTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, 'rgba(255, 209, 227, 0.65)');
  grad.addColorStop(0.22, 'rgba(255, 194, 217, 0.42)');
  grad.addColorStop(0.65, 'rgba(255, 133, 192, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 133, 192, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SAKURA_SHARD_ASSETS = (() => {
  const groundDiscGeo = new THREE.PlaneGeometry(2.35, 2.35);
  groundDiscGeo.rotateX(-Math.PI / 2);

  const groundRimGeo = new THREE.RingGeometry(1.06, 1.18, 24);
  groundRimGeo.rotateX(-Math.PI / 2);

  const beamGeo = new THREE.CylinderGeometry(0.13, 0.34, 7.6, 10, 1, true);
  beamGeo.translate(0, 3.8, 0);

  return {
    // 雙層五瓣立體櫻花（合併後每層僅 1 Draw Call）
    outerBlossomGeo: createFivePetalBlossomGeometry(1.12, 0.22, 0.032),
    innerBlossomGeo: createFivePetalBlossomGeometry(0.76, 0.44, 0.036),
    singlePetalGeo: createSingleSakuraPetalGeometry(0.42, 0.016),
    pistilGeo: new THREE.OctahedronGeometry(0.115, 0),
    accentRingGeo: new THREE.TorusGeometry(0.68, 0.018, 5, 20),
    groundDiscGeo,
    groundRimGeo,
    beamGeo,
    // 全域共用材質
    outerPetalMat: new THREE.MeshStandardMaterial({
      color: 0xffc2d9,
      emissive: 0xff85c0,
      emissiveIntensity: 0.72,
      roughness: 0.25,
      metalness: 0.12,
      transparent: true,
      opacity: 0.80,
      side: THREE.DoubleSide
    }),
    innerPetalMat: new THREE.MeshStandardMaterial({
      color: 0xff5c93,
      emissive: 0xd6457a,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.18,
      side: THREE.DoubleSide
    }),
    pistilMat: new THREE.MeshBasicMaterial({ color: 0xffd1e3 }),
    accentRingMat: new THREE.MeshBasicMaterial({
      color: 0xffd1e3,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    groundDiscMat: new THREE.MeshBasicMaterial({
      map: createSakuraShardGroundTexture(),
      color: 0xffffff,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    groundRimMat: new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    beamMat: new THREE.MeshBasicMaterial({
      map: createShardBeamGradientTexture(),
      color: 0xffc2d9,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  };
})();

// 櫻花碎片拾取專用：粉白花瓣擴散粒子物件池（上限 24 片，共用單片花瓣幾何）
const PETAL_BURST_POOL_SIZE = 24;
const petalBurstPool = [];
for (let i = 0; i < PETAL_BURST_POOL_SIZE; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: i % 2 === 0 ? 0xffd1e3 : 0xffc2d9,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(SAKURA_SHARD_ASSETS.singlePetalGeo, mat);
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);
  petalBurstPool.push({
    active: false,
    mesh,
    mat,
    vel: new THREE.Vector3(),
    rotVel: new THREE.Vector3(),
    life: 0,
    maxLife: 0.85
  });
}

export function spawnSakuraPetalBurst(pos, count = 14) {
  let spawned = 0;
  for (let i = 0; i < PETAL_BURST_POOL_SIZE && spawned < count; i++) {
    const slot = petalBurstPool[i];
    if (slot.active) continue;
    spawned++;
    slot.active = true;
    const ang = (spawned / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const spd = 2.6 + Math.random() * 3.4;
    slot.mesh.position.set(pos.x, pos.y + 1.05 + (Math.random() - 0.5) * 0.35, pos.z);
    slot.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const sc = 0.78 + Math.random() * 0.52;
    slot.mesh.scale.setScalar(sc);
    slot.mat.color.setHex(spawned % 3 === 0 ? 0xff5c93 : (spawned % 2 === 0 ? 0xffd1e3 : 0xffc2d9));
    slot.mat.opacity = 0.95;
    slot.mesh.visible = true;
    slot.vel.set(Math.cos(ang) * spd, 2.4 + Math.random() * 2.8, Math.sin(ang) * spd);
    slot.rotVel.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9);
    slot.life = 0.72 + Math.random() * 0.32;
    slot.maxLife = slot.life;
  }
}

export function spawnSakuraShardAt(wx, wy, wz, id) {
  const A = SAKURA_SHARD_ASSETS;
  const sGroup = new THREE.Group();
  sGroup.position.set(wx, wy, wz);

  // 1. 離地 1.12m 懸浮的雙層立體發光五瓣櫻花（傾斜展示優美剪影）
  const blossomPivot = new THREE.Group();
  blossomPivot.position.set(0, 1.12, 0);

  const outerBlossom = new THREE.Mesh(A.outerBlossomGeo, A.outerPetalMat);
  const innerBlossom = new THREE.Mesh(A.innerBlossomGeo, A.innerPetalMat);
  innerBlossom.rotation.z = Math.PI / 5; // 錯開 36° 呈現雙層櫻花層次
  innerBlossom.position.z = 0.04;

  const pistil = new THREE.Mesh(A.pistilGeo, A.pistilMat);
  pistil.position.z = 0.07;

  const accentRing = new THREE.Mesh(A.accentRingGeo, A.accentRingMat);
  blossomPivot.add(outerBlossom, innerBlossom, pistil, accentRing);

  // 2. 碎片正下方地面柔和發光櫻花圓環（清爽粉白／淺青色調）
  const groundRing = new THREE.Mesh(A.groundDiscGeo, A.groundDiscMat);
  groundRing.position.y = 0.06;
  const groundRim = new THREE.Mesh(A.groundRimGeo, A.groundRimMat);
  groundRim.position.y = 0.08;

  // 3. 細緻半透明向上漸淡的櫻花粉色垂直光柱（遠距一眼辨識）
  const lightBeam = new THREE.Mesh(A.beamGeo, A.beamMat);
  lightBeam.position.y = 0.05;

  sGroup.add(blossomPivot, groundRing, groundRim, lightBeam);
  sGroup.traverse(obj => {
    obj.castShadow = false;
    obj.receiveShadow = false;
  });
  scene.add(sGroup);

  const shard = {
    id,
    group: sGroup,
    petalGem: blossomPivot,
    innerBlossom,
    halo: groundRing,
    groundRim,
    lightBeam,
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
  const climbables = [];
  const chunkCrystals = [];
  const chunkFountains = [];
  const chunkAnimated = [];
  const chunkCoverWalls = [];
  const baseGx = cx * 3 - 1;
  const baseGz = cz * 3 - 1;
  const themeIdx = currentThemeIndex;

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
          // 僅在可通行地板格鋪設上層格線磚與正下方不透明厚底板，空洞格保持透明深淵絕不遮蓋
          const tile = new THREE.Mesh(cellGeo, sharedMaterials.walkway);
          tile.position.set(wx, info.floorY - 0.12, wz);
          tile.receiveShadow = true;
          group.add(tile);

          const baseTile = new THREE.Mesh(cellBaseGeo, underFloorMat);
          baseTile.position.set(wx, info.floorY - 0.42, wz);
          baseTile.receiveShadow = true;
          group.add(baseTile);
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
          const propThreshold = IS_MOBILE_TOUCH ? 0.71 : 0.62;
          if (rng > propThreshold) {
            const propRng = hash2D(gx * 2.3 + themeIdx * 7.1, gz * 4.1 + themeIdx * 3.3);
            const prevObsLen = obstacles.length;
            group.add(createThemedPlatformProp(themeIdx, wx, surfY, wz, propRng, obstacles, climbables, chunkAnimated));
            // 將此區塊新增的實體障礙柱／大型掩體同步登錄至快取掩體陣列 coverWalls
            for (let oi = prevObsLen; oi < obstacles.length; oi++) {
              const ob = obstacles[oi];
              const hx = ob.type === 'box' ? ob.hw : ob.r;
              const hz = ob.type === 'box' ? ob.hd : ob.r;
              const cwObj = {
                minX: ob.x - hx, maxX: ob.x + hx,
                minY: surfY, maxY: surfY + 2.85,
                minZ: ob.z - hz, maxZ: ob.z + hz,
                isBarrier: false,
                wallMesh: null,
                flashTimer: 0
              };
              coverWalls.push(cwObj);
              chunkCoverWalls.push(cwObj);
            }
          } else if (rng > 0.50) {
            const rotY = rng > 0.56 ? 0 : Math.PI / 2;
            const wallW = 4.0, wallH = 1.85, wallD = 0.18;
            const wallMesh = new THREE.Mesh(sharedBarrierWallGeo, sharedMaterials.barrierFill);
            wallMesh.position.set(wx, surfY + wallH / 2, wz);
            wallMesh.rotation.y = rotY;
            const edges = new THREE.LineSegments(sharedBarrierWallEdgesGeo, sharedMaterials.barrierEdge);
            wallMesh.add(edges);
            group.add(wallMesh);
            const hw = rotY === 0 ? wallW / 2 : wallD / 2;
            const hd = rotY === 0 ? wallD / 2 : wallW / 2;
            obstacles.push({
              type: 'box',
              x: wx, z: wz,
              hw,
              hd
            });
            // 半透明電子矮牆登錄至 coverWalls（附帶 wallMesh 供飛彈命中時局部瞬閃 0.15s）
            const cwObj = {
              minX: wx - hw, maxX: wx + hw,
              minY: surfY, maxY: surfY + wallH + 0.12,
              minZ: wz - hd, maxZ: wz + hd,
              isBarrier: true,
              wallMesh,
              flashTimer: 0
            };
            coverWalls.push(cwObj);
            chunkCoverWalls.push(cwObj);
          }
        }
      } else if (info.isInteriorVoid) {
        // 房間內部空洞坑洞：保持透明深淵視野並加上全息電子警戒框線與深淵數據波紋
        group.add(createVoidHazardCell(wx, info.floorY, wz));
      } else {
        // 平台外圍淵谷裝飾（行動版適度減量 50% 非關鍵背景裝飾，維持換區 60 FPS）
        const decoRoll = hash2D(gx + 19, gz + 23);
        const baseY = currentStageFloorY - 2.6 + (hash2D(gx, gz) - 0.5) * 2.2;
        if (decoRoll > (IS_MOBILE_TOUCH ? 0.78 : 0.58)) {
          group.add(createThemedValleyProp(themeIdx, wx, baseY, wz, decoRoll, chunkCrystals));
        }
      }
    }
  }

  scene.add(group);
  activeChunks.set(key, { group, obstacles, climbables, chunkCrystals, chunkFountains, chunkAnimated, chunkCoverWalls });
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
  const pendingToBuild = [];
  for (let dx = -CONFIG.VIEW_CHUNKS; dx <= CONFIG.VIEW_CHUNKS; dx++) {
    for (let dz = -CONFIG.VIEW_CHUNKS; dz <= CONFIG.VIEW_CHUNKS; dz++) {
      const cx = centerCx + dx;
      const cz = centerCz + dz;
      const key = `${cx},${cz}`;
      needed.add(key);
      if (!activeChunks.has(key)) {
        pendingToBuild.push({ cx, cz, distSq: dx * dx + dz * dz });
      }
    }
  }
  if (pendingToBuild.length > 0) {
    if (IS_MOBILE_TOUCH && activeChunks.size > 0) {
      // 行動版換區串流建置：優先生成玩家腳下最近的 1 個區塊，避免同幀建置多區塊造成 60→40 FPS 掉幀
      pendingToBuild.sort((a, b) => a.distSq - b.distSq);
      const nextChunk = pendingToBuild[0];
      buildChunk(nextChunk.cx, nextChunk.cz, onChunkSpawnEnemies);
    } else {
      for (let i = 0; i < pendingToBuild.length; i++) {
        buildChunk(pendingToBuild[i].cx, pendingToBuild[i].cz, onChunkSpawnEnemies);
      }
    }
  }
  for (const [key, data] of activeChunks.entries()) {
    if (!needed.has(key)) {
      scene.remove(data.group);
      data.chunkCrystals.forEach(c => {
        scene.remove(c);
        const idx = floatingCrystals.indexOf(c);
        if (idx !== -1) floatingCrystals.splice(idx, 1);
      });
      if (data.chunkAnimated) {
        data.chunkAnimated.forEach(a => {
          const idx = animatedSceneProps.indexOf(a);
          if (idx !== -1) animatedSceneProps.splice(idx, 1);
        });
      }
      if (data.chunkFountains) {
        data.chunkFountains.forEach(f => {
          scene.remove(f.group);
          const idx = healingFountains.indexOf(f);
          if (idx !== -1) healingFountains.splice(idx, 1);
        });
      }
      if (data.chunkCoverWalls) {
        for (let ci = 0; ci < data.chunkCoverWalls.length; ci++) {
          const cw = data.chunkCoverWalls[ci];
          const idx = coverWalls.indexOf(cw);
          if (idx !== -1) coverWalls.splice(idx, 1);
          const fIdx = flashingCoverWalls.indexOf(cw);
          if (fIdx !== -1) flashingCoverWalls.splice(fIdx, 1);
        }
      }
      activeChunks.delete(key);
    }
  }

  if (palmArenaState.active) {
    skyDomeMesh.position.set(palmArenaState.centerX, palmArenaState.floorY + 18, palmArenaState.centerZ);
    lotusPerimeterGroup.position.set(
      palmArenaState.centerX,
      palmArenaState.floorY + (palmArenaState.cloudSeaOffsetY || -8.8) + 0.35,
      palmArenaState.centerZ
    );
    sakuraPetalField.position.set(palmArenaState.centerX, palmArenaState.floorY, palmArenaState.centerZ);
    return;
  }

  skyDomeMesh.position.set(playerX, currentStageFloorY + SKY_DOME_Y_OFFSET, playerZ);
  heelPropsGroup.position.set(playerX, currentStageFloorY + 6, playerZ);
  deepSeaSkyline.position.set(playerX, currentStageFloorY + 6, playerZ);
  coreTorsoPropsGroup.position.set(playerX, currentStageFloorY + 8, playerZ);
  bubbleField.position.set(playerX, currentStageFloorY, playerZ);
  sakuraPetalField.position.set(playerX, currentStageFloorY, playerZ);

  const activeReg = stageRegions.length > 0 ? stageRegions[stageRegions.length - 1] : null;
  if (activeReg) {
    const stageCx = ((activeReg.minGx + activeReg.maxGx) * 0.5) * CONFIG.CELL_SIZE;
    const stageCz = ((activeReg.minGz + activeReg.maxGz) * 0.5) * CONFIG.CELL_SIZE;
    lotusPerimeterGroup.position.set(stageCx, activeReg.floorY, stageCz);
  } else {
    lotusPerimeterGroup.position.set(0, currentStageFloorY, 0);
  }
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
// [7] 寶具專屬：兩階段半透明水龍捲控制器（npTornado）＋ 水面波紋與一文字斬擊物件池
// =========================================================================
export const npTornado = (() => {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  // 垂直水柱群組（前期可獨立隱藏，只露水面波紋讓梅爾特展示迴旋踢；爆發期再由下往上螺旋升起）
  const columnGroup = new THREE.Group();
  columnGroup.visible = false;
  group.add(columnGroup);

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: VFXTextures.waterTornado,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  });
  const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.55, 9.2, 28, 1, true), innerMat);
  innerWall.position.y = 4.6;

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    map: VFXTextures.waterTornado,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 2.15, 9.8, 28, 1, true), outerMat);
  outerWall.position.y = 4.9;

  const ribbonMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const ribbons = [];
  for (let r = 0; r < 3; r++) {
    const pts = [];
    for (let s = 0; s <= 24; s++) {
      const t = s / 24;
      const rad = 1.85 + t * 1.95;
      const ang = (r * Math.PI * 2 / 3) + t * Math.PI * 4.5;
      pts.push(new THREE.Vector3(Math.cos(ang) * rad, t * 9.5, Math.sin(ang) * rad));
    }
    const rMesh = new THREE.Mesh(
      createTaperedRibbonGeometry(pts, 0.34, 0.07, 24, 5, 1.5, 0.25),
      ribbonMat
    );
    columnGroup.add(rMesh);
    ribbons.push(rMesh);
  }
  columnGroup.add(innerWall, outerWall);

  // 地面雙層發光青藍水波環（漩渦初期與全程皆清晰可見）
  const foamBaseMat = new THREE.MeshBasicMaterial({
    color: 0x7cebff,
    map: VFXTextures.rippleRing,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const foamBase = new THREE.Mesh(new THREE.RingGeometry(0.45, 5.4, 36), foamBaseMat);
  foamBase.rotation.x = -Math.PI / 2;
  foamBase.position.y = 0.11;

  const foamOuterMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: VFXTextures.rippleRing,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const foamOuter = new THREE.Mesh(new THREE.RingGeometry(2.8, 7.6, 36), foamOuterMat);
  foamOuter.rotation.x = -Math.PI / 2;
  foamOuter.position.y = 0.08;

  group.add(foamBase, foamOuter);

  return {
    group,
    setVisible(v) {
      group.visible = v;
      if (!v) columnGroup.visible = false;
    },
    setPosition(pos) {
      const gy = getGroundHeightAt(pos.x, pos.z);
      group.position.set(pos.x, gy, pos.z);
    },
    update(dt, baseScale = 1.0, columnRiseRatio = 1.0) {
      if (!group.visible) return;
      const bs = Math.max(0.05, baseScale);
      foamBase.scale.set(bs, bs, 1);
      foamOuter.scale.set(bs * 1.04, bs * 1.04, 1);
      foamBase.rotation.z += dt * 4.2;
      foamOuter.rotation.z -= dt * 2.6;

      const rise = Math.max(0, Math.min(1, columnRiseRatio));
      if (rise <= 0.01) {
        columnGroup.visible = false;
      } else {
        columnGroup.visible = true;
        const radScale = (0.55 + rise * 0.52) * bs;
        const heightScale = Math.max(0.04, rise * 1.15);
        columnGroup.scale.set(radScale, heightScale, radScale);
        innerMat.opacity = 0.44 * rise;
        outerMat.opacity = 0.56 * rise;
        ribbonMat.opacity = 0.72 * rise;

        innerWall.rotation.y += dt * 6.8;
        outerWall.rotation.y -= dt * 9.0;
        for (let i = 0; i < ribbons.length; i++) {
          ribbons[i].rotation.y += dt * (i % 2 === 0 ? 7.8 : -6.2);
        }
        VFXTextures.waterTornado.offset.x += dt * 2.0;
        VFXTextures.waterTornado.offset.y -= dt * 2.8;
      }
    }
  };
})();

// --- 寶具專屬：同心圓發光青藍地面水波紋物件池（準備與終結蓄力專用，無動態光源） ---
const NP_WATER_RIPPLE_POOL_SIZE = 6;
const _npWaterRingGeo = new THREE.RingGeometry(0.68, 1.0, 32);
const _npWaterMirrorGeo = new THREE.CircleGeometry(1.0, 28);
const npWaterRipplePool = [];
for (let i = 0; i < NP_WATER_RIPPLE_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const mirrorMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: VFXTextures.glowOrb,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mirrorDisc = new THREE.Mesh(_npWaterMirrorGeo, mirrorMat);
  mirrorDisc.rotation.x = -Math.PI / 2;
  mirrorDisc.position.y = 0.06;
  grp.add(mirrorDisc);

  const rings = [];
  for (let r = 0; r < 3; r++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: r === 0 ? 0xe0f7ff : (r === 1 ? 0x7df9ff : 0x38bdf8),
      map: VFXTextures.rippleRing,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const rMesh = new THREE.Mesh(_npWaterRingGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = 0.09 + r * 0.015;
    grp.add(rMesh);
    rings.push({ mesh: rMesh, mat: rMat, delay: r * 0.16 });
  }
  scene.add(grp);
  npWaterRipplePool.push({
    active: false,
    age: 0,
    dur: 1.0,
    maxRadius: 5.0,
    group: grp,
    mirrorDisc,
    mirrorMat,
    rings
  });
}

export function spawnNpWaterMirrorRipple(pos, maxRadius = 5.2, dur = 1.05) {
  let slot = npWaterRipplePool[0];
  let oldest = -1;
  for (let i = 0; i < NP_WATER_RIPPLE_POOL_SIZE; i++) {
    if (!npWaterRipplePool[i].active) { slot = npWaterRipplePool[i]; break; }
    if (npWaterRipplePool[i].age > oldest) { oldest = npWaterRipplePool[i].age; slot = npWaterRipplePool[i]; }
  }
  const gy = getGroundHeightAt(pos.x, pos.z);
  slot.active = true;
  slot.age = 0;
  slot.dur = dur;
  slot.maxRadius = maxRadius;
  slot.group.position.set(pos.x, gy, pos.z);
  slot.group.visible = true;
  slot.mirrorDisc.scale.set(0.3, 0.3, 1);
  slot.mirrorMat.opacity = 0.28;
  for (let r = 0; r < slot.rings.length; r++) {
    slot.rings[r].mesh.scale.set(0.25, 0.25, 1);
    slot.rings[r].mat.opacity = 0;
  }
}

// --- 寶具終結技專屬：極亮青白色橫向一文字斬擊光閃物件池（零 PointLight） ---
const _npCrossFlashTex = (() => {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  const gx = ctx.createLinearGradient(0, 0, 256, 0);
  gx.addColorStop(0.0, 'rgba(56,189,248,0)');
  gx.addColorStop(0.18, 'rgba(125,249,255,0.65)');
  gx.addColorStop(0.5, 'rgba(255,255,255,1)');
  gx.addColorStop(0.82, 'rgba(125,249,255,0.65)');
  gx.addColorStop(1.0, 'rgba(56,189,248,0)');
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, 256, 64);

  ctx.globalCompositeOperation = 'destination-in';
  const gy = ctx.createLinearGradient(0, 0, 0, 64);
  gy.addColorStop(0.0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.34, 'rgba(0,0,0,0.65)');
  gy.addColorStop(0.5, 'rgba(0,0,0,1)');
  gy.addColorStop(0.66, 'rgba(0,0,0,0.65)');
  gy.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, 256, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
})();

const NP_CROSS_FLASH_POOL_SIZE = 3;
const _npFlashOuterGeo = new THREE.PlaneGeometry(18.5, 0.92);
const _npFlashCoreGeo = new THREE.PlaneGeometry(16.5, 0.28);
const _npFlashVertGeo = new THREE.PlaneGeometry(0.44, 6.4);
const npCrossFlashPool = [];
for (let i = 0; i < NP_CROSS_FLASH_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x7df9ff,
    map: _npCrossFlashTex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: _npCrossFlashTex,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const vertMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    map: _npCrossFlashTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  // 雙十字交錯平面，確保任何俯仰視角下都維持銳利一文字光帶
  const hBeamA = new THREE.Mesh(_npFlashOuterGeo, outerMat);
  const hBeamB = new THREE.Mesh(_npFlashOuterGeo, outerMat);
  hBeamB.rotation.x = Math.PI * 0.5;

  const cBeamA = new THREE.Mesh(_npFlashCoreGeo, coreMat);
  const cBeamB = new THREE.Mesh(_npFlashCoreGeo, coreMat);
  cBeamB.rotation.x = Math.PI * 0.5;

  const vBeam = new THREE.Mesh(_npFlashVertGeo, vertMat);
  vBeam.rotation.z = Math.PI * 0.5; // 使用橫向漸層貼圖轉 90° 成垂直尖銳光柱
  vBeam.scale.set(0.35, 1.0, 1);

  const starMat = new THREE.SpriteMaterial({
    map: VFXTextures.crossGlint,
    color: 0xffffff,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const starSprite = new THREE.Sprite(starMat);
  starSprite.scale.set(7.5, 7.5, 1);

  const beamPivot = new THREE.Group();
  beamPivot.add(hBeamA, hBeamB, cBeamA, cBeamB, vBeam);
  grp.add(beamPivot, starSprite);
  scene.add(grp);

  npCrossFlashPool.push({
    active: false,
    age: 0,
    dur: 0.56,
    group: grp,
    beamPivot,
    outerMat,
    coreMat,
    vertMat,
    starSprite,
    starMat
  });
}

export function spawnNpHorizontalCrossFlash(pos, yaw = 0) {
  let slot = npCrossFlashPool[0];
  for (let i = 0; i < NP_CROSS_FLASH_POOL_SIZE; i++) {
    if (!npCrossFlashPool[i].active) { slot = npCrossFlashPool[i]; break; }
  }
  slot.active = true;
  slot.age = 0;
  slot.dur = 0.56;
  slot.group.position.copy(pos);
  // 橫向一文字垂直於角色朝向（從畫面左到右俐落橫劈）
  slot.group.rotation.set(0, yaw, 0);
  slot.beamPivot.scale.set(0.22, 1.65, 1.65);
  slot.outerMat.opacity = 1.0;
  slot.coreMat.opacity = 1.0;
  slot.vertMat.opacity = 0.92;
  slot.starMat.opacity = 1.0;
  slot.starSprite.scale.set(8.6, 8.6, 1);
  slot.group.visible = true;
}

// --- 靈基 1 Q 反擊下劈 & 飛踢落地專用：裂地光紋物件池（共用 Geometry/Texture，零 PointLight） ---
const _groundCrackTex = (() => {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const cx = 128, cy = 128;
  // 中心衝擊輝光
  const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 118);
  rg.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  rg.addColorStop(0.22, 'rgba(186,230,253,0.65)');
  rg.addColorStop(0.55, 'rgba(56,189,248,0.18)');
  rg.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, 256, 256);

  // 10 條放射狀鋸齒裂紋與分岔
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const baseAng = (i / 10) * Math.PI * 2 + (i % 2) * 0.14;
    let x = cx, y = cy;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = i % 2 === 0 ? 4.2 : 2.6;
    const segs = 5;
    for (let s = 1; s <= segs; s++) {
      const r = (s / segs) * (92 + (i % 3) * 14);
      const jitter = ((i * 7 + s * 13) % 11 - 5) * 0.045;
      x = cx + Math.cos(baseAng + jitter) * r;
      y = cy + Math.sin(baseAng + jitter) * r;
      ctx.lineTo(x, y);
      if (s === 3) {
        const bx = x + Math.cos(baseAng + 0.55) * 26;
        const by = y + Math.sin(baseAng + 0.55) * 26;
        ctx.moveTo(x, y);
        ctx.lineTo(bx, by);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
})();

const GROUND_CRACK_POOL_SIZE = 4;
const _groundCrackGeo = new THREE.PlaneGeometry(7.2, 7.2);
const _groundCrackRingGeo = new THREE.RingGeometry(0.65, 3.6, 28);
const groundCrackPool = [];
for (let i = 0; i < GROUND_CRACK_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const crackMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    map: _groundCrackTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const crackMesh = new THREE.Mesh(_groundCrackGeo, crackMat);
  crackMesh.rotation.x = -Math.PI / 2;
  crackMesh.position.y = 0.08;

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x7c3aed,
    map: VFXTextures.rippleRing,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const ringMesh = new THREE.Mesh(_groundCrackRingGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.11;

  grp.add(crackMesh, ringMesh);
  scene.add(grp);
  groundCrackPool.push({
    active: false,
    age: 0,
    dur: 1.15,
    baseScale: 1.0,
    group: grp,
    crackMesh,
    crackMat,
    ringMesh,
    ringMat
  });
}

export function spawnGroundCrackVFX(pos, primaryColor = 0x38bdf8, secondaryColor = 0x7c3aed, scale = 1.0) {
  let slot = groundCrackPool[0];
  let oldest = -1;
  for (let i = 0; i < GROUND_CRACK_POOL_SIZE; i++) {
    if (!groundCrackPool[i].active) { slot = groundCrackPool[i]; break; }
    if (groundCrackPool[i].age > oldest) { oldest = groundCrackPool[i].age; slot = groundCrackPool[i]; }
  }
  const gy = getGroundHeightAt(pos.x, pos.z);
  slot.active = true;
  slot.age = 0;
  slot.dur = 1.15;
  slot.baseScale = scale;
  slot.group.position.set(pos.x, gy, pos.z);
  slot.crackMesh.rotation.z = Math.random() * Math.PI * 2;
  slot.crackMat.color.setHex(primaryColor);
  slot.crackMat.opacity = 1.0;
  slot.ringMat.color.setHex(secondaryColor);
  slot.ringMat.opacity = 0.92;
  slot.crackMesh.scale.set(0.35 * scale, 0.35 * scale, 1);
  slot.ringMesh.scale.set(0.25 * scale, 0.25 * scale, 1);
  slot.group.visible = true;
}

// --- 靈基 3 R 四連穿梭踢 & 閃避後空翻專用：銳利斜向刀光殘影物件池（零 PointLight） ---
const _diagSlashArcTex = (() => {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 192, 192);
  ctx.save();
  ctx.translate(96, 96);
  // 繪製外緣極亮白、內緣柔青的月牙刀氣弧線
  for (let pass = 0; pass < 3; pass++) {
    ctx.beginPath();
    const rOuter = 82 - pass * 5;
    const rInner = 64 - pass * 7;
    ctx.arc(0, 0, rOuter, -Math.PI * 0.62, Math.PI * 0.42, false);
    ctx.arc(-8, 4, rInner, Math.PI * 0.42, -Math.PI * 0.62, true);
    ctx.closePath();
    const g = ctx.createLinearGradient(-80, -60, 80, 70);
    g.addColorStop(0.0, 'rgba(56,189,248,0)');
    g.addColorStop(0.35, pass === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(186,230,253,0.55)');
    g.addColorStop(0.75, pass === 0 ? 'rgba(224,242,254,1)' : 'rgba(125,249,255,0.45)');
    g.addColorStop(1.0, 'rgba(56,189,248,0)');
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
})();

const DIAG_SLASH_POOL_SIZE = 10;
const _diagSlashGeo = new THREE.PlaneGeometry(3.9, 3.9);
const diagSlashPool = [];
for (let i = 0; i < DIAG_SLASH_POOL_SIZE; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    map: _diagSlashArcTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(_diagSlashGeo, mat);
  mesh.visible = false;
  scene.add(mesh);
  diagSlashPool.push({
    active: false,
    age: 0,
    dur: 0.34,
    baseScale: 1.0,
    spinDir: 1,
    mesh,
    mat
  });
}

export function spawnDiagonalSlashTrail(pos, yaw = 0, pitch = 0, roll = 0.45, colorHex = 0xe0f7ff, scale = 1.0) {
  let slot = diagSlashPool[0];
  let oldest = -1;
  for (let i = 0; i < DIAG_SLASH_POOL_SIZE; i++) {
    if (!diagSlashPool[i].active) { slot = diagSlashPool[i]; break; }
    if (diagSlashPool[i].age > oldest) { oldest = diagSlashPool[i].age; slot = diagSlashPool[i]; }
  }
  slot.active = true;
  slot.age = 0;
  slot.dur = 0.34;
  slot.baseScale = scale;
  slot.spinDir = roll >= 0 ? 1 : -1;
  slot.mesh.position.copy(pos);
  slot.mesh.rotation.order = 'YXZ';
  slot.mesh.rotation.set(Math.PI * 0.5 + pitch, yaw, roll);
  slot.mat.color.setHex(colorHex);
  slot.mat.opacity = 0.98;
  slot.mesh.scale.set(0.75 * scale, 0.75 * scale, 1);
  slot.mesh.visible = true;
}

// =========================================================================
// [8] 多層複合特效生成器（物件池 + 全域共用 Geometry/Material + 粒子上限控制）
// =========================================================================
const activeVFX = [];
const enemyProjectiles = [];
const enemyBeams = [];
const blackHoles = [];

const slashArcGeo = createPolarArcGeometry(0.85, 2.25, -Math.PI * 0.48, Math.PI * 0.96, 20);
const ripplePlaneGeo = new THREE.PlaneGeometry(2.6, 2.6);
const sparkNeedleGeo = new THREE.OctahedronGeometry(0.055, 0);
sparkNeedleGeo.scale(0.65, 3.6, 0.65);
const orbGeo = new THREE.SphereGeometry(0.26, 10, 8);
const orbShellGeo = new THREE.TorusGeometry(0.38, 0.045, 5, 12);
const domeGeo = new THREE.SphereGeometry(1.0, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
const debrisChunkGeo = new THREE.DodecahedronGeometry(0.28, 0);

// 單位長度（len=1）共用櫻砲光束幾何體（縮放 Z 軸即可零配置復用）
const sakuraBeamOuterGeo = new THREE.CylinderGeometry(0.32, 0.52, 1.0, 10, 1, true);
sakuraBeamOuterGeo.translate(0, 0.5, 0);
sakuraBeamOuterGeo.rotateX(Math.PI / 2);
const sakuraBeamMidGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.0, 8, 1, true);
sakuraBeamMidGeo.translate(0, 0.5, 0);
sakuraBeamMidGeo.rotateX(Math.PI / 2);
const sakuraBeamCoreGeo = new THREE.CylinderGeometry(0.08, 0.13, 1.0, 8);
sakuraBeamCoreGeo.translate(0, 0.5, 0);
sakuraBeamCoreGeo.rotateX(Math.PI / 2);

// 模組級暫存向量（零每幀 new Vector3 配置）
const _vfxTmpDir = new THREE.Vector3();
const _vfxTmpVec = new THREE.Vector3();
const _vfxNozzlePos = new THREE.Vector3();
const _vfxSplitOrigin = new THREE.Vector3();
const _vfxSubTarget = new THREE.Vector3();
const _vfxHeadTarget = new THREE.Vector3();

// 1. 火花粒子物件池（上限 140 顆，零配置回收重用）
const SPARK_POOL_SIZE = 140;
const sparkPool = [];
for (let i = 0; i < SPARK_POOL_SIZE; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x5ce1e6,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(sparkNeedleGeo, mat);
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);
  sparkPool.push({ active: false, mesh, mat, vel: new THREE.Vector3(), life: 0, maxLife: 0.45 });
}

// 2. 衝擊波物件池（上限 28 圈，共用 ripplePlaneGeo）
const SHOCK_POOL_SIZE = 28;
const shockPool = [];
for (let i = 0; i < SHOCK_POOL_SIZE; i++) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x8b5cf6,
    map: VFXTextures.rippleRing,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(ripplePlaneGeo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  scene.add(mesh);
  shockPool.push({ active: false, mesh, mat, maxScale: 1, life: 0, maxLife: 0.48 });
}

// 3. 高濃度霧氣物件池（上限 22 朵，防止退場／復活爆光大量半透明 Overdraw 拖垮 GPU）
const MIST_POOL_SIZE = 22;
const mistPool = [];
for (let i = 0; i < MIST_POOL_SIZE; i++) {
  const mat = new THREE.SpriteMaterial({
    map: VFXTextures.denseMist,
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.78,
    blending: THREE.NormalBlending,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.visible = false;
  scene.add(sprite);
  mistPool.push({ active: false, sprite, mat, vel: new THREE.Vector3(), baseOpacity: 0.78, life: 0, maxLife: 1.0 });
}

// 4. 敵人彈幕光彈物件池（上限 36 顆，徹底消除連射光彈 Geometry/Material 洩漏）
const ORB_POOL_SIZE = 36;
const demonOrbPool = [];
for (let i = 0; i < ORB_POOL_SIZE; i++) {
  const group = new THREE.Group();
  group.visible = false;
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xf4a6c5 });
  const shellMat = new THREE.MeshBasicMaterial({
    color: 0x9b2c8e,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const coronaMat = new THREE.SpriteMaterial({
    map: VFXTextures.orbCorona,
    color: 0x9b2c8e,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const core = new THREE.Mesh(orbGeo, coreMat);
  const shell = new THREE.Mesh(orbShellGeo, shellMat);
  const corona = new THREE.Sprite(coronaMat);
  corona.scale.set(1.55, 1.55, 1);
  core.castShadow = false; core.receiveShadow = false;
  shell.castShadow = false; shell.receiveShadow = false;
  group.add(core, shell, corona);
  scene.add(group);
  demonOrbPool.push({
    active: false,
    group,
    coreMat,
    shell,
    shellMat,
    coronaMat,
    vel: new THREE.Vector3(),
    damage: 0,
    isSplitParent: false,
    splitTimer: 0,
    trailTimer: 0,
    life: 0
  });
}

// 5. Sakura Bot 重砲雷射光束物件池（上限 4 道，單位長度縮放零配置重用）
const SAKURA_BEAM_POOL_SIZE = 4;
const sakuraBeamPool = [];
for (let i = 0; i < SAKURA_BEAM_POOL_SIZE; i++) {
  const group = new THREE.Group();
  group.visible = false;
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x9b2c8e,
    map: VFXTextures.scrollingPlasma,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const midMat = new THREE.MeshBasicMaterial({
    color: 0xf4a6c5,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff5fa,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  group.add(
    new THREE.Mesh(sakuraBeamOuterGeo, outerMat),
    new THREE.Mesh(sakuraBeamMidGeo, midMat),
    new THREE.Mesh(sakuraBeamCoreGeo, coreMat)
  );
  scene.add(group);
  sakuraBeamPool.push({
    active: false,
    group,
    materials: [outerMat, midMat, coreMat],
    len: 1.0,
    life: 0,
    maxLife: 0.46
  });
}

// 碎石塊共用輕量材質（避免每次砸地建 14 個 MeshStandardMaterial）
const sharedDebrisMat = new THREE.MeshLambertMaterial({
  color: 0x2a1f36,
  emissive: 0x6b2158,
  emissiveIntensity: 0.45
});

// =========================================================================
// [8.5] Sakura Hand 專用共用物件池（補血連線、友軍護盾光環、花瓣泥沼緩速結界）
// =========================================================================
function createSakuraDebuffZoneTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);
  ctx.translate(cx, cy);

  // 柔和紫紅電子泥沼底
  const bg = ctx.createRadialGradient(0, 0, 12, 0, 0, 122);
  bg.addColorStop(0.0, 'rgba(158, 40, 94, 0.42)');
  bg.addColorStop(0.55, 'rgba(232, 106, 156, 0.24)');
  bg.addColorStop(0.88, 'rgba(255, 194, 217, 0.42)');
  bg.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, 124, 0, Math.PI * 2);
  ctx.fill();

  // 外環賽博刻度與雙圈光環
  ctx.strokeStyle = '#FFD1E3';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#E86A9C';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 102, 0, Math.PI * 2);
  ctx.stroke();

  // 五瓣幾何折面櫻花紋章
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.strokeStyle = '#FFC2D9';
    ctx.fillStyle = 'rgba(214, 69, 122, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(24, -64);
    ctx.lineTo(0, -100);
    ctx.lineTo(-24, -64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 刻度光線
    ctx.strokeStyle = '#FFD1E3';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -102);
    ctx.lineTo(0, -118);
    ctx.stroke();
    ctx.restore();
  }

  // 中心電子圓環
  ctx.strokeStyle = '#FFD1E3';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sakuraDebuffZoneTex = createSakuraDebuffZoneTexture();

// 6. 櫻脈共振補血連線池（上限 6 條，單位長度縮放零配置）
const tetherOuterGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 8, 1, true);
tetherOuterGeo.translate(0, 0.5, 0);
tetherOuterGeo.rotateX(Math.PI / 2);
const tetherCoreGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.0, 6);
tetherCoreGeo.translate(0, 0.5, 0);
tetherCoreGeo.rotateX(Math.PI / 2);

const SUPPORT_TETHER_POOL_SIZE = 6;
const supportTetherPool = [];
for (let i = 0; i < SUPPORT_TETHER_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xe86a9c,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffd1e3,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  grp.add(new THREE.Mesh(tetherOuterGeo, outerMat), new THREE.Mesh(tetherCoreGeo, coreMat));
  scene.add(grp);
  supportTetherPool.push({
    active: false,
    group: grp,
    outerMat,
    coreMat,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    targetEnemy: null,
    life: 0,
    maxLife: 1.05
  });
}

// 7. 友軍護盾／攻防強化粉紅光環池（上限 8 組）
const allyHaloTorusGeo = new THREE.TorusGeometry(1.18, 0.055, 6, 18);
allyHaloTorusGeo.rotateX(Math.PI / 2);
const allyHaloRingGeo = new THREE.RingGeometry(0.92, 1.30, 18);
allyHaloRingGeo.rotateX(-Math.PI / 2);

const ALLY_HALO_POOL_SIZE = 8;
const allyBuffHaloPool = [];
for (let i = 0; i < ALLY_HALO_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const torusMat = new THREE.MeshBasicMaterial({
    color: 0xffd1e3,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe86a9c,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const torusMesh = new THREE.Mesh(allyHaloTorusGeo, torusMat);
  torusMesh.position.y = 1.15;
  const ringMesh = new THREE.Mesh(allyHaloRingGeo, ringMat);
  ringMesh.position.y = 0.14;
  grp.add(torusMesh, ringMesh);
  scene.add(grp);
  allyBuffHaloPool.push({
    active: false,
    group: grp,
    torusMesh,
    ringMesh,
    torusMat,
    ringMat,
    targetEnemy: null,
    life: 0
  });
}

// 8. 花瓣泥沼（櫻花電子緩速結界）＆ Floor 3 魔神柱「蝕毒領域」共用物件池（上限 7 座）
const poisonPoolTex = (() => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const cx = 128, cy = 128;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 122);
  grad.addColorStop(0.0, 'rgba(94, 255, 176, 0.85)');
  grad.addColorStop(0.42, 'rgba(16, 185, 129, 0.58)');
  grad.addColorStop(0.78, 'rgba(6, 95, 70, 0.36)');
  grad.addColorStop(0.95, 'rgba(94, 255, 176, 0.72)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 255, 220, 0.65)';
  ctx.lineWidth = 2.5;
  for (let r = 34; r <= 104; r += 34) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(209, 250, 229, 0.78)';
  const bubbles = [[92, 82, 8], [168, 96, 6], [110, 166, 9], [164, 158, 7], [78, 138, 5], [136, 72, 6]];
  for (let i = 0; i < bubbles.length; i++) {
    ctx.beginPath();
    ctx.arc(bubbles[i][0], bubbles[i][1], bubbles[i][2], 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

const debuffDiscGeo = new THREE.PlaneGeometry(7.0, 7.0);
debuffDiscGeo.rotateX(-Math.PI / 2);
const debuffInnerGeo = new THREE.RingGeometry(1.05, 2.25, 10);
debuffInnerGeo.rotateX(-Math.PI / 2);
const debuffRimGeo = new THREE.RingGeometry(3.34, 3.54, 28);
debuffRimGeo.rotateX(-Math.PI / 2);

const DEBUFF_ZONE_POOL_SIZE = 7;
const debuffZonePool = [];
let playerInsideDebuffZone = false;

for (let i = 0; i < DEBUFF_ZONE_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const discMat = new THREE.MeshBasicMaterial({
    map: sakuraDebuffZoneTex,
    color: 0xffc2d9,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0x9e285e,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0xffd1e3,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const discMesh = new THREE.Mesh(debuffDiscGeo, discMat);
  const innerMesh = new THREE.Mesh(debuffInnerGeo, innerMat);
  innerMesh.position.y = 0.02;
  const rimMesh = new THREE.Mesh(debuffRimGeo, rimMat);
  rimMesh.position.y = 0.03;
  grp.add(discMesh, innerMesh, rimMesh);
  scene.add(grp);
  debuffZonePool.push({
    active: false,
    group: grp,
    discMesh,
    innerMesh,
    rimMesh,
    discMat,
    innerMat,
    rimMat,
    sparkColor: 0xe86a9c,
    pos: new THREE.Vector3(),
    radius: 3.5,
    dps: 20,
    tickTimer: 0,
    life: 0,
    maxLife: 6.0
  });
}

export function isPlayerInDebuffZone() {
  return playerInsideDebuffZone;
}

export function spawnSupportTether(startPos, targetEnemyOrPos, duration = 1.05) {
  let slot = null;
  for (let i = 0; i < SUPPORT_TETHER_POOL_SIZE; i++) {
    if (!supportTetherPool[i].active) { slot = supportTetherPool[i]; break; }
  }
  if (!slot) slot = supportTetherPool[0];

  slot.active = true;
  slot.life = duration;
  slot.maxLife = duration;
  slot.startPos.copy(startPos);
  if (targetEnemyOrPos && targetEnemyOrPos.group) {
    slot.targetEnemy = targetEnemyOrPos;
    slot.endPos.copy(targetEnemyOrPos.group.position).setY(targetEnemyOrPos.group.position.y + 1.25);
  } else {
    slot.targetEnemy = null;
    slot.endPos.copy(targetEnemyOrPos);
  }
  const len = Math.max(0.2, slot.startPos.distanceTo(slot.endPos));
  slot.group.position.copy(slot.startPos);
  slot.group.lookAt(slot.endPos);
  slot.group.scale.set(1, 1, len);
  slot.outerMat.opacity = 0.85;
  slot.coreMat.opacity = 0.96;
  slot.group.visible = true;
}

export function attachSupportBuffHalo(enemyObj, duration = 10.0) {
  if (!enemyObj || !enemyObj.group) return;
  enemyObj.supportBuffTimer = Math.max(enemyObj.supportBuffTimer || 0, duration);

  // 若該單位已掛載光環則直接延長時間
  for (let i = 0; i < ALLY_HALO_POOL_SIZE; i++) {
    if (allyBuffHaloPool[i].active && allyBuffHaloPool[i].targetEnemy === enemyObj) {
      allyBuffHaloPool[i].life = Math.max(allyBuffHaloPool[i].life, duration);
      return;
    }
  }
  let slot = null;
  for (let i = 0; i < ALLY_HALO_POOL_SIZE; i++) {
    if (!allyBuffHaloPool[i].active) { slot = allyBuffHaloPool[i]; break; }
  }
  if (!slot) slot = allyBuffHaloPool[0];
  slot.active = true;
  slot.targetEnemy = enemyObj;
  slot.life = duration;
  slot.group.position.copy(enemyObj.group.position);
  slot.group.visible = true;
}

export function spawnSakuraDebuffZone(pos, radius = 3.5, duration = 6.0, dps = 20) {
  let slot = null;
  let oldest = debuffZonePool[0];
  for (let i = 0; i < DEBUFF_ZONE_POOL_SIZE; i++) {
    if (!debuffZonePool[i].active) { slot = debuffZonePool[i]; break; }
    if (debuffZonePool[i].life < oldest.life) oldest = debuffZonePool[i];
  }
  if (!slot) slot = oldest;

  const gy = getGroundHeightAt(pos.x, pos.z);
  slot.active = true;
  slot.pos.set(pos.x, gy, pos.z);
  slot.radius = radius;
  slot.dps = dps;
  slot.tickTimer = 0.35;
  slot.life = duration;
  slot.maxLife = duration;
  slot.sparkColor = 0xe86a9c;
  slot.discMat.map = sakuraDebuffZoneTex;
  slot.discMat.color.setHex(0xffc2d9);
  slot.innerMat.color.setHex(0x9e285e);
  slot.rimMat.color.setHex(0xffd1e3);
  slot.discMat.needsUpdate = true;
  const sc = radius / 3.5;
  slot.group.position.set(pos.x, gy + 0.09, pos.z);
  slot.group.scale.set(sc, 1, sc);
  slot.discMat.opacity = 0.86;
  slot.innerMat.opacity = 0.48;
  slot.rimMat.opacity = 0.85;
  slot.group.visible = true;

  spawnShockwave(slot.pos, 0xe86a9c, radius * 2.1, 0.52);
  _vfxTmpVec.set(pos.x, gy + 0.3, pos.z);
  spawnSparks(_vfxTmpVec, 10, 0xffd1e3, 6.2, 4.0);
}

// Floor 3 魔神柱專屬：〈蝕毒領域〉青綠色毒沼（複用 debuffZonePool，踩入持續傷害＋緩速）
export function spawnPoisonPoolZone(pos, radius = 3.2, duration = 5.0, dps = 18) {
  let slot = null;
  let oldest = debuffZonePool[0];
  for (let i = 0; i < DEBUFF_ZONE_POOL_SIZE; i++) {
    if (!debuffZonePool[i].active) { slot = debuffZonePool[i]; break; }
    if (debuffZonePool[i].life < oldest.life) oldest = debuffZonePool[i];
  }
  if (!slot) slot = oldest;

  const gy = getGroundHeightAt(pos.x, pos.z);
  slot.active = true;
  slot.pos.set(pos.x, gy, pos.z);
  slot.radius = radius;
  slot.dps = dps;
  slot.tickTimer = 0.35;
  slot.life = duration;
  slot.maxLife = duration;
  slot.sparkColor = 0x5effb0;
  slot.discMat.map = poisonPoolTex;
  slot.discMat.color.setHex(0x5effb0);
  slot.innerMat.color.setHex(0x10b981);
  slot.rimMat.color.setHex(0x86efac);
  slot.discMat.needsUpdate = true;
  const sc = radius / 3.5;
  slot.group.position.set(pos.x, gy + 0.10, pos.z);
  slot.group.scale.set(sc, 1, sc);
  slot.discMat.opacity = 0.86;
  slot.innerMat.opacity = 0.52;
  slot.rimMat.opacity = 0.90;
  slot.group.visible = true;

  spawnShockwave(slot.pos, 0x5effb0, radius * 2.0, 0.48);
  _vfxTmpVec.set(pos.x, gy + 0.3, pos.z);
  spawnSparks(_vfxTmpVec, 8, 0x5effb0, 5.2, 3.6);
}

// =========================================================================
// [8.55] Floor 1~6 魔神柱專屬招式共用物件池（擴散衝擊環 ＋ 旋轉掃射雷射，零 PointLight）
// =========================================================================
const pillarShockRingFlatGeo = new THREE.RingGeometry(0.84, 1.0, 48);
pillarShockRingFlatGeo.rotateX(-Math.PI / 2);
const pillarShockRingTorusGeo = new THREE.TorusGeometry(0.92, 0.068, 8, 48);
pillarShockRingTorusGeo.rotateX(Math.PI / 2);

const PILLAR_SHOCK_RING_POOL_SIZE = 6;
const pillarShockRingPool = [];
for (let i = 0; i < PILLAR_SHOCK_RING_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const flatMat = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const torusMat = new THREE.MeshBasicMaterial({
    color: 0xffb4a2,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const flatMesh = new THREE.Mesh(pillarShockRingFlatGeo, flatMat);
  const torusMesh = new THREE.Mesh(pillarShockRingTorusGeo, torusMat);
  torusMesh.position.y = 0.14;
  grp.add(flatMesh, torusMesh);
  scene.add(grp);
  pillarShockRingPool.push({
    active: false,
    group: grp,
    flatMat,
    torusMat,
    pos: new THREE.Vector3(),
    curRadius: 1.5,
    maxRadius: 15.0,
    speed: 6.8,
    ringThickness: 1.15,
    damage: 60,
    color: 0xff3b30,
    hitPlayer: false
  });
}

export function spawnPillarShockRing(centerPos, options = {}) {
  let slot = null;
  for (let i = 0; i < PILLAR_SHOCK_RING_POOL_SIZE; i++) {
    if (!pillarShockRingPool[i].active) { slot = pillarShockRingPool[i]; break; }
  }
  if (!slot) slot = pillarShockRingPool[0];

  const gy = getGroundHeightAt(centerPos.x, centerPos.z);
  slot.active = true;
  slot.pos.set(centerPos.x, gy, centerPos.z);
  slot.curRadius = options.startRadius || 1.6;
  slot.maxRadius = options.maxRadius || 15.5;
  slot.speed = options.speed || 6.8;
  slot.ringThickness = options.ringThickness || 1.1;
  slot.damage = options.damage || 60;
  slot.color = options.color !== undefined ? options.color : 0xff3b30;
  slot.hitPlayer = false;

  slot.flatMat.color.setHex(slot.color);
  slot.torusMat.color.setHex(options.coreColor !== undefined ? options.coreColor : 0xffffff);
  slot.flatMat.opacity = 0.75;
  slot.torusMat.opacity = 0.96;
  slot.group.position.set(centerPos.x, gy + 0.14, centerPos.z);
  slot.group.scale.set(slot.curRadius, 1, slot.curRadius);
  slot.group.visible = true;
}

// 旋轉掃射雷射（Floor 2〈雷霆掃射〉單道 180° / Floor 6 破血後〈雙向旋轉雷射〉雙道反向）
const pillarSweepWarnGeo = new THREE.PlaneGeometry(0.18, 1.0);
pillarSweepWarnGeo.rotateX(-Math.PI / 2);
pillarSweepWarnGeo.translate(0, 0, 0.5);

const pillarSweepOuterGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.0, 8, 1, true);
pillarSweepOuterGeo.rotateX(Math.PI / 2);
pillarSweepOuterGeo.translate(0, 0, 0.5);

const pillarSweepCoreGeo = new THREE.CylinderGeometry(0.085, 0.085, 1.0, 6, 1, true);
pillarSweepCoreGeo.rotateX(Math.PI / 2);
pillarSweepCoreGeo.translate(0, 0, 0.5);

const PILLAR_SWEEP_POOL_SIZE = 4;
const pillarSweepLaserPool = [];
for (let i = 0; i < PILLAR_SWEEP_POOL_SIZE; i++) {
  const root = new THREE.Group();
  root.visible = false;

  const warnMat = new THREE.MeshBasicMaterial({
    color: 0x4fd6ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0x4fd6ff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const makeArm = () => {
    const arm = new THREE.Group();
    const warnMesh = new THREE.Mesh(pillarSweepWarnGeo, warnMat);
    warnMesh.position.y = -0.95;
    const outerMesh = new THREE.Mesh(pillarSweepOuterGeo, outerMat);
    const coreMesh = new THREE.Mesh(pillarSweepCoreGeo, coreMat);
    arm.add(warnMesh, outerMesh, coreMesh);
    return { arm, warnMesh, outerMesh, coreMesh };
  };
  const armA = makeArm();
  const armB = makeArm();
  armB.arm.rotation.y = Math.PI;
  armB.arm.visible = false;
  root.add(armA.arm, armB.arm);
  scene.add(root);

  pillarSweepLaserPool.push({
    active: false,
    root,
    armA,
    armB,
    warnMat,
    outerMat,
    coreMat,
    origin: new THREE.Vector3(),
    baseY: 0,
    startAngle: 0,
    curAngle: 0,
    sweepArc: Math.PI,
    dir: 1,
    dual: false,
    length: 15.5,
    warnTimer: 0,
    warnDur: 1.0,
    sweepTimer: 0,
    sweepDur: 2.5,
    damage: 74,
    hitCd: 0,
    color: 0x4fd6ff
  });
}

export function spawnPillarSweepLaser(originPos, options = {}) {
  let slot = null;
  for (let i = 0; i < PILLAR_SWEEP_POOL_SIZE; i++) {
    if (!pillarSweepLaserPool[i].active) { slot = pillarSweepLaserPool[i]; break; }
  }
  if (!slot) slot = pillarSweepLaserPool[0];

  const gy = getGroundHeightAt(originPos.x, originPos.z);
  slot.active = true;
  slot.origin.set(originPos.x, gy + 1.15, originPos.z);
  slot.baseY = gy;
  slot.startAngle = options.startAngle || 0;
  slot.curAngle = slot.startAngle;
  slot.sweepArc = options.sweepArc || Math.PI;
  slot.dir = options.dir || 1;
  slot.dual = !!options.dual;
  slot.length = options.length || 15.5;
  slot.warnDur = options.warnDur || 1.0;
  slot.warnTimer = slot.warnDur;
  slot.sweepDur = options.sweepDur || 2.6;
  slot.sweepTimer = slot.sweepDur;
  slot.damage = options.damage || 74;
  slot.hitCd = 0;
  slot.color = options.color !== undefined ? options.color : 0x4fd6ff;

  slot.warnMat.color.setHex(slot.color);
  slot.outerMat.color.setHex(slot.color);
  slot.coreMat.color.setHex(options.coreColor !== undefined ? options.coreColor : 0xffffff);

  slot.root.position.copy(slot.origin);
  slot.root.rotation.y = slot.startAngle;
  slot.armA.arm.scale.set(1, 1, slot.length);
  slot.armB.arm.scale.set(1, 1, slot.length);
  slot.armA.warnMesh.visible = true;
  slot.armA.outerMesh.visible = false;
  slot.armA.coreMesh.visible = false;
  slot.armB.arm.visible = slot.dual;
  slot.armB.warnMesh.visible = slot.dual;
  slot.armB.outerMesh.visible = false;
  slot.armB.coreMesh.visible = false;
  slot.root.visible = true;
}

export function clearPillarSpecialVFX() {
  for (let i = 0; i < PILLAR_SHOCK_RING_POOL_SIZE; i++) {
    pillarShockRingPool[i].active = false;
    pillarShockRingPool[i].group.visible = false;
  }
  for (let i = 0; i < PILLAR_SWEEP_POOL_SIZE; i++) {
    pillarSweepLaserPool[i].active = false;
    pillarSweepLaserPool[i].root.visible = false;
  }
}

// =========================================================================
// [8.6] 殺生院祈荒（魔性菩薩）專用特效物件池（推掌扇形波、輔助魔神柱落雷）
// =========================================================================
const kiaraFanOuterGeo = createPolarArcGeometry(0.95, 3.65, -Math.PI * 0.38, Math.PI * 0.76, 18);
const kiaraFanInnerGeo = createPolarArcGeometry(1.15, 2.85, -Math.PI * 0.34, Math.PI * 0.68, 16);

const KIARA_PALM_POOL_SIZE = 4;
const kiaraPalmWavePool = [];
for (let i = 0; i < KIARA_PALM_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff4fa3,
    map: VFXTextures.slashBrush,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.90,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    map: VFXTextures.slashBrush,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const outerMesh = new THREE.Mesh(kiaraFanOuterGeo, outerMat);
  outerMesh.rotation.x = Math.PI / 2;
  outerMesh.rotation.z = -Math.PI / 2;
  const innerMesh = new THREE.Mesh(kiaraFanInnerGeo, innerMat);
  innerMesh.rotation.x = Math.PI / 2;
  innerMesh.rotation.z = -Math.PI / 2;
  innerMesh.position.y = 0.08;
  grp.add(outerMesh, innerMesh);
  scene.add(grp);
  kiaraPalmWavePool.push({
    active: false,
    group: grp,
    outerMat,
    innerMat,
    vel: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    damage: 70,
    hitRadius: 3.4,
    hasHit: false,
    life: 0,
    maxLife: 0.95
  });
}

export function spawnKiaraPalmWave(originPos, yaw, damage = 75, scaleMult = 1.0) {
  let slot = null;
  for (let i = 0; i < KIARA_PALM_POOL_SIZE; i++) {
    if (!kiaraPalmWavePool[i].active) { slot = kiaraPalmWavePool[i]; break; }
  }
  if (!slot) slot = kiaraPalmWavePool[0];

  const gy = getGroundHeightAt(originPos.x, originPos.z);
  slot.active = true;
  slot.hasHit = false;
  slot.damage = damage;
  slot.hitRadius = 3.2 * scaleMult;
  slot.life = 0.95;
  slot.maxLife = 0.95;
  slot.dir.set(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  slot.vel.copy(slot.dir).multiplyScalar(17.5);
  slot.group.position.set(originPos.x + slot.dir.x * 1.1, gy + 1.05, originPos.z + slot.dir.z * 1.1);
  slot.group.rotation.set(0, yaw, 0);
  slot.group.scale.setScalar(scaleMult);
  slot.outerMat.opacity = 0.90;
  slot.innerMat.opacity = 0.94;
  slot.group.visible = true;

  spawnSparks(slot.group.position, 10, 0xfde047, 7.2, 3.8);
}

// 輔助魔神柱紅光落雷預警圈 ＋ 垂直紫金落雷物件池（上限 6 組）
const kiaraWarnRingGeo = new THREE.RingGeometry(2.38, 2.60, 22);
kiaraWarnRingGeo.rotateX(-Math.PI / 2);
const kiaraWarnFillGeo = new THREE.CircleGeometry(2.58, 20);
kiaraWarnFillGeo.rotateX(-Math.PI / 2);
const kiaraBoltOuterGeo = new THREE.CylinderGeometry(0.42, 0.72, 16.0, 8, 1, true);
kiaraBoltOuterGeo.translate(0, 8.0, 0);
const kiaraBoltCoreGeo = new THREE.CylinderGeometry(0.14, 0.24, 16.0, 6);
kiaraBoltCoreGeo.translate(0, 8.0, 0);

const KIARA_LIGHTNING_POOL_SIZE = 6;
const kiaraLightningPool = [];
for (let i = 0; i < KIARA_LIGHTNING_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xff2a55,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xff1e56,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const boltOuterMat = new THREE.MeshBasicMaterial({
    color: 0xd946ef,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const boltCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const warnRing = new THREE.Mesh(kiaraWarnRingGeo, ringMat);
  const warnFill = new THREE.Mesh(kiaraWarnFillGeo, fillMat);
  warnFill.position.y = -0.01;
  const boltGroup = new THREE.Group();
  boltGroup.visible = false;
  boltGroup.add(new THREE.Mesh(kiaraBoltOuterGeo, boltOuterMat), new THREE.Mesh(kiaraBoltCoreGeo, boltCoreMat));
  grp.add(warnRing, warnFill, boltGroup);
  scene.add(grp);
  kiaraLightningPool.push({
    active: false,
    group: grp,
    warnRing,
    warnFill,
    ringMat,
    fillMat,
    boltGroup,
    boltOuterMat,
    boltCoreMat,
    pos: new THREE.Vector3(),
    radius: 2.6,
    damage: 58,
    warnTimer: 0,
    warnDuration: 1.15,
    strikeTimer: 0,
    struck: false
  });
}

export function spawnKiaraPillarLightning(targetPos, damage = 58, warnDur = 1.15) {
  let slot = null;
  for (let i = 0; i < KIARA_LIGHTNING_POOL_SIZE; i++) {
    if (!kiaraLightningPool[i].active) { slot = kiaraLightningPool[i]; break; }
  }
  if (!slot) slot = kiaraLightningPool[0];

  const gy = getGroundHeightAt(targetPos.x, targetPos.z);
  slot.active = true;
  slot.pos.set(targetPos.x, gy, targetPos.z);
  slot.damage = damage;
  slot.warnTimer = warnDur;
  slot.warnDuration = warnDur;
  slot.strikeTimer = 0.36;
  slot.struck = false;
  slot.group.position.set(targetPos.x, gy + 0.12, targetPos.z);
  slot.warnRing.visible = true;
  slot.warnFill.visible = true;
  slot.warnFill.scale.setScalar(0.15);
  slot.boltGroup.visible = false;
  slot.group.visible = true;
}

// =========================================================================
// [8.7] 殺生院 Phase 2 掌上決戰專屬三招物件池（P2_SIGIL / P2_BEAM / P2_BREATH）
// =========================================================================
function createHexagramSigilTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.translate(128, 128);

  const bg = ctx.createRadialGradient(0, 0, 10, 0, 0, 122);
  bg.addColorStop(0.0, 'rgba(217, 70, 239, 0.42)');
  bg.addColorStop(0.65, 'rgba(158, 23, 85, 0.28)');
  bg.addColorStop(0.92, 'rgba(255, 79, 163, 0.50)');
  bg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(0, 0, 124, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#FF66C4';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, 118, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, 104, 0, Math.PI * 2); ctx.stroke();

  // 六芒星雙重正三角形
  for (let k = 0; k < 2; k++) {
    ctx.strokeStyle = k === 0 ? '#FFD1E3' : '#F472B6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + (k * Math.PI) / 3 - Math.PI / 2;
      const px = Math.cos(a) * 102;
      const py = Math.sin(a) * 102;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const p2HexSigilTex = createHexagramSigilTexture();
const p2SigilDiscGeo = new THREE.PlaneGeometry(10.0, 10.0);
p2SigilDiscGeo.rotateX(-Math.PI / 2);
const p2SigilFillGeo = new THREE.CircleGeometry(5.0, 28);
p2SigilFillGeo.rotateX(-Math.PI / 2);
const p2SigilBlastGeo = new THREE.CylinderGeometry(4.6, 5.1, 14.0, 14, 1, true);
p2SigilBlastGeo.translate(0, 7.0, 0);

const P2_SIGIL_POOL_SIZE = 3;
const p2SigilPool = [];
for (let i = 0; i < P2_SIGIL_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const discMat = new THREE.MeshBasicMaterial({
    map: p2HexSigilTex,
    color: 0xff66c4,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xd946ef,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const blastMat = new THREE.MeshBasicMaterial({
    color: 0xff4fa3,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const disc = new THREE.Mesh(p2SigilDiscGeo, discMat);
  const fill = new THREE.Mesh(p2SigilFillGeo, fillMat);
  fill.position.y = -0.02;
  const blast = new THREE.Mesh(p2SigilBlastGeo, blastMat);
  blast.visible = false;
  grp.add(disc, fill, blast);
  scene.add(grp);
  p2SigilPool.push({
    active: false,
    group: grp,
    disc,
    fill,
    blast,
    discMat,
    fillMat,
    blastMat,
    pos: new THREE.Vector3(),
    radius: 5.0,
    damage: 95,
    timer: 0,
    delay: 1.5,
    blastTimer: 0,
    detonated: false
  });
}

export function spawnKiaraHexSigil(pos, damage = 95, delay = 1.5, radius = 5.0) {
  let slot = null;
  for (let i = 0; i < P2_SIGIL_POOL_SIZE; i++) {
    if (!p2SigilPool[i].active) { slot = p2SigilPool[i]; break; }
  }
  if (!slot) slot = p2SigilPool[0];
  const gy = getGroundHeightAt(pos.x, pos.z);
  slot.active = true;
  slot.pos.set(pos.x, gy, pos.z);
  slot.radius = radius;
  slot.damage = damage;
  slot.delay = delay;
  slot.timer = delay;
  slot.blastTimer = 0.45;
  slot.detonated = false;
  const sc = radius / 5.0;
  slot.group.position.set(pos.x, gy + 0.12, pos.z);
  slot.group.scale.set(sc, 1, sc);
  slot.disc.visible = true;
  slot.fill.visible = true;
  slot.fill.scale.setScalar(0.1);
  slot.blast.visible = false;
  slot.group.visible = true;
}

// P2_BEAM：傲慢的吐息（由殺生院嘴部／高空斜向下吹向掌心平台的 3 層淡綠色流動風暴＋高速淡綠光粒）
function createArrogantStormTexture() {
  const w = 256, h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // 淡綠漸層風幕基底（兩端羽化）
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.00, 'rgba(184, 255, 208, 0.00)');
  baseGrad.addColorStop(0.18, 'rgba(184, 255, 208, 0.42)');
  baseGrad.addColorStop(0.55, 'rgba(122, 232, 168, 0.56)');
  baseGrad.addColorStop(0.86, 'rgba(184, 255, 208, 0.38)');
  baseGrad.addColorStop(1.00, 'rgba(122, 232, 168, 0.00)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // 流動風紋條帶（由上而下斜向高速吹拂感）
  for (let i = 0; i < 26; i++) {
    const x0 = (i / 26) * w;
    const width = 4 + (i % 4) * 4;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, 'rgba(232, 255, 240, 0.0)');
    g.addColorStop(0.3 + (i % 3) * 0.12, i % 2 === 0 ? 'rgba(220, 255, 232, 0.85)' : 'rgba(122, 232, 168, 0.72)');
    g.addColorStop(1.0, 'rgba(122, 232, 168, 0.0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.bezierCurveTo(
      x0 + Math.sin(i * 1.7) * 24, h * 0.33,
      x0 - Math.cos(i * 1.3) * 26, h * 0.66,
      x0 + ((i % 2 === 0) ? 16 : -16), h
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const p2StormTexInner = createArrogantStormTexture();
const p2StormTexMid = p2StormTexInner.clone();
p2StormTexMid.needsUpdate = true;
p2StormTexMid.repeat.set(3, 2);
const p2StormTexOuter = p2StormTexInner.clone();
p2StormTexOuter.needsUpdate = true;
p2StormTexOuter.repeat.set(4, 1.5);

const p2BeamWarnGeo = new THREE.PlaneGeometry(5.2, 17.5);
p2BeamWarnGeo.rotateX(-Math.PI / 2);
// 3 層由小到大、自殺生院口部高空斜向下吹襲手掌的錐形淡綠風暴（頂端窄=口部、底端寬=掌心衝擊面）
const p2StormLen = 33.5;
const p2StormCone1Geo = new THREE.CylinderGeometry(0.95, 2.35, p2StormLen, 14, 1, true);
const p2StormCone2Geo = new THREE.CylinderGeometry(1.65, 4.10, p2StormLen, 16, 1, true);
const p2StormCone3Geo = new THREE.CylinderGeometry(2.30, 5.85, p2StormLen, 18, 1, true);
const p2StormGroundRingGeo = new THREE.RingGeometry(1.4, 5.4, 24);
p2StormGroundRingGeo.rotateX(-Math.PI / 2);

const p2HiganBeamSlot = (() => {
  const grp = new THREE.Group();
  grp.visible = false;
  const warnMat = new THREE.MeshBasicMaterial({
    color: 0x7ae8a8,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const warnCoreMat = new THREE.MeshBasicMaterial({
    color: 0xd8ffe6,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const warnStrip = new THREE.Mesh(p2BeamWarnGeo, warnMat);
  const warnCenter = new THREE.Mesh(p2BeamWarnGeo, warnCoreMat);
  warnCenter.scale.set(0.32, 1, 1);
  warnCenter.position.y = 0.02;

  // 3 層淡綠風暴錐體容器（從殺生院口部 y=+16.2, z=-25.5 斜向下吹至掌心 y=0.6, z=+1.5）
  const stormPivot = new THREE.Group();
  stormPivot.position.set(0, 8.4, -12.0);
  // 圓柱預設沿 +Y 軸，繞 X 軸旋轉使頂端 (+Y) 指向後方上方 (-Z,+Y)、底端 (-Y) 指向掌心前方 (+Z,-Y)
  stormPivot.rotation.x = -Math.atan2(27.0, 15.6);
  stormPivot.visible = false;

  const layer1Mat = new THREE.MeshBasicMaterial({
    color: 0xdcffea,
    map: p2StormTexInner,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const layer2Mat = new THREE.MeshBasicMaterial({
    color: 0xb8ffd0,
    map: p2StormTexMid,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const layer3Mat = new THREE.MeshBasicMaterial({
    color: 0x7ae8a8,
    map: p2StormTexOuter,
    transparent: true,
    opacity: 0.50,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const cone1 = new THREE.Mesh(p2StormCone1Geo, layer1Mat);
  const cone2 = new THREE.Mesh(p2StormCone2Geo, layer2Mat);
  const cone3 = new THREE.Mesh(p2StormCone3Geo, layer3Mat);
  stormPivot.add(cone1, cone2, cone3);

  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0xb8ffd0,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const groundRing = new THREE.Mesh(p2StormGroundRingGeo, groundRingMat);
  groundRing.position.set(0, 0.14, 0.6);
  groundRing.visible = false;

  grp.add(warnStrip, warnCenter, stormPivot, groundRing);
  scene.add(grp);
  return {
    active: false,
    group: grp,
    warnStrip,
    warnCenter,
    warnMat,
    warnCoreMat,
    stormPivot,
    cone1,
    cone2,
    cone3,
    layer1Mat,
    layer2Mat,
    layer3Mat,
    groundRing,
    groundRingMat,
    laneX: 0,
    centerZ: 0,
    floorY: 44.2,
    halfWidth: 2.65,
    damage: 110,
    warnTimer: 0,
    warnDur: 1.15,
    fireTimer: 0.85,
    fireDur: 0.85,
    fired: false,
    hasHit: false
  };
})();

export function spawnKiaraHiganBeam(laneX, centerZ, floorY, damage = 110, warnDur = 1.15) {
  const b = p2HiganBeamSlot;
  b.active = true;
  b.laneX = laneX;
  b.centerZ = centerZ;
  b.floorY = floorY;
  b.damage = damage;
  b.warnDur = warnDur;
  b.warnTimer = warnDur;
  b.fireDur = 0.85;
  b.fireTimer = 0.85;
  b.fired = false;
  b.hasHit = false;
  b.group.position.set(laneX, floorY + 0.14, centerZ);
  b.warnStrip.visible = true;
  b.warnCenter.visible = true;
  b.stormPivot.visible = false;
  b.groundRing.visible = false;
  b.group.visible = true;
}

// 五停心觀（SE.RA.PH 難度限定）：青金／淡白蓮花治療光暈爆發特效（零 PointLight）
export function spawnKiaraGoteishinkanVFX(centerX, centerZ, floorY) {
  _vfxTmpVec.set(centerX, floorY + 0.25, centerZ - 4.0);
  spawnShockwave(_vfxTmpVec, 0x99f6e4, 14.5, 0.78);
  spawnShockwave(_vfxTmpVec, 0xfef08a, 10.5, 0.64);
  _vfxTmpVec.set(centerX, floorY + 6.0, centerZ - 18.0);
  spawnCrossGlint(_vfxTmpVec, 0xdcfce7, 14.0, 0.95);
  spawnSparks(_vfxTmpVec, 22, 0x99f6e4, 11.0, 9.5);
  spawnSparks(_vfxTmpVec, 16, 0xfef08a, 9.5, 8.0);
}

// Phase 1 寶具「快楽天・胎蔵曼荼羅」Stage 1 專屬：8 隻無縫連接之細長純白發光手臂預載物件池（共用幾何體與材質、零 PointLight）
const kiaraNpArmsPool = (() => {
  const root = new THREE.Group();
  root.visible = false;
  const armMat = new THREE.MeshBasicMaterial({
    color: 0xfef2ff,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  // 手臂柱體（y: 0.00 -> 2.75）、手腕球關節、手掌片（底端 2.70 與手臂頂端重疊 0.05 單位）、五根細長指柱（局部 y: +0.14 與掌頂緊密重疊）
  const shaftGeo = new THREE.CylinderGeometry(0.060, 0.105, 2.75, 7);
  shaftGeo.translate(0, 1.375, 0);
  const wristGeo = new THREE.SphereGeometry(0.072, 6, 5);
  const palmGeo = new THREE.BoxGeometry(0.24, 0.34, 0.072);
  const fingerGeo = new THREE.CylinderGeometry(0.015, 0.024, 0.36, 5);
  fingerGeo.translate(0, 0.18, 0);

  const arms = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    // 單一整體 slenderHandGroup：動畫僅操作此群組，確保手臂、手腕、手掌與五指永遠緊密相連不斷開
    const slenderHandGroup = new THREE.Group();
    const ang = (i / count) * Math.PI * 2 + 0.24;
    const rad = 1.65 + (i % 2) * 0.56;

    const shaft = new THREE.Mesh(shaftGeo, armMat);
    const wrist = new THREE.Mesh(wristGeo, armMat);
    wrist.position.set(0, 2.73, 0);
    const palm = new THREE.Mesh(palmGeo, armMat);
    palm.position.set(0, 2.87, 0); // 掌底 2.70 與手臂頂端 2.75 重疊 0.05 單位，零斷層！

    for (let f = 0; f < 5; f++) {
      const fMesh = new THREE.Mesh(fingerGeo, armMat);
      const spread = (f - 2) * 0.15;
      // 注意：fMesh 為 palm 子物件，局部 y = +0.14（與掌頂 +0.17 重疊 0.03 單位），緊密相連
      fMesh.position.set((f - 2) * 0.048, 0.14, 0);
      fMesh.rotation.z = -spread;
      fMesh.rotation.x = 0.20 + (f % 2) * 0.10;
      const lenScale = (f === 2) ? 1.12 : (f === 0 || f === 4 ? 0.84 : 1.0);
      fMesh.scale.set(1, lenScale, 1);
      palm.add(fMesh);
    }

    slenderHandGroup.add(shaft, wrist, palm);
    slenderHandGroup.position.set(Math.cos(ang) * rad, -2.6, Math.sin(ang) * rad);
    slenderHandGroup.rotation.y = -ang + Math.PI / 2;
    root.add(slenderHandGroup);
    arms.push({
      pivot: slenderHandGroup,
      ang,
      rad,
      targetY: -0.10 + (i % 3) * 0.28,
      leanIn: 0.18 + (i % 2) * 0.10,
      phase: i * 0.82
    });
  }
  root.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  scene.add(root);
  return {
    active: false,
    root,
    armMat,
    arms,
    timer: 0,
    dur: 3.35
  };
})();

export function spawnKiaraNpWhiteArms(originPos) {
  const p = kiaraNpArmsPool;
  p.active = true;
  p.timer = 0;
  p.root.position.set(originPos.x, getGroundHeightAt(originPos.x, originPos.z), originPos.z);
  p.armMat.opacity = 0.0;
  for (let i = 0; i < p.arms.length; i++) {
    const a = p.arms[i];
    a.pivot.position.set(Math.cos(a.ang) * a.rad, -2.6, Math.sin(a.ang) * a.rad);
    a.pivot.rotation.x = 0.05;
  }
  p.root.visible = true;
}

export function stopKiaraNpWhiteArms() {
  kiaraNpArmsPool.active = false;
  kiaraNpArmsPool.root.visible = false;
}

// Phase 1 寶具 Stage 1.5：地面「梭形／眼狀黑洞空間裂縫」與向心引力吸引物件池（零 PointLight）
function createGroundRiftChasmTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  // 1. 紫紅危險外環柔光
  const outerGlow = ctx.createRadialGradient(cx, cy, 80, cx, cy, 246);
  outerGlow.addColorStop(0.00, 'rgba(20, 2, 24, 0.96)');
  outerGlow.addColorStop(0.68, 'rgba(88, 12, 68, 0.65)');
  outerGlow.addColorStop(0.92, 'rgba(255, 42, 133, 0.45)');
  outerGlow.addColorStop(1.00, 'rgba(192, 38, 211, 0.00)');
  ctx.fillStyle = outerGlow;
  ctx.beginPath(); ctx.arc(cx, cy, 246, 0, Math.PI * 2); ctx.fill();

  // 2. 梭形（眼狀）黑色深邃裂谷主體
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(26, cy);
  ctx.quadraticCurveTo(cx, 54, size - 26, cy);
  ctx.quadraticCurveTo(cx, size - 54, 26, cy);
  ctx.closePath();
  ctx.fillStyle = '#050008';
  ctx.fill();
  ctx.clip();

  // 深淵向心渦流紋路
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.42)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 230, cy + Math.sin(a) * 180);
    ctx.quadraticCurveTo(cx + Math.cos(a + 0.5) * 90, cy + Math.sin(a + 0.5) * 70, cx, cy);
    ctx.stroke();
  }
  ctx.restore();

  // 梭形裂口紫紅亮邊
  ctx.strokeStyle = '#f472b6';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(26, cy);
  ctx.quadraticCurveTo(cx, 54, size - 26, cy);
  ctx.quadraticCurveTo(cx, size - 54, 26, cy);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const kiaraGroundRiftPool = (() => {
  const grp = new THREE.Group();
  grp.visible = false;

  const chasmTex = createGroundRiftChasmTexture();
  const chasmMat = new THREE.MeshBasicMaterial({
    map: chasmTex,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const chasmMesh = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 10.4), chasmMat);
  chasmMesh.rotation.x = -Math.PI / 2;
  chasmMesh.position.y = 0.08;
  grp.add(chasmMesh);

  // 清晰紫紅發光警示外圈（標示逃離安全半徑 4.8）
  const hazardMat = new THREE.MeshBasicMaterial({
    color: 0xff2a85,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const hazardRing = new THREE.Mesh(new THREE.RingGeometry(4.56, 4.92, 40), hazardMat);
  hazardRing.rotation.x = -Math.PI / 2;
  hazardRing.position.y = 0.11;
  grp.add(hazardRing);

  // 倒數收縮提示環（讓玩家直覺感知剩餘 2.8 秒逃生時間）
  const shrinkMat = new THREE.MeshBasicMaterial({
    color: 0xe879f9,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const shrinkRing = new THREE.Mesh(new THREE.RingGeometry(4.35, 4.55, 36), shrinkMat);
  shrinkRing.rotation.x = -Math.PI / 2;
  shrinkRing.position.y = 0.12;
  grp.add(shrinkRing);

  // 裂縫深淵內隱約露出的暗黑魔神柱群（共用幾何體與材質）
  const pillarGeo = new THREE.CylinderGeometry(0.26, 0.44, 0.72, 8);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x18041b,
    emissive: 0x4c0a36,
    emissiveIntensity: 0.55,
    roughness: 0.55
  });
  const pillarPositions = [
    [-1.8, -0.35], [-0.55, 0.45], [0.75, -0.40], [1.95, 0.30], [0.0, -0.10]
  ];
  for (let i = 0; i < pillarPositions.length; i++) {
    const pm = new THREE.Mesh(pillarGeo, pillarMat);
    pm.position.set(pillarPositions[i][0], 0.18 + (i % 2) * 0.08, pillarPositions[i][1]);
    pm.rotation.set((i % 2 === 0 ? 0.12 : -0.12), i * 0.7, (i - 2) * 0.08);
    grp.add(pm);
  }

  // 裂縫深淵內 12 顆會閃爍開合的發光紅色眼球（共用低面數球體與材質）
  const eyeGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const eyeRedMat = new THREE.MeshBasicMaterial({ color: 0xff1e56 });
  const eyePupilGeo = new THREE.SphereGeometry(0.075, 6, 5);
  const eyePupilMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const eyes = [];
  const eyeOffsets = [
    [-2.8,  0.05], [-2.1, -0.75], [-1.9,  0.72], [-1.1, -0.95],
    [-0.9,  0.12], [-0.3,  0.98], [ 0.4, -0.88], [ 0.2,  0.22],
    [ 1.1,  0.82], [ 1.3, -0.20], [ 2.1, -0.68], [ 2.7,  0.15]
  ];
  for (let i = 0; i < eyeOffsets.length; i++) {
    const ePivot = new THREE.Group();
    const sclera = new THREE.Mesh(eyeGeo, eyeRedMat);
    sclera.scale.set(1.35, 0.32, 0.75);
    const pupil = new THREE.Mesh(eyePupilGeo, eyePupilMat);
    pupil.position.set(0, 0.05, 0);
    pupil.scale.set(0.65, 0.35, 1.0);
    ePivot.add(sclera, pupil);
    ePivot.position.set(eyeOffsets[i][0], 0.16, eyeOffsets[i][1]);
    grp.add(ePivot);
    eyes.push({ pivot: ePivot, phase: i * 0.73, speed: 3.4 + (i % 4) * 1.1 });
  }

  grp.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  scene.add(grp);
  return {
    active: false,
    resolved: false,
    group: grp,
    pos: new THREE.Vector3(),
    radius: 4.8,
    pullDur: 2.8,
    timer: 0,
    chasmMesh,
    chasmMat,
    hazardRing,
    hazardMat,
    shrinkRing,
    shrinkMat,
    eyes
  };
})();

export function spawnKiaraGroundRift(centerPos, yaw = 0, radius = 4.8, pullDur = 2.8) {
  const r = kiaraGroundRiftPool;
  const gy = getGroundHeightAt(centerPos.x, centerPos.z);
  r.active = true;
  r.resolved = false;
  r.pos.set(centerPos.x, gy, centerPos.z);
  r.radius = radius;
  r.pullDur = pullDur;
  r.timer = 0;
  r.group.position.set(centerPos.x, gy, centerPos.z);
  r.group.rotation.y = yaw;
  r.group.scale.setScalar(0.15);
  r.chasmMat.opacity = 0.96;
  r.hazardMat.opacity = 0.90;
  r.shrinkRing.scale.setScalar(1.0);
  r.group.visible = true;
  spawnShockwave(r.pos, 0xc026d3, radius * 2.1, 0.55);
  return r;
}

export function stopKiaraGroundRift() {
  kiaraGroundRiftPool.active = false;
  kiaraGroundRiftPool.resolved = false;
  kiaraGroundRiftPool.group.visible = false;
}

export function getKiaraGroundRiftState() {
  return kiaraGroundRiftPool;
}

// P2_BREATH：天魔吐息／擴散波（從巨型殺生院口胸席捲整個手掌平台的金洋紅光霧衝擊波，需 Shift 無敵幀穿越）
const p2BreathArcGeo = new THREE.CylinderGeometry(11.5, 11.5, 4.2, 18, 1, true, -Math.PI * 0.28, Math.PI * 0.56);
const p2BreathCoreGeo = new THREE.BoxGeometry(22.0, 2.8, 1.4);

const P2_BREATH_POOL_SIZE = 2;
const p2BreathPool = [];
for (let i = 0; i < P2_BREATH_POOL_SIZE; i++) {
  const grp = new THREE.Group();
  grp.visible = false;
  const waveMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    map: VFXTextures.scrollingPlasma,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xff4fa3,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const arcMesh = new THREE.Mesh(p2BreathArcGeo, waveMat);
  arcMesh.position.set(0, 2.1, -11.2);
  const coreWall = new THREE.Mesh(p2BreathCoreGeo, mistMat);
  coreWall.position.set(0, 1.5, 0);
  grp.add(arcMesh, coreWall);
  scene.add(grp);
  p2BreathPool.push({
    active: false,
    group: grp,
    waveMat,
    mistMat,
    centerX: 0,
    floorY: 42,
    curZ: -11,
    endZ: 12,
    speed: 14.5,
    damage: 92,
    hasHit: false
  });
}

export function spawnKiaraBreathWave(centerX, centerZ, floorY, damage = 92) {
  let slot = null;
  for (let i = 0; i < P2_BREATH_POOL_SIZE; i++) {
    if (!p2BreathPool[i].active) { slot = p2BreathPool[i]; break; }
  }
  if (!slot) slot = p2BreathPool[0];
  slot.active = true;
  slot.centerX = centerX;
  slot.floorY = floorY;
  slot.curZ = centerZ - 11.0;
  slot.endZ = centerZ + 11.5;
  slot.speed = 14.5;
  slot.damage = damage;
  slot.hasHit = false;
  slot.group.position.set(centerX, floorY, slot.curZ);
  slot.waveMat.opacity = 0.88;
  slot.mistMat.opacity = 0.64;
  slot.group.visible = true;
}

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
  clearPillarSpecialVFX();
  // 同步清空 Sakura Hand 物件池特效（換層或重置時不殘留）
  for (let i = 0; i < SUPPORT_TETHER_POOL_SIZE; i++) {
    supportTetherPool[i].active = false;
    supportTetherPool[i].targetEnemy = null;
    supportTetherPool[i].group.visible = false;
  }
  for (let i = 0; i < ALLY_HALO_POOL_SIZE; i++) {
    allyBuffHaloPool[i].active = false;
    allyBuffHaloPool[i].targetEnemy = null;
    allyBuffHaloPool[i].group.visible = false;
  }
  for (let i = 0; i < DEBUFF_ZONE_POOL_SIZE; i++) {
    debuffZonePool[i].active = false;
    debuffZonePool[i].group.visible = false;
  }
  for (let i = 0; i < KIARA_PALM_POOL_SIZE; i++) {
    kiaraPalmWavePool[i].active = false;
    kiaraPalmWavePool[i].group.visible = false;
  }
  for (let i = 0; i < KIARA_LIGHTNING_POOL_SIZE; i++) {
    kiaraLightningPool[i].active = false;
    kiaraLightningPool[i].group.visible = false;
  }
  for (let i = 0; i < P2_SIGIL_POOL_SIZE; i++) {
    p2SigilPool[i].active = false;
    p2SigilPool[i].group.visible = false;
  }
  p2HiganBeamSlot.active = false;
  p2HiganBeamSlot.group.visible = false;
  stopKiaraNpWhiteArms();
  stopKiaraGroundRift();
  for (let i = 0; i < P2_BREATH_POOL_SIZE; i++) {
    p2BreathPool[i].active = false;
    p2BreathPool[i].group.visible = false;
  }
  for (let i = 0; i < NP_WATER_RIPPLE_POOL_SIZE; i++) {
    npWaterRipplePool[i].active = false;
    npWaterRipplePool[i].group.visible = false;
  }
  for (let i = 0; i < NP_CROSS_FLASH_POOL_SIZE; i++) {
    npCrossFlashPool[i].active = false;
    npCrossFlashPool[i].group.visible = false;
  }
  for (let i = 0; i < GROUND_CRACK_POOL_SIZE; i++) {
    groundCrackPool[i].active = false;
    groundCrackPool[i].group.visible = false;
  }
  for (let i = 0; i < DIAG_SLASH_POOL_SIZE; i++) {
    diagSlashPool[i].active = false;
    diagSlashPool[i].mesh.visible = false;
  }
  playerInsideDebuffZone = false;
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

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.random() * 0.25;
    const spd = 6.5 + Math.random() * 5.5;
    const chunk = new THREE.Mesh(debrisChunkGeo, sharedDebrisMat);
    chunk.castShadow = false;
    chunk.receiveShadow = false;
    chunk.position.set(pos.x + Math.cos(ang) * 1.4, gy + 0.4, pos.z + Math.sin(ang) * 1.4);
    chunk.scale.set(0.8 + Math.random() * 0.8, 0.7 + Math.random() * 0.7, 0.8 + Math.random() * 0.8);
    scene.add(chunk);

    activeVFX.push({
      type: 'debris',
      mesh: chunk,
      sharedMaterial: true,
      floorY: gy + 0.15,
      vel: new THREE.Vector3(Math.cos(ang) * spd, 6.2 + Math.random() * 5.0, Math.sin(ang) * spd),
      rotVel: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
      life: 0.75 + Math.random() * 0.20,
      maxLife: 0.95
    });
  }

  spawnShockwave(pos, color, maxScale, 0.62);
  spawnGroundWaterScar(pos, color, maxScale * 0.46, 1.8);
  _vfxTmpVec.set(pos.x, gy + 0.6, pos.z);
  spawnSparks(_vfxTmpVec, 14, 0xffd166, 11, 9);
}

// 高濃度半不透光雲霧特效（物件池上限 22 朵，防止半透明 Overdraw 卡頓）
export function spawnDenseMistCloud(pos, colorHex = 0xfbbf24, count = 4, spreadR = 1.2, scaleBase = 2.4, opaqueRatio = 0.6) {
  let spawned = 0;
  for (let i = 0; i < MIST_POOL_SIZE && spawned < count; i++) {
    const slot = mistPool[i];
    if (slot.active) continue;
    spawned++;
    const isOpaque = Math.random() < opaqueRatio;
    slot.active = true;
    slot.mat.color.setHex(colorHex);
    slot.baseOpacity = isOpaque ? 0.78 : 0.62;
    slot.mat.opacity = slot.baseOpacity;
    slot.mat.blending = isOpaque ? THREE.NormalBlending : THREE.AdditiveBlending;

    const ang = Math.random() * Math.PI * 2;
    const rad = Math.random() * spreadR;
    slot.sprite.position.set(
      pos.x + Math.cos(ang) * rad,
      pos.y + Math.random() * 1.4,
      pos.z + Math.sin(ang) * rad
    );
    const s = scaleBase * (0.72 + Math.random() * 0.52);
    slot.sprite.scale.set(s, s, 1);
    slot.sprite.visible = true;

    slot.vel.set(
      Math.cos(ang) * (0.6 + Math.random() * 1.2),
      1.2 + Math.random() * 1.6,
      Math.sin(ang) * (0.6 + Math.random() * 1.2)
    );
    slot.life = 0.65 + Math.random() * 0.35;
    slot.maxLife = 1.0;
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
  let acquired = 0;
  for (let i = 0; i < SHOCK_POOL_SIZE && acquired < 2; i++) {
    const slot = shockPool[i];
    if (slot.active) continue;
    slot.active = true;
    slot.mat.color.setHex(acquired === 0 ? color : 0xd8ffff);
    slot.mat.opacity = acquired === 0 ? 0.95 : 0.78;
    slot.mesh.position.set(pos.x, gy + (acquired === 0 ? 0.12 : 0.16), pos.z);
    slot.mesh.scale.set(0.6, 0.6, 1);
    slot.mesh.visible = true;
    slot.maxScale = maxScale * (acquired === 0 ? 0.55 : 0.38);
    slot.life = acquired === 0 ? dur : dur * 0.82;
    slot.maxLife = slot.life;
    acquired++;
  }

  if (maxScale >= 4.5 && activeVFX.length < 48) {
    spawnGroundWaterScar(pos, color, maxScale * 0.48, 1.35);
  }
}

export function spawnSkillEFollowVFX(pos, yaw, phase = 'spin', reachMult = 1.0) {
  const gy = getGroundHeightAt(pos.x, pos.z);
  const fwdX = Math.sin(yaw);
  const fwdZ = Math.cos(yaw);

  if (phase === 'spin') {
    // 空中迴旋雙刃斬：雙層交錯水花劍氣弧光＋旋風光點＋凌空水環
    const airPos = new THREE.Vector3(pos.x, gy + 1.35, pos.z);
    spawnSlashWave(airPos, yaw, 0.36, 0x38bdf8, 1.55 * reachMult);
    spawnSlashWave(airPos, yaw + Math.PI * 0.65, -0.34, 0xbae6fd, 1.45 * reachMult);
    spawnSlashWave(airPos, yaw - Math.PI * 0.65, 0.22, 0x0ea5e9, 1.35 * reachMult);
    spawnShockwave(new THREE.Vector3(pos.x, gy + 0.08, pos.z), 0x38bdf8, 6.2 * reachMult, 0.42);
    spawnCrossGlint(new THREE.Vector3(pos.x, gy + 1.9, pos.z), 0xe0f2fe, 3.8, 0.34);
    spawnSparks(new THREE.Vector3(pos.x, gy + 1.4, pos.z), 22, 0x7dd3fc, 9.2, 6.8);
  } else {
    // 下劈水波衝擊波：巨型多層水波擴散＋地裂水痕＋十字斬光＋飛濺水滴
    const impactPos = new THREE.Vector3(pos.x + fwdX * 1.4, gy, pos.z + fwdZ * 1.4);
    spawnSlashWave(new THREE.Vector3(impactPos.x, gy + 0.45, impactPos.z), yaw, Math.PI * 0.44, 0x38bdf8, 2.05 * reachMult);
    spawnSlashWave(new THREE.Vector3(impactPos.x, gy + 0.35, impactPos.z), yaw + 0.22, -Math.PI * 0.40, 0xe0f2fe, 1.85 * reachMult);
    spawnShockwave(impactPos, 0x38bdf8, 11.8 * reachMult, 0.62);
    spawnShockwave(impactPos, 0xe0f2fe, 8.2 * reachMult, 0.48);
    spawnGroundWaterScar(impactPos, 0x0ea5e9, 5.8 * reachMult, 1.95);
    spawnCrossGlint(new THREE.Vector3(impactPos.x, gy + 1.15, impactPos.z), 0xffffff, 5.6, 0.45);
    spawnSparks(new THREE.Vector3(impactPos.x, gy + 0.55, impactPos.z), 38, 0x38bdf8, 12.5, 11.5);
    spawnSparks(new THREE.Vector3(impactPos.x, gy + 0.75, impactPos.z), 20, 0xe0f2fe, 9.5, 9.0);
  }
}

// 靈基 1 專屬 E 二段派生特效：「凌空躍頂・交替重踩」藍紫十字斬擊火花與雙足垂直重踏衝擊波
export function spawnSkillEFollowAsc1VFX(pos, phase = 'stomp', stompIndex = 0) {
  const gy = getGroundHeightAt(pos.x, pos.z);
  const strikeY = Math.max(gy + 0.75, pos.y);
  const isOdd = stompIndex % 2 === 1;
  const primaryHex = isOdd ? 0xa855f7 : 0x38bdf8;
  const accentHex = isOdd ? 0xe879f9 : 0x818cf8;

  if (phase === 'stomp') {
    const impactSpot = new THREE.Vector3(pos.x, strikeY, pos.z);
    spawnCrossGlint(impactSpot, primaryHex, 4.4, 0.30);
    spawnCrossGlint(impactSpot, 0xffffff, 2.8, 0.22);
    spawnSlashWave(new THREE.Vector3(pos.x, strikeY - 0.15, pos.z), stompIndex * 1.45, Math.PI * 0.42, primaryHex, 1.35);
    spawnShockwave(new THREE.Vector3(pos.x, gy + 0.06, pos.z), accentHex, 4.6, 0.30);
    spawnSparks(impactSpot, 18, primaryHex, 9.5, 6.2);
    spawnSparks(impactSpot, 10, accentHex, 7.2, 4.8);
  } else {
    const groundSpot = new THREE.Vector3(pos.x, gy, pos.z);
    spawnCrossGlint(new THREE.Vector3(pos.x, gy + 1.25, pos.z), 0xffffff, 7.2, 0.52);
    spawnCrossGlint(new THREE.Vector3(pos.x, gy + 1.10, pos.z), 0x818cf8, 5.8, 0.56);
    spawnShockwave(groundSpot, 0x6366f1, 11.2, 0.62);
    spawnShockwave(groundSpot, 0x38bdf8, 8.0, 0.48);
    spawnGroundWaterScar(groundSpot, 0x6366f1, 5.4, 1.85);
    spawnSparks(new THREE.Vector3(pos.x, gy + 0.65, pos.z), 42, 0x818cf8, 12.8, 11.5);
    spawnSparks(new THREE.Vector3(pos.x, gy + 0.80, pos.z), 24, 0x38bdf8, 10.2, 9.2);
  }
}

// 花式滑冰高速移動：腳底刀刃於地面刻畫的發光冰痕軌跡與細碎冰晶
const iceTrackGeo = new THREE.PlaneGeometry(0.16, 1.32);
iceTrackGeo.rotateX(-Math.PI / 2);

export function spawnIceSkateTrack(pos, yaw, sideSign = 1) {
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const tx = pos.x + rightX * sideSign * 0.14;
  const tz = pos.z + rightZ * sideSign * 0.14;
  const gy = getGroundHeightAt(tx, tz);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const group = new THREE.Group();
  group.position.set(tx, gy + 0.045, tz);
  group.rotation.y = yaw;

  const coreMesh = new THREE.Mesh(iceTrackGeo, coreMat);
  const glowMesh = new THREE.Mesh(iceTrackGeo, glowMat);
  glowMesh.scale.set(2.3, 1.0, 1.15);
  glowMesh.position.y = -0.008;
  group.add(glowMesh, coreMesh);
  scene.add(group);

  activeVFX.push({
    type: 'iceTrack',
    mesh: group,
    materials: [coreMat, glowMat],
    life: 0.82,
    maxLife: 0.82
  });

  if (Math.random() < 0.72) {
    const sparkPos = new THREE.Vector3(tx, gy + 0.12, tz);
    spawnSparks(sparkPos, 2, Math.random() < 0.5 ? 0xbae6fd : 0x38bdf8, 4.2, 2.4);
  }
}

const upAxis = new THREE.Vector3(0, 1, 0);
export function spawnSparks(pos, count = 10, color = 0x5ce1e6, speed = 6.5, upward = 3.5) {
  let spawned = 0;
  for (let i = 0; i < SPARK_POOL_SIZE && spawned < count; i++) {
    const slot = sparkPool[i];
    if (slot.active) continue;
    spawned++;
    slot.active = true;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.96;
    slot.mesh.position.copy(pos);
    const angle = Math.random() * Math.PI * 2;
    const spd = (0.45 + Math.random() * 0.85) * speed;
    slot.vel.set(Math.cos(angle) * spd, (Math.random() * 0.8 + 0.25) * upward, Math.sin(angle) * spd);
    const vLen = slot.vel.length();
    if (vLen > 0.01) {
      _vfxTmpDir.copy(slot.vel).divideScalar(vLen);
      slot.mesh.quaternion.setFromUnitVectors(upAxis, _vfxTmpDir);
    }
    slot.mesh.scale.set(1, 1, 1);
    slot.mesh.visible = true;
    slot.life = 0.28 + Math.random() * 0.18;
    slot.maxLife = 0.46;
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
    onPlayerHit(damage, targetPos);
  }

  activeVFX.push({ type: 'ribbonCage', mesh: cageGroup, materials: [ribbonMat], life: 0.6, maxLife: 0.6 });
}

export function spawnDemonOrb(startPos, targetPos, damage = 65, options = {}) {
  const { isSplitParent = false, speed = 11.5, scale = 1.0, coreColor = 0xfff8d6, ringColor = 0xff2a6d } = options;
  let slot = null;
  for (let i = 0; i < ORB_POOL_SIZE; i++) {
    if (!demonOrbPool[i].active) {
      slot = demonOrbPool[i];
      break;
    }
  }
  if (!slot) return; // 達同場光彈上限，避免粒子與 Overdraw 爆炸

  slot.active = true;
  slot.group.position.copy(startPos);
  slot.group.scale.setScalar(isSplitParent ? 1.45 : scale);
  slot.coreMat.color.setHex(isSplitParent ? 0xffccd5 : coreColor);
  slot.shellMat.color.setHex(ringColor);
  slot.coronaMat.color.setHex(isSplitParent ? 0xff1e56 : ringColor);
  slot.group.visible = true;

  _vfxTmpDir.set(targetPos.x - startPos.x, targetPos.y + 1.0 - startPos.y, targetPos.z - startPos.z).normalize();
  slot.vel.copy(_vfxTmpDir).multiplyScalar(speed);
  slot.damage = damage;
  slot.isSplitParent = isSplitParent;
  slot.splitTimer = isSplitParent ? 0.92 : 0;
  slot.trailTimer = 0;
  slot.life = 3.2;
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

export function spawnSakuraCannonBeam(startPos, endPos) {
  let slot = null;
  for (let i = 0; i < SAKURA_BEAM_POOL_SIZE; i++) {
    if (!sakuraBeamPool[i].active) {
      slot = sakuraBeamPool[i];
      break;
    }
  }
  if (!slot) slot = sakuraBeamPool[0];

  const len = Math.max(0.5, startPos.distanceTo(endPos));
  slot.active = true;
  slot.len = len;
  slot.life = 0.46;
  slot.maxLife = 0.46;
  slot.group.position.copy(startPos);
  slot.group.lookAt(endPos);
  slot.group.scale.set(1.4, 1.4, len);
  slot.materials[0].opacity = 0.92;
  slot.materials[1].opacity = 0.95;
  slot.materials[2].opacity = 0.98;
  slot.group.visible = true;

  spawnShockwave(endPos, 0xf4a6c5, 5.0, 0.42);
  spawnSparks(endPos, 12, 0xf4a6c5, 8, 6);
  spawnSparks(startPos, 8, 0x9b2c8e, 6, 4);
}

export function spawnAscensionTransformVFX(pos, targetStage = 1) {
  const isAsc3 = targetStage === 3;
  // 一破：深海靛藍光效；三破：珍珠白與冰晶藍光效
  const primaryHex = isAsc3 ? 0xf0f9ff : 0x1d4ed8;
  const secondaryHex = isAsc3 ? 0x7dd3fc : 0x3b82f6;
  const accentHex = isAsc3 ? 0x38bdf8 : 0x60a5fa;
  const sparkHex = isAsc3 ? 0xffffff : 0x93c5fd;

  const basePos = pos.clone();
  const groundY = getGroundHeightAt(basePos.x, basePos.z);

  // 1. 腳下發光水波法陣（雙層光環 + 六芒水紋 + 擴散光暈）
  const circleGroup = new THREE.Group();
  circleGroup.position.set(basePos.x, groundY + 0.08, basePos.z);
  circleGroup.scale.set(0.25, 1, 0.25);

  const circleGeos = [];
  const circleMats = [];

  const outerGeo = new THREE.RingGeometry(1.42, 1.74, 48);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: secondaryHex,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  circleGroup.add(new THREE.Mesh(outerGeo, outerMat));
  circleGeos.push(outerGeo); circleMats.push(outerMat);

  const innerGeo = new THREE.RingGeometry(0.92, 1.06, 36);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: primaryHex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  circleGroup.add(new THREE.Mesh(innerGeo, innerMat));
  circleGeos.push(innerGeo); circleMats.push(innerMat);

  const hexGeo = new THREE.RingGeometry(0.42, 1.38, 6);
  hexGeo.rotateX(-Math.PI / 2);
  const hexMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.72,
    wireframe: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const hexMesh = new THREE.Mesh(hexGeo, hexMat);
  hexMesh.position.y = 0.02;
  circleGroup.add(hexMesh);
  circleGeos.push(hexGeo); circleMats.push(hexMat);

  const glowDiscGeo = new THREE.CircleGeometry(1.65, 36);
  glowDiscGeo.rotateX(-Math.PI / 2);
  const glowDiscMat = new THREE.MeshBasicMaterial({
    map: VFXTextures.shockRing,
    color: primaryHex,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  circleGroup.add(new THREE.Mesh(glowDiscGeo, glowDiscMat));
  circleGeos.push(glowDiscGeo); circleMats.push(glowDiscMat);

  scene.add(circleGroup);
  activeVFX.push({
    type: 'ascCircle',
    mesh: circleGroup,
    hexMesh,
    geometries: circleGeos,
    materials: circleMats,
    life: 0.85,
    maxLife: 0.85
  });

  // 2. 周身升起的螺旋水花光帶與水霧光柱
  const spiralGroup = new THREE.Group();
  spiralGroup.position.set(basePos.x, groundY, basePos.z);
  const spiralGeos = [];
  const spiralMats = [];

  for (let s = 0; s < 3; s++) {
    const startAng = (s / 3) * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const ang = startAng + t * Math.PI * 3.2;
      const r = 1.02 - t * 0.44 + Math.sin(t * Math.PI) * 0.16;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, 0.06 + t * 2.38, Math.sin(ang) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, s === 0 ? 0.055 : 0.036, 6, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: s === 0 ? primaryHex : (s === 1 ? secondaryHex : accentHex),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    spiralGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    spiralGeos.push(tubeGeo); spiralMats.push(tubeMat);
  }

  const veilCylGeo = new THREE.CylinderGeometry(0.68, 1.08, 2.25, 24, 1, true);
  const veilCylMat = new THREE.MeshBasicMaterial({
    color: secondaryHex,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const veilCyl = new THREE.Mesh(veilCylGeo, veilCylMat);
  veilCyl.position.y = 1.15;
  spiralGroup.add(veilCyl);
  spiralGeos.push(veilCylGeo); spiralMats.push(veilCylMat);

  scene.add(spiralGroup);
  activeVFX.push({
    type: 'ascSpiral',
    mesh: spiralGroup,
    geometries: spiralGeos,
    materials: spiralMats,
    life: 0.78,
    maxLife: 0.78
  });

  // 3. 環繞上升的水珠與光粒
  const orbCount = 24;
  for (let i = 0; i < orbCount; i++) {
    const isPearl = isAsc3 ? (i % 2 === 0) : (i % 3 === 0);
    const orbGeo = new THREE.OctahedronGeometry(isPearl ? 0.075 : 0.055, 0);
    const orbMat = new THREE.MeshBasicMaterial({
      color: isPearl ? sparkHex : (i % 2 === 0 ? secondaryHex : accentHex),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const orbMesh = new THREE.Mesh(orbGeo, orbMat);
    const ang = (i / orbCount) * Math.PI * 2 + Math.random() * 0.4;
    const radius = 0.65 + Math.random() * 0.52;
    const startY = groundY + 0.08 + Math.random() * 0.45;
    orbMesh.position.set(basePos.x + Math.cos(ang) * radius, startY, basePos.z + Math.sin(ang) * radius);
    scene.add(orbMesh);

    activeVFX.push({
      type: 'ascOrb',
      mesh: orbMesh,
      geometries: [orbGeo],
      materials: [orbMat],
      centerX: basePos.x,
      centerZ: basePos.z,
      angle: ang,
      angularVel: 6.8 + Math.random() * 3.8,
      radius,
      riseSpeed: 2.3 + Math.random() * 1.4,
      life: 0.55 + Math.random() * 0.28,
      maxLife: 0.83
    });
  }

  spawnShockwave(new THREE.Vector3(basePos.x, groundY, basePos.z), secondaryHex, 5.2, 0.45);
  spawnSparks(new THREE.Vector3(basePos.x, groundY + 0.9, basePos.z), 18, sparkHex, 5.8, 5.5);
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
const _vfxMasterHeadTarget = new THREE.Vector3();
export function updateVFXAndProjectiles(dt, elapsedTime, playerPos, onPlayerHit, onPlayerHeal, onShardExpired, masterHitCtx = null) {
  VFXTextures.scrollingPlasma.offset.y -= dt * 7.5;
  VFXTextures.ribbonRune.offset.y -= dt * 3.8;

  if (ferrisWheelRim && deepSeaSkyline.visible) {
    ferrisWheelRim.rotation.z += dt * 0.14;
  }
  if (skyDomeMesh) {
    skyDomeMesh.rotation.y += dt * (currentThemeIndex === 3 ? 0.012 : 0.008);
  }
  if (palmArenaState.active && palmLotusDiscMesh) {
    palmLotusDiscMesh.rotation.z += dt * 0.14;
  }
  // 更新寶具地面同心圓發光水波紋物件池
  for (let i = 0; i < NP_WATER_RIPPLE_POOL_SIZE; i++) {
    const wr = npWaterRipplePool[i];
    if (!wr.active) continue;
    wr.age += dt;
    const t = wr.age / wr.dur;
    if (t >= 1) {
      wr.active = false;
      wr.group.visible = false;
      continue;
    }
    const mSc = 0.55 + (1 - Math.pow(1 - t, 3)) * wr.maxRadius * 0.78;
    wr.mirrorDisc.scale.set(mSc, mSc, 1);
    wr.mirrorMat.opacity = Math.sin(t * Math.PI) * 0.24;
    for (let r = 0; r < wr.rings.length; r++) {
      const rg = wr.rings[r];
      const rt = (t - rg.delay) / (1 - rg.delay);
      if (rt <= 0 || rt >= 1) {
        rg.mat.opacity = 0;
        continue;
      }
      const easeOut = 1 - Math.pow(1 - rt, 2.6);
      const rad = 0.35 + easeOut * wr.maxRadius * (1.0 - r * 0.12);
      rg.mesh.scale.set(rad, rad, 1);
      rg.mesh.rotation.z += dt * (r % 2 === 0 ? 1.4 : -1.1);
      rg.mat.opacity = Math.pow(1 - rt, 1.35) * (r === 0 ? 0.92 : 0.72);
    }
  }
  // 更新寶具終結技極亮青白一文字斬擊光閃物件池
  for (let i = 0; i < NP_CROSS_FLASH_POOL_SIZE; i++) {
    const cf = npCrossFlashPool[i];
    if (!cf.active) continue;
    cf.age += dt;
    const t = cf.age / cf.dur;
    if (t >= 1) {
      cf.active = false;
      cf.group.visible = false;
      continue;
    }
    const expandX = t < 0.16 ? (0.25 + (t / 0.16) * 1.15) : (1.40 + (t - 0.16) * 0.35);
    const thinY = t < 0.14 ? (1.55 - (t / 0.14) * 0.25) : Math.max(0.02, 1.30 * Math.pow(1 - (t - 0.14) / 0.86, 2.2));
    cf.beamPivot.scale.set(expandX, thinY, thinY);
    const alpha = t < 0.18 ? 1.0 : Math.max(0, 1 - (t - 0.18) / 0.82);
    cf.outerMat.opacity = alpha * 0.96;
    cf.coreMat.opacity = Math.pow(alpha, 0.7);
    cf.vertMat.opacity = alpha * 0.85;
    const starSc = (1.0 - t * 0.65) * (t < 0.15 ? 9.2 : 7.0);
    cf.starSprite.scale.set(starSc, starSc, 1);
    cf.starMat.opacity = alpha;
  }
  // 更新裂地光紋物件池
  for (let i = 0; i < GROUND_CRACK_POOL_SIZE; i++) {
    const gc = groundCrackPool[i];
    if (!gc.active) continue;
    gc.age += dt;
    const t = gc.age / gc.dur;
    if (t >= 1) {
      gc.active = false;
      gc.group.visible = false;
      continue;
    }
    const grow = t < 0.14 ? (0.35 + (t / 0.14) * 0.75) : (1.10 + (t - 0.14) * 0.12);
    gc.crackMesh.scale.set(grow * gc.baseScale, grow * gc.baseScale, 1);
    gc.crackMat.opacity = t < 0.35 ? 0.96 : Math.max(0, 0.96 * (1 - (t - 0.35) / 0.65));
    const rGrow = 0.25 + (1 - Math.pow(1 - Math.min(1, t * 2.2), 2.5)) * 1.45;
    gc.ringMesh.scale.set(rGrow * gc.baseScale, rGrow * gc.baseScale, 1);
    gc.ringMesh.rotation.z += dt * 1.8;
    gc.ringMat.opacity = Math.max(0, (1 - Math.min(1, t * 2.1)) * 0.88);
  }
  // 更新斜向刀光殘影物件池
  for (let i = 0; i < DIAG_SLASH_POOL_SIZE; i++) {
    const ds = diagSlashPool[i];
    if (!ds.active) continue;
    ds.age += dt;
    const t = ds.age / ds.dur;
    if (t >= 1) {
      ds.active = false;
      ds.mesh.visible = false;
      continue;
    }
    const sc = (0.75 + (1 - Math.pow(1 - t, 2.4)) * 0.68) * ds.baseScale;
    ds.mesh.scale.set(sc, sc, 1);
    ds.mesh.rotation.z += dt * 5.2 * ds.spinDir;
    ds.mat.opacity = Math.pow(1 - t, 1.35) * 0.98;
  }
  if (palmArenaState.active && moonCellGroup && moonCellGroup.userData) {
    const mc = moonCellGroup.userData;
    // Moon Cell 極緩慢傾斜自轉 ＋ 柔和上下浮動 ＋ 運算核心反旋 ＋ 光暈呼吸明滅
    moonCellGroup.position.y = mc.basePos.y + Math.sin(elapsedTime * 0.85) * 1.15;
    mc.spinPivot.rotation.y += dt * 0.14;
    mc.spinPivot.rotation.x = 0.36 + Math.sin(elapsedTime * 0.45) * 0.06;
    mc.corePivot.rotation.y -= dt * 0.55;
    mc.coreShell.rotation.x += dt * 0.42;
    mc.coreShell.rotation.z -= dt * 0.38;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 1.9);
    const outerSc = 43.5 + pulse * 5.0;
    const innerSc = 23.0 + (1 - pulse) * 3.8;
    mc.haloOuterSprite.scale.set(outerSc, outerSc, 1);
    mc.haloOuterMat.opacity = 0.76 + pulse * 0.18;
    mc.haloOuterMat.rotation += dt * 0.05;
    mc.haloInnerSprite.scale.set(innerSc, innerSc, 1);
    mc.haloInnerMat.opacity = 0.80 + (1 - pulse) * 0.18;
    mc.haloInnerMat.rotation -= dt * 0.11;
  }
  if (coreTorsoPropsGroup.visible) {
    for (let i = 0; i < coreOrbitRings.length; i++) {
      coreOrbitRings[i].mesh.rotation.z += dt * coreOrbitRings[i].speed;
    }
  }
  if (lotusPerimeterGroup.visible) {
    for (let i = 0; i < lotusBlossoms.length; i++) {
      const lb = lotusBlossoms[i];
      lb.group.position.y = lb.baseY + Math.sin(elapsedTime * 1.6 + lb.phase) * 0.16;
      lb.flower.rotation.y += dt * 0.18;
    }
  }
  if (sakuraPetalField.visible) {
    const pAttr = petalGeo.attributes.position;
    const isGoldenDust = (currentThemeIndex === 3 || palmArenaState.active);
    for (let i = 0; i < petalCount; i++) {
      let py;
      if (isGoldenDust) {
        // 場景 4 金色蓮花天國：柔和電子金粉緩緩向上升起並微幅搖曳
        py = pAttr.getY(i) + petalSpeeds[i] * 0.55 * dt;
        if (py > 24.0) py = 0.3;
      } else {
        // 場景 2 和風電腦都市：淡粉櫻花花瓣左右搖曳緩慢飄落
        py = pAttr.getY(i) - petalSpeeds[i] * 0.85 * dt;
        if (py < 0.2) py = 23.5;
      }
      const swayAmp = isGoldenDust ? 0.65 : 1.45;
      const px = pAttr.getX(i) + Math.sin(elapsedTime * 1.65 + i * 0.73) * swayAmp * dt;
      const pz = pAttr.getZ(i) + Math.cos(elapsedTime * 1.35 + i * 0.57) * (swayAmp * 0.78) * dt;
      pAttr.setXYZ(i, px, py, pz);
    }
    pAttr.needsUpdate = true;
    // 場景 2 花瓣群極緩慢旋轉，增添風吹旋舞飄落層次
    if (!isGoldenDust) {
      sakuraPetalField.rotation.y += dt * 0.04;
    } else {
      sakuraPetalField.rotation.y += dt * 0.015;
    }
  }

  for (const f of healingFountains) {
    f.healRing.rotation.z += dt * 1.8;
    f.waterJet.rotation.y += dt * 3.2;
    if (f.healCooldown > 0) f.healCooldown -= dt;
    f.sparkTimer = (f.sparkTimer || 0) - dt;

    // 節流噴泉粒子生成（每 0.16s 生成 2 顆水珠，大幅減少背景 Draw Calls）
    const isHealingNow = playerPos.distanceTo(f.pos) < 2.65;
    if (f.sparkTimer <= 0) {
      f.sparkTimer = isHealingNow ? 0.10 : 0.18;
      const tierH = 0.75 + Math.random() * 1.75;
      _vfxNozzlePos.set(f.pos.x, f.pos.y + tierH, f.pos.z);
      const col = isHealingNow ? 0x34d399 : 0x7cebff;
      spawnSparks(_vfxNozzlePos, isHealingNow ? 3 : 2, col, 5.0, 2.8);
    }

    if (isHealingNow && f.healCooldown <= 0) {
      f.healCooldown = 0.8;
      if (onPlayerHeal) onPlayerHeal(85, 30, f.pos);
      spawnShockwave(f.pos, 0x34d399, 3.6, 0.45);
      _vfxNozzlePos.set(f.pos.x, f.pos.y + 0.8, f.pos.z);
      spawnSparks(_vfxNozzlePos, 6, 0x34d399, 5, 6);
    }
  }

  for (let i = sakuraShards.length - 1; i >= 0; i--) {
    const s = sakuraShards[i];
    if (s.collected) continue;
    // 雙層五瓣櫻花：離地 1.0~1.2 柔和上下浮動 + 緩慢傾斜自轉，各角度皆清楚呈現五瓣剪影
    s.petalGem.position.y = 1.12 + Math.sin(elapsedTime * 2.5 + s.id) * 0.13;
    s.petalGem.rotation.y += dt * 1.35;
    s.petalGem.rotation.x = 0.42 + Math.sin(elapsedTime * 1.4 + s.id) * 0.12;
    if (s.innerBlossom) s.innerBlossom.rotation.z = Math.PI / 5 + Math.sin(elapsedTime * 1.8 + s.id) * 0.12;
    // 地面柔和櫻花投影圓環與外圈反向緩慢旋轉
    s.halo.rotation.y += dt * 0.85;
    if (s.groundRim) s.groundRim.rotation.y -= dt * 1.15;
    if (s.lightBeam) {
      const bScale = 0.92 + Math.sin(elapsedTime * 2.8 + s.id) * 0.10;
      s.lightBeam.scale.set(bScale, 1, bScale);
    }

    s.lifeTimer += dt;
    const distToPlayer = playerPos.distanceTo(s.pos);
    if (distToPlayer > 52 || s.lifeTimer > 55) {
      scene.remove(s.group);
      sakuraShards.splice(i, 1);
      if (onShardExpired) onShardExpired();
    }
  }

  // 更新櫻花碎片拾取花瓣擴散粒子池
  for (let i = 0; i < PETAL_BURST_POOL_SIZE; i++) {
    const pb = petalBurstPool[i];
    if (!pb.active) continue;
    pb.life -= dt;
    if (pb.life <= 0) {
      pb.active = false;
      pb.mesh.visible = false;
      continue;
    }
    const ratio = pb.life / pb.maxLife;
    pb.mesh.position.addScaledVector(pb.vel, dt);
    pb.vel.y -= 4.2 * dt;
    pb.vel.x *= Math.pow(0.28, dt);
    pb.vel.z *= Math.pow(0.28, dt);
    pb.mesh.rotation.x += pb.rotVel.x * dt;
    pb.mesh.rotation.y += pb.rotVel.y * dt;
    pb.mesh.rotation.z += pb.rotVel.z * dt;
    pb.mat.opacity = Math.min(1, ratio * 1.35);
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
        onPlayerHit(32, bh.pos);
      }
    }

    if (bh.life <= 0) {
      bh.materials.forEach(m => m.dispose());
      scene.remove(bh.group);
      blackHoles.splice(i, 1);
    }
  }

  _vfxHeadTarget.set(playerPos.x, playerPos.y + 1.15, playerPos.z);

  // 更新電子牆受擊局部瞬閃狀態（0.15s 後自動還原共用材質）
  for (let i = flashingCoverWalls.length - 1; i >= 0; i--) {
    const cw = flashingCoverWalls[i];
    cw.flashTimer -= dt;
    if (cw.flashTimer <= 0) {
      cw.flashTimer = 0;
      if (cw.wallMesh) cw.wallMesh.material = sharedMaterials.barrierFill;
      flashingCoverWalls.splice(i, 1);
    }
  }

  // 更新敵人彈幕物件池（零配置回收重用 ＋ 電子牆／障礙柱掩體阻擋判定）
  for (let i = 0; i < ORB_POOL_SIZE; i++) {
    const p = demonOrbPool[i];
    if (!p.active) continue;
    p.life -= dt;
    const prevX = p.group.position.x;
    const prevY = p.group.position.y;
    const prevZ = p.group.position.z;
    p.group.position.addScaledVector(p.vel, dt);
    p.shell.rotation.x += dt * 7.5;
    p.shell.rotation.y += dt * 5.5;

    // 檢測一般遠程飛彈是否撞擊場地電子矮牆或實體障礙柱（重砲 ATK_HEAVY / 跳砸 / 緩速陣不走此通道，照常穿透）
    const hitWall = testSegmentHitCoverWalls(
      prevX, prevY, prevZ,
      p.group.position.x, p.group.position.y, p.group.position.z,
      0.22
    );
    if (hitWall) {
      if (hitWall.isBarrier) {
        triggerCoverWallFlash(hitWall);
      }
      spawnSparks(_vfxImpactPos, 7, 0x5ce8ff, 5.4, 3.0);
      spawnSparks(_vfxImpactPos, 3, 0xe0f7ff, 3.6, 2.2);
      SoundFX.playSlash(1080, 0.045);
      p.active = false;
      p.group.visible = false;
      continue;
    }

    p.trailTimer += dt;
    if (p.trailTimer >= 0.11) {
      p.trailTimer = 0;
      spawnSparks(p.group.position, 1, p.shellMat.color.getHex(), 2.0, 1.2);
    }

    if (p.isSplitParent) {
      p.splitTimer -= dt;
      const distToPlayer = p.group.position.distanceTo(_vfxHeadTarget);
      const localGround = getGroundHeightAt(p.group.position.x, p.group.position.z);
      const isLowEnough = p.group.position.y <= localGround + 2.35;
      if ((isLowEnough && p.splitTimer <= 0.35) || distToPlayer < 6.0 || p.splitTimer <= 0) {
        _vfxSplitOrigin.copy(p.group.position);
        _vfxTmpVec.set(_vfxSplitOrigin.x, localGround, _vfxSplitOrigin.z);
        spawnShockwave(_vfxTmpVec, 0xbe123c, 6.2, 0.48);
        spawnSparks(_vfxSplitOrigin, 10, 0xff4d6d, 7, 5);
        SoundFX.playHit(false);

        const dx = playerPos.x - _vfxSplitOrigin.x;
        const dz = playerPos.z - _vfxSplitOrigin.z;
        const horizDist = Math.max(4.5, Math.hypot(dx, dz));
        const baseYaw = Math.atan2(dx, dz);

        p.active = false;
        p.group.visible = false;

        for (let s = -2; s <= 2; s++) {
          const ang = baseYaw + s * 0.20;
          _vfxSubTarget.set(
            _vfxSplitOrigin.x + Math.sin(ang) * horizDist,
            playerPos.y + 0.05,
            _vfxSplitOrigin.z + Math.cos(ang) * horizDist
          );
          spawnDemonOrb(_vfxSplitOrigin, _vfxSubTarget, Math.round(p.damage * 0.68), { isSplitParent: false, speed: 13.0, scale: 0.74 });
        }
        continue;
      }
    }

    if (p.group.position.distanceTo(_vfxHeadTarget) < 1.15) {
      spawnShockwave(p.group.position, 0xff1e56, 3.2, 0.32);
      spawnSparks(p.group.position, 8, 0xffd166, 6, 4);
      onPlayerHit(p.damage, p.group.position);
      p.active = false;
      p.group.visible = false;
      continue;
    }
    if (masterHitCtx && masterHitCtx.active && masterHitCtx.masterPos) {
      _vfxMasterHeadTarget.set(masterHitCtx.masterPos.x, masterHitCtx.masterPos.y + 1.05, masterHitCtx.masterPos.z);
      if (p.group.position.distanceTo(_vfxMasterHeadTarget) < 1.12) {
        spawnShockwave(p.group.position, 0xff2a55, 2.8, 0.28);
        spawnSparks(p.group.position, 8, 0xfde047, 5, 3);
        if (masterHitCtx.onMasterHit) masterHitCtx.onMasterHit(p.damage, p.group.position);
        p.active = false;
        p.group.visible = false;
        continue;
      }
    }
    if (p.life <= 0) {
      p.active = false;
      p.group.visible = false;
    }
  }

  // 更新 Sakura Bot 重砲雷射物件池
  for (let i = 0; i < SAKURA_BEAM_POOL_SIZE; i++) {
    const sb = sakuraBeamPool[i];
    if (!sb.active) continue;
    sb.life -= dt;
    if (sb.life <= 0) {
      sb.active = false;
      sb.group.visible = false;
      continue;
    }
    const ratio = sb.life / sb.maxLife;
    const radialScale = 0.45 + ratio * 0.95;
    sb.group.scale.set(radialScale, radialScale, sb.len);
    sb.materials[0].opacity = ratio * 0.90;
    sb.materials[1].opacity = ratio * 0.90;
    sb.materials[2].opacity = ratio * 0.98;
  }

  // 更新火花物件池（零配置）
  for (let i = 0; i < SPARK_POOL_SIZE; i++) {
    const sp = sparkPool[i];
    if (!sp.active) continue;
    sp.life -= dt;
    if (sp.life <= 0) {
      sp.active = false;
      sp.mesh.visible = false;
      continue;
    }
    const ratio = sp.life / sp.maxLife;
    sp.mesh.position.addScaledVector(sp.vel, dt);
    sp.vel.y -= 14 * dt;
    const spd = sp.vel.length();
    if (spd > 0.1) {
      _vfxTmpDir.copy(sp.vel).divideScalar(spd);
      sp.mesh.quaternion.setFromUnitVectors(upAxis, _vfxTmpDir);
    }
    sp.mesh.scale.set(ratio, ratio * Math.min(2.2, 0.6 + spd * 0.15), ratio);
    sp.mat.opacity = ratio;
  }

  // 更新衝擊波物件池
  for (let i = 0; i < SHOCK_POOL_SIZE; i++) {
    const sh = shockPool[i];
    if (!sh.active) continue;
    sh.life -= dt;
    if (sh.life <= 0) {
      sh.active = false;
      sh.mesh.visible = false;
      continue;
    }
    const ratio = sh.life / sh.maxLife;
    const s = 0.6 + (1 - ratio) * sh.maxScale;
    sh.mesh.scale.set(s, s, 1);
    sh.mat.opacity = ratio * 0.92;
  }

  // 更新霧氣物件池
  for (let i = 0; i < MIST_POOL_SIZE; i++) {
    const ms = mistPool[i];
    if (!ms.active) continue;
    ms.life -= dt;
    if (ms.life <= 0) {
      ms.active = false;
      ms.sprite.visible = false;
      continue;
    }
    const ratio = ms.life / ms.maxLife;
    ms.sprite.position.addScaledVector(ms.vel, dt);
    ms.sprite.scale.multiplyScalar(1 + dt * 0.85);
    ms.mat.opacity = ratio * ms.baseOpacity;
  }

  // 更新 Sakura Hand 支援補血連線池
  for (let i = 0; i < SUPPORT_TETHER_POOL_SIZE; i++) {
    const tb = supportTetherPool[i];
    if (!tb.active) continue;
    tb.life -= dt;
    if (tb.life <= 0) {
      tb.active = false;
      tb.targetEnemy = null;
      tb.group.visible = false;
      continue;
    }
    if (tb.targetEnemy && tb.targetEnemy.group && tb.targetEnemy.hp > 0) {
      const tp = tb.targetEnemy.group.position;
      tb.endPos.set(tp.x, tp.y + 1.25, tp.z);
    }
    const ratio = tb.life / tb.maxLife;
    const len = Math.max(0.2, tb.startPos.distanceTo(tb.endPos));
    const pulseW = 0.65 + 0.55 * Math.sin(elapsedTime * 22) * ratio;
    tb.group.position.copy(tb.startPos);
    tb.group.lookAt(tb.endPos);
    tb.group.scale.set(pulseW, pulseW, len);
    tb.outerMat.opacity = ratio * 0.85;
    tb.coreMat.opacity = ratio * 0.96;
  }

  // 更新友軍粉紅護盾／攻防強化光環池
  for (let i = 0; i < ALLY_HALO_POOL_SIZE; i++) {
    const ah = allyBuffHaloPool[i];
    if (!ah.active) continue;
    ah.life -= dt;
    const en = ah.targetEnemy;
    if (ah.life <= 0 || !en || en.hp <= 0 || en.dyingTimer > 0 || !en.group.parent) {
      if (en) en.supportBuffTimer = 0;
      ah.active = false;
      ah.targetEnemy = null;
      ah.group.visible = false;
      continue;
    }
    en.supportBuffTimer = Math.max(0, ah.life);
    ah.group.position.copy(en.group.position);
    ah.torusMesh.rotation.z += dt * 2.4;
    ah.torusMesh.position.y = 1.15 + Math.sin(elapsedTime * 3.6 + i) * 0.14;
    ah.ringMesh.rotation.z -= dt * 1.8;
    const fade = Math.min(1, ah.life / 1.2);
    ah.torusMat.opacity = 0.78 * fade;
    ah.ringMat.opacity = 0.42 * fade;
  }

  // 更新花瓣泥沼（櫻花電子緩速結界）物件池與玩家踩踏判定
  playerInsideDebuffZone = false;
  for (let i = 0; i < DEBUFF_ZONE_POOL_SIZE; i++) {
    const dz = debuffZonePool[i];
    if (!dz.active) continue;
    dz.life -= dt;
    if (dz.life <= 0) {
      dz.active = false;
      dz.group.visible = false;
      continue;
    }
    const fade = Math.min(1, dz.life / 0.7);
    const pulse = 0.86 + 0.14 * Math.sin(elapsedTime * 5.2 + i);
    dz.discMesh.rotation.y += dt * 0.58;
    dz.innerMesh.rotation.y -= dt * 1.25;
    dz.discMat.opacity = 0.84 * fade * pulse;
    dz.innerMat.opacity = 0.48 * fade;
    dz.rimMat.opacity = 0.85 * fade * pulse;

    const d2D = Math.hypot(playerPos.x - dz.pos.x, playerPos.z - dz.pos.z);
    if (d2D <= dz.radius && Math.abs(playerPos.y - dz.pos.y) < 2.2) {
      playerInsideDebuffZone = true;
      dz.tickTimer -= dt;
      if (dz.tickTimer <= 0) {
        dz.tickTimer = 1.0;
        if (onPlayerHit) onPlayerHit(dz.dps, dz.pos, { isDot: true });
        _vfxTmpVec.set(playerPos.x, playerPos.y + 0.35, playerPos.z);
        spawnSparks(_vfxTmpVec, 3, dz.sparkColor || 0xe86a9c, 3.8, 2.4);
      }
    }
  }

  // 更新 Floor 1 / Floor 5 / Floor 6 魔神柱擴散地面衝擊環池（可以 Shift 無敵幀穿越）
  for (let i = 0; i < PILLAR_SHOCK_RING_POOL_SIZE; i++) {
    const sr = pillarShockRingPool[i];
    if (!sr.active) continue;
    sr.curRadius += sr.speed * dt;
    if (sr.curRadius >= sr.maxRadius) {
      sr.active = false;
      sr.group.visible = false;
      continue;
    }
    const progress = sr.curRadius / sr.maxRadius;
    const fade = Math.max(0, 1 - Math.pow(progress, 2.2));
    sr.group.scale.set(sr.curRadius, 1, sr.curRadius);
    sr.flatMat.opacity = 0.74 * fade;
    sr.torusMat.opacity = 0.96 * fade;

    if (!sr.hitPlayer && Math.abs(playerPos.y - sr.pos.y) < 1.85) {
      const dist2D = Math.hypot(playerPos.x - sr.pos.x, playerPos.z - sr.pos.z);
      if (Math.abs(dist2D - sr.curRadius) <= sr.ringThickness) {
        sr.hitPlayer = true;
        if (onPlayerHit) onPlayerHit(sr.damage, sr.pos);
        _vfxTmpVec.set(playerPos.x, playerPos.y + 0.6, playerPos.z);
        spawnSparks(_vfxTmpVec, 8, sr.color, 5.5, 3.6);
      }
    }
  }

  // 更新 Floor 2〈雷霆掃射〉＆ Floor 6 雙向旋轉雷射掃射物件池
  for (let i = 0; i < PILLAR_SWEEP_POOL_SIZE; i++) {
    const sl = pillarSweepLaserPool[i];
    if (!sl.active) continue;
    if (sl.hitCd > 0) sl.hitCd = Math.max(0, sl.hitCd - dt);

    if (sl.warnTimer > 0) {
      sl.warnTimer -= dt;
      const blink = 0.45 + 0.50 * Math.abs(Math.sin(elapsedTime * 18));
      sl.warnMat.opacity = blink;
      if (sl.warnTimer <= 0) {
        sl.armA.warnMesh.visible = false;
        sl.armA.outerMesh.visible = true;
        sl.armA.coreMesh.visible = true;
        if (sl.dual) {
          sl.armB.warnMesh.visible = false;
          sl.armB.outerMesh.visible = true;
          sl.armB.coreMesh.visible = true;
        }
        SoundFX.playBeamLaser();
      }
      continue;
    }

    sl.sweepTimer -= dt;
    if (sl.sweepTimer <= 0) {
      sl.active = false;
      sl.root.visible = false;
      continue;
    }

    const p = 1 - sl.sweepTimer / Math.max(0.01, sl.sweepDur);
    sl.curAngle = sl.startAngle + sl.sweepArc * sl.dir * p;
    sl.root.rotation.y = sl.curAngle;
    const pulseW = 0.88 + Math.sin(elapsedTime * 32) * 0.22;
    const fade = Math.min(1, sl.sweepTimer / 0.35);
    sl.armA.arm.scale.set(pulseW, pulseW, sl.length);
    if (sl.dual) sl.armB.arm.scale.set(pulseW, pulseW, sl.length);
    sl.outerMat.opacity = 0.74 * fade;
    sl.coreMat.opacity = 0.96 * fade;

    if (sl.hitCd <= 0 && Math.abs(playerPos.y - sl.baseY) < 2.2) {
      const px = playerPos.x - sl.origin.x;
      const pz = playerPos.z - sl.origin.z;
      const checkAngles = sl.dual ? [sl.curAngle, sl.curAngle + Math.PI] : [sl.curAngle];
      for (let a = 0; a < checkAngles.length; a++) {
        const ang = checkAngles[a];
        const dx = Math.sin(ang);
        const dz = Math.cos(ang);
        const proj = px * dx + pz * dz;
        if (proj >= 1.2 && proj <= sl.length) {
          const perp = Math.abs(px * dz - pz * dx);
          if (perp <= 0.76) {
            sl.hitCd = 0.55;
            if (onPlayerHit) onPlayerHit(sl.damage, sl.origin);
            _vfxTmpVec.set(playerPos.x, playerPos.y + 0.9, playerPos.z);
            spawnSparks(_vfxTmpVec, 10, sl.color, 6.2, 4.0);
            break;
          }
        }
      }
    }
  }

  // 更新殺生院推掌扇形衝擊波物件池
  for (let i = 0; i < KIARA_PALM_POOL_SIZE; i++) {
    const pw = kiaraPalmWavePool[i];
    if (!pw.active) continue;
    pw.life -= dt;
    if (pw.life <= 0) {
      pw.active = false;
      pw.group.visible = false;
      continue;
    }
    const ratio = pw.life / pw.maxLife;
    pw.group.position.addScaledVector(pw.vel, dt);
    const expand = 1 + (1 - ratio) * 0.95;
    pw.group.scale.set(expand, 1, expand * 0.85);
    pw.outerMat.opacity = ratio * 0.90;
    pw.innerMat.opacity = ratio * 0.94;

    if (!pw.hasHit) {
      const dist2D = Math.hypot(playerPos.x - pw.group.position.x, playerPos.z - pw.group.position.z);
      if (dist2D < pw.hitRadius * expand * 0.72 && Math.abs(playerPos.y - pw.group.position.y) < 2.5) {
        pw.hasHit = true;
        if (onPlayerHit) onPlayerHit(pw.damage, pw.group.position);
        moveEntitySafely(playerPos, pw.dir.x * 3.8, pw.dir.z * 3.8, 0.5);
        spawnShockwave(playerPos, 0xff4fa3, 4.6, 0.38);
      }
    }
  }

  // 更新輔助魔神柱紅光落雷預警與落雷打擊池
  for (let i = 0; i < KIARA_LIGHTNING_POOL_SIZE; i++) {
    const kl = kiaraLightningPool[i];
    if (!kl.active) continue;
    if (!kl.struck) {
      kl.warnTimer -= dt;
      const p = Math.min(1, 1 - Math.max(0, kl.warnTimer / kl.warnDuration));
      kl.warnFill.scale.setScalar(0.15 + p * 0.85);
      kl.ringMat.opacity = 0.65 + 0.35 * Math.sin(elapsedTime * 28);
      kl.fillMat.opacity = 0.16 + p * 0.32;
      if (kl.warnTimer <= 0) {
        kl.struck = true;
        kl.warnRing.visible = false;
        kl.warnFill.visible = false;
        kl.boltGroup.visible = true;
        kl.boltGroup.scale.set(1.15, 1, 1.15);
        SoundFX.playBeamLaser();
        spawnShockwave(kl.pos, 0xd946ef, 5.2, 0.42);
        _vfxTmpVec.set(kl.pos.x, kl.pos.y + 0.5, kl.pos.z);
        spawnSparks(_vfxTmpVec, 12, 0xfef08a, 7.5, 6.0);
        const d2D = Math.hypot(playerPos.x - kl.pos.x, playerPos.z - kl.pos.z);
        if (d2D <= kl.radius && Math.abs(playerPos.y - kl.pos.y) < 2.6) {
          if (onPlayerHit) onPlayerHit(kl.damage, kl.pos);
        }
      }
    } else {
      kl.strikeTimer -= dt;
      if (kl.strikeTimer <= 0) {
        kl.active = false;
        kl.group.visible = false;
        continue;
      }
      const r = kl.strikeTimer / 0.36;
      kl.boltGroup.scale.set(0.35 + r * 0.9, 1, 0.35 + r * 0.9);
      kl.boltOuterMat.opacity = r * 0.92;
      kl.boltCoreMat.opacity = r * 0.98;
    }
  }

  // 更新殺生院 Phase 1 寶具 Stage 1：8 隻無縫連接之純白細長發光手臂由底部快速伸出並優雅搖曳
  if (kiaraNpArmsPool.active) {
    const p = kiaraNpArmsPool;
    p.timer += dt;
    const riseP = Math.min(1, p.timer / 0.78);
    const easeRise = 1 - Math.pow(1 - riseP, 3);
    const fadeOut = p.timer > 2.45 ? Math.max(0, 1 - (p.timer - 2.45) / 0.90) : 1.0;
    p.armMat.opacity = Math.min(1, p.timer / 0.25) * 0.82 * fadeOut;
    for (let i = 0; i < p.arms.length; i++) {
      const a = p.arms[i];
      const sway = Math.sin(elapsedTime * 3.8 + a.phase) * 0.09;
      a.pivot.position.y = -2.6 + (a.targetY + 2.6) * easeRise + Math.sin(elapsedTime * 2.6 + a.phase) * 0.14;
      a.pivot.rotation.x = a.leanIn * easeRise + sway;
    }
    if (p.timer >= p.dur) {
      p.active = false;
      p.root.visible = false;
    }
  }

  // 更新殺生院 Phase 1 寶具 Stage 1.5：地面黑洞空間裂縫視覺、紅眼開合閃爍與持續向心引力拉扯
  if (kiaraGroundRiftPool.active) {
    const r = kiaraGroundRiftPool;
    r.timer += dt;
    const openP = Math.min(1, r.timer / 0.36);
    const openEase = 1 - Math.pow(1 - openP, 3);
    r.group.scale.setScalar(0.15 + openEase * 0.85);

    // 警示環脈動 ＋ 倒數環向中心收縮
    const remainRatio = Math.max(0, 1 - r.timer / Math.max(0.01, r.pullDur));
    r.hazardMat.opacity = 0.65 + 0.32 * Math.sin(elapsedTime * 20);
    r.shrinkRing.scale.setScalar(Math.max(0.08, remainRatio));
    r.shrinkMat.opacity = 0.55 + (1 - remainRatio) * 0.40;

    // 裂縫內 12 顆紅色魔神柱眼球微幅閃爍開合
    for (let i = 0; i < r.eyes.length; i++) {
      const e = r.eyes[i];
      const blink = 0.35 + 0.65 * Math.abs(Math.sin(elapsedTime * e.speed + e.phase));
      e.pivot.scale.set(1, 1, blink);
    }

    // 引力掙扎階段：持續施加朝裂縫中心拉扯之向心力，玩家需跑動與 [Shift] 衝刺逃離半徑 4.8
    if (!r.resolved && r.timer < r.pullDur && playerPos) {
      const dx = r.pos.x - playerPos.x;
      const dz = r.pos.z - playerPos.z;
      const dist2D = Math.hypot(dx, dz);
      if (dist2D > 0.35 && dist2D < r.radius * 2.4 && Math.abs(playerPos.y - r.pos.y) < 3.5) {
        const pullSpd = 4.45 * (dist2D < r.radius ? 1.05 : 0.72);
        moveEntitySafely(playerPos, (dx / dist2D) * pullSpd * dt, (dz / dist2D) * pullSpd * dt, 0.45);
      }
      if (Math.random() < 0.55) {
        const ang = Math.random() * Math.PI * 2;
        const rad = r.radius * (0.4 + Math.random() * 0.7);
        _vfxTmpVec.set(r.pos.x + Math.cos(ang) * rad, r.pos.y + 0.35, r.pos.z + Math.sin(ang) * rad);
        spawnSparks(_vfxTmpVec, 1, Math.random() < 0.5 ? 0xe879f9 : 0xff1e56, 3.8, 2.2);
      }
    }
  }

  // 更新殺生院 P2_SIGIL（掌心六芒星魔法陣，倒數 1.5s 後爆發）
  for (let i = 0; i < P2_SIGIL_POOL_SIZE; i++) {
    const sg = p2SigilPool[i];
    if (!sg.active) continue;
    sg.disc.rotation.y += dt * 1.4;
    if (!sg.detonated) {
      sg.timer -= dt;
      const p = Math.min(1, 1 - Math.max(0, sg.timer / sg.delay));
      sg.fill.scale.setScalar(0.1 + p * 0.9);
      sg.discMat.opacity = 0.68 + 0.30 * Math.sin(elapsedTime * 22);
      sg.fillMat.opacity = 0.16 + p * 0.36;
      if (sg.timer <= 0) {
        sg.detonated = true;
        sg.disc.visible = false;
        sg.fill.visible = false;
        sg.blast.visible = true;
        SoundFX.playBeamLaser();
        spawnShockwave(sg.pos, 0xff4fa3, sg.radius * 2.1, 0.50);
        _vfxTmpVec.set(sg.pos.x, sg.pos.y + 0.6, sg.pos.z);
        spawnSparks(_vfxTmpVec, 14, 0xfde047, 8.5, 7.5);
        const d2D = Math.hypot(playerPos.x - sg.pos.x, playerPos.z - sg.pos.z);
        if (d2D <= sg.radius && Math.abs(playerPos.y - sg.pos.y) < 3.0) {
          if (onPlayerHit) onPlayerHit(sg.damage, sg.pos);
        }
      }
    } else {
      sg.blastTimer -= dt;
      if (sg.blastTimer <= 0) {
        sg.active = false;
        sg.group.visible = false;
        continue;
      }
      const r = sg.blastTimer / 0.45;
      sg.blast.scale.set(0.5 + r * 0.7, 1, 0.5 + r * 0.7);
      sg.blastMat.opacity = r * 0.92;
    }
  }

  // 更新殺生院 P2_BEAM（「傲慢的吐息」：淡綠預警廊道 -> 由上而下 3 層淡綠色多層次流動風暴＋高速淡綠光粒）
  if (p2HiganBeamSlot.active) {
    const b = p2HiganBeamSlot;
    if (!b.fired) {
      b.warnTimer -= dt;
      const p = Math.min(1, 1 - Math.max(0, b.warnTimer / b.warnDur));
      b.warnMat.opacity = 0.22 + p * 0.44 * (0.65 + 0.35 * Math.sin(elapsedTime * 28));
      b.warnCoreMat.opacity = 0.48 + p * 0.46;
      if (b.warnTimer <= 0) {
        b.fired = true;
        b.warnStrip.visible = false;
        b.warnCenter.visible = false;
        b.stormPivot.visible = true;
        b.groundRing.visible = true;
        SoundFX.playSlash(260, 0.36);
        _vfxTmpVec.set(b.laneX, b.floorY + 0.25, b.centerZ + 0.6);
        spawnShockwave(_vfxTmpVec, 0xb8ffd0, 10.5, 0.55);
        spawnShockwave(_vfxTmpVec, 0x7ae8a8, 7.2, 0.46);
        spawnSparks(_vfxTmpVec, 20, 0xb8ffd0, 11.0, 7.5);
      }
    } else {
      b.fireTimer -= dt;
      // UV 由頂端(殺生院口部)高速向下捲動至掌心，搭配 3 層風錐差速旋動
      p2StormTexInner.offset.y += dt * 5.8;
      p2StormTexMid.offset.y += dt * 4.4;
      p2StormTexOuter.offset.y += dt * 3.2;
      b.cone1.rotation.y += dt * 4.8;
      b.cone2.rotation.y -= dt * 3.4;
      b.cone3.rotation.y += dt * 2.2;

      // 高速飛向掌心的淡綠光點粒子（零 PointLight）
      if (Math.random() < 0.78) {
        const tDrop = Math.random();
        _vfxTmpVec.set(
          b.laneX + (Math.random() - 0.5) * (1.4 + tDrop * 4.2),
          b.floorY + 13.5 * (1 - tDrop) + 0.6,
          b.centerZ - 21.0 * (1 - tDrop) + 1.2
        );
        spawnSparks(_vfxTmpVec, 2, Math.random() < 0.5 ? 0xb8ffd0 : 0x7ae8a8, 9.5, 3.8);
      }

      if (!b.hasHit && Math.abs(playerPos.x - b.laneX) <= b.halfWidth && Math.abs(playerPos.y - b.floorY) < 3.5) {
        b.hasHit = true;
        _vfxTmpVec.set(b.laneX, b.floorY, playerPos.z - 2.0);
        if (onPlayerHit) onPlayerHit(b.damage, _vfxTmpVec);
      }
      if (b.fireTimer <= 0) {
        b.active = false;
        b.group.visible = false;
        b.stormPivot.visible = false;
        b.groundRing.visible = false;
      } else {
        const r = b.fireTimer / b.fireDur;
        const flare = 0.65 + (1 - r) * 0.52;
        b.stormPivot.scale.set(flare, 1, flare);
        b.layer1Mat.opacity = r * 0.90;
        b.layer2Mat.opacity = r * 0.72;
        b.layer3Mat.opacity = r * 0.50;
        b.groundRing.scale.setScalar(0.75 + (1 - r) * 1.15);
        b.groundRingMat.opacity = r * 0.76;
      }
    }
  }

  // 更新殺生院 P2_BREATH（「獸的權能」：橫掃手掌平台的衝擊波，未閃避受擊時附加 1.5 秒暈眩）
  for (let i = 0; i < P2_BREATH_POOL_SIZE; i++) {
    const bw = p2BreathPool[i];
    if (!bw.active) continue;
    bw.curZ += bw.speed * dt;
    bw.group.position.set(bw.centerX, bw.floorY, bw.curZ);
    const prog = (bw.curZ - (bw.endZ - 22.5)) / 22.5;
    const fade = Math.max(0, 1 - Math.max(0, (prog - 0.72) / 0.28));
    bw.waveMat.opacity = 0.85 * fade;
    bw.mistMat.opacity = 0.62 * fade;

    if (Math.random() < 0.4) {
      _vfxTmpVec.set(bw.centerX + (Math.random() - 0.5) * 16, bw.floorY + 1.0, bw.curZ);
      spawnSparks(_vfxTmpVec, 1, Math.random() < 0.5 ? 0xfde047 : 0xff4fa3, 4.5, 2.5);
    }

    if (!bw.hasHit && Math.abs(playerPos.z - bw.curZ) < 1.35 && Math.abs(playerPos.y - bw.floorY) < 3.2) {
      bw.hasHit = true;
      _vfxTmpVec.set(playerPos.x, bw.floorY, bw.curZ - 2.0);
      if (onPlayerHit) onPlayerHit(bw.damage, _vfxTmpVec, { stunDuration: 1.5 });
      moveEntitySafely(playerPos, 0, 2.6, 0.5);
    }

    if (bw.curZ >= bw.endZ) {
      bw.active = false;
      bw.group.visible = false;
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
      onPlayerHit(bm.damage, bm.endPos);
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

  // 空洞深淵電子警戒波紋呼吸閃爍
  voidHazardRippleMat.opacity = 0.58 + Math.sin(elapsedTime * 3.4) * 0.16;
  voidHazardRimMat.opacity = 0.74 + Math.sin(elapsedTime * 4.6) * 0.18;

  // Theme 3 呼吸脈動粉紫神經節點 / 懸浮數據方尖碑 / Theme 4 佛光光環動態更新
  for (let i = 0; i < animatedSceneProps.length; i++) {
    const ap = animatedSceneProps[i];
    if (ap.kind === 'neuralPulse') {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.1 + ap.phase);
      const sc = 0.92 + pulse * 0.18;
      ap.mesh.scale.setScalar(sc);
      ap.mesh.position.y = ap.baseY + Math.sin(elapsedTime * 2.0 + ap.phase) * 0.08;
      ap.mat.emissiveIntensity = 0.65 + pulse * 1.15;
    } else if (ap.kind === 'floatSpin') {
      ap.mesh.rotation.y += dt * ap.spinSpeed;
      ap.mesh.position.y = ap.baseY + Math.sin(elapsedTime * 2.2 + ap.phase) * 0.22;
    } else if (ap.kind === 'haloSpin') {
      ap.mesh.rotation.y += dt * ap.spinSpeed;
    }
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
    } else if (v.type === 'iceTrack') {
      const fade = Math.pow(ratio, 0.8);
      v.materials[0].opacity = fade * 0.88;
      v.materials[1].opacity = fade * 0.55;
      v.mesh.scale.set(1 + (1 - ratio) * 0.45, 1, 1);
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
    } else if (v.type === 'ascCircle') {
      const progress = 1 - ratio;
      const expand = progress < 0.30 ? (0.25 + (progress / 0.30) * 0.90) : (1.15 + (progress - 0.30) * 0.28);
      v.mesh.scale.set(expand, 1, expand);
      v.mesh.rotation.y += dt * 3.8;
      if (v.hexMesh) v.hexMesh.rotation.y -= dt * 7.2;
      const alpha = progress < 0.38 ? Math.min(1, progress / 0.16) : Math.max(0, ratio / 0.62);
      v.materials.forEach((m, idx) => { m.opacity = alpha * (idx === 3 ? 0.65 : 0.92); });
    } else if (v.type === 'ascSpiral') {
      const progress = 1 - ratio;
      v.mesh.rotation.y += dt * 11.5;
      v.mesh.position.y += dt * 0.35;
      const sx = 0.72 + Math.sin(progress * Math.PI) * 0.42;
      v.mesh.scale.set(sx, 0.65 + progress * 0.55, sx);
      const alpha = Math.sin(progress * Math.PI);
      v.materials.forEach((m, idx) => { m.opacity = alpha * (idx === 3 ? 0.36 : 0.90); });
    } else if (v.type === 'ascOrb') {
      v.angle += v.angularVel * dt;
      v.radius += dt * 0.32;
      v.mesh.position.x = v.centerX + Math.cos(v.angle) * v.radius;
      v.mesh.position.z = v.centerZ + Math.sin(v.angle) * v.radius;
      v.mesh.position.y += v.riseSpeed * dt;
      v.mesh.rotation.y += dt * 8.0;
      v.mesh.rotation.x += dt * 5.0;
      v.mesh.scale.setScalar(0.5 + ratio * 0.8);
      v.materials[0].opacity = Math.min(1, ratio * 1.35);
    } else if (v.type === 'sakuraBeam') {
      const radialScale = 0.45 + ratio * 0.95;
      v.mesh.scale.set(radialScale, radialScale, 1);
      v.materials.forEach((m, mIdx) => { m.opacity = ratio * (mIdx === 2 ? 0.98 : 0.90); });
    }

    if (v.life <= 0) {
      if (v.geometries) v.geometries.forEach(g => g.dispose());
      if (!v.sharedMaterial) {
        if (v.materials) v.materials.forEach(m => m.dispose());
        else if (v.mesh.material) v.mesh.material.dispose();
      }
      scene.remove(v.mesh);
      activeVFX.splice(i, 1);
    }
  }
}

// =========================================================================
// [9] SE.RA.PH 3D 數據寶箱系統（戰利品生成、浮動光柱、靠近掀蓋爆發特效）
// =========================================================================
export const dataChests = [];

const chestBodyGeo = new THREE.BoxGeometry(1.42, 0.58, 0.98);
const chestBodyEdgesGeo = new THREE.EdgesGeometry(chestBodyGeo);
const chestLidGeo = new THREE.BoxGeometry(1.48, 0.30, 1.04);
const chestLidEdgesGeo = new THREE.EdgesGeometry(chestLidGeo);
const chestCrownGeo = new THREE.BoxGeometry(1.24, 0.14, 0.80);
const chestClaspGeo = new THREE.BoxGeometry(0.28, 0.30, 0.10);
const chestTrimGeo = new THREE.BoxGeometry(1.46, 0.08, 1.02);
const chestCoreGeo = new THREE.OctahedronGeometry(0.28, 0);
const chestBeamGeo = new THREE.CylinderGeometry(0.38, 0.96, 9.8, 18, 1, true);
const chestRingGeo = new THREE.RingGeometry(1.08, 1.38, 32);

export function clearDataChests() {
  for (const ch of dataChests) {
    ch.materials.forEach(m => m.dispose());
    scene.remove(ch.group);
  }
  dataChests.length = 0;
}

export function spawnDataChest(pos) {
  try {
    if (!pos || typeof pos.x !== 'number' || typeof pos.z !== 'number') return null;
    const gy = getGroundHeightAt(pos.x, pos.z);
    const group = new THREE.Group();
    group.position.set(pos.x, gy, pos.z);

  const materials = [];
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0b2550,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.55,
    transparent: true,
    opacity: 1.0
  });
  const lidMat = new THREE.MeshStandardMaterial({
    color: 0x10346b,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.48,
    roughness: 0.20,
    metalness: 0.60,
    transparent: true,
    opacity: 1.0
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.16,
    metalness: 0.82,
    transparent: true,
    opacity: 1.0
  });
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x7df9ff,
    transparent: true,
    opacity: 0.95
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7ff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  materials.push(bodyMat, lidMat, goldMat, edgeMat, coreMat, beamMat, ringMat);

  // 浮動自轉本體容器
  const floatPivot = new THREE.Group();
  floatPivot.position.y = 0.58;
  group.add(floatPivot);

  // 寶箱下座＋青藍發光邊框＋金色箍環
  const bodyMesh = new THREE.Mesh(chestBodyGeo, bodyMat);
  bodyMesh.position.y = 0.29;
  bodyMesh.castShadow = true;
  bodyMesh.add(new THREE.LineSegments(chestBodyEdgesGeo, edgeMat));
  floatPivot.add(bodyMesh);

  const trimBot = new THREE.Mesh(chestTrimGeo, goldMat);
  trimBot.position.y = 0.06;
  const trimMid = new THREE.Mesh(chestTrimGeo, goldMat);
  trimMid.position.y = 0.56;
  floatPivot.add(trimBot, trimMid);

  // 內部記憶核心水晶（掀蓋後耀眼浮現）
  const innerCore = new THREE.Mesh(chestCoreGeo, coreMat);
  innerCore.position.y = 0.52;
  floatPivot.add(innerCore);

  // 可向後掀開的寶箱蓋（樞軸位於後上緣）
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.58, -0.49);
  floatPivot.add(lidPivot);

  const lidMesh = new THREE.Mesh(chestLidGeo, lidMat);
  lidMesh.position.set(0, 0.15, 0.49);
  lidMesh.castShadow = true;
  lidMesh.add(new THREE.LineSegments(chestLidEdgesGeo, edgeMat));
  lidPivot.add(lidMesh);

  const crownMesh = new THREE.Mesh(chestCrownGeo, goldMat);
  crownMesh.position.set(0, 0.34, 0.49);
  lidPivot.add(crownMesh);

  // 正面金色發光鎖扣
  const claspMesh = new THREE.Mesh(chestClaspGeo, goldMat);
  claspMesh.position.set(0, 0.02, 1.02);
  lidPivot.add(claspMesh);

  // 柔和垂直光柱＋地面全息法陣提示
  const beamMesh = new THREE.Mesh(chestBeamGeo, beamMat);
  beamMesh.position.y = 4.9;
  group.add(beamMesh);

  const floorRing = new THREE.Mesh(chestRingGeo, ringMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.06;
  group.add(floorRing);

  scene.add(group);
  spawnShockwave(new THREE.Vector3(pos.x, gy, pos.z), 0x38bdf8, 5.8, 0.55);
  spawnShockwave(new THREE.Vector3(pos.x, gy, pos.z), 0xfde047, 4.2, 0.48);
  spawnSparks(new THREE.Vector3(pos.x, gy + 1.0, pos.z), 20, 0xfde047, 6.5, 6.5);

  const chestObj = {
    group,
    floatPivot,
    lidPivot,
    innerCore,
    beamMesh,
    floorRing,
    materials,
    beamMat,
    ringMat,
    pos: new THREE.Vector3(pos.x, gy, pos.z),
    opened: false,
    openElapsed: 0,
    spawnGraceTimer: 0.75,
    phase: Math.random() * Math.PI * 2
  };
  dataChests.push(chestObj);
  return chestObj;
  } catch (err) {
    console.error('[spawnDataChest] 生成寶箱失敗：', err);
    return null;
  }
}

export function updateDataChests(dt, elapsedTime, playerPos, onChestOpened) {
  for (let i = dataChests.length - 1; i >= 0; i--) {
    const ch = dataChests[i];
    if (!ch || !ch.group) {
      dataChests.splice(i, 1);
      continue;
    }
    try {
      ch.floorRing.rotation.z += dt * 1.9;
      ch.innerCore.rotation.y += dt * 3.8;

      if (!ch.opened) {
        if (ch.spawnGraceTimer > 0) ch.spawnGraceTimer = Math.max(0, ch.spawnGraceTimer - dt);
        // 待機浮動＋微幅自轉＋光柱呼吸與上升光粒
        ch.floatPivot.position.y = 0.54 + Math.sin(elapsedTime * 2.8 + ch.phase) * 0.14;
        ch.floatPivot.rotation.y += dt * 0.72;
        ch.beamMat.opacity = 0.20 + Math.sin(elapsedTime * 3.5 + ch.phase) * 0.08;

        if (Math.random() < 0.38) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 0.35 + Math.random() * 0.75;
          const sp = new THREE.Vector3(ch.pos.x + Math.cos(ang) * rad, ch.pos.y + 0.35, ch.pos.z + Math.sin(ang) * rad);
          spawnSparks(sp, 1, Math.random() < 0.5 ? 0x7df9ff : 0xfde047, 2.2, 4.4);
        }

        // 玩家靠近寶箱自動觸發開啟（需過 0.75 秒防重疊保護窗）
        const d2D = Math.hypot(playerPos.x - ch.pos.x, playerPos.z - ch.pos.z);
        if (ch.spawnGraceTimer <= 0 && d2D < 2.45 && Math.abs(playerPos.y - ch.pos.y) < 2.6) {
          ch.opened = true;
          ch.openElapsed = 0;

          // 爆發青藍與金色光粒子、衝擊波與十字閃光
          try {
            const burstSpot = new THREE.Vector3(ch.pos.x, ch.pos.y + 1.15, ch.pos.z);
            spawnCrossGlint(burstSpot, 0xffffff, 6.2, 0.62);
            spawnCrossGlint(burstSpot, 0xfde047, 5.2, 0.70);
            spawnShockwave(ch.pos, 0x38bdf8, 8.8, 0.60);
            spawnShockwave(ch.pos, 0xfde047, 6.2, 0.52);
            spawnSparks(burstSpot, 34, 0x7df9ff, 10.5, 11.0);
            spawnSparks(burstSpot, 28, 0xfde047, 9.2, 10.2);
          } catch (vfxErr) {
            console.error('[updateDataChests] 寶箱粒子特效異常：', vfxErr);
          }

          if (onChestOpened) {
            try {
              onChestOpened(ch);
            } catch (cbErr) {
              console.error('[updateDataChests] 寶箱開啟回呼異常：', cbErr);
            }
          }
        }
      } else {
        // 掀蓋與浮起消散演出（1.35 秒）
        ch.openElapsed += dt;
        const openP = Math.min(1, ch.openElapsed / 0.34);
        const easeOpen = 1 - Math.pow(1 - openP, 3);
        ch.lidPivot.rotation.x = -easeOpen * Math.PI * 0.66;
        ch.innerCore.position.y = 0.52 + easeOpen * 1.35;
        ch.innerCore.scale.setScalar(1 + easeOpen * 0.65);

        if (ch.openElapsed > 0.55) {
          const fade = Math.max(0, 1 - (ch.openElapsed - 0.55) / 0.80);
          ch.materials.forEach(m => {
            if (m === ch.beamMat) m.opacity = fade * 0.22;
            else if (m === ch.ringMat) m.opacity = fade * 0.75;
            else m.opacity = fade;
          });
          ch.floatPivot.position.y += dt * 0.45;
        }

        if (ch.openElapsed >= 1.35) {
          ch.materials.forEach(m => m.dispose());
          scene.remove(ch.group);
          dataChests.splice(i, 1);
        }
      }
    } catch (err) {
      console.error('[updateDataChests] 寶箱更新異常：', err);
    }
  }
}

// =========================================================================
// [10] 「孤挺花的誓言 // 御主守護戰」中央御主 3D 模組、青金魔術陣、12m 光環、3D 血條與魔力供給紅線
// =========================================================================
function createMasterMagicCircleTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const cx = 256, cy = 256;
  ctx.clearRect(0, 0, 512, 512);

  // 柔和青金核心發光底暈
  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 245);
  grad.addColorStop(0, 'rgba(253, 224, 71, 0.32)');
  grad.addColorStop(0.42, 'rgba(56, 189, 248, 0.24)');
  grad.addColorStop(0.78, 'rgba(14, 165, 233, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 245, 0, Math.PI * 2);
  ctx.fill();

  const drawRing = (r, color, lw, dash = []) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };
  drawRing(236, '#7df9ff', 4.0);
  drawRing(222, '#fde047', 2.2, [14, 8]);
  drawRing(186, '#38bdf8', 3.0);
  drawRing(142, '#fef08a', 2.0, [6, 10]);
  drawRing(86, '#7df9ff', 2.5);

  // 迦勒底風格八芒星幾何陣紋
  ctx.save();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 2.6;
  for (let rot = 0; rot < 2; rot++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot * Math.PI * 0.25);
    ctx.strokeRect(-130, -130, 260, 260);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(125, 249, 255, 0.85)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 186, cy + Math.sin(a) * 186);
    ctx.lineTo(cx + Math.cos(a) * 236, cy + Math.sin(a) * 236);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MASTER_MANA_TETHER_SEGMENTS = 28;
const _masterTetherPos = new Float32Array((MASTER_MANA_TETHER_SEGMENTS + 1) * 3);
const _masterTetherGlowPos = new Float32Array((MASTER_MANA_TETHER_SEGMENTS + 1) * 3);
const MASTER_DUST_COUNT = 18;
const _masterDustPos = new Float32Array(MASTER_DUST_COUNT * 3);
const _tetherYAxis = new THREE.Vector3(0, 1, 0);
const _tetherTangent = new THREE.Vector3();
const _tetherP0 = new THREE.Vector3();
const _tetherP1 = new THREE.Vector3();
const _mAxisX = new THREE.Vector3(1, 0, 0);
const _mAxisY = new THREE.Vector3(0, 1, 0);
const _mAxisZ = new THREE.Vector3(0, 0, 1);
const _mDeltaQ = new THREE.Quaternion();
const _mTmpQ1 = new THREE.Quaternion();
const _mTmpQ2 = new THREE.Quaternion();
const _mTmpQ3 = new THREE.Quaternion();
let _masterSealTexCache = null;

function getMasterCommandSealTexture() {
  if (!_masterSealTexCache) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // 對齊 GLTF 原始 UV 座標（V=0 在頂端，令呪區塊位於 U[0.08..0.46] V[0.08..0.52]）
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(img, 24, 24, 92, 102);
      tex.needsUpdate = true;
    };
    img.src = './assets/ui/command_seal.png';
    _masterSealTexCache = tex;
  }
  return _masterSealTexCache;
}

function resolveMasterSkeletonBones(root) {
  const exactBones = {};
  const restQuats = {};
  let skeletonBones = null;

  root.traverse((obj) => {
    if (!skeletonBones && obj.isSkinnedMesh && obj.skeleton && Array.isArray(obj.skeleton.bones) && obj.skeleton.bones.length > 0) {
      skeletonBones = obj.skeleton.bones;
    }
  });

  if (!skeletonBones) {
    skeletonBones = [];
    root.traverse((obj) => {
      if (obj.isBone) skeletonBones.push(obj);
    });
  }

  const allNames = skeletonBones.map(b => b.name);
  console.log('[MasterDefense] SkinnedMesh.skeleton.bones 總數:', skeletonBones.length, '前 40 根:', allNames.slice(0, 40).join(', '));

  const saveBone = (key, bone) => {
    if (!bone || exactBones[key]) return;
    exactBones[key] = bone;
    restQuats[key] = bone.quaternion.clone();
  };

  for (let i = 0; i < skeletonBones.length; i++) {
    const b = skeletonBones[i];
    const n = b.name || '';
    const low = n.toLowerCase();
    // 嚴格排除 _shadow_ 與 _dummy_ 與 キャンセル 輔助節點
    if (low.includes('shadow') || low.includes('dummy') || n.includes('キャンセル')) continue;

    // 軀幹與頭部
    if (n === '上半身') saveBone('上半身', b);
    else if (n === '上半身2') saveBone('上半身2', b);
    else if (n === '頭') saveBone('頭', b);
    // 左／右大臂（相容 GLTFLoader 移除點號後的 腕L / 腕_L / 腕.L，排除 捩）
    else if (n.includes('腕') && !n.includes('捩') && /L$/i.test(n)) saveBone('腕.L', b);
    else if (n.includes('腕') && !n.includes('捩') && /R$/i.test(n)) saveBone('腕.R', b);
    // 左／右手肘（ひじL / ひじ.L）
    else if (n.includes('ひじ') && /L$/i.test(n)) saveBone('ひじ.L', b);
    else if (n.includes('ひじ') && /R$/i.test(n)) saveBone('ひじ.R', b);
    // 右手首（手首R / 手首.R）
    else if (n.includes('手首') && /R$/i.test(n)) saveBone('手首.R', b);
    // 左／右大腿（同時分別收錄 FK 控骨 足L/R 與實際權重骨 足DL/DR，排除 先 / 首 / IK）
    else if (n.includes('足') && !n.includes('先') && !n.includes('首') && !low.includes('ik') && !n.includes('ＩＫ')) {
      if (n.includes('D')) {
        if (/L$/i.test(n)) saveBone('足D.L', b);
        else if (/R$/i.test(n)) saveBone('足D.R', b);
      } else {
        if (/L$/i.test(n)) saveBone('足.L', b);
        else if (/R$/i.test(n)) saveBone('足.R', b);
      }
    }
    // 左／右膝蓋（同時分別收錄 ひざL/R 與實際權重骨 ひざDL/DR）
    else if (n.includes('ひざ') && !n.includes('先')) {
      if (n.includes('D')) {
        if (/L$/i.test(n)) saveBone('ひざD.L', b);
        else if (/R$/i.test(n)) saveBone('ひざD.R', b);
      } else {
        if (/L$/i.test(n)) saveBone('ひざ.L', b);
        else if (/R$/i.test(n)) saveBone('ひざ.R', b);
      }
    }
  }

  return { exactBones, restQuats };
}

function applyMasterBoneLocalDelta(rig, boneName, rx = 0, ry = 0, rz = 0) {
  const b = rig.exactBones && rig.exactBones[boneName];
  const rq = rig.restQuats && rig.restQuats[boneName];
  if (!b || !rq) return;
  _mDeltaQ.identity();
  if (rx !== 0) {
    _mTmpQ1.setFromAxisAngle(_mAxisX, rx);
    _mDeltaQ.multiply(_mTmpQ1);
  }
  if (ry !== 0) {
    _mTmpQ1.setFromAxisAngle(_mAxisY, ry);
    _mDeltaQ.multiply(_mTmpQ1);
  }
  if (rz !== 0) {
    _mTmpQ1.setFromAxisAngle(_mAxisZ, rz);
    _mDeltaQ.multiply(_mTmpQ1);
  }
  // 嚴格以初始 restQuat 為基準再右乘相對旋轉量 deltaQuat（無 AnimationMixer 覆蓋）
  b.quaternion.copy(rq).multiply(_mDeltaQ);
}

function createMasterDefenseRig() {
  const group = new THREE.Group();
  group.visible = false;

  // 1. 中央青金色發光魔術陣
  const circleTex = createMasterMagicCircleTexture();
  const circleMat = new THREE.MeshBasicMaterial({
    map: circleTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const magicCircleMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), circleMat);
  magicCircleMesh.rotation.x = -Math.PI / 2;
  magicCircleMesh.position.y = 0.05;
  group.add(magicCircleMesh);

  // 2. 半徑 12m 的柔和魔力支援光環（明顯界定魔力供給紅線生效範圍）
  const auraRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const auraRingMesh = new THREE.Mesh(new THREE.RingGeometry(11.72, 12.06, 80), auraRingMat);
  auraRingMesh.rotation.x = -Math.PI / 2;
  auraRingMesh.position.y = 0.045;
  group.add(auraRingMesh);

  const auraInnerRingMat = new THREE.MeshBasicMaterial({
    color: 0xf43f5e,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const auraInnerRingMesh = new THREE.Mesh(new THREE.RingGeometry(11.15, 11.72, 80), auraInnerRingMat);
  auraInnerRingMesh.rotation.x = -Math.PI / 2;
  auraInnerRingMesh.position.y = 0.04;
  group.add(auraInnerRingMesh);

  // 3. 御主 3D 模型容器（載入 fujimaru_master.glb 後掛入）＋ 載入期間的輕量青金全息佔位
  const modelHolder = new THREE.Group();
  group.add(modelHolder);

  const placeholderGroup = new THREE.Group();
  const phMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    wireframe: true
  });
  const phBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 1.32, 12), phMat);
  phBody.position.y = 0.66;
  const phHead = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), phMat);
  phHead.position.y = 1.52;
  placeholderGroup.add(phBody, phHead);
  modelHolder.add(placeholderGroup);

  // 4. 御主頭頂精簡 3D 血條 Sprite
  const hpCanvas = document.createElement('canvas');
  hpCanvas.width = 256;
  hpCanvas.height = 48;
  const hpCtx = hpCanvas.getContext('2d');
  const hpTex = new THREE.CanvasTexture(hpCanvas);
  hpTex.colorSpace = THREE.SRGBColorSpace;
  const hpSpriteMat = new THREE.SpriteMaterial({ map: hpTex, transparent: true, depthTest: false, depthWrite: false });
  const hpSprite = new THREE.Sprite(hpSpriteMat);
  hpSprite.position.set(0, 2.28, 0);
  hpSprite.scale.set(1.9, 0.36, 1);
  hpSprite.renderOrder = 20;
  group.add(hpSprite);

  // 5. 精緻雙股赤紅／粉金魔力供給細線 ＋ 單向流動長條光梭 ＋ 微光塵粒（移除突兀大圓球，零 PointLight）
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(_masterTetherPos, 3));
  const tetherMat = new THREE.LineBasicMaterial({
    color: 0xff2a55,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const tetherLine = new THREE.Line(tetherGeo, tetherMat);
  tetherLine.frustumCulled = false;
  tetherLine.visible = false;
  scene.add(tetherLine);

  const tetherGlowGeo = new THREE.BufferGeometry();
  tetherGlowGeo.setAttribute('position', new THREE.BufferAttribute(_masterTetherGlowPos, 3));
  const tetherGlowMat = new THREE.LineBasicMaterial({
    color: 0xffc299,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const tetherGlowLine = new THREE.Line(tetherGlowGeo, tetherGlowMat);
  tetherGlowLine.frustumCulled = false;
  tetherGlowLine.visible = false;
  scene.add(tetherGlowLine);

  // 6 條極細長條光梭（由御主單向流向 Meltryllis，依曲線切線即時對齊）
  const shuttleGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.38, 5);
  const shuttleCrimsonMat = new THREE.MeshBasicMaterial({
    color: 0xff4d79,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const shuttleGoldMat = new THREE.MeshBasicMaterial({
    color: 0xffdfb3,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const tetherShuttles = [];
  for (let i = 0; i < 6; i++) {
    const sh = new THREE.Mesh(shuttleGeo, i % 2 === 0 ? shuttleCrimsonMat : shuttleGoldMat);
    sh.frustumCulled = false;
    sh.visible = false;
    scene.add(sh);
    tetherShuttles.push(sh);
  }

  // 18 顆微光塵粒（共用柔邊散景貼圖，沿魔力細線由御主單向飄向 Meltryllis）
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(_masterDustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xff9eb5,
    map: softGlowBokehTex,
    size: 0.16,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const tetherDust = new THREE.Points(dustGeo, dustMat);
  tetherDust.frustumCulled = false;
  tetherDust.visible = false;
  scene.add(tetherDust);

  scene.add(group);

  return {
    group,
    modelHolder,
    placeholderGroup,
    magicCircleMesh,
    auraRingMesh,
    auraRingMat,
    auraInnerRingMat,
    hpCanvas,
    hpCtx,
    hpTex,
    hpSprite,
    tetherGeo,
    tetherMat,
    tetherLine,
    tetherGlowGeo,
    tetherGlowMat,
    tetherGlowLine,
    tetherShuttles,
    shuttleCrimsonMat,
    shuttleGoldMat,
    dustGeo,
    dustMat,
    tetherDust,
    tetherOpacity: 0,
    lastHpDrawn: -1,
    hitFlashTimer: 0,
    modelLoaded: false,
    modelLoading: false,
    exactBones: {},
    restQuats: {},
    modelRoot: null,
    blinkMeshes: [],
    blinkCountdown: 3.6,
    blinkTimer: -1,
    wasLinked: false,
    linkBlend: 0,
    alertBlend: 0,
    walkBlend: 0,
    walkPhase: 0,
    cheerTimer: 0,
    facingYaw: 0
  };
}

export const masterDefenseRig = createMasterDefenseRig();

export function updateMasterDefenseHpBar(hp, maxHp) {
  const ratio = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 0));
  const quantized = Math.round(ratio * 200);
  if (masterDefenseRig.lastHpDrawn === quantized) return;
  masterDefenseRig.lastHpDrawn = quantized;

  const ctx = masterDefenseRig.hpCtx;
  const w = masterDefenseRig.hpCanvas.width;
  const h = masterDefenseRig.hpCanvas.height;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(6, 14, 34, 0.84)';
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 2;
  ctx.fillRect(6, 18, w - 12, 18);
  ctx.strokeRect(6, 18, w - 12, 18);

  const barCol = ratio > 0.5 ? '#38bdf8' : (ratio > 0.25 ? '#fbbf24' : '#f43f5e');
  ctx.fillStyle = barCol;
  ctx.fillRect(9, 21, Math.max(0, (w - 18) * ratio), 12);

  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef08a';
  ctx.fillText(`MASTER  ${Math.max(0, Math.ceil(hp))} / ${Math.ceil(maxHp)}`, w * 0.5, 13);
  masterDefenseRig.hpTex.needsUpdate = true;
}

function applyFujimaruMaterialPalette(mat) {
  if (!mat) return;
  const name = (mat.name || '').trim();
  const lowName = name.toLowerCase();

  // 隱藏 MMD 預設不可見的表情覆蓋片與隱藏手部
  if (/^(体null|手非表示|照れ|青ざめ|星目|ハート目)$/.test(name)) {
    mat.visible = false;
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    return;
  }
  mat.side = THREE.DoubleSide;

  // 令呪／手背貼片（Command_Seals / seal / 令呪）：套用透明底 command_seal.png ＋ 極微弱暗紅發光，徹底消除手背實心亮紅方塊
  if (name === '令呪' || lowName.includes('seal') || lowName.includes('command_seal')) {
    if (!mat.map) {
      mat.map = getMasterCommandSealTexture();
    }
    mat.color.setHex(0xffffff);
    mat.transparent = true;
    mat.alphaTest = 0.14;
    mat.depthWrite = false;
    mat.roughness = 0.55;
    mat.metalness = 0.0;
    mat.emissive = new THREE.Color(0x7f1d1d);
    mat.emissiveIntensity = 0.12;
    mat.needsUpdate = true;
    return;
  }

  // 無貼圖的「ハイライト」覆蓋片會把整個眼球遮成實心白片 -> 隱藏它讓深藍瞳孔完整顯現！
  if (name === 'ハイライト' && !mat.map) {
    mat.visible = false;
    mat.transparent = true;
    mat.opacity = 0;
    mat.depthWrite = false;
    return;
  }

  // 眼部／瞳孔材質（無論是否自帶貼圖皆歸零過亮 emissive 並加深對比，避免強光下發白）
  if (name === '瞳' || lowName.includes('eye') || name.includes('瞳')) {
    if (!mat.map) {
      mat.color.setHex(0x0b2a56);
    } else {
      mat.color.setHex(0xcbd5e1);
    }
    mat.roughness = 0.16;
    mat.metalness = 0.05;
    mat.emissive = new THREE.Color(0x000000);
    mat.emissiveIntensity = 0.0;
    return;
  }
  if (name === '白目' || (name.includes('目') && !name.includes('星') && !name.includes('ハート'))) {
    if (!mat.map) mat.color.setHex(0xd2dae4);
    mat.roughness = 0.58;
    mat.metalness = 0.0;
    mat.emissive = new THREE.Color(0x000000);
    mat.emissiveIntensity = 0.0;
    return;
  }

  if (mat.map) {
    if (/^(肌|体)$/.test(name)) {
      mat.roughness = 0.74;
      mat.metalness = 0.0;
      mat.emissive = new THREE.Color(0xffdfd3);
      mat.emissiveIntensity = 0.18;
    } else if (lowName.includes('glove') || name === '手袋') {
      mat.emissive = new THREE.Color(0x000000);
      mat.emissiveIntensity = 0.0;
    }
    return;
  }

  // 無內嵌貼圖時，依日文材質名稱套用迦勒底黑禮裝配色
  mat.metalness = 0.08;
  mat.roughness = 0.62;
  if (/^(髪|左前髪|右前髪)/.test(name)) {
    mat.color.setHex(0x1e1a24);
    mat.roughness = 0.58;
    mat.emissive = new THREE.Color(0x090d16);
    mat.emissiveIntensity = 0.08;
  } else if (name === 'アイライン' || name === '眉') {
    mat.color.setHex(0x110e16);
    mat.roughness = 0.55;
    mat.metalness = 0.0;
    mat.emissive = new THREE.Color(0x000000);
    mat.emissiveIntensity = 0.0;
  } else if (/^(肌|体)$/.test(name)) {
    mat.color.setHex(0xf6d5c1);
    mat.roughness = 0.76;
    mat.metalness = 0.0;
    mat.emissive = new THREE.Color(0xffd7c4);
    mat.emissiveIntensity = 0.18;
  } else if (name === '歯') {
    mat.color.setHex(0xe2e8f0);
    mat.roughness = 0.45;
    mat.emissive = new THREE.Color(0x000000);
    mat.emissiveIntensity = 0.0;
  } else if (name === '口' || name === '舌') {
    mat.color.setHex(0xd4777d);
    mat.roughness = 0.65;
  } else if (name === 'ジャケット') {
    mat.color.setHex(0x1f2430);
    mat.roughness = 0.54;
    mat.emissive = new THREE.Color(0x0b1220);
    mat.emissiveIntensity = 0.10;
  } else if (name === 'ズボン' || name === '手袋' || name === '靴' || lowName.includes('glove')) {
    mat.color.setHex(0x171b25);
    mat.roughness = 0.58;
    mat.emissive = new THREE.Color(0x000000);
    mat.emissiveIntensity = 0.0;
  } else if (name === 'ベルト' || name === 'ベルトポシェット' || name === '靴紐') {
    mat.color.setHex(0x6c7480);
    mat.roughness = 0.48;
  } else if (name === 'ロゴ' || name === 'ポシェット金具' || name === 'ブーツ靴止め') {
    mat.color.setHex(0xdbe4ee);
    mat.metalness = 0.65;
    mat.roughness = 0.28;
    mat.emissive = new THREE.Color(0x38bdf8);
    mat.emissiveIntensity = 0.14;
  } else {
    mat.color.setHex(0x283040);
  }
}

export function preloadMasterDefenseModel() {
  if (masterDefenseRig.modelLoaded || masterDefenseRig.modelLoading) return;
  masterDefenseRig.modelLoading = true;
  try {
    const loader = new GLTFLoader();
    loader.load(
      './assets/models/fujimaru_master.glb',
      (gltf) => {
        try {
          const root = gltf.scene;
          const blinkMeshes = [];

          root.traverse((obj) => {
            if (obj.isMesh) {
              obj.castShadow = false;
              obj.receiveShadow = false;
              obj.frustumCulled = false;
              // 收集所有拆分出的 SkinnedMesh 中含有「まばたき」眨眼 Morph 的網格，確保眼皮／睫毛／眼白同步眨眼
              if (obj.morphTargetDictionary && obj.morphTargetInfluences && obj.morphTargetDictionary['まばたき'] !== undefined) {
                const dict = obj.morphTargetDictionary;
                blinkMeshes.push({
                  mesh: obj,
                  blinkIdx: dict['まばたき'],
                  seriousIdx: dict['真面目'] !== undefined ? dict['真面目'] : -1,
                  smileIdx: dict['口角上げ'] !== undefined ? dict['口角上げ'] : (dict['にこり'] !== undefined ? dict['にこり'] : -1),
                  angryIdx: dict['怒り'] !== undefined ? dict['怒り'] : -1
                });
              }
              if (Array.isArray(obj.material)) {
                obj.material.forEach(applyFujimaruMaterialPalette);
              } else {
                applyFujimaruMaterialPalette(obj.material);
              }
            }
          });

          // 從 SkinnedMesh.skeleton.bones 遍歷並相容 GLTFLoader 點號清理規則（如 腕L / 腕_L / 腕.L）抓取主骨骼
          const { exactBones, restQuats } = resolveMasterSkeletonBones(root);

          // 歸一化身高至 ~1.74 單位並精準貼齊地面 y = 0（保留與高跟義肢 Meltryllis 的合理身高差）
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const sizeY = Math.max(0.1, box.max.y - box.min.y);
          const scale = 1.74 / sizeY;
          root.scale.setScalar(scale);
          root.updateMatrixWorld(true);
          const box2 = new THREE.Box3().setFromObject(root);
          root.position.y -= box2.min.y;

          masterDefenseRig.placeholderGroup.visible = false;
          masterDefenseRig.modelHolder.add(root);
          masterDefenseRig.modelRoot = root;
          masterDefenseRig.exactBones = exactBones;
          masterDefenseRig.restQuats = restQuats;
          masterDefenseRig.blinkMeshes = blinkMeshes;
          masterDefenseRig.blinkCountdown = 3.5 + Math.random() * 1.5;
          masterDefenseRig.blinkTimer = -1;
          masterDefenseRig.modelLoaded = true;
          masterDefenseRig.modelLoading = false;

          // 載入後立即以 restQuat * deltaQuat 將 A-Pose 雙臂自然放下並微彎雙肘（約 12°）
          applyMasterBoneLocalDelta(masterDefenseRig, '腕.L', -0.78, 0, 0);
          applyMasterBoneLocalDelta(masterDefenseRig, '腕.R', 0.78, 0, 0);
          applyMasterBoneLocalDelta(masterDefenseRig, 'ひじ.L', 0, 0, -0.21);
          applyMasterBoneLocalDelta(masterDefenseRig, 'ひじ.R', 0, 0, -0.21);
          const matchedSummary = Object.keys(exactBones).map(k => `${k}=>${exactBones[k].name}`).join(', ');
          console.log(`[MasterDefense] 已載入 fujimaru_master.glb｜眨眼同步網格：${blinkMeshes.length} 個｜匹配主骨骼(${Object.keys(exactBones).length})：${matchedSummary}`);
        } catch (err) {
          masterDefenseRig.modelLoading = false;
          console.error('[MasterDefense] 解析 fujimaru_master.glb 異常：', err);
        }
      },
      undefined,
      (err) => {
        masterDefenseRig.modelLoading = false;
        console.warn('[MasterDefense] 無法載入 assets/models/fujimaru_master.glb，保留全息佔位模型：', err);
      }
    );
  } catch (err) {
    masterDefenseRig.modelLoading = false;
  }
}

export function setMasterDefenseRigActive(active, centerPos = null) {
  masterDefenseRig.group.visible = !!active;
  if (active && centerPos) {
    masterDefenseRig.group.position.copy(centerPos);
  }
  if (active) {
    preloadMasterDefenseModel();
    masterDefenseRig.wasLinked = false;
    masterDefenseRig.cheerTimer = 1.4;
    masterDefenseRig.walkPhase = 0;
  } else {
    masterDefenseRig.tetherOpacity = 0;
    masterDefenseRig.tetherLine.visible = false;
    masterDefenseRig.tetherGlowLine.visible = false;
    masterDefenseRig.tetherDust.visible = false;
    for (let i = 0; i < masterDefenseRig.tetherShuttles.length; i++) {
      masterDefenseRig.tetherShuttles[i].visible = false;
    }
  }
}

export function triggerMasterDefenseHitFlash() {
  masterDefenseRig.hitFlashTimer = 0.28;
}

function evalMasterTetherPoint(u, elapsedTime, sx, sy, sz, mx, my, mz, ex, ey, ez, waveSign, out) {
  const inv = 1 - u;
  const env = Math.sin(u * Math.PI);
  const wY = Math.sin(u * Math.PI * 3.0 - elapsedTime * 6.8 + waveSign * 1.4) * 0.085 * env;
  const wX = Math.cos(u * Math.PI * 2.2 - elapsedTime * 5.2 + waveSign * 1.9) * 0.048 * env * waveSign;
  out.set(
    inv * inv * sx + 2 * inv * u * mx + u * u * ex + wX,
    inv * inv * sy + 2 * inv * u * my + u * u * ey + wY,
    inv * inv * sz + 2 * inv * u * mz + u * u * ez - wX * 0.5
  );
  return out;
}

export function updateMasterDefenseVFX(dt, elapsedTime, meltPos, isLinked, hp, maxHp, motionInfo = null) {
  if (!masterDefenseRig.group.visible) return;

  const isWalking = !!(motionInfo && motionInfo.isWalking);
  const enemyNear = !!(motionInfo && motionInfo.enemyNear);

  if (motionInfo && motionInfo.masterPos) {
    masterDefenseRig.group.position.copy(motionInfo.masterPos);
  }

  // 平滑旋轉御主面向（行走時面朝移動方向，待機時面朝 Meltryllis）
  if (meltPos) {
    const desiredYaw = (isWalking && typeof motionInfo.walkYaw === 'number')
      ? motionInfo.walkYaw
      : Math.atan2(meltPos.x - masterDefenseRig.group.position.x, meltPos.z - masterDefenseRig.group.position.z);
    let diffYaw = desiredYaw - masterDefenseRig.facingYaw;
    while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
    while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
    masterDefenseRig.facingYaw += diffYaw * Math.min(1, dt * 6.0);
    masterDefenseRig.modelHolder.rotation.y = masterDefenseRig.facingYaw;
  }

  // 1. 旋轉中央青金魔術陣與 12m 光環呼吸
  masterDefenseRig.magicCircleMesh.rotation.z += dt * 0.28;
  const ringPulse = 0.5 + 0.5 * Math.sin(elapsedTime * 2.6);
  if (isLinked) {
    masterDefenseRig.auraRingMat.color.setHex(0xff3d6e);
    masterDefenseRig.auraRingMat.opacity = 0.42 + ringPulse * 0.22;
    masterDefenseRig.auraInnerRingMat.color.setHex(0xfde047);
    masterDefenseRig.auraInnerRingMat.opacity = 0.16 + ringPulse * 0.12;
  } else {
    masterDefenseRig.auraRingMat.color.setHex(0x38bdf8);
    masterDefenseRig.auraRingMat.opacity = 0.28 + ringPulse * 0.14;
    masterDefenseRig.auraInnerRingMat.color.setHex(0x0ea5e9);
    masterDefenseRig.auraInnerRingMat.opacity = 0.10 + ringPulse * 0.06;
  }

  // 2. 御主動態骨架驅動（待機呼吸 / 魔力供給舉右手應援 / 警戒站姿 / 緩慢跟隨步伐）
  if (isLinked && !masterDefenseRig.wasLinked) {
    masterDefenseRig.cheerTimer = 1.45; // 剛進入 12m 光環時短暫揮手／舉手應援
  }
  masterDefenseRig.wasLinked = !!isLinked;
  if (masterDefenseRig.cheerTimer > 0) {
    masterDefenseRig.cheerTimer = Math.max(0, masterDefenseRig.cheerTimer - dt);
  }

  const lerpSpd = Math.min(1, dt * 6.5);
  masterDefenseRig.linkBlend += ((isLinked && !isWalking ? 1 : 0) - masterDefenseRig.linkBlend) * lerpSpd;
  masterDefenseRig.alertBlend += (((enemyNear || !isLinked) && !isWalking ? 1 : 0) - masterDefenseRig.alertBlend) * lerpSpd;
  masterDefenseRig.walkBlend += ((isWalking ? 1 : 0) - masterDefenseRig.walkBlend) * lerpSpd;
  if (isWalking) {
    masterDefenseRig.walkPhase += dt * 5.8;
  }

  const lb = masterDefenseRig.linkBlend;
  const ab = masterDefenseRig.alertBlend;
  const wb = masterDefenseRig.walkBlend;
  const breath = Math.sin(elapsedTime * 2.15);
  const wSin = Math.sin(masterDefenseRig.walkPhase);
  // 剛進入魔力紅線範圍時（1.45s 內），右手短暫微舉 ~25°（0.44 rad）示意應援與供給魔力
  const cheerFactor = masterDefenseRig.cheerTimer > 0
    ? Math.sin(Math.min(1, masterDefenseRig.cheerTimer / 1.45) * Math.PI)
    : 0;

  // 以 restQuat * deltaQuat 精準驅動 MMD 真實主骨骼（依據 GLB inverseBindMatrices 實測局部軸向）
  // 上半身／胸部／頭：輕微呼吸起伏與自然微轉首
  applyMasterBoneLocalDelta(masterDefenseRig, '上半身', breath * 0.026 + ab * 0.04 + wb * 0.05, wb * wSin * 0.05, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, '上半身2', breath * 0.02 + ab * 0.025, 0, 0);
  applyMasterBoneLocalDelta(
    masterDefenseRig,
    '頭',
    -breath * 0.015 - cheerFactor * 0.03,
    Math.sin(elapsedTime * 0.72) * 0.07 * (1 - wb * 0.6),
    0
  );

  // 左大臂 腕.L（localX=世界+Z：-0.78 rad 自然放下貼近身側；localZ：前後擺臂，負值向前）
  applyMasterBoneLocalDelta(
    masterDefenseRig,
    '腕.L',
    -0.78 + ab * 0.08,
    0,
    -ab * 0.12 - wb * wSin * 0.26
  );
  // 左手肘 ひじ.L（localZ：-0.21 rad ≈ 12° 自然微彎）
  applyMasterBoneLocalDelta(masterDefenseRig, 'ひじ.L', 0, 0, -0.21 - ab * 0.16 - wb * 0.08);

  // 右大臂 腕.R（localX=世界+Z：+0.78 rad 自然放下貼近身側；剛進紅線時微舉 ~25° 應援；行走前後擺臂）
  applyMasterBoneLocalDelta(
    masterDefenseRig,
    '腕.R',
    0.78 - cheerFactor * 0.14 - ab * 0.08,
    0,
    -cheerFactor * 0.44 - lb * 0.12 - ab * 0.12 + wb * wSin * 0.26
  );
  // 右手肘 ひじ.R（自然微彎 12°，應援微舉時自然屈肘）
  applyMasterBoneLocalDelta(masterDefenseRig, 'ひじ.R', 0, 0, -0.21 - cheerFactor * 0.34 - lb * 0.10 - ab * 0.16 - wb * 0.08);
  applyMasterBoneLocalDelta(masterDefenseRig, '手首.R', 0, 0, cheerFactor * Math.sin(elapsedTime * 11.0) * 0.14);

  // 腿部（移動跟隨時小幅前後自然跨步，同步驅動 足.L/R 與實際權重骨骼 足D.L/R、ひざ.L/R 與 ひざD.L/R）
  const legSwingL = -wb * wSin * 0.28;
  const legSwingR = wb * wSin * 0.28;
  const kneeBendL = wb * Math.max(0, wSin) * 0.38;
  const kneeBendR = wb * Math.max(0, -wSin) * 0.38;
  applyMasterBoneLocalDelta(masterDefenseRig, '足.L', legSwingL, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, '足D.L', legSwingL, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, '足.R', legSwingR, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, '足D.R', legSwingR, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, 'ひざ.L', kneeBendL, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, 'ひざD.L', kneeBendL, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, 'ひざ.R', kneeBendR, 0, 0);
  applyMasterBoneLocalDelta(masterDefenseRig, 'ひざD.R', kneeBendR, 0, 0);

  // 行走輕微上下起伏 ＋ 受擊微震回饋
  const walkBob = wb * Math.abs(Math.sin(masterDefenseRig.walkPhase)) * 0.036;
  masterDefenseRig.modelHolder.position.y = walkBob;
  if (masterDefenseRig.hitFlashTimer > 0) {
    masterDefenseRig.hitFlashTimer = Math.max(0, masterDefenseRig.hitFlashTimer - dt);
    const jitter = (masterDefenseRig.hitFlashTimer / 0.28) * 0.08;
    masterDefenseRig.modelHolder.position.x = Math.sin(elapsedTime * 65) * jitter;
  } else {
    masterDefenseRig.modelHolder.position.x = 0;
  }

  // 3. 同步所有拆分 SkinnedMesh 的「まばたき」眨眼動畫（每 3.5~5.0s：閉眼 0.08s -> 停留 0.04s -> 張開 0.10s）
  const bMeshes = masterDefenseRig.blinkMeshes;
  if (bMeshes && bMeshes.length > 0) {
    let blinkValue = 0;
    if (masterDefenseRig.blinkTimer >= 0) {
      masterDefenseRig.blinkTimer += dt;
      const bt = masterDefenseRig.blinkTimer;
      if (bt < 0.08) {
        blinkValue = bt / 0.08;
      } else if (bt < 0.12) {
        blinkValue = 1.0;
      } else if (bt < 0.22) {
        blinkValue = 1.0 - (bt - 0.12) / 0.10;
      } else {
        blinkValue = 0;
        masterDefenseRig.blinkTimer = -1;
        masterDefenseRig.blinkCountdown = 3.5 + Math.random() * 1.5;
      }
    } else {
      masterDefenseRig.blinkCountdown -= dt;
      if (masterDefenseRig.blinkCountdown <= 0) {
        masterDefenseRig.blinkTimer = 0;
      }
    }

    const seriousVal = enemyNear ? 0.55 : (ab * 0.35);
    const smileVal = (!enemyNear && isLinked) ? 0.40 : 0;
    const angryVal = masterDefenseRig.hitFlashTimer > 0 ? 0.65 : 0;
    for (let i = 0; i < bMeshes.length; i++) {
      const entry = bMeshes[i];
      const inf = entry.mesh.morphTargetInfluences;
      if (!inf) continue;
      inf[entry.blinkIdx] = blinkValue;
      if (entry.seriousIdx >= 0) inf[entry.seriousIdx] = seriousVal;
      if (entry.smileIdx >= 0) inf[entry.smileIdx] = smileVal;
      if (entry.angryIdx >= 0) inf[entry.angryIdx] = angryVal;
    }
  }

  // 4. 更新頭頂精簡 3D 血條
  updateMasterDefenseHpBar(hp, maxHp);

  // 5. 更新雙股赤紅／粉金魔力細線 ＋ 單向流動長條光梭 ＋ 微光塵粒（御主 -> Meltryllis）
  const targetOp = isLinked ? 1.0 : 0.0;
  masterDefenseRig.tetherOpacity += (targetOp - masterDefenseRig.tetherOpacity) * Math.min(1, dt * 7.5);
  const op = masterDefenseRig.tetherOpacity;
  const showLine = op > 0.02 && !!meltPos;
  masterDefenseRig.tetherLine.visible = showLine;
  masterDefenseRig.tetherGlowLine.visible = showLine;
  masterDefenseRig.tetherDust.visible = showLine;

  if (showLine) {
    const fSin = Math.sin(masterDefenseRig.facingYaw);
    const fCos = Math.cos(masterDefenseRig.facingYaw);
    // 細線起點貼合御主微舉起的右手位置
    const sx = masterDefenseRig.group.position.x + fSin * 0.28 - fCos * 0.22;
    const sy = masterDefenseRig.group.position.y + 1.18 + lb * 0.16;
    const sz = masterDefenseRig.group.position.z + fCos * 0.28 + fSin * 0.22;
    const ex = meltPos.x;
    const ey = meltPos.y + 1.12;
    const ez = meltPos.z;
    const mx = (sx + ex) * 0.5;
    const my = Math.max(sy, ey) + 0.38 + Math.sin(elapsedTime * 3.0) * 0.12;
    const mz = (sz + ez) * 0.5;

    const pArr = masterDefenseRig.tetherGeo.attributes.position.array;
    const gArr = masterDefenseRig.tetherGlowGeo.attributes.position.array;
    for (let i = 0; i <= MASTER_MANA_TETHER_SEGMENTS; i++) {
      const u = i / MASTER_MANA_TETHER_SEGMENTS;
      evalMasterTetherPoint(u, elapsedTime, sx, sy, sz, mx, my, mz, ex, ey, ez, 1, _tetherP0);
      evalMasterTetherPoint(u, elapsedTime, sx, sy, sz, mx, my, mz, ex, ey, ez, -1, _tetherP1);
      const idx3 = i * 3;
      pArr[idx3] = _tetherP0.x;
      pArr[idx3 + 1] = _tetherP0.y;
      pArr[idx3 + 2] = _tetherP0.z;
      gArr[idx3] = _tetherP1.x;
      gArr[idx3 + 1] = _tetherP1.y;
      gArr[idx3 + 2] = _tetherP1.z;
    }
    masterDefenseRig.tetherGeo.attributes.position.needsUpdate = true;
    masterDefenseRig.tetherGlowGeo.attributes.position.needsUpdate = true;
    masterDefenseRig.tetherMat.opacity = op * 0.88;
    masterDefenseRig.tetherGlowMat.opacity = op * 0.64;
    masterDefenseRig.shuttleCrimsonMat.opacity = op * 0.92;
    masterDefenseRig.shuttleGoldMat.opacity = op * 0.85;
    masterDefenseRig.dustMat.opacity = op * 0.78;

    // 6 條細長光梭單向流向 Meltryllis（u: 0 -> 1）
    const shuttles = masterDefenseRig.tetherShuttles;
    for (let i = 0; i < shuttles.length; i++) {
      const sh = shuttles[i];
      sh.visible = true;
      const u = (elapsedTime * 0.88 + i / shuttles.length) % 1.0;
      const uNext = Math.min(1.0, u + 0.035);
      const strandSign = i % 2 === 0 ? 1 : -1;
      evalMasterTetherPoint(u, elapsedTime, sx, sy, sz, mx, my, mz, ex, ey, ez, strandSign, _tetherP0);
      evalMasterTetherPoint(uNext, elapsedTime, sx, sy, sz, mx, my, mz, ex, ey, ez, strandSign, _tetherP1);
      sh.position.copy(_tetherP0);
      _tetherTangent.subVectors(_tetherP1, _tetherP0);
      if (_tetherTangent.lengthSq() > 1e-6) {
        _tetherTangent.normalize();
        sh.quaternion.setFromUnitVectors(_tetherYAxis, _tetherTangent);
      }
      const env = Math.sin(u * Math.PI);
      sh.scale.set(0.85, 0.55 + env * 1.05, 0.85);
    }

    // 18 顆微光塵粒沿兩股紅線單向飄動
    const dArr = masterDefenseRig.dustGeo.attributes.position.array;
    for (let i = 0; i < MASTER_DUST_COUNT; i++) {
      const u = (elapsedTime * (0.42 + (i % 4) * 0.11) + i / MASTER_DUST_COUNT) % 1.0;
      const strandSign = i % 2 === 0 ? 1 : -1;
      evalMasterTetherPoint(u, elapsedTime, sx, sy, sz, mx, my, mz, ex, ey, ez, strandSign, _tetherP0);
      const jitterRad = 0.065 * Math.sin(u * Math.PI);
      const ang = elapsedTime * 3.5 + i * 2.1;
      const idx3 = i * 3;
      dArr[idx3] = _tetherP0.x + Math.cos(ang) * jitterRad;
      dArr[idx3 + 1] = _tetherP0.y + Math.sin(ang * 1.3) * jitterRad;
      dArr[idx3 + 2] = _tetherP0.z + Math.sin(ang) * jitterRad;
    }
    masterDefenseRig.dustGeo.attributes.position.needsUpdate = true;
  } else {
    for (let i = 0; i < masterDefenseRig.tetherShuttles.length; i++) {
      masterDefenseRig.tetherShuttles[i].visible = false;
    }
  }
}