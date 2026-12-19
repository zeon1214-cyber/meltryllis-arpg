// =========================================================================
// [MODULE: PLAYER_MODEL v30] 靈基 3 多層次白紗內襯裙、蕾絲鏤空下擺與頭紗飄帶
// =========================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { createTaperedRibbonGeometry, afterimagePoolGroup, warmUpAfterimagePool } from './world_vfx.js';

function createToonGradientMap() {
  const colors = new Uint8Array([
    142, 148, 174, 255,
    212, 218, 234, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function createHairStrandTexture(baseHex = '#8362CC', darkHex = '#5B3D9E', lightHex = '#DCD0FF') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 4) {
    const rng = Math.sin(x * 19.7) * 0.5 + 0.5;
    ctx.fillStyle = rng > 0.5 ? 'rgba(225, 210, 255, 0.24)' : 'rgba(65, 38, 125, 0.22)';
    ctx.fillRect(x, 0, 2, 256);
  }

  const rootGrad = ctx.createLinearGradient(0, 0, 0, 48);
  rootGrad.addColorStop(0, darkHex);
  rootGrad.addColorStop(1, 'rgba(131, 98, 204, 0)');
  ctx.fillStyle = rootGrad;
  ctx.fillRect(0, 0, 256, 48);

  ctx.fillStyle = lightHex;
  for (let x = 0; x < 256; x += 12) {
    const yOff = (x % 24 === 0) ? 0 : 7;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x, 58 + yOff, 8, 14);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x + 2, 78 + yOff, 6, 7);
  }
  ctx.globalAlpha = 1.0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCoatFabricTexture(stage = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (stage === 3) {
    ctx.fillStyle = '#D6E2F0';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6; i++) {
      const cx = (i + 0.5) * (256 / 6);
      const g = ctx.createRadialGradient(cx, 128, 2, cx, 128, 26);
      g.addColorStop(0, 'rgba(155, 180, 212, 0.42)');
      g.addColorStop(1, 'rgba(214, 226, 240, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 26, 0, 52, 256);
    }
    ctx.strokeStyle = 'rgba(140, 168, 204, 0.22)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 256; y += 8) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + 6); ctx.stroke();
    }
    ctx.fillStyle = '#B8D4F2';
    ctx.fillRect(0, 218, 256, 38);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      ctx.arc(x + 8, 222, 8, Math.PI, 0, false);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = '#1D2130';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6; i++) {
      const cx = (i + 0.5) * (256 / 6);
      const g = ctx.createRadialGradient(cx, 128, 2, cx, 128, 24);
      g.addColorStop(0, 'rgba(11, 13, 22, 0.55)');
      g.addColorStop(1, 'rgba(29, 33, 48, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 24, 0, 48, 256);
    }
    ctx.strokeStyle = 'rgba(56, 78, 138, 0.22)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 256; y += 8) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + 6); ctx.stroke();
    }
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(0, 0, 8, 256);
    ctx.fillRect(248, 0, 8, 256);
    ctx.fillRect(0, 244, 256, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSleeveTexture(stage = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const base = stage === 3 ? '#D6E2F0' : '#1D2130';
  const fold = stage === 3 ? 'rgba(150, 176, 210, 0.45)' : 'rgba(10, 12, 20, 0.55)';
  const trim = stage === 3 ? '#8CE4FF' : '#2563EB';

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, fold);
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, fold);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, 256);
  }
  ctx.fillStyle = trim;
  ctx.fillRect(0, 242, 256, 14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArmorMetalTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#CBD5E1');
  grad.addColorStop(0.35, '#F8FAFC');
  grad.addColorStop(0.55, '#94A3B8');
  grad.addColorStop(0.85, '#E2E8F0');
  grad.addColorStop(1, '#94A3B8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMeltFaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FADBC8';
  ctx.fillRect(0, 0, 512, 512);

  const foreheadShadow = ctx.createLinearGradient(0, 200, 0, 260);
  foreheadShadow.addColorStop(0, 'rgba(180, 122, 138, 0.38)');
  foreheadShadow.addColorStop(1, 'rgba(250, 219, 200, 0)');
  ctx.fillStyle = foreheadShadow;
  ctx.fillRect(160, 200, 192, 60);

  function addSoftBlush(cx, cy, r, alpha) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(242, 128, 152, ${alpha})`);
    g.addColorStop(1, 'rgba(242, 128, 152, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  addSoftBlush(216, 304, 22, 0.34);
  addSoftBlush(296, 304, 22, 0.34);

  function drawAnimeEye(cx, cy, isRightEye) {
    const dir = isRightEye ? 1 : -1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.86, 1.0);

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const irisGrad = ctx.createLinearGradient(0, -12, 0, 13);
    irisGrad.addColorStop(0, '#14255C');
    irisGrad.addColorStop(0.55, '#2A6EE6');
    irisGrad.addColorStop(1, '#7CEBFF');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 11.5, 12.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0B1336';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.8, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(195, 250, 255, 0.88)';
    ctx.beginPath();
    ctx.ellipse(0, 8.5, 6.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1B1433';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16 * dir, 0);
    ctx.quadraticCurveTo(0, -14, 18 * dir, -2.5);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(145, 102, 125, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11 * dir, -11);
    ctx.quadraticCurveTo(0, -17, 12 * dir, -12);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-4.2, -4.0, 3.2, 0, Math.PI * 2);
    ctx.arc(4.5, 4.2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#62429C';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-12.5 * dir, -19.5);
    ctx.quadraticCurveTo(0, -23.5, 14.5 * dir, -17.5);
    ctx.stroke();

    ctx.restore();
  }

  drawAnimeEye(226, 282, false);
  drawAnimeEye(286, 282, true);

  ctx.fillStyle = 'rgba(190, 132, 118, 0.72)';
  ctx.beginPath();
  ctx.arc(256, 308, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#BA6572';
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(247, 327);
  ctx.quadraticCurveTo(256, 333, 266, 325);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAbdomenSkinTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FADBC8';
  ctx.fillRect(0, 0, 256, 256);

  const topAO = ctx.createLinearGradient(0, 0, 0, 68);
  topAO.addColorStop(0, 'rgba(192, 132, 118, 0.55)');
  topAO.addColorStop(1, 'rgba(250, 219, 200, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, 256, 68);

  const sideGrad = ctx.createLinearGradient(0, 0, 256, 0);
  sideGrad.addColorStop(0, 'rgba(218, 158, 138, 0.45)');
  sideGrad.addColorStop(0.26, 'rgba(250, 219, 200, 0)');
  sideGrad.addColorStop(0.74, 'rgba(250, 219, 200, 0)');
  sideGrad.addColorStop(1, 'rgba(218, 158, 138, 0.45)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(210, 148, 132, 0.48)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.lineTo(128, 135);
  ctx.stroke();

  ctx.fillStyle = 'rgba(198, 135, 118, 0.75)';
  ctx.beginPath();
  ctx.ellipse(128, 156, 3.2, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMeltGlbEyeTextures() {
  const size = 512;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const irisRx = 106;
  const irisRy = 116;

  // 1. 基礎貼圖（眼白 + 紫藍漸層虹膜 + 瞳孔 + 高光，對應 Mesh[6] UV r=0..0.385）
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  // 柔和眼白底色 + 上眼瞼陰影
  ctx.fillStyle = '#f7f9ff';
  ctx.fillRect(0, 0, size, size);
  const scleraShadow = ctx.createLinearGradient(0, 48, 0, 225);
  scleraShadow.addColorStop(0, 'rgba(132, 142, 198, 0.44)');
  scleraShadow.addColorStop(0.55, 'rgba(155, 165, 218, 0.16)');
  scleraShadow.addColorStop(1, 'rgba(247, 249, 255, 0)');
  ctx.fillStyle = scleraShadow;
  ctx.fillRect(0, 0, size, 230);

  // 虹膜主體（紫藍至冰青的 FGO 梅爾特莉莉絲瞳色）
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.clip();

  const irisGrad = ctx.createLinearGradient(cx, cy - irisRy, cx, cy + irisRy);
  irisGrad.addColorStop(0.00, '#16144a');
  irisGrad.addColorStop(0.28, '#2b389e');
  irisGrad.addColorStop(0.55, '#5b5ce6');
  irisGrad.addColorStop(0.76, '#60a5fa');
  irisGrad.addColorStop(0.92, '#a5e8ff');
  irisGrad.addColorStop(1.00, '#c4b5fd');
  ctx.fillStyle = irisGrad;
  ctx.fillRect(cx - irisRx, cy - irisRy, irisRx * 2, irisRy * 2);

  // 放射狀虹膜細紋
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2;
    const x1 = cx + Math.cos(ang) * 32;
    const y1 = cy + Math.sin(ang) * 38;
    const x2 = cx + Math.cos(ang) * irisRx;
    const y2 = cy + Math.sin(ang) * irisRy;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(196, 181, 253, 0.28)' : 'rgba(20, 18, 72, 0.30)';
    ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // 下方新月形紫青反光（寶石感）
  const lowerGlow = ctx.createRadialGradient(cx, cy + 56, 8, cx, cy + 48, 86);
  lowerGlow.addColorStop(0.0, 'rgba(186, 245, 255, 0.92)');
  lowerGlow.addColorStop(0.45, 'rgba(139, 152, 255, 0.55)');
  lowerGlow.addColorStop(1.0, 'rgba(91, 92, 230, 0)');
  ctx.fillStyle = lowerGlow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 52, 78, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  // 內圈淡紫環暈
  ctx.strokeStyle = 'rgba(165, 180, 252, 0.48)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 54, 62, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 上方睫毛投影暗部
  const topShade = ctx.createLinearGradient(0, cy - irisRy, 0, cy + 8);
  topShade.addColorStop(0.0, 'rgba(12, 10, 40, 0.72)');
  topShade.addColorStop(0.55, 'rgba(22, 20, 68, 0.28)');
  topShade.addColorStop(1.0, 'rgba(22, 20, 68, 0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(cx - irisRx, cy - irisRy, irisRx * 2, irisRy + 10);

  // 瞳孔（深紫黑垂直橢圓 + 柔和紫邊）
  const pupilGlow = ctx.createRadialGradient(cx, cy + 2, 16, cx, cy + 2, 46);
  pupilGlow.addColorStop(0.0, '#0f0c29');
  pupilGlow.addColorStop(0.68, '#171242');
  pupilGlow.addColorStop(1.0, 'rgba(46, 36, 118, 0)');
  ctx.fillStyle = pupilGlow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 44, 52, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0c0a24';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 30, 40, 0, 0, Math.PI * 2);
  ctx.fill();

  // 動漫高光點
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(cx - 42, cy - 42);
  ctx.rotate(-0.28);
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.beginPath();
  ctx.arc(cx + 40, cy - 30, 7.5, 0, Math.PI * 2);
  ctx.arc(cx + 30, cy + 48, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // 虹膜外圈深紫邊框（清晰輪廓）
  ctx.strokeStyle = '#141136';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 2. 自發光貼圖（僅讓紫藍虹膜與高光微亮，眼白維持不發光）
  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const ectx = emissiveCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, size, size);

  ectx.save();
  ectx.beginPath();
  ectx.ellipse(cx, cy, irisRx - 2, irisRy - 2, 0, 0, Math.PI * 2);
  ectx.clip();
  ectx.drawImage(colorCanvas, 0, 0);
  ectx.restore();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.flipY = false;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.flipY = false;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
}

function createAsc3BridalLaceTextures() {
  const size = 512;

  // 1. 彩色貼圖（象牙白薄紗 + 網眼菱格 + 精緻蕾絲雕花 + 水藍波浪滾邊）
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  // 柔和象牙白至淡冰藍縱向漸層底色
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.00, '#ffffff');
  baseGrad.addColorStop(0.58, '#f8fafc');
  baseGrad.addColorStop(0.82, '#e0f2fe');
  baseGrad.addColorStop(0.94, '#bae6fd');
  baseGrad.addColorStop(1.00, '#7dd3fc');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // 上半部細緻白紗菱格網眼紋理
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
  ctx.lineWidth = 1.2;
  const gridStep = 16;
  for (let i = -size; i < size * 2; i += gridStep) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size * 0.78, size * 0.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - size * 0.78, size * 0.78);
    ctx.stroke();
  }

  // 輕柔縱向褶皺高光條紋
  for (let x = 0; x < size; x += 32) {
    const foldGrad = ctx.createLinearGradient(x, 0, x + 32, 0);
    foldGrad.addColorStop(0.0, 'rgba(186, 230, 253, 0.24)');
    foldGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.35)');
    foldGrad.addColorStop(1.0, 'rgba(186, 230, 253, 0.24)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(x, 0, 32, 415);
  }

  // 中下段精緻蕾絲雕花帶（y = 330 ~ 408）
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, 334); ctx.lineTo(size, 334);
  ctx.moveTo(0, 404); ctx.lineTo(size, 404);
  ctx.stroke();

  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(0, 340); ctx.lineTo(size, 340);
  ctx.moveTo(0, 398); ctx.lineTo(size, 398);
  ctx.stroke();

  const motifCount = 8;
  const motifW = size / motifCount;
  for (let i = 0; i < motifCount; i++) {
    const mx = (i + 0.5) * motifW;
    const my = 369;

    // 菱形藤蔓花紋框
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(mx, my - 24);
    ctx.lineTo(mx + 22, my);
    ctx.lineTo(mx, my + 24);
    ctx.lineTo(mx - 22, my);
    ctx.closePath();
    ctx.stroke();

    // 內圈水藍刺繡花蕊
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(mx, my, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(mx + Math.cos(a) * 14, my + Math.sin(a) * 14, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 下擺波浪貝殼蕾絲邊（8 組拱形扇貝 + 水藍緞面滾邊）
  const scallopR = motifW * 0.5;
  const scallopCenterY = 448;
  for (let i = 0; i < motifCount; i++) {
    const sx = (i + 0.5) * motifW;

    // 扇形蕾絲放射細絲
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    for (let k = -4; k <= 4; k++) {
      const ang = Math.PI * 0.5 + k * 0.28;
      ctx.beginPath();
      ctx.moveTo(sx, scallopCenterY - 10);
      ctx.lineTo(sx + Math.cos(ang) * (scallopR - 3), scallopCenterY + Math.sin(ang) * (scallopR - 3));
      ctx.stroke();
    }

    // 貝殼外緣白色蕾絲邊
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(sx, scallopCenterY, scallopR - 3, 0, Math.PI, false);
    ctx.stroke();

    // 貝殼最外緣精緻水藍滾邊（#38BDF8）
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(sx, scallopCenterY, scallopR - 1, 0.06, Math.PI - 0.06, false);
    ctx.stroke();

    // 貝殼內層亮冰藍雙線滾邊
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(sx, scallopCenterY - 2, scallopR - 11, 0.16, Math.PI - 0.16, false);
    ctx.stroke();

    // 珍珠小圓點（Picot）
    ctx.fillStyle = '#e0f2fe';
    for (let d = 1; d <= 5; d++) {
      const ang = (d / 6) * Math.PI;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(ang) * (scallopR + 2), scallopCenterY + Math.sin(ang) * (scallopR + 2), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. 透明遮罩（alphaMap：白 = 不透明、黑 = 鏤空透明，與彩色貼圖完全對位）
  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = size;
  alphaCanvas.height = size;
  const actx = alphaCanvas.getContext('2d');

  // 先填全黑（確保扇貝下擺外側完全透明裁切）
  actx.fillStyle = '#000000';
  actx.fillRect(0, 0, size, size);

  // 上半部薄紗主體（頂端柔和漸入避免接縫生硬）
  const bodyAlphaGrad = actx.createLinearGradient(0, 0, 0, 448);
  bodyAlphaGrad.addColorStop(0.00, 'rgb(36, 36, 36)');
  bodyAlphaGrad.addColorStop(0.09, 'rgb(122, 122, 122)');
  bodyAlphaGrad.addColorStop(0.72, 'rgb(138, 138, 138)');
  bodyAlphaGrad.addColorStop(0.90, 'rgb(155, 155, 155)');
  bodyAlphaGrad.addColorStop(1.00, 'rgb(128, 128, 128)');
  actx.fillStyle = bodyAlphaGrad;
  actx.fillRect(0, 0, size, 448);

  // 網眼菱格提亮（讓白紗有細密織紋透氣感）
  actx.strokeStyle = 'rgb(185, 185, 185)';
  actx.lineWidth = 1.2;
  for (let i = -size; i < size * 2; i += gridStep) {
    actx.beginPath();
    actx.moveTo(i, 0);
    actx.lineTo(i + size * 0.78, size * 0.78);
    actx.stroke();
    actx.beginPath();
    actx.moveTo(i, 0);
    actx.lineTo(i - size * 0.78, size * 0.78);
    actx.stroke();
  }

  // 蕾絲雕花帶鏤空孔洞 + 實心刺繡紋
  actx.fillStyle = 'rgb(28, 28, 28)';
  actx.fillRect(0, 342, size, 54);

  actx.strokeStyle = 'rgb(245, 245, 245)';
  actx.lineWidth = 4.2;
  actx.beginPath();
  actx.moveTo(0, 336); actx.lineTo(size, 336);
  actx.moveTo(0, 402); actx.lineTo(size, 402);
  actx.stroke();

  for (let i = 0; i < motifCount; i++) {
    const mx = (i + 0.5) * motifW;
    const my = 369;

    actx.strokeStyle = 'rgb(242, 242, 242)';
    actx.lineWidth = 3.8;
    actx.beginPath();
    actx.moveTo(mx, my - 24);
    actx.lineTo(mx + 22, my);
    actx.lineTo(mx, my + 24);
    actx.lineTo(mx - 22, my);
    actx.closePath();
    actx.stroke();

    actx.strokeStyle = 'rgb(235, 235, 235)';
    actx.lineWidth = 2.8;
    actx.beginPath();
    actx.arc(mx, my, 10, 0, Math.PI * 2);
    actx.stroke();

    actx.fillStyle = 'rgb(248, 248, 248)';
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      actx.beginPath();
      actx.arc(mx + Math.cos(a) * 14, my + Math.sin(a) * 14, 3.2, 0, Math.PI * 2);
      actx.fill();
    }
  }

  // 扇貝下擺遮罩：拱形內部半透鏤空、放射細絲與水藍外框完全清晰不透明
  for (let i = 0; i < motifCount; i++) {
    const sx = (i + 0.5) * motifW;

    actx.fillStyle = 'rgb(62, 62, 62)';
    actx.beginPath();
    actx.arc(sx, scallopCenterY, scallopR - 2, 0, Math.PI, false);
    actx.closePath();
    actx.fill();

    actx.strokeStyle = 'rgb(230, 230, 230)';
    actx.lineWidth = 2.4;
    for (let k = -4; k <= 4; k++) {
      const ang = Math.PI * 0.5 + k * 0.28;
      actx.beginPath();
      actx.moveTo(sx, scallopCenterY - 10);
      actx.lineTo(sx + Math.cos(ang) * (scallopR - 3), scallopCenterY + Math.sin(ang) * (scallopR - 3));
      actx.stroke();
    }

    actx.strokeStyle = 'rgb(255, 255, 255)';
    actx.lineWidth = 7.5;
    actx.beginPath();
    actx.arc(sx, scallopCenterY, scallopR - 2, 0, Math.PI, false);
    actx.stroke();

    actx.strokeStyle = 'rgb(225, 225, 225)';
    actx.lineWidth = 2.5;
    actx.beginPath();
    actx.arc(sx, scallopCenterY - 2, scallopR - 11, 0.16, Math.PI - 0.16, false);
    actx.stroke();

    actx.fillStyle = 'rgb(250, 250, 250)';
    for (let d = 1; d <= 5; d++) {
      const ang = (d / 6) * Math.PI;
      actx.beginPath();
      actx.arc(sx + Math.cos(ang) * (scallopR + 2), scallopCenterY + Math.sin(ang) * (scallopR + 2), 2.8, 0, Math.PI * 2);
      actx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const alphaMap = new THREE.CanvasTexture(alphaCanvas);
  alphaMap.wrapS = THREE.RepeatWrapping;
  alphaMap.wrapT = THREE.ClampToEdgeWrapping;
  alphaMap.needsUpdate = true;

  return { map, alphaMap };
}

function createWavyBridalRibbonGeometry({
  startPos,
  dir,
  right,
  outNorm,
  length = 0.8,
  topWidth = 0.16,
  botWidth = 0.46,
  archBow = 0.05,
  endDip = 0.04,
  ruffleAmp = 0.032,
  ruffleWaves = 2.5,
  uvRepeatX = 1.0,
  segU = 12,
  segV = 14
}) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const p = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const t = iv / segV; // 0 = 根部, 1 = 蕾絲下擺尖端
    const width = topWidth + (botWidth - topWidth) * Math.pow(t, 0.92);
    const bow = Math.sin(t * Math.PI) * archBow - Math.pow(t, 1.55) * endDip;
    const waveScale = Math.pow(t, 1.35) * ruffleAmp;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const uCentered = u - 0.5;
      const ruffle = Math.sin(u * Math.PI * 2 * ruffleWaves) * waveScale;
      const edgeCurve = -uCentered * uCentered * width * 0.18 * t;

      p.copy(startPos)
        .addScaledVector(dir, t * length)
        .addScaledVector(right, uCentered * width)
        .addScaledVector(outNorm, bow + ruffle + edgeCurve);

      positions.push(p.x, p.y, p.z);
      uvs.push(u * uvRepeatX, 1 - t);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = (iv + 1) * (segU + 1) + iu;
      const c = (iv + 1) * (segU + 1) + (iu + 1);
      const d = iv * (segU + 1) + (iu + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createSculptedCoatPanel(topW, botW, h, arcAngle, thickness, outerMat, innerMat, strapMat, buckleMat) {
  const group = new THREE.Group();
  const segU = 10;
  const segV = 12;

  function buildArcShell(rOffset, flipNormal = false) {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const y = -v * h;
      const width = topW * (1 - v) + botW * v;
      const flareR = 0.105 + Math.pow(v, 1.35) * 0.24 + rOffset;

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU - 0.5;
        const theta = u * (arcAngle * (0.85 + v * 0.35));
        const x = Math.sin(theta) * flareR + u * width * 0.55;
        const z = Math.cos(theta) * flareR;
        positions.push(x, y, z);
        uvs.push(iu / segU, 1 - v);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = (iv + 1) * (segU + 1) + iu;
        const c = (iv + 1) * (segU + 1) + (iu + 1);
        const d = iv * (segU + 1) + (iu + 1);
        if (!flipNormal) indices.push(a, b, d, b, c, d);
        else indices.push(a, d, b, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  const outerMesh = new THREE.Mesh(buildArcShell(thickness * 0.5, false), outerMat);
  outerMesh.castShadow = true;
  const innerMesh = new THREE.Mesh(buildArcShell(-thickness * 0.5, true), innerMat);
  group.add(outerMesh, innerMesh);

  const strapGeo = buildArcShell(thickness * 0.5 + 0.004, false);
  const sPos = strapGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) sPos.setX(i, sPos.getX(i) * 0.08);
  strapGeo.computeVertexNormals();
  group.add(new THREE.Mesh(strapGeo, strapMat));

  function makeHollowBuckle(w, bh, t) {
    const bg = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(w, t, t), buckleMat); m1.position.y = bh / 2;
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(w, t, t), buckleMat); m2.position.y = -bh / 2;
    const m3 = new THREE.Mesh(new THREE.BoxGeometry(t, bh, t), buckleMat); m3.position.x = -w / 2;
    const m4 = new THREE.Mesh(new THREE.BoxGeometry(t, bh, t), buckleMat); m4.position.x = w / 2;
    bg.add(m1, m2, m3, m4);
    return bg;
  }

  const endBuckle = makeHollowBuckle(0.088, 0.078, 0.011);
  endBuckle.position.set(0, -h - 0.025, 0.345);
  endBuckle.rotation.x = -0.25;
  group.add(endBuckle);

  const midBuckle = makeHollowBuckle(0.06, 0.05, 0.009);
  midBuckle.position.set(0, -h * 0.72, 0.275);
  midBuckle.rotation.x = -0.22;
  group.add(midBuckle);

  return { group, outerMesh };
}

function attachOutline(mesh, thickness = 0.006, outlineMat) {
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
  const outlineMesh = new THREE.Mesh(geo, outlineMat);
  mesh.add(outlineMesh);
  return outlineMesh;
}

function strikeCurve(p) {
  if (p < 0.22) {
    return -0.22 * Math.sin((p / 0.22) * (Math.PI / 2));
  } else if (p < 0.58) {
    const t = (p - 0.22) / 0.36;
    return -0.22 + 1.34 * (1 - Math.pow(1 - t, 2.4));
  } else {
    const t = (p - 0.58) / 0.42;
    return 1.12 * (1 - Math.pow(t, 1.8));
  }
}

function createStunStarHalo() {
  const group = new THREE.Group();
  group.position.set(0, 2.08, 0);
  group.visible = false;

  // 旋轉紫金色暈眩星環（共用輕量材質、零 PointLight）
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.018, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0xc026d3, transparent: true, opacity: 0.92 })
  );
  ring1.rotation.x = Math.PI * 0.44;
  ring1.rotation.y = 0.14;

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.015, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.90 })
  );
  ring2.rotation.x = Math.PI * 0.46;
  ring2.rotation.y = -0.14;
  group.add(ring1, ring2);

  const stars = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const starMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfbbf24 : 0xe879f9 })
    );
    starMesh.scale.set(1.25, 1.25, 0.45);
    starMesh.position.set(Math.cos(ang) * 0.44, Math.sin(ang) * 0.06, Math.sin(ang) * 0.44);
    group.add(starMesh);
    stars.push(starMesh);
  }

  group.userData = { stars };
  return group;
}

export function createMeltryllisModel() {
  const root = new THREE.Group();
  const toonGradient = createToonGradientMap();

  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x120e24, side: THREE.BackSide });
  const hairOutlineMat = new THREE.MeshBasicMaterial({ color: 0x3b2369, side: THREE.BackSide });

  const coatTex1 = createCoatFabricTexture(1);
  const coatTex3 = createCoatFabricTexture(3);
  const sleeveTex1 = createSleeveTexture(1);
  const sleeveTex3 = createSleeveTexture(3);
  const hairTex = createHairStrandTexture();
  const armorTex = createArmorMetalTexture();

  const mats = {
    hair: new THREE.MeshToonMaterial({ map: hairTex, gradientMap: toonGradient }),
    ribbon: new THREE.MeshToonMaterial({ color: 0x2264f0, gradientMap: toonGradient }),
    skin: new THREE.MeshToonMaterial({ color: 0xfadbc8, gradientMap: toonGradient }),
    skinAbdomen: new THREE.MeshToonMaterial({ map: createAbdomenSkinTexture(), gradientMap: toonGradient }),
    face: new THREE.MeshToonMaterial({ map: createMeltFaceTexture(), gradientMap: toonGradient }),
    coatOuter: new THREE.MeshToonMaterial({ map: coatTex1, gradientMap: toonGradient }),
    sleeveOuter: new THREE.MeshToonMaterial({ map: sleeveTex1, gradientMap: toonGradient }),
    strap: new THREE.MeshToonMaterial({ color: 0x10131c, gradientMap: toonGradient }),
    coatInner: new THREE.MeshToonMaterial({ color: 0x2264f0, gradientMap: toonGradient }),
    armor: new THREE.MeshToonMaterial({ map: armorTex, gradientMap: toonGradient }),
    blade: new THREE.MeshToonMaterial({ color: 0x1b376b, gradientMap: toonGradient }),
    edgeGlow: new THREE.MeshBasicMaterial({ color: 0x80f4ff })
  };

  function createCurvedHairStrand(side, layerTier = 0) {
    const rootStrand = new THREE.Group();
    const scaleW = layerTier === 0 ? 1.02 : (layerTier === 1 ? 0.68 : 0.44);
    const lenMult = layerTier === 0 ? 1.04 : (layerTier === 1 ? 0.94 : 1.08);
    const xPos = side * (0.036 + layerTier * 0.034);
    const yPos = 0.13 - layerTier * 0.015;
    const zPos = -0.088 + layerTier * 0.014;
    rootStrand.position.set(xPos, yPos, zPos);

    const seg1 = new THREE.Group();
    const geo1 = createTaperedRibbonGeometry([
      new THREE.Vector3(0, 0.02, 0.01),
      new THREE.Vector3(side * 0.045, -0.14 * lenMult, -0.03),
      new THREE.Vector3(side * 0.105, -0.34 * lenMult, -0.05)
    ], 0.056 * scaleW, 0.068 * scaleW, 14, 10, 1.35, 0.30);
    const m1 = new THREE.Mesh(geo1, mats.hair);
    m1.castShadow = true;
    attachOutline(m1, 0.0042, hairOutlineMat);
    seg1.add(m1);
    rootStrand.add(seg1);

    const seg2 = new THREE.Group();
    seg2.position.set(side * 0.105, -0.34 * lenMult, -0.05);
    const geo2 = createTaperedRibbonGeometry([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(side * 0.065, -0.22 * lenMult, -0.02),
      new THREE.Vector3(side * 0.015, -0.46 * lenMult, 0.015),
      new THREE.Vector3(-side * 0.035, -0.66 * lenMult, 0.035)
    ], 0.066 * scaleW, 0.002, 18, 10, 1.35, 0.25);
    const m2 = new THREE.Mesh(geo2, mats.hair);
    m2.castShadow = true;
    attachOutline(m2, 0.0038, hairOutlineMat);
    seg2.add(m2);
    seg1.add(seg2);

    rootStrand.userData = { seg1, seg2, side, layerTier };
    return rootStrand;
  }

  const proceduralGroup = new THREE.Group();
  root.add(proceduralGroup);

  const glbContainer = new THREE.Group();
  glbContainer.visible = false;
  root.add(glbContainer);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 1.15, 0);
  proceduralGroup.add(pelvis);

  const hipSkinCore = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.085, -0.075),
    new THREE.Vector2(0.102, -0.025),
    new THREE.Vector2(0.092, 0.025),
    new THREE.Vector2(0.080, 0.065)
  ], 18), mats.skin);
  hipSkinCore.scale.set(1.06, 1, 0.84);
  hipSkinCore.castShadow = true;
  pelvis.add(hipSkinCore);

  const vGuard = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.075, 4), mats.armor);
  vGuard.rotation.x = Math.PI;
  vGuard.scale.set(1.1, 1, 0.45);
  vGuard.position.set(0, -0.055, 0.082);
  attachOutline(vGuard, 0.004, outlineMat);
  pelvis.add(vGuard);

  [-1, 1].forEach(side => {
    const hipStrap = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.008, 0.012), mats.armor);
    hipStrap.position.set(side * 0.055, -0.025, 0.075);
    hipStrap.rotation.set(0.1, -side * 0.35, side * 0.45);
    pelvis.add(hipStrap);

    const hipArmorGroup = new THREE.Group();
    hipArmorGroup.position.set(side * 0.105, 0.015, 0);
    hipArmorGroup.rotation.z = -side * 0.22;

    const plateMain = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.13, 0.125), mats.armor);
    plateMain.castShadow = true;
    attachOutline(plateMain, 0.0045, outlineMat);

    const plateWing = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.07, 0.145), mats.armor);
    plateWing.position.set(side * 0.012, -0.02, 0);
    attachOutline(plateWing, 0.0045, outlineMat);

    hipArmorGroup.add(plateMain, plateWing);
    pelvis.add(hipArmorGroup);
  });

  const torso = new THREE.Group();
  torso.position.set(0, 0.05, 0);
  pelvis.add(torso);

  const midriff = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.080, 0.00),
    new THREE.Vector2(0.070, 0.065),
    new THREE.Vector2(0.074, 0.125),
    new THREE.Vector2(0.084, 0.165)
  ], 18), mats.skinAbdomen);
  midriff.rotation.y = -Math.PI / 2;
  midriff.scale.set(0.84, 1, 1.05);
  midriff.castShadow = true;
  attachOutline(midriff, 0.0045, outlineMat);
  torso.add(midriff);

  const chest = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.085, 0.15),
    new THREE.Vector2(0.118, 0.22),
    new THREE.Vector2(0.124, 0.28),
    new THREE.Vector2(0.110, 0.345)
  ], 18), mats.coatOuter);
  chest.scale.set(1.06, 1, 0.88);
  chest.castShadow = true;
  attachOutline(chest, 0.0055, outlineMat);
  torso.add(chest);

  const brooch = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), mats.armor);
  brooch.scale.set(0.9, 1.2, 0.45);
  brooch.position.set(0, 0.235, 0.108);
  attachOutline(brooch, 0.004, outlineMat);
  torso.add(brooch);

  const cowlOuterProfile = [
    new THREE.Vector2(0.106, 0.335),
    new THREE.Vector2(0.122, 0.375),
    new THREE.Vector2(0.136, 0.405)
  ];
  const cowlOuter = new THREE.Mesh(new THREE.LatheGeometry(cowlOuterProfile, 18), mats.coatOuter);
  attachOutline(cowlOuter, 0.005, outlineMat);
  torso.add(cowlOuter);

  const cowlInnerMat = mats.coatInner.clone();
  cowlInnerMat.side = THREE.BackSide;
  const cowlInner = new THREE.Mesh(new THREE.LatheGeometry(cowlOuterProfile, 18), cowlInnerMat);
  cowlInner.scale.set(0.97, 1.005, 0.97);
  torso.add(cowlInner);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.043, 0.11, 14), mats.skin);
  neck.position.y = 0.405;
  attachOutline(neck, 0.004, outlineMat);
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.44, 0);
  torso.add(head);

  const skullGeo = new THREE.SphereGeometry(0.112, 28, 28);
  const posAttr = skullGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    let x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
    if (y < 0) {
      const t = Math.min(1, -y / 0.112);
      z *= (1.0 - 0.56 * Math.pow(t, 1.42));
      if (x > 0) x *= (1.0 - 0.34 * Math.pow(t, 1.65));
      else x *= (1.0 - 0.68 * t);
      y *= 1.12;
    }
    posAttr.setXYZ(i, x, y, z);
  }
  skullGeo.computeVertexNormals();

  const skull = new THREE.Mesh(skullGeo, mats.face);
  skull.rotation.y = -Math.PI / 2;
  skull.scale.set(0.92, 1.0, 0.96);
  skull.position.y = 0.105;
  skull.castShadow = true;
  attachOutline(skull, 0.005, outlineMat);
  head.add(skull);

  [-1, 1].forEach(side => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), mats.skin);
    ear.scale.set(0.45, 1.15, 0.85);
    ear.position.set(side * 0.098, 0.088, -0.012);
    head.add(ear);
  });

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.116, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), mats.hair);
  hairCrown.scale.set(0.96, 1.03, 1.03);
  hairCrown.position.set(0, 0.110, -0.010);
  hairCrown.rotation.x = -0.34;
  attachOutline(hairCrown, 0.0045, hairOutlineMat);
  head.add(hairCrown);

  [-1, 0, 1].forEach(idx => {
    const napeGeo = createTaperedRibbonGeometry([
      new THREE.Vector3(idx * 0.032, 0.18, -0.075),
      new THREE.Vector3(idx * 0.048, 0.05, -0.118),
      new THREE.Vector3(idx * 0.062, -0.09 - Math.abs(idx) * 0.03, -0.105)
    ], 0.044, 0.004, 10, 8, 1.35, 0.35);
    const napeMesh = new THREE.Mesh(napeGeo, mats.hair);
    attachOutline(napeMesh, 0.004, hairOutlineMat);
    head.add(napeMesh);
  });

  [
    { ang: -0.68, len: 0.128, w: 0.022 }, { ang: -0.50, len: 0.106, w: 0.021 },
    { ang: -0.33, len: 0.096, w: 0.020 }, { ang: -0.16, len: 0.092, w: 0.021 },
    { ang:  0.00, len: 0.095, w: 0.022 }, { ang:  0.16, len: 0.091, w: 0.021 },
    { ang:  0.33, len: 0.097, w: 0.020 }, { ang:  0.50, len: 0.108, w: 0.021 },
    { ang:  0.68, len: 0.132, w: 0.022 }
  ].forEach(cfg => {
    const sinA = Math.sin(cfg.ang), cosA = Math.cos(cfg.ang);
    const bGeo = createTaperedRibbonGeometry([
      new THREE.Vector3(sinA * 0.025, 0.214, cosA * 0.025 - 0.005),
      new THREE.Vector3(sinA * 0.096, 0.184, cosA * 0.096 + 0.006),
      new THREE.Vector3(sinA * 0.108, 0.214 - cfg.len, cosA * 0.108 + 0.008)
    ], cfg.w, 0.0015, 10, 6, 1.25, 0.26);
    head.add(new THREE.Mesh(bGeo, mats.hair));
  });

  [-1, 1].forEach(side => {
    const sideLockGeo = createTaperedRibbonGeometry([
      new THREE.Vector3(side * 0.088, 0.17, 0.015),
      new THREE.Vector3(side * 0.102, 0.03, 0.052),
      new THREE.Vector3(side * 0.088, -0.16, 0.058)
    ], 0.023, 0.002, 12, 8, 0.9, 0.42);
    const sideLock = new THREE.Mesh(sideLockGeo, mats.hair);
    sideLock.castShadow = true;
    attachOutline(sideLock, 0.0035, hairOutlineMat);
    head.add(sideLock);
  });

  const hairStrands = [
    createCurvedHairStrand(-1, 0),
    createCurvedHairStrand(-1, 1),
    createCurvedHairStrand(-1, 2),
    createCurvedHairStrand( 1, 0),
    createCurvedHairStrand( 1, 1),
    createCurvedHairStrand( 1, 2)
  ];
  hairStrands.forEach(s => head.add(s));

  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.set(0.092, 0.192, -0.028);
  ribbonGroup.rotation.set(0.15, 0.25, 0.35);
  head.add(ribbonGroup);

  const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mats.ribbon);
  attachOutline(bowKnot, 0.004, outlineMat);
  const bowWing1 = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 5), mats.ribbon);
  bowWing1.rotation.z = Math.PI / 2 + 0.35; bowWing1.position.set(0.05, 0.02, 0);
  attachOutline(bowWing1, 0.004, outlineMat);
  const bowWing2 = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 5), mats.ribbon);
  bowWing2.rotation.z = -Math.PI / 2 + 0.35; bowWing2.position.set(-0.05, -0.02, 0);
  attachOutline(bowWing2, 0.004, outlineMat);

  const tail1 = new THREE.Mesh(createTaperedRibbonGeometry([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, -0.18, -0.02), new THREE.Vector3(0.11, -0.36, 0.01)
  ], 0.024, 0.006, 10, 6, 1.3, 0.22), mats.ribbon);
  attachOutline(tail1, 0.0035, outlineMat);

  const tail2 = new THREE.Mesh(createTaperedRibbonGeometry([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.09, -0.14, 0.01), new THREE.Vector3(0.19, -0.28, -0.01)
  ], 0.020, 0.005, 10, 6, 1.3, 0.22), mats.ribbon);
  attachOutline(tail2, 0.0035, outlineMat);
  ribbonGroup.add(bowKnot, bowWing1, bowWing2, tail1, tail2);

  function createArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.142, 0.335, 0);

    const upperMesh = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.034, -0.22),
      new THREE.Vector2(0.039, -0.13),
      new THREE.Vector2(0.056, -0.05),
      new THREE.Vector2(0.048, 0.01),
      new THREE.Vector2(0.015, 0.035)
    ], 14), mats.coatOuter);
    upperMesh.castShadow = true;
    attachOutline(upperMesh, 0.0045, outlineMat);
    arm.add(upperMesh);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.215, 0);
    arm.add(forearm);

    const sleeveProfile = [
      new THREE.Vector2(0.144, -0.39),
      new THREE.Vector2(0.126, -0.34),
      new THREE.Vector2(0.072, -0.22),
      new THREE.Vector2(0.038, -0.10),
      new THREE.Vector2(0.034, 0.00)
    ];
    const sleeveOut = new THREE.Mesh(new THREE.LatheGeometry(sleeveProfile, 18), mats.sleeveOuter);
    sleeveOut.scale.set(1.15, 1, 0.85);
    sleeveOut.castShadow = true;
    attachOutline(sleeveOut, 0.005, outlineMat);
    forearm.add(sleeveOut);

    const innerMat = mats.coatInner.clone();
    innerMat.side = THREE.BackSide;
    const sleeveIn = new THREE.Mesh(new THREE.LatheGeometry(sleeveProfile, 18), innerMat);
    sleeveIn.scale.set(1.12, 0.998, 0.82);
    forearm.add(sleeveIn);

    return { arm, forearm };
  }

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  torso.add(leftArm.arm, rightArm.arm);

  const coatGroup = new THREE.Group();
  coatGroup.position.set(0, 0.01, 0);
  pelvis.add(coatGroup);

  const coatPanels = [];
  [
    { angle: Math.PI - 0.28, tilt: 0.24, topW: 0.16, botW: 0.44, h: 0.88 },
    { angle: Math.PI + 0.28, tilt: 0.24, topW: 0.16, botW: 0.44, h: 0.88 },
    { angle: Math.PI - 0.86, tilt: 0.28, topW: 0.15, botW: 0.40, h: 0.84 },
    { angle: Math.PI + 0.86, tilt: 0.28, topW: 0.15, botW: 0.40, h: 0.84 },
    { angle: Math.PI - 1.42, tilt: 0.26, topW: 0.13, botW: 0.34, h: 0.78 },
    { angle: Math.PI + 1.42, tilt: 0.26, topW: 0.13, botW: 0.34, h: 0.78 }
  ].forEach(cfg => {
    const pivot = new THREE.Group();
    pivot.rotation.y = cfg.angle;
    const built = createSculptedCoatPanel(
      cfg.topW, cfg.botW, cfg.h, 0.45, 0.014,
      mats.coatOuter, mats.coatInner, mats.strap, mats.armor
    );
    built.group.rotation.x = -cfg.tilt;
    attachOutline(built.outerMesh, 0.005, outlineMat);
    pivot.add(built.group);
    coatGroup.add(pivot);
    coatPanels.push({ pivot, panel: built.group, baseTilt: cfg.tilt, angle: cfg.angle });
  });

  function createBladeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.088, -0.04, 0);

    const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), mats.skin);
    hipJoint.scale.set(1.02, 1.1, 0.95); hipJoint.position.y = -0.01;
    leg.add(hipJoint);

    const thigh = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.042, -0.35),
      new THREE.Vector2(0.048, -0.20),
      new THREE.Vector2(0.056, -0.06),
      new THREE.Vector2(0.055, 0.00)
    ], 14), mats.skin);
    thigh.castShadow = true;
    attachOutline(thigh, 0.0045, outlineMat);
    leg.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.34, 0);
    leg.add(knee);

    const kneeArmor = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.047, 0.17, 10), mats.armor);
    kneeArmor.scale.set(0.95, 1, 1.15); kneeArmor.position.y = -0.03;
    attachOutline(kneeArmor, 0.0045, outlineMat);
    knee.add(kneeArmor);

    const kneeSpikeMat = new THREE.MeshToonMaterial({ color: 0xe2e8f0, gradientMap: toonGradient });
    const kneeSpike = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.27, 4), kneeSpikeMat);
    kneeSpike.rotation.x = Math.PI * 0.35;
    kneeSpike.position.set(0, 0.05, 0.12); kneeSpike.castShadow = true;
    attachOutline(kneeSpike, 0.004, outlineMat);
    knee.add(kneeSpike);

    const bladeShin = new THREE.Group();
    bladeShin.position.set(0, -0.05, 0);
    knee.add(bladeShin);

    const shinCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 0.24, 8), mats.armor);
    shinCuff.scale.set(0.85, 1, 1.2); shinCuff.position.y = -0.11;
    attachOutline(shinCuff, 0.0045, outlineMat);
    bladeShin.add(shinCuff);

    const bladeMesh = new THREE.Mesh(new THREE.ConeGeometry(0.060, 0.76, 4), mats.blade);
    bladeMesh.rotation.x = Math.PI;
    bladeMesh.scale.set(0.52, 1, 1.38);
    bladeMesh.position.y = -0.38; bladeMesh.castShadow = true;
    attachOutline(bladeMesh, 0.005, outlineMat);
    bladeShin.add(bladeMesh);

    const glowEdge = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.72, 0.016), mats.edgeGlow);
    glowEdge.position.set(0, -0.37, 0.046);
    glowEdge.rotation.x = -0.078;
    bladeShin.add(glowEdge);

    const bladeMid = new THREE.Object3D();
    bladeMid.position.set(0, -0.22, 0);
    bladeShin.add(bladeMid);

    const bladeTip = new THREE.Object3D();
    bladeTip.position.set(0, -0.76, 0);
    bladeShin.add(bladeTip);

    return { leg, knee, bladeShin, bladeMid, bladeTip, kneeSpikeMat };
  }

  const leftLeg = createBladeLeg(-1);
  const rightLeg = createBladeLeg(1);
  pelvis.add(leftLeg.leg, rightLeg.leg);

  const shieldAura = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshBasicMaterial({ color: 0x5ce1e6, wireframe: true, transparent: true, opacity: 0.7 })
  );
  shieldAura.position.y = 1.05;
  shieldAura.visible = false;
  root.add(shieldAura);

  const stunAura = createStunStarHalo();
  root.add(stunAura);

  const bones = {
    pelvis, torso, head, coatPanels,
    armL: leftArm.arm, forearmL: leftArm.forearm,
    armR: rightArm.arm, forearmR: rightArm.forearm,
    legL: leftLeg.leg, kneeL: leftLeg.knee, bladeShinL: leftLeg.bladeShin,
    legR: rightLeg.leg, kneeR: rightLeg.knee, bladeShinR: rightLeg.bladeShin
  };
  const exportedBones = { ...bones };
  const procTips = {
    bladeTipL: leftLeg.bladeTip, bladeMidL: leftLeg.bladeMid,
    bladeTipR: rightLeg.bladeTip, bladeMidR: rightLeg.bladeMid
  };
  const tips = {
    bladeTipL: procTips.bladeTipL, bladeMidL: procTips.bladeMidL,
    bladeTipR: procTips.bladeTipR, bladeMidR: procTips.bladeMidR,
    shieldAura,
    stunAura,
    kneeSpikeMatR: rightLeg.kneeSpikeMat,
    edgeGlowMat: mats.edgeGlow
  };

  // =========================================================================
  // [GLB HIGH-DETAIL MODEL] 靈基 1 (melt_asc1.glb) 與 靈基 3 (melt_asc3.glb)
  // 共用載入、縮放貼地、雙眼瞳孔補全、骨架動作映射與靈基 3 白紗／水晶藍刃材質拆分
  // =========================================================================
  let currentAscension = 1;
  let currentDissolveRatio = 0;
  let currentHitFlash = 0;
  let blinkCountdown = 3.0 + Math.random() * 2.0;
  let blinkElapsed = -1;
  let curAngerWeight = 0;
  let curPainWeight = 0;
  const BLINK_DURATION = 0.15;
  const _hitFlashColor = new THREE.Color(0xffc2d1);
  const glbRigs = { 1: null, 3: null };
  const glbLoading = { 1: false, 3: false };
  const glbFailed = { 1: false, 3: false };
  const glbLoader = new GLTFLoader();
  let sharedFallbackEyeTextures = null;
  let sharedAsc3BridalLaceTextures = null;
  const lastHairParams = { t: 0, flareOut: 0.24, liftBack: 0.20, waveSpeed: 2.2, waveAmp: 0.07 };
  const lastCoatParams = { t: 0, baseFlare: 0.02, windX: 0, windZ: -1, flutterSpeed: 2.2, flutterAmp: 0.06 };

  const _qT2DownL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
  const _qT2DownLInv = _qT2DownL.clone().invert();
  const _qT2DownR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  const _qT2DownRInv = _qT2DownR.clone().invert();
  const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const _tmpQ1 = new THREE.Quaternion();
  const _tmpQ2 = new THREE.Quaternion();
  const _tmpQ3 = new THREE.Quaternion();

  // =========================================================================
  // [AFTERIMAGE OBJECT POOL] 閃避殘影預載物件池 ＋ 零配置姿勢複製（Zero-Allocation）
  // 嚴禁於閃避當下呼叫 clone() 或 new Material()，開局載入完成即完成 Shader Warm-up
  // =========================================================================
  const AFTERIMAGE_POOL_SIZE = 3;
  const glbAfterimagePools = { 1: null, 3: null };
  const glbPoolCursor = { 1: 0, 3: 0 };
  let procAfterimagePool = null;
  let procPoolCursor = 0;

  function buildProceduralAfterimagePool() {
    if (procAfterimagePool) return;
    const srcNodes = [];
    proceduralGroup.traverse(obj => {
      if (obj.isMesh && (obj.material === outlineMat || (obj.material && obj.material.side === THREE.BackSide))) return;
      srcNodes.push(obj);
    });

    const pool = [];
    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0x6366f1,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const ghostRoot = proceduralGroup.clone(true);
      ghostRoot.visible = false;

      const toRemove = [];
      const dstNodes = [];
      ghostRoot.traverse(obj => {
        if (obj.isMesh && (obj.material === outlineMat || (obj.material && obj.material.side === THREE.BackSide))) {
          toRemove.push(obj);
          return;
        }
        if (obj.isMesh) {
          obj.material = ghostMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.frustumCulled = false;
          obj.renderOrder = 4;
        }
        dstNodes.push(obj);
      });
      for (let r = 0; r < toRemove.length; r++) {
        if (toRemove[r].parent) toRemove[r].parent.remove(toRemove[r]);
      }

      const nodePairs = [];
      const count = Math.min(srcNodes.length, dstNodes.length);
      for (let n = 0; n < count; n++) {
        nodePairs.push({ src: srcNodes[n], dst: dstNodes[n] });
      }

      afterimagePoolGroup.add(ghostRoot);
      pool.push({
        isGlb: false,
        root: ghostRoot,
        mat: ghostMat,
        nodePairs,
        active: false,
        life: 0,
        maxLife: 0.36,
        baseOpacity: 0.48
      });
    }
    procAfterimagePool = pool;
    warmUpAfterimagePool(pool);
  }
  buildProceduralAfterimagePool();

  function buildGlbAfterimagePool(stage, rig) {
    if (!rig || glbAfterimagePools[stage]) return;
    const srcBones = [];
    rig.stageContainer.traverse(obj => {
      if (obj.isBone || obj.type === 'Bone') srcBones.push(obj);
    });

    const pool = [];
    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
      const ghostMat = new THREE.MeshBasicMaterial({
        color: 0x6366f1,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const ghostRoot = cloneSkeleton(rig.stageContainer);
      ghostRoot.visible = false;
      const ghostPelvisPivot = ghostRoot.children[0] || null;

      const dstBones = [];
      const dstBoneByName = new Map();
      const skeletons = [];
      const toRemove = [];

      ghostRoot.traverse(obj => {
        if (obj.isBone || obj.type === 'Bone') {
          dstBones.push(obj);
          if (obj.name && !dstBoneByName.has(obj.name)) dstBoneByName.set(obj.name, obj);
        } else if (obj.isSkinnedMesh) {
          obj.material = ghostMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.frustumCulled = false;
          obj.renderOrder = 4;
          if (obj.skeleton && !skeletons.includes(obj.skeleton)) {
            skeletons.push(obj.skeleton);
          }
        } else if (obj.isMesh) {
          // 排除非骨架蒙皮的薄紗外掛網格，讓殘影維持極致輕量
          toRemove.push(obj);
        }
      });
      for (let r = 0; r < toRemove.length; r++) {
        if (toRemove[r].parent) toRemove[r].parent.remove(toRemove[r]);
      }

      const bonePairs = [];
      for (let bi = 0; bi < srcBones.length; bi++) {
        const srcB = srcBones[bi];
        let dstB = dstBones[bi];
        if (!dstB || (srcB.name && dstB.name !== srcB.name)) {
          dstB = dstBoneByName.get(srcB.name);
        }
        if (dstB) {
          bonePairs.push({ src: srcB, dst: dstB });
        }
      }

      afterimagePoolGroup.add(ghostRoot);
      pool.push({
        isGlb: true,
        root: ghostRoot,
        pelvisPivot: ghostPelvisPivot,
        mat: ghostMat,
        bonePairs,
        skeletons,
        active: false,
        life: 0,
        maxLife: 0.36,
        baseOpacity: 0.46
      });
    }

    glbAfterimagePools[stage] = pool;
    warmUpAfterimagePool(pool);
  }

  function acquirePoolSlot(pool, cursorObj, key) {
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return pool[i];
    }
    const idx = key !== null ? cursorObj[key] : procPoolCursor;
    const slot = pool[idx % pool.length];
    if (key !== null) cursorObj[key] = (idx + 1) % pool.length;
    else procPoolCursor = (idx + 1) % pool.length;
    return slot;
  }

  function spawnAfterimage(_targetScene, colorHex = 0x6366f1, duration = 0.36) {
    const rig = getActiveGlbRig();
    const glbPool = rig ? glbAfterimagePools[currentAscension] : null;

    if (rig && glbPool) {
      const slot = acquirePoolSlot(glbPool, glbPoolCursor, currentAscension);
      slot.root.position.copy(root.position);
      slot.root.rotation.copy(root.rotation);
      slot.root.scale.copy(root.scale);

      if (slot.pelvisPivot && rig.pelvisPivot) {
        slot.pelvisPivot.position.copy(rig.pelvisPivot.position);
        slot.pelvisPivot.rotation.order = rig.pelvisPivot.rotation.order || 'XYZ';
        slot.pelvisPivot.rotation.copy(rig.pelvisPivot.rotation);
        slot.pelvisPivot.scale.copy(rig.pelvisPivot.scale);
      }

      const pairs = slot.bonePairs;
      for (let i = 0; i < pairs.length; i++) {
        const pair = pairs[i];
        pair.dst.position.copy(pair.src.position);
        pair.dst.quaternion.copy(pair.src.quaternion);
        pair.dst.scale.copy(pair.src.scale);
      }

      slot.root.visible = true;
      slot.root.updateMatrixWorld(true);
      const skels = slot.skeletons;
      for (let s = 0; s < skels.length; s++) {
        skels[s].update();
      }

      slot.mat.color.setHex(colorHex);
      slot.mat.opacity = slot.baseOpacity;
      slot.active = true;
      slot.life = duration;
      slot.maxLife = duration;
      return;
    }

    if (procAfterimagePool) {
      const slot = acquirePoolSlot(procAfterimagePool, null, null);
      slot.root.position.copy(root.position);
      slot.root.rotation.copy(root.rotation);
      slot.root.scale.copy(root.scale);

      const pairs = slot.nodePairs;
      for (let i = 0; i < pairs.length; i++) {
        const pair = pairs[i];
        pair.dst.position.copy(pair.src.position);
        pair.dst.quaternion.copy(pair.src.quaternion);
        pair.dst.scale.copy(pair.src.scale);
      }

      slot.root.visible = true;
      slot.root.updateMatrixWorld(true);
      slot.mat.color.setHex(colorHex);
      slot.mat.opacity = slot.baseOpacity;
      slot.active = true;
      slot.life = duration;
      slot.maxLife = duration;
    }
  }

  function updatePoolSlots(pool, dt) {
    if (!pool) return;
    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i];
      if (!slot.active) continue;
      slot.life -= dt;
      if (slot.life <= 0) {
        slot.life = 0;
        slot.active = false;
        slot.mat.opacity = 0;
        slot.root.visible = false;
      } else {
        const ratio = slot.life / slot.maxLife;
        slot.mat.opacity = slot.baseOpacity * ratio * ratio;
      }
    }
  }

  function updateAfterimages(dt) {
    updatePoolSlots(glbAfterimagePools[1], dt);
    updatePoolSlots(glbAfterimagePools[3], dt);
    updatePoolSlots(procAfterimagePool, dt);
  }

  function getActiveGlbRig() {
    return glbRigs[currentAscension] || null;
  }

  function isGlbActive() {
    return getActiveGlbRig() !== null;
  }

  function applyCharDelta(rec, deltaQuat) {
    if (!rec) return;
    _tmpQ1.copy(rec.restCharQuatInv).multiply(deltaQuat).multiply(rec.restCharQuat);
    rec.bone.quaternion.copy(rec.restQuat).multiply(_tmpQ1);
  }

  function applyScaledEulerDelta(rec, euler, scale = 1.0) {
    if (!rec) return;
    _tmpEuler.set(euler.x * scale, euler.y * scale, euler.z * scale, euler.order || 'XYZ');
    _tmpQ2.setFromEuler(_tmpEuler);
    applyCharDelta(rec, _tmpQ2);
  }

  function applyDissolveToRig(rig, r) {
    if (!rig) return;
    rig.materialRecords.forEach(entry => {
      const m = entry.mat;
      if (!m) return;
      if (r > 0.01) {
        m.transparent = true;
        m.opacity = Math.max(0.05, entry.origOpacity * (1 - r * 0.92));
        if (m.emissive) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = r * 1.6;
        }
      } else if (currentHitFlash > 0.01) {
        m.transparent = entry.origTransparent;
        m.opacity = entry.origOpacity;
        if (m.emissive) {
          m.emissive.copy(entry.origEmissive).lerp(_hitFlashColor, Math.min(1, currentHitFlash));
          m.emissiveIntensity = entry.origEmissiveIntensity + currentHitFlash * 0.72;
        }
      } else {
        m.transparent = entry.origTransparent;
        m.opacity = entry.origOpacity;
        if (m.emissive) {
          m.emissive.copy(entry.origEmissive);
          m.emissiveIntensity = entry.origEmissiveIntensity;
        }
      }
    });
  }

  function updateFacialExpressions(dt, state, progress = 0) {
    // 1. 自動眨眼：每 3 ~ 5 秒隨機觸發一次 0.15 秒快速閉眼曲線 (0 -> 1 -> 0)
    if (blinkElapsed >= 0) {
      blinkElapsed += dt;
      if (blinkElapsed >= BLINK_DURATION) {
        blinkElapsed = -1;
        blinkCountdown = 3.0 + Math.random() * 2.0;
      }
    } else {
      blinkCountdown -= dt;
      if (blinkCountdown <= 0) {
        blinkElapsed = 0;
      }
    }
    let closeWeight = blinkElapsed >= 0
      ? Math.sin((blinkElapsed / BLINK_DURATION) * Math.PI)
      : 0;

    // 2. 戰鬥與受擊微表情（face_anger / face_pain 平滑過渡）
    const isCombatAction =
      state.startsWith('attack') ||
      state.startsWith('skill') ||
      state === 'npMeltout' ||
      state === 'perfectCounter' ||
      state === 'dodgeBackflip';
    const isHurtAction = state === 'hurt' || state === 'stunned';

    const targetAnger = isCombatAction ? 0.45 : (isHurtAction ? 0.36 : (state === 'ascSwitch' ? 0.18 : 0));
    const targetPain = isHurtAction ? 0.42 : 0;

    if (state === 'hurt') {
      const wince = Math.sin(Math.min(1, progress) * Math.PI) * 0.45;
      closeWeight = Math.max(closeWeight, wince);
    } else if (state === 'ascSwitch') {
      const graceBlink = Math.sin(Math.min(1, progress) * Math.PI) * 0.55;
      closeWeight = Math.max(closeWeight, graceBlink);
    }

    const lerpRate = Math.min(1, dt * 14);
    curAngerWeight += (targetAnger - curAngerWeight) * lerpRate;
    curPainWeight += (targetPain - curPainWeight) * lerpRate;

    const rig = getActiveGlbRig();
    if (!rig || !rig.morphTargets || rig.morphTargets.length === 0) return;

    for (let i = 0; i < rig.morphTargets.length; i++) {
      const mt = rig.morphTargets[i];
      if (mt.closeIdx >= 0) mt.influences[mt.closeIdx] = closeWeight;
      if (mt.angerIdx >= 0) mt.influences[mt.angerIdx] = curAngerWeight;
      if (mt.painIdx >= 0) mt.influences[mt.painIdx] = curPainWeight;
    }
  }

  function syncActiveModel() {
    const activeRig = getActiveGlbRig();
    const useGlb = activeRig !== null;
    proceduralGroup.visible = !useGlb;
    glbContainer.visible = useGlb;

    [1, 3].forEach(st => {
      if (glbRigs[st]) {
        glbRigs[st].stageContainer.visible = (st === currentAscension);
      }
    });

    if (useGlb && activeRig) {
      tips.bladeTipL = activeRig.bladeTipL;
      tips.bladeMidL = activeRig.bladeMidL;
      tips.bladeTipR = activeRig.bladeTipR;
      tips.bladeMidR = activeRig.bladeMidR;
      exportedBones.kneeR = activeRig.kneeRAnchor;
      applyDissolveToRig(activeRig, currentDissolveRatio);
    } else {
      tips.bladeTipL = procTips.bladeTipL;
      tips.bladeMidL = procTips.bladeMidL;
      tips.bladeTipR = procTips.bladeTipR;
      tips.bladeMidR = procTips.bladeMidR;
      exportedBones.kneeR = bones.kneeR;
    }
  }

  function syncGlbPoseFromProcedural() {
    const rig = getActiveGlbRig();
    if (!rig) return;

    // 1. 整體骨盆高度與翻滾／旋轉（對齊 pelvis 基準高度 1.15）
    rig.pelvisPivot.position.set(
      pelvis.position.x,
      rig.restPelvisY + (pelvis.position.y - 1.15),
      pelvis.position.z
    );
    rig.pelvisPivot.rotation.order = pelvis.rotation.order || 'XYZ';
    rig.pelvisPivot.rotation.copy(pelvis.rotation);

    // 2. 脊椎（waist + chest 分攤 torso 旋轉）與頭頸（neck + head）
    applyScaledEulerDelta(rig.waist, torso.rotation, 0.45);
    applyScaledEulerDelta(rig.chest, torso.rotation, 0.55);
    applyScaledEulerDelta(rig.neck, head.rotation, 0.35);
    applyScaledEulerDelta(rig.head, head.rotation, 0.65);

    // 3. 雙腿（空間同側映射：+X 側 bones.legR -> thigh_l/leg_l，-X 側 bones.legL -> thigh_r/leg_r）
    applyScaledEulerDelta(rig.thighPosX, bones.legR.rotation, 1.0);
    applyScaledEulerDelta(rig.kneePosX, bones.kneeR.rotation, 1.0);
    applyScaledEulerDelta(rig.thighNegX, bones.legL.rotation, 1.0);
    applyScaledEulerDelta(rig.kneeNegX, bones.kneeL.rotation, 1.0);

    // 4. 雙臂（GLB 靜止為 T-Pose，先旋轉至垂放基準再套用動作與手肘彎曲）
    // +X 側：bones.armR / forearmR -> GLB shoulder_l_jo / arm_l / forearm_l
    _tmpQ2.setFromEuler(bones.armR.rotation);
    _tmpQ3.copy(_tmpQ2).multiply(_qT2DownL);
    applyCharDelta(rig.armPosX, _tmpQ3);
    applyScaledEulerDelta(rig.shoulderPosX, bones.armR.rotation, 0.14);

    _tmpQ2.setFromEuler(bones.forearmR.rotation);
    _tmpQ3.copy(_qT2DownLInv).multiply(_tmpQ2).multiply(_qT2DownL);
    applyCharDelta(rig.forearmPosX, _tmpQ3);

    // -X 側：bones.armL / forearmL -> GLB shourder_r_jo / arm_r / forearm_r
    _tmpQ2.setFromEuler(bones.armL.rotation);
    _tmpQ3.copy(_tmpQ2).multiply(_qT2DownR);
    applyCharDelta(rig.armNegX, _tmpQ3);
    applyScaledEulerDelta(rig.shoulderNegX, bones.armL.rotation, 0.14);

    _tmpQ2.setFromEuler(bones.forearmL.rotation);
    _tmpQ3.copy(_qT2DownRInv).multiply(_tmpQ2).multiply(_qT2DownR);
    applyCharDelta(rig.forearmNegX, _tmpQ3);

    // 5. 長髮與裙擺動態隨風飄動（正 rx 使下垂的後髮／後裙向 -Z 後方揚起）
    const hp = lastHairParams;
    for (let i = 0; i < rig.hairRoots.length; i++) {
      const hRec = rig.hairRoots[i];
      const phase = hp.t * hp.waveSpeed + i * 0.85;
      const rx = hp.liftBack * 0.24 + Math.cos(phase) * hp.waveAmp * 0.35;
      const rz = hRec.side * hp.flareOut * 0.22 + Math.sin(phase) * hp.waveAmp * 0.35;
      _tmpEuler.set(rx, 0, rz, 'XYZ');
      _tmpQ2.setFromEuler(_tmpEuler);
      applyCharDelta(hRec, _tmpQ2);
    }

    const cp = lastCoatParams;
    for (let i = 0; i < rig.skirtRoots.length; i++) {
      const sRec = rig.skirtRoots[i];
      const phase = cp.t * cp.flutterSpeed + i * 0.9;
      const flare = cp.baseFlare * 0.24 + Math.sin(phase) * cp.flutterAmp * 0.32;
      const rx = flare * sRec.backFactor;
      const rz = sRec.side * flare * 0.55 + Math.cos(phase * 0.85) * cp.flutterAmp * 0.20;
      _tmpEuler.set(rx, 0, rz, 'XYZ');
      _tmpQ2.setFromEuler(_tmpEuler);
      applyCharDelta(sRec, _tmpQ2);
    }

    // 6. 靈基 3 專屬：多層蕾絲白紗下擺與頭紗飄帶二段動態飄動
    if (rig.bridalDecorPivots && rig.bridalDecorPivots.length > 0) {
      for (let i = 0; i < rig.bridalDecorPivots.length; i++) {
        const dRec = rig.bridalDecorPivots[i];
        if (dRec.kind === 'veil' || dRec.kind === 'streamer') {
          const phase = hp.t * hp.waveSpeed + dRec.phaseOffset;
          const lift = hp.liftBack * (dRec.kind === 'veil' ? 0.36 : 0.45) + Math.cos(phase) * hp.waveAmp * 0.55;
          const sway = Math.sin(phase * 0.85) * (hp.waveAmp * 0.65 + hp.flareOut * 0.14);
          _tmpEuler.set(lift * dRec.ampScale, 0, sway * dRec.ampScale, 'XYZ');
          _tmpQ2.setFromEuler(_tmpEuler);
          applyCharDelta(dRec, _tmpQ2);
        } else if (dRec.kind === 'laceLayer') {
          const phase = cp.t * cp.flutterSpeed + dRec.phaseOffset;
          const wave = Math.sin(phase) * (cp.flutterAmp * 0.42 + cp.baseFlare * 0.08);
          const twist = Math.cos(phase * 0.8) * cp.flutterAmp * 0.28;
          _tmpEuler.set(wave * dRec.ampScale, 0, twist * dRec.ampScale, 'XYZ');
          _tmpQ2.setFromEuler(_tmpEuler);
          applyCharDelta(dRec, _tmpQ2);
        }
      }
    }
  }

  // 靈基 3 專屬：依靜止 T-Pose 頂點座標，將 SVT_0123_S01_metal 的膝部前突尖刺與鞋底／鞋跟長刀刃
  // 拆分為漸層半透明水晶藍（MeshPhysicalMaterial + clearcoat + 頂點色漸層），保留喇叭口鞋筒與護甲為銀白金屬
  function splitAsc3MetalIntoSilverAndCrystal(model, footY, kneeY, containerWorldMatInv, materialRecords) {
    const crystalBladeMat = new THREE.MeshPhysicalMaterial({
      name: 'SVT_0123_S03_crystal_blade',
      color: 0xffffff,
      vertexColors: true,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      roughness: 0.12,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 1.0,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });

    const cRoot = new THREE.Color(0xbae6fd); // 根部銜接處：淺銀白／冰晶藍
    const cMid = new THREE.Color(0x38bdf8);  // 中段：透亮水藍
    const cTip = new THREE.Color(0x0284c7);  // 尖端：深邃海藍
    const tmpColor = new THREE.Color();

    function sampleCrystalGradient(t, out) {
      const u = Math.max(0, Math.min(1, t));
      if (u < 0.5) {
        out.copy(cRoot).lerp(cMid, u * 2);
      } else {
        out.copy(cMid).lerp(cTip, (u - 0.5) * 2);
      }
      return out;
    }

    let splitApplied = false;
    const _v = new THREE.Vector3();

    model.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat || mat.name !== 'SVT_0123_S01_metal') return;

      const geo = obj.geometry;
      const posAttr = geo.attributes.position;
      if (!posAttr) return;

      if (obj.isSkinnedMesh && obj.skeleton) {
        obj.skeleton.update();
      }

      // 計算所有頂點在靜止 T-Pose（1.9 單位高、貼地 y=0）的容器空間座標
      const posCount = posAttr.count;
      const vPos = new Float32Array(posCount * 3);
      for (let i = 0; i < posCount; i++) {
        if (obj.isSkinnedMesh && typeof obj.getVertexPosition === 'function') {
          obj.getVertexPosition(i, _v);
        } else {
          _v.fromBufferAttribute(posAttr, i);
        }
        _v.applyMatrix4(obj.matrixWorld).applyMatrix4(containerWorldMatInv);
        vPos[i * 3] = _v.x;
        vPos[i * 3 + 1] = _v.y;
        vPos[i * 3 + 2] = _v.z;
      }

      const indexAttr = geo.index;
      const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(posCount / 3);
      const silverIndices = [];
      const crystalIndices = [];
      const bladeVertSet = new Set();
      const kneeVertSet = new Set();

      // 嚴格低於喇叭口鞋筒（y >= 0.402），僅選取鞋底正下方冰晶與鞋跟長刀刃（cy <= footY - 0.095 ≈ 0.391）
      const heelBladeCutoffY = footY - 0.095;

      for (let t = 0; t < triCount; t++) {
        const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
        const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

        const cx = (vPos[i0 * 3] + vPos[i1 * 3] + vPos[i2 * 3]) / 3;
        const cy = (vPos[i0 * 3 + 1] + vPos[i1 * 3 + 1] + vPos[i2 * 3 + 1]) / 3;
        const cz = (vPos[i0 * 3 + 2] + vPos[i1 * 3 + 2] + vPos[i2 * 3 + 2]) / 3;
        const maxZ = Math.max(vPos[i0 * 3 + 2], vPos[i1 * 3 + 2], vPos[i2 * 3 + 2]);

        // 1. 喇叭口鞋底正下方的鞋尖冰晶與鞋跟長刀刃（完整保留上方銀白喇叭口鞋筒）
        const isSoleHeelBlade = cy <= heelBladeCutoffY;
        // 2. 膝關節附近（kneeY）且 Z 軸明顯向前突出的膝蓋雙尖刺
        const isKneeForwardSpike =
          cy >= kneeY - 0.11 &&
          cy <= kneeY + 0.24 &&
          Math.abs(cx) <= 0.18 &&
          (cz > 0.115 || maxZ > 0.15);

        if (isSoleHeelBlade) {
          crystalIndices.push(i0, i1, i2);
          bladeVertSet.add(i0); bladeVertSet.add(i1); bladeVertSet.add(i2);
        } else if (isKneeForwardSpike) {
          crystalIndices.push(i0, i1, i2);
          kneeVertSet.add(i0); kneeVertSet.add(i1); kneeVertSet.add(i2);
        } else {
          silverIndices.push(i0, i1, i2);
        }
      }

      if (crystalIndices.length > 0) {
        // 為水晶零件計算平滑頂點色漸層（根部 #BAE6FD -> 中段 #38BDF8 -> 尖端 #0284C7）
        const colors = new Float32Array(posCount * 3);
        colors.fill(1.0);

        let bladeMinY = Infinity;
        let bladeMaxY = -Infinity;
        bladeVertSet.forEach(vi => {
          const y = vPos[vi * 3 + 1];
          if (y < bladeMinY) bladeMinY = y;
          if (y > bladeMaxY) bladeMaxY = y;
        });
        const bladeSpanY = Math.max(0.01, bladeMaxY - bladeMinY);
        bladeVertSet.forEach(vi => {
          const y = vPos[vi * 3 + 1];
          const ratio = (bladeMaxY - y) / bladeSpanY; // 0 = 鞋底銜接根部, 1 = 刀刃尖端
          sampleCrystalGradient(ratio, tmpColor);
          colors[vi * 3] = tmpColor.r;
          colors[vi * 3 + 1] = tmpColor.g;
          colors[vi * 3 + 2] = tmpColor.b;
        });

        let kneeMinZ = Infinity;
        let kneeMaxZ = -Infinity;
        kneeVertSet.forEach(vi => {
          const z = vPos[vi * 3 + 2];
          if (z < kneeMinZ) kneeMinZ = z;
          if (z > kneeMaxZ) kneeMaxZ = z;
        });
        const kneeSpanZ = Math.max(0.01, kneeMaxZ - kneeMinZ);
        kneeVertSet.forEach(vi => {
          const z = vPos[vi * 3 + 2];
          const ratio = (z - kneeMinZ) / kneeSpanZ; // 0 = 膝蓋護甲銜接根部, 1 = 尖刺前端
          sampleCrystalGradient(ratio, tmpColor);
          colors[vi * 3] = tmpColor.r;
          colors[vi * 3 + 1] = tmpColor.g;
          colors[vi * 3 + 2] = tmpColor.b;
        });

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        mat.vertexColors = false; // 確保銀白金屬組忽略頂點色

        const merged = posCount <= 65535
          ? new Uint16Array(silverIndices.length + crystalIndices.length)
          : new Uint32Array(silverIndices.length + crystalIndices.length);
        merged.set(silverIndices, 0);
        merged.set(crystalIndices, silverIndices.length);
        geo.setIndex(new THREE.BufferAttribute(merged, 1));
        geo.clearGroups();
        geo.addGroup(0, silverIndices.length, 0);
        geo.addGroup(silverIndices.length, crystalIndices.length, 1);
        obj.material = [mat, crystalBladeMat];
        splitApplied = true;
      }
    });

    if (splitApplied) {
      materialRecords.push({
        mat: crystalBladeMat,
        origTransparent: true,
        origOpacity: crystalBladeMat.opacity,
        origEmissive: crystalBladeMat.emissive.clone(),
        origEmissiveIntensity: crystalBladeMat.emissiveIntensity
      });
      return crystalBladeMat;
    }
    crystalBladeMat.dispose();
    return null;
  }

  // 靈基 3 專屬：為現有 skirt[a~f]000_* 骨骼鏈掛載 2 層半透明波浪白紗內襯與蕾絲下擺，並於頭部／蝴蝶結掛載白紗頭紗飄帶
  function attachAsc3BridalVeilAndLace(
    boneMap,
    stageContainer,
    containerWorldMatInv,
    pivotWorldQuatInv,
    materialRecords
  ) {
    if (!sharedAsc3BridalLaceTextures) {
      sharedAsc3BridalLaceTextures = createAsc3BridalLaceTextures();
    }
    const { map: laceMap, alphaMap: laceAlphaMap } = sharedAsc3BridalLaceTextures;

    // 層次 1：半透明波浪白紗內襯裙材質
    const tulleInnerMat = new THREE.MeshStandardMaterial({
      name: 'SVT_0123_S03_tulle_inner',
      color: 0xf8fafc,
      map: laceMap,
      alphaMap: laceAlphaMap,
      transparent: true,
      opacity: 0.72,
      alphaTest: 0.04,
      depthWrite: false,
      roughness: 0.42,
      metalness: 0.0,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide
    });

    // 層次 2：精緻鏤空蕾絲與水藍滾邊下擺材質
    const laceHemMat = new THREE.MeshStandardMaterial({
      name: 'SVT_0123_S03_lace_hem',
      color: 0xffffff,
      map: laceMap,
      alphaMap: laceAlphaMap,
      transparent: true,
      opacity: 0.88,
      alphaTest: 0.05,
      depthWrite: false,
      roughness: 0.36,
      metalness: 0.02,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide
    });

    [tulleInnerMat, laceHemMat].forEach(mat => {
      materialRecords.push({
        mat,
        origTransparent: true,
        origOpacity: mat.opacity,
        origEmissive: mat.emissive.clone(),
        origEmissiveIntensity: mat.emissiveIntensity
      });
    });

    const bridalDecorPivots = [];
    const upVec = new THREE.Vector3(0, 1, 0);

    // 將容器空間中的起點與終點轉換成掛載於指定骨骼本地座標的波浪白紗網格
    function buildBoneMountedPanel(parentPivot, startContainer, endContainer, opts) {
      const pStartWorld = startContainer.clone().applyMatrix4(stageContainer.matrixWorld);
      const pEndWorld = endContainer.clone().applyMatrix4(stageContainer.matrixWorld);
      const localStart = parentPivot.worldToLocal(pStartWorld);
      const localEnd = parentPivot.worldToLocal(pEndWorld);

      const dir = localEnd.clone().sub(localStart);
      const len = dir.length();
      if (len < 0.01) return null;
      dir.divideScalar(len);

      // 計算容器空間中的橫向展開軸與外法線，再轉入 parentPivot 本地空間
      const spanC = endContainer.clone().sub(startContainer).normalize();
      let radialC = opts.outwardHintC
        ? opts.outwardHintC.clone().normalize()
        : new THREE.Vector3(endContainer.x, 0, endContainer.z);
      if (radialC.lengthSq() < 0.0001) radialC.set(0, 0, -1);
      else radialC.normalize();

      const rightC = new THREE.Vector3().crossVectors(upVec, radialC);
      if (rightC.lengthSq() < 0.0001) rightC.set(1, 0, 0);
      else rightC.normalize();

      const outNormC = new THREE.Vector3().crossVectors(rightC, spanC).normalize();
      if (outNormC.dot(radialC) < 0) outNormC.negate();

      const pRightEnd = startContainer.clone().addScaledVector(rightC, 0.2).applyMatrix4(stageContainer.matrixWorld);
      const pOutEnd = startContainer.clone().addScaledVector(outNormC, 0.2).applyMatrix4(stageContainer.matrixWorld);
      const localRight = parentPivot.worldToLocal(pRightEnd).sub(localStart).normalize();
      const localOut = parentPivot.worldToLocal(pOutEnd).sub(localStart).normalize();

      const geo = createWavyBridalRibbonGeometry({
        startPos: localStart,
        dir,
        right: localRight,
        outNorm: localOut,
        length: len,
        topWidth: opts.topWidth,
        botWidth: opts.botWidth,
        archBow: opts.archBow ?? 0.04,
        endDip: opts.endDip ?? 0.03,
        ruffleAmp: opts.ruffleAmp ?? 0.03,
        ruffleWaves: opts.ruffleWaves ?? 2.5,
        uvRepeatX: opts.uvRepeatX ?? 1.0,
        segU: opts.segU ?? 12,
        segV: opts.segV ?? 14
      });

      const mesh = new THREE.Mesh(geo, opts.material);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = opts.renderOrder ?? 2;
      parentPivot.add(mesh);
      return mesh;
    }

    function registerDecorPivot(pivot, kind, phaseOffset, ampScale = 1.0) {
      pivot.updateMatrixWorld(true);
      const restQuat = pivot.quaternion.clone();
      const restCharQuat = pivotWorldQuatInv.clone().multiply(pivot.getWorldQuaternion(new THREE.Quaternion()));
      const restCharQuatInv = restCharQuat.clone().invert();
      bridalDecorPivots.push({
        bone: pivot,
        restQuat,
        restCharQuat,
        restCharQuatInv,
        kind,
        phaseOffset,
        ampScale
      });
    }

    // 僅掛載於兩側與後方燕尾裙擺骨骼鏈（skirtb~f 與 skirta000_center），排除正前方／前側裙骨以完整保留前開式禮服剪影
    let skirtIdx = 0;
    boneMap.forEach((rootBone, name) => {
      if (!/^skirt[a-f]000_.*_osg_root$/i.test(name)) return;

      // 沿此骨骼鏈向下找最末節點作為裙擺方向參考
      let tipBone = rootBone;
      let cursor = rootBone;
      for (let depth = 0; depth < 8; depth++) {
        const nextSkirtChild = cursor.children.find(ch => (ch.isBone || ch.type === 'Bone') && /skirt/i.test(ch.name || ''));
        if (!nextSkirtChild) break;
        tipBone = nextSkirtChild;
        cursor = nextSkirtChild;
      }

      const rootPosC = rootBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(containerWorldMatInv);
      const tipPosC = tipBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(containerWorldMatInv);
      const spanC = tipPosC.clone().sub(rootPosC);
      if (spanC.length() < 0.15) return;

      // 排除正前方與前側（如 skirta000_l/r，rootPosC.z > 0 或末端偏前 tipPosC.z > -0.20）
      if (rootPosC.z > -0.005 || tipPosC.z > -0.20) return;

      const radialXZ = new THREE.Vector3(tipPosC.x, 0, tipPosC.z).normalize();
      const sideEdgeScale = tipPosC.z > -0.32 ? 0.78 : 1.0;

      // [第 1 層] 半透明波浪白紗內襯裙：略低於外層緞面長裙，從兩側與後方裙底自然露出一層柔美波浪白紗
      const innerPivot = new THREE.Group();
      rootBone.add(innerPivot);
      innerPivot.updateMatrixWorld(true);

      const innerStartC = rootPosC.clone().add(new THREE.Vector3(0, -0.045, 0)).addScaledVector(radialXZ, -0.018);
      const innerEndC = rootPosC.clone()
        .addScaledVector(spanC, 0.98)
        .add(new THREE.Vector3(0, -0.105, 0))
        .addScaledVector(radialXZ, -0.02);

      buildBoneMountedPanel(innerPivot, innerStartC, innerEndC, {
        topWidth: 0.15 * sideEdgeScale,
        botWidth: 0.46 * sideEdgeScale,
        archBow: -0.025,
        endDip: 0.04,
        ruffleAmp: 0.036,
        ruffleWaves: 2.5,
        uvRepeatX: 1.0,
        material: tulleInnerMat,
        renderOrder: 2
      });
      registerDecorPivot(innerPivot, 'laceLayer', skirtIdx * 0.72, 0.45);

      // [第 2 層] 精緻蕾絲鏤空下擺長紗：自裙身中段延伸超出外層緞面裙緣，展現扇貝鏤空與水藍滾邊
      const hemStartC = rootPosC.clone()
        .addScaledVector(spanC, 0.34)
        .add(new THREE.Vector3(0, -0.035, 0));
      const hemEndC = rootPosC.clone()
        .addScaledVector(spanC, 1.18)
        .add(new THREE.Vector3(0, -0.075, 0))
        .addScaledVector(radialXZ, 0.035);

      const hemPivot = new THREE.Group();
      hemPivot.position.copy(rootBone.worldToLocal(hemStartC.clone().applyMatrix4(stageContainer.matrixWorld)));
      rootBone.add(hemPivot);
      hemPivot.updateMatrixWorld(true);

      buildBoneMountedPanel(hemPivot, hemStartC, hemEndC, {
        topWidth: 0.22 * sideEdgeScale,
        botWidth: 0.60 * sideEdgeScale,
        archBow: 0.035,
        endDip: 0.055,
        ruffleAmp: 0.044,
        ruffleWaves: 3.0,
        uvRepeatX: 1.25,
        material: laceHemMat,
        renderOrder: 3
      });
      registerDecorPivot(hemPivot, 'laceLayer', skirtIdx * 0.72 + 1.15, 0.78);

      skirtIdx++;
    });

    return bridalDecorPivots;
  }

  function loadAscensionGlb(stage) {
    const targetStage = stage === 3 ? 3 : 1;
    if (glbRigs[targetStage] || glbLoading[targetStage] || glbFailed[targetStage]) return;
    glbLoading[targetStage] = true;

    const url = targetStage === 3 ? './assets/models/melt_asc3.glb' : './assets/models/melt_asc1.glb';
    glbLoader.load(
      url,
      (gltf) => {
        glbLoading[targetStage] = false;
        const model = gltf.scene;
        model.position.set(0, 0, 0);
        model.rotation.set(0, 0, 0);
        model.scale.set(1, 1, 1);
        model.updateMatrixWorld(true);

        // 自動縮放至原角色身高約 1.9 單位，並精準貼齊地面 y = 0
        const TARGET_HEIGHT = 1.9;
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = rawBox.getSize(new THREE.Vector3());
        const scaleFactor = rawSize.y > 0.0001 ? TARGET_HEIGHT / rawSize.y : 1.0;
        model.scale.setScalar(scaleFactor);
        model.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(model);
        model.position.y -= scaledBox.min.y;
        model.updateMatrixWorld(true);

        // 材質整理與陰影設定（共用雙眼瞳孔補全，靈基 3 額外套用白紗半透明與銀白金屬參數）
        const materialRecords = [];
        const seenMats = new Set();
        const eyeMats = [];
        let sharedEmbeddedEyeMap = null;

        model.traverse((obj) => {
          if (!obj.isMesh) return;
          const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
          matList.forEach((mat) => {
            if (!mat) return;
            if (/eye/i.test(mat.name || '')) {
              if (!eyeMats.includes(mat)) eyeMats.push(mat);
              if (!sharedEmbeddedEyeMap && mat.map) sharedEmbeddedEyeMap = mat.map;
            }
          });
        });

        if (!sharedEmbeddedEyeMap && eyeMats.length > 0 && !sharedFallbackEyeTextures) {
          sharedFallbackEyeTextures = createMeltGlbEyeTextures();
        }
        const fallbackEyeTextures = (!sharedEmbeddedEyeMap && eyeMats.length > 0)
          ? sharedFallbackEyeTextures
          : null;

        model.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.frustumCulled = false;

          const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
          let isTransparentMesh = false;
          matList.forEach((mat) => {
            if (!mat) return;
            const matName = mat.name || '';
            const isAsc3SatinMat =
              targetStage === 3 &&
              (matName === 'SVT_0123_S01_cloth' ||
               matName === 'SVT_0123_S01_skirt' ||
               matName === 'SVT_0123_S1S2_blue');

            if (mat.transparent && !isAsc3SatinMat) isTransparentMesh = true;
            if (seenMats.has(mat)) return;
            seenMats.add(mat);

            if (mat.transparent && !isAsc3SatinMat) {
              mat.depthWrite = false;
            }

            const isEyeMat = /eye/i.test(matName);
            const isSkinOrFaceMat =
              matName === 'SVT_0123_face' ||
              matName === 'SVT_0123_skin' ||
              matName === 'SVT_0123_cheek';

            if (isEyeMat) {
              // 所有眼睛材質（包含 SVT_0123_eye_right / SVT_0123_eye_left）統一套用瞳孔貼圖與微弱自發光
              const eyeMap = sharedEmbeddedEyeMap || (fallbackEyeTextures && fallbackEyeTextures.map);
              const eyeEmissiveMap = sharedEmbeddedEyeMap || (fallbackEyeTextures && fallbackEyeTextures.emissiveMap);
              if (eyeMap) {
                mat.map = eyeMap;
                mat.color.setHex(0xffffff);
              }
              mat.metalness = 0;
              mat.roughness = 0.25;
              if (mat.emissive && eyeEmissiveMap) {
                mat.emissive.setHex(0xffffff);
                mat.emissiveMap = eyeEmissiveMap;
                mat.emissiveIntensity = 0.25;
              }
              mat.needsUpdate = true;
            } else if (isSkinOrFaceMat) {
              // 靈基 1 與靈基 3 共用膚色與臉部提亮（通透白皙日系二次元膚質，同步保留至消散還原紀錄）
              mat.color.setHex(0xffffff);
              if (typeof mat.metalness === 'number') mat.metalness = 0.0;
              if (typeof mat.roughness === 'number') mat.roughness = 0.75;
              if (mat.emissive) {
                mat.emissive.setHex(0xffdfd3);
                mat.emissiveIntensity = 0.28;
              }
              mat.needsUpdate = true;
            } else if (isAsc3SatinMat) {
              // 靈基 3 純白緞面禮服（上衣袖筒 SVT_0123_S1S2_blue、領口袖口 cloth、長裙 skirt 統一象牙珍珠白與淡冰藍提亮）
              mat.transparent = false;
              mat.opacity = 1.0;
              mat.depthWrite = true;
              mat.side = THREE.DoubleSide;
              mat.polygonOffset = false;
              mat.color.setHex(0xf8fafc);
              if (typeof mat.metalness === 'number') mat.metalness = 0.0;
              if (typeof mat.roughness === 'number') mat.roughness = 0.55;
              if (mat.emissive) {
                mat.emissive.setHex(0xdbeafe);
                mat.emissiveIntensity = 0.14;
              }
              mat.needsUpdate = true;
            } else if (targetStage === 3 && matName === 'SVT_0123_S01_metal') {
              // 靈基 3 胸甲、腰甲、小腿護甲與喇叭口鞋筒維持銀白色金屬質感
              mat.metalness = 0.55;
              mat.roughness = 0.30;
              mat.needsUpdate = true;
            } else if (!mat.map && matName === 'SVT_0123_S1S2_blue') {
              // 靈基 1 內裡深藍飾帶
              mat.color.setHex(0x2264f0);
              mat.metalness = 0.05;
              mat.roughness = 0.55;
            } else if (!mat.map && mat.metalness >= 0.9) {
              mat.metalness = 0.05;
              mat.roughness = 0.55;
            } else if (typeof mat.metalness === 'number' && mat.metalness > 0.42) {
              mat.metalness = 0.38;
            }

            materialRecords.push({
              mat,
              origTransparent: !!mat.transparent,
              origOpacity: typeof mat.opacity === 'number' ? mat.opacity : 1.0,
              origEmissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
              origEmissiveIntensity: typeof mat.emissiveIntensity === 'number' ? mat.emissiveIntensity : 0
            });
          });

          obj.castShadow = !isTransparentMesh;
          obj.receiveShadow = !isTransparentMesh;
        });

        // 讀取骨架（Armature）所有骨骼節點
        const boneMap = new Map();
        model.traverse((obj) => {
          if (obj.isBone || obj.type === 'Bone') {
            boneMap.set(obj.name, obj);
          }
        });

        // 計算骨盆高度（相對於模型根部，不受玩家目前世界位置影響）
        const rootBone = boneMap.get('root');
        let restPelvisY = 1.35;
        if (rootBone) {
          const rootWorld = new THREE.Vector3();
          rootBone.getWorldPosition(rootWorld);
          restPelvisY = rootWorld.y;
        }

        const stageContainer = new THREE.Group();
        stageContainer.visible = (targetStage === currentAscension);
        const pelvisPivot = new THREE.Group();
        pelvisPivot.position.set(0, restPelvisY, 0);
        const modelOffset = new THREE.Group();
        modelOffset.position.set(0, -restPelvisY, 0);
        modelOffset.add(model);
        pelvisPivot.add(modelOffset);
        stageContainer.add(pelvisPivot);
        glbContainer.add(stageContainer);
        root.updateMatrixWorld(true);

        // 以 pelvisPivot 為基準記錄各骨骼在靜止姿勢下的世界四元數，用於精確軸向重映射
        const pivotWorldQuatInv = pelvisPivot.getWorldQuaternion(new THREE.Quaternion()).invert();
        const containerWorldMatInv = stageContainer.matrixWorld.clone().invert();

        function makeBoneRec(name, extra = {}) {
          const bone = boneMap.get(name);
          if (!bone) return null;
          const restQuat = bone.quaternion.clone();
          const restCharQuat = pivotWorldQuatInv.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
          const restCharQuatInv = restCharQuat.clone().invert();
          return { bone, restQuat, restCharQuat, restCharQuatInv, ...extra };
        }

        // 建立腳尖刀光定位點與右膝特效定位點（直接掛在 GLB 腿部骨骼上，隨踢擊精準移動）
        function createAnchorAtContainerPos(parentBone, containerPos) {
          const anchor = new THREE.Object3D();
          const worldPos = containerPos.clone().applyMatrix4(stageContainer.matrixWorld);
          anchor.position.copy(parentBone.worldToLocal(worldPos));
          parentBone.add(anchor);
          return anchor;
        }

        const legPosXBone = boneMap.get('leg_l') || boneMap.get('thigh_l') || pelvisPivot;
        const footPosXBone = boneMap.get('foot_l') || legPosXBone;
        const legNegXBone = boneMap.get('leg_r') || boneMap.get('thigh_r') || pelvisPivot;
        const footNegXBone = boneMap.get('foot_r') || legNegXBone;

        const footPosXLocal = footPosXBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(containerWorldMatInv);
        const legPosXLocal = legPosXBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(containerWorldMatInv);
        const footNegXLocal = footNegXBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(containerWorldMatInv);
        const legNegXLocal = legNegXBone.getWorldPosition(new THREE.Vector3()).applyMatrix4(containerWorldMatInv);

        // 靈基 3：於靜止 T-Pose 解析 SVT_0123_S01_metal 頂點，將膝蓋尖刺與腳踝以下長刀刃拆分為漸層水晶藍，
        // 並掛載 2 層半透明波浪白紗內襯／蕾絲鏤空下擺與頭紗飄帶
        let crystalBladeMat = null;
        let bridalDecorPivots = [];
        if (targetStage === 3) {
          const footY = (footPosXLocal.y + footNegXLocal.y) * 0.5;
          const kneeY = (legPosXLocal.y + legNegXLocal.y) * 0.5;
          crystalBladeMat = splitAsc3MetalIntoSilverAndCrystal(
            model,
            footY,
            kneeY,
            containerWorldMatInv,
            materialRecords
          );
          bridalDecorPivots = attachAsc3BridalVeilAndLace(
            boneMap,
            stageContainer,
            containerWorldMatInv,
            pivotWorldQuatInv,
            materialRecords
          );
        }

        const bladeTipR = createAnchorAtContainerPos(
          footPosXBone,
          new THREE.Vector3(footPosXLocal.x, 0.02, footPosXLocal.z + 0.02)
        );
        const bladeMidR = createAnchorAtContainerPos(
          footPosXBone,
          new THREE.Vector3(footPosXLocal.x, 0.48, footPosXLocal.z + 0.01)
        );
        const kneeRAnchor = createAnchorAtContainerPos(
          legPosXBone,
          new THREE.Vector3(legPosXLocal.x, legPosXLocal.y, legPosXLocal.z + 0.09)
        );

        const bladeTipL = createAnchorAtContainerPos(
          footNegXBone,
          new THREE.Vector3(footNegXLocal.x, 0.02, footNegXLocal.z + 0.02)
        );
        const bladeMidL = createAnchorAtContainerPos(
          footNegXBone,
          new THREE.Vector3(footNegXLocal.x, 0.48, footNegXLocal.z + 0.01)
        );

        // 蒐集長髮與裙擺根骨骼供動態飄動使用
        const hairRoots = [];
        const skirtRoots = [];
        boneMap.forEach((bone, name) => {
          if (/^hair_long_.*_osg_root$/i.test(name)) {
            const side = name.includes('_l_') ? 1 : (name.includes('_r_') ? -1 : 0);
            const rec = makeBoneRec(name, { side });
            if (rec) hairRoots.push(rec);
          } else if (/^skirt[a-f]000_.*_osg_root$/i.test(name)) {
            const side = name.includes('_l_') ? 1 : (name.includes('_r_') ? -1 : 0);
            const backFactor = name.includes('center') || name.includes('skirta') || name.includes('skirtb') ? 1.0 : 0.65;
            const rec = makeBoneRec(name, { side, backFactor });
            if (rec) skirtRoots.push(rec);
          }
        });

        // 蒐集臉部與紅暈網格的 Morph Targets（供自動眨眼 face_close 與戰鬥神態 face_anger 使用）
        const morphTargets = [];
        model.traverse((obj) => {
          if (obj.isMesh && obj.morphTargetDictionary && obj.morphTargetInfluences) {
            const dict = obj.morphTargetDictionary;
            const closeIdx = dict.face_close !== undefined ? dict.face_close : (dict.cheek_close !== undefined ? dict.cheek_close : -1);
            const angerIdx = dict.face_anger !== undefined ? dict.face_anger : (dict.cheek_anger !== undefined ? dict.cheek_anger : -1);
            const painIdx = dict.face_pain !== undefined ? dict.face_pain : (dict.cheek_pain !== undefined ? dict.cheek_pain : -1);
            if (closeIdx >= 0 || angerIdx >= 0 || painIdx >= 0) {
              morphTargets.push({
                influences: obj.morphTargetInfluences,
                closeIdx,
                angerIdx,
                painIdx
              });
            }
          }
        });

        glbRigs[targetStage] = {
          stage: targetStage,
          model,
          stageContainer,
          pelvisPivot,
          restPelvisY,
          materialRecords,
          morphTargets,
          crystalBladeMat,
          bridalDecorPivots,
          waist: makeBoneRec('waist'),
          chest: makeBoneRec('chest'),
          neck: makeBoneRec('neck'),
          head: makeBoneRec('head'),
          thighPosX: makeBoneRec('thigh_l'),
          kneePosX: makeBoneRec('leg_l'),
          thighNegX: makeBoneRec('thigh_r'),
          kneeNegX: makeBoneRec('leg_r'),
          shoulderPosX: makeBoneRec('shoulder_l_jo'),
          armPosX: makeBoneRec('arm_l'),
          forearmPosX: makeBoneRec('forearm_l'),
          shoulderNegX: makeBoneRec('shourder_r_jo') || makeBoneRec('shoulder_r_jo'),
          armNegX: makeBoneRec('arm_r'),
          forearmNegX: makeBoneRec('forearm_r'),
          hairRoots,
          skirtRoots,
          bladeTipR,
          bladeMidR,
          bladeTipL,
          bladeMidL,
          kneeRAnchor
        };

        syncActiveModel();
        syncGlbPoseFromProcedural();
        // 模型載入完成即預建 3 組共用殘影物件池並執行 Shader Warm-up
        buildGlbAfterimagePool(targetStage, glbRigs[targetStage]);
        if (targetStage === 1 && !glbRigs[3] && !glbLoading[3] && !glbFailed[3]) {
          // 靈基 1 就緒後於背景預載靈基 3 與其殘影池，開局即雙靈基零卡幀
          setTimeout(() => loadAscensionGlb(3), 120);
        }
      },
      undefined,
      (err) => {
        glbLoading[targetStage] = false;
        glbFailed[targetStage] = true;
        console.warn(`[player_melt] 載入 ${url} 失敗，自動退回原本幾何體模型：`, err);
        syncActiveModel();
      }
    );
  }

  loadAscensionGlb(1);

  function setAscension(stage) {
    currentAscension = stage === 3 ? 3 : 1;
    if (currentAscension === 3) {
      mats.coatOuter.map = coatTex3; mats.coatOuter.needsUpdate = true;
      mats.sleeveOuter.map = sleeveTex3; mats.sleeveOuter.needsUpdate = true;
      mats.strap.color.setHex(0xc4d8f0);
      mats.coatInner.color.setHex(0x88e0ff);
      mats.ribbon.color.setHex(0xedf4fc);
      mats.blade.color.setHex(0x6be4f5);
      outlineMat.color.setHex(0x234675);
      coatPanels.forEach(c => { c.baseTilt = 0.36; c.panel.scale.set(1.15, 1.04, 1.15); });
      loadAscensionGlb(3);
    } else {
      mats.coatOuter.map = coatTex1; mats.coatOuter.needsUpdate = true;
      mats.sleeveOuter.map = sleeveTex1; mats.sleeveOuter.needsUpdate = true;
      mats.strap.color.setHex(0x10131c);
      mats.coatInner.color.setHex(0x2264f0);
      mats.ribbon.color.setHex(0x2264f0);
      mats.blade.color.setHex(0x1b376b);
      outlineMat.color.setHex(0x120e24);
      coatPanels.forEach(c => { c.baseTilt = 0.26; c.panel.scale.set(1, 1, 1); });
      loadAscensionGlb(1);
    }
    syncActiveModel();
    if (isGlbActive()) syncGlbPoseFromProcedural();
  }

  function setHitFlash(intensity) {
    const val = Math.max(0, Math.min(1, intensity || 0));
    if (Math.abs(val - currentHitFlash) < 0.005) return;
    currentHitFlash = val;
    if (currentDissolveRatio <= 0.01) {
      Object.values(mats).forEach(m => {
        if (!m || !m.emissive) return;
        if (val > 0.01) {
          m.emissive.copy(_hitFlashColor);
          m.emissiveIntensity = val * 0.72;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      });
      [1, 3].forEach(st => {
        if (glbRigs[st]) applyDissolveToRig(glbRigs[st], 0);
      });
    }
  }

  function setDissolveEffect(ratio) {
    const r = Math.max(0, Math.min(1, ratio));
    currentDissolveRatio = r;
    Object.values(mats).forEach(m => {
      if (!m) return;
      if (r > 0.01) {
        m.transparent = true;
        m.opacity = Math.max(0.05, 1 - r * 0.92);
        if (m.emissive) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = r * 1.6;
        }
      } else if (currentHitFlash > 0.01) {
        m.transparent = false;
        m.opacity = 1.0;
        if (m.emissive) {
          m.emissive.copy(_hitFlashColor);
          m.emissiveIntensity = currentHitFlash * 0.72;
        }
      } else {
        m.transparent = false;
        m.opacity = 1.0;
        if (m.emissive) {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    });
    outlineMat.visible = r < 0.25;
    hairOutlineMat.visible = r < 0.25;
    [1, 3].forEach(st => {
      if (glbRigs[st]) applyDissolveToRig(glbRigs[st], r);
    });
  }

  function updateHair(t, flareOut, liftBack, waveSpeed, waveAmp) {
    lastHairParams.t = t;
    lastHairParams.flareOut = flareOut;
    lastHairParams.liftBack = liftBack;
    lastHairParams.waveSpeed = waveSpeed;
    lastHairParams.waveAmp = waveAmp;
    hairStrands.forEach((strand, idx) => {
      const { seg1, seg2, side, layerTier } = strand.userData;
      const tierFlare = layerTier === 0 ? 0.92 : (layerTier === 1 ? 1.18 : 1.42);
      const tierLift = layerTier === 0 ? 1.0 : (layerTier === 1 ? 1.12 : 1.22);
      const phase = t * waveSpeed + idx * 0.72 + layerTier * 0.45;

      seg1.rotation.z = side * flareOut * tierFlare + Math.sin(phase) * waveAmp * 0.65;
      seg1.rotation.x = liftBack * tierLift + Math.cos(phase) * waveAmp * 0.5;
      seg2.rotation.z = side * (flareOut * 0.62 * tierFlare) + Math.sin(phase - 0.85) * waveAmp * 1.25;
      seg2.rotation.x = liftBack * 0.42 * tierLift + Math.cos(phase - 0.85) * waveAmp * 0.95;
    });
  }

  function updateCoatFluidity(t, baseFlare, windX, windZ, flutterSpeed, flutterAmp) {
    lastCoatParams.t = t;
    lastCoatParams.baseFlare = baseFlare;
    lastCoatParams.windX = windX;
    lastCoatParams.windZ = windZ;
    lastCoatParams.flutterSpeed = flutterSpeed;
    lastCoatParams.flutterAmp = flutterAmp;
    coatPanels.forEach((c, i) => {
      const dirAlignment = Math.cos(c.angle) * windZ + Math.sin(c.angle) * windX;
      const trailLift = Math.max(-0.12, -dirAlignment) * 0.55;
      const wave = Math.sin(t * flutterSpeed + i * 1.35) * flutterAmp;
      const swirlZ = Math.cos(t * flutterSpeed * 0.8 + i * 1.1) * (flutterAmp * 0.65);

      c.panel.rotation.x = -(c.baseTilt + baseFlare + trailLift + wave);
      c.panel.rotation.z = swirlZ + Math.sin(c.angle) * trailLift * 0.35;
    });
  }

  function resetPose() {
    pelvis.rotation.order = 'XYZ';
    pelvis.rotation.set(0, 0, 0);
    torso.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    bones.armL.rotation.set(0, 0, 0);
    bones.forearmL.rotation.set(0, 0, 0);
    bones.armR.rotation.set(0, 0, 0);
    bones.forearmR.rotation.set(0, 0, 0);
    bones.legL.rotation.set(0, 0, 0);
    bones.kneeL.rotation.set(0, 0, 0);
    bones.legR.rotation.set(0, 0, 0);
    bones.kneeR.rotation.set(0, 0, 0);
    if (glbRigs[3] && glbRigs[3].crystalBladeMat && currentDissolveRatio <= 0.01) {
      glbRigs[3].crystalBladeMat.emissive.setHex(0x0284c7);
      glbRigs[3].crystalBladeMat.emissiveIntensity = 0.28;
    }
  }

  let animTime = 0;
  function updateAnimation(dt, state, progress = 0) {
    animTime += dt;
    const t = animTime;
    resetPose();

    if (state === 'stunned') {
      pelvis.position.set(0, 1.08, 0);
      pelvis.rotation.set(0.16, 0, Math.sin(t * 14) * 0.08);
      torso.rotation.set(0.18, Math.sin(t * 12) * 0.14, 0);
      head.rotation.set(0.22, Math.cos(t * 12) * 0.18, 0);
      bones.armL.rotation.set(0.25, 0, -0.35);
      bones.armR.rotation.set(0.25, 0, 0.35);
      bones.legL.rotation.set(-0.14, 0, -0.06);
      bones.kneeL.rotation.x = 0.25;
      bones.legR.rotation.set(-0.14, 0, 0.06);
      bones.kneeR.rotation.x = 0.25;
      updateHair(t, 0.22, 0.18, 3.0, 0.08);
      updateCoatFluidity(t, 0.05, 0, -1, 3.0, 0.06);

    } else if (state === 'hurt') {
      // 受擊後仰硬直（0.25s）：上半身與頭部向後仰、雙臂微張防禦、膝部緩衝退步
      const recoil = Math.sin(Math.min(1, progress) * Math.PI);
      const snap = Math.pow(recoil, 0.72);
      pelvis.position.set(0, 1.15 - snap * 0.09, -snap * 0.05);
      pelvis.rotation.set(-0.22 * snap, 0, 0.06 * snap);
      torso.rotation.set(-0.34 * snap, 0, -0.08 * snap);
      head.rotation.set(-0.28 * snap, 0.08 * snap, 0);
      bones.armL.rotation.set(-0.52 * snap, 0, -0.78 * snap - 0.20);
      bones.forearmL.rotation.set(-0.82 * snap, 0, 0.22);
      bones.armR.rotation.set(-0.52 * snap, 0, 0.78 * snap + 0.20);
      bones.forearmR.rotation.set(-0.82 * snap, 0, -0.22);
      bones.legL.rotation.set(-0.18 * snap, 0, -0.06);
      bones.kneeL.rotation.x = 0.22 * snap;
      bones.legR.rotation.set(0.24 * snap, 0, 0.06);
      bones.kneeR.rotation.x = 0.36 * snap;
      updateHair(t, 0.52 * snap + 0.22, 0.15, 11.0, 0.12);
      updateCoatFluidity(t, 0.38 * snap + 0.06, 0, 0.8, 11.0, 0.12);

    } else if (state === 'ascSwitch') {
      // 靈基切換芭蕾原地高速旋轉（0.65s 旋轉 720° 並微幅騰空、雙臂展開）
      const p = Math.max(0, Math.min(1, progress));
      const spinEase = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const lift = Math.sin(p * Math.PI);
      pelvis.position.set(0, 1.15 + lift * 0.42, 0);
      pelvis.rotation.set(0.06 * lift, spinEase * Math.PI * 4, -0.05 * lift);
      torso.rotation.set(-0.10 * lift, 0, 0.04 * lift);
      head.rotation.set(0.08 * lift, 0, 0);
      bones.legL.rotation.set(0.05 * lift, 0, -0.02);
      bones.kneeL.rotation.x = 0.04;
      bones.legR.rotation.set(-0.88 * lift, 0.32 * lift, 0.26 * lift);
      bones.kneeR.rotation.x = 1.32 * lift;
      bones.armL.rotation.set(-0.28 * lift, 0, -0.45 - 1.05 * lift);
      bones.forearmL.rotation.set(-0.22 * (1 - lift * 0.5), 0, 0.14);
      bones.armR.rotation.set(-0.28 * lift, 0, 0.45 + 1.05 * lift);
      bones.forearmR.rotation.set(-0.22 * (1 - lift * 0.5), 0, -0.14);
      updateHair(t, 0.92 * lift + 0.24, 0.72 * lift + 0.20, 16.0, 0.12);
      updateCoatFluidity(t, 0.78 * lift + 0.08, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 16.0, 0.16);

    } else if (state === 'idle') {
      pelvis.position.set(0, 1.15 + Math.sin(t * 2.2) * 0.018, 0);
      torso.rotation.set(0.04 + Math.sin(t * 2.2) * 0.015, Math.sin(t * 1.1) * 0.04, 0);
      head.rotation.set(0, -torso.rotation.y * 0.6, 0);
      bones.armL.rotation.set(0.14, 0, -0.34 - Math.sin(t * 2.2) * 0.03);
      bones.forearmL.rotation.set(-0.35, 0, 0.16);
      bones.armR.rotation.set(-0.32, 0.15, 0.44 + Math.sin(t * 2.2) * 0.03);
      bones.forearmR.rotation.set(-0.95, 0, -0.32);
      bones.legL.rotation.set(-0.04, 0.14, -0.05);
      bones.kneeL.rotation.x = 0.06;
      bones.legR.rotation.set(0.06, -0.14, 0.05);
      bones.kneeR.rotation.x = 0.04;
      updateHair(t, 0.24, 0.20, 2.2, 0.07);
      updateCoatFluidity(t, 0.02, 0, -1, 2.2, 0.06);

    } else if (state === 'run') {
      const speed = 9.0;
      pelvis.position.set(0, 1.10 + Math.abs(Math.sin(t * speed)) * 0.08, 0);
      torso.rotation.set(0.32, Math.sin(t * speed) * 0.16, 0);
      head.rotation.set(-0.22, 0, 0);
      bones.armL.rotation.set(0.68 + Math.sin(t * speed) * 0.25, 0, -0.45);
      bones.forearmL.rotation.set(-0.25, 0, 0.1);
      bones.armR.rotation.set(0.68 - Math.sin(t * speed) * 0.25, 0, 0.45);
      bones.forearmR.rotation.set(-0.25, 0, -0.1);
      const stride = Math.sin(t * speed);
      bones.legL.rotation.set(stride * 0.65, 0, -0.04);
      bones.kneeL.rotation.x = Math.max(0, -stride) * 0.78 + 0.1;
      bones.legR.rotation.set(-stride * 0.65, 0, 0.04);
      bones.kneeR.rotation.x = Math.max(0, stride) * 0.78 + 0.1;
      updateHair(t, 0.42, 0.88, 9.5, 0.15);
      updateCoatFluidity(t, 0.28, 0, -1, 9.0, 0.12);

    } else if (state === 'skate') {
      // [花式滑冰高速奔跑] 單足前滑、另一足優雅後展、雙臂橫展保持冰面平衡
      const glide = Math.sin(t * 2.9);
      const absG = Math.abs(glide);
      const rightForward = glide >= 0;
      const push = Math.min(1, absG * 1.35);

      pelvis.position.set(0, 1.06 + (1 - push) * 0.04, 0);
      pelvis.rotation.set(0.24, glide * 0.14, -glide * 0.16);
      torso.rotation.set(0.26, glide * 0.22, glide * 0.08);
      head.rotation.set(-0.20, -glide * 0.16, 0);

      // 雙臂如花式滑冰般優雅橫向舒展平衡
      bones.armL.rotation.set(0.18 - glide * 0.34, 0.12, -1.16 - push * 0.14);
      bones.forearmL.rotation.set(-0.22, 0, 0.16);
      bones.armR.rotation.set(0.18 + glide * 0.34, -0.12, 1.16 + push * 0.14);
      bones.forearmR.rotation.set(-0.22, 0, -0.16);

      if (rightForward) {
        // 右刃足前滑壓冰，左刃足優雅後展微抬
        bones.legR.rotation.set(-0.46 * push - 0.12, 0, 0.06);
        bones.kneeR.rotation.x = 0.56 * push + 0.14;
        bones.legL.rotation.set(0.92 * push + 0.18, 0, -0.14 * push);
        bones.kneeL.rotation.x = 0.22 * push;
      } else {
        // 左刃足前滑壓冰，右刃足優雅後展微抬
        bones.legL.rotation.set(-0.46 * push - 0.12, 0, -0.06);
        bones.kneeL.rotation.x = 0.56 * push + 0.14;
        bones.legR.rotation.set(0.92 * push + 0.18, 0, 0.14 * push);
        bones.kneeR.rotation.x = 0.22 * push;
      }

      updateHair(t, 0.55, 1.18, 12.5, 0.12);
      updateCoatFluidity(t, 0.48, -glide * 0.4, -1, 12.0, 0.15);

    } else if (state === 'dash') {
      pelvis.position.set(0, 1.02, 0);
      pelvis.rotation.set(0.42, 0, -0.15);
      torso.rotation.set(0.25, 0.2, 0);
      bones.legR.rotation.set(-1.15, 0, 0.05);
      bones.kneeR.rotation.x = 0.08;
      bones.legL.rotation.set(0.85, 0, -0.1);
      bones.kneeL.rotation.x = 0.25;
      bones.armL.rotation.set(0.95, 0, -0.8);
      bones.armR.rotation.set(0.95, 0, 0.8);
      updateHair(t, 0.58, 1.15, 14.0, 0.10);
      updateCoatFluidity(t, 0.52, 0, -1, 12.0, 0.14);

    } else if (state === 'skillQ') {
      // [踵之名為魔劍吉賽爾] 靈基 1：延長抬膝反擊架勢 (2.05s) / 靈基 3：流暢快節奏 (1.70s)
      const isAsc3 = (mats.coatOuter.map === coatTex3);
      const totalDur = isAsc3 ? 1.70 : 2.05;
      const pTime = progress * totalDur;
      const t1 = isAsc3 ? 0.20 : 0.55; // 抬右膝蓄力結束
      const t2 = t1 + 0.23;            // 左腳橫踢結束
      const t3 = t2 + 0.27;            // 半轉背對+屈膝結束
      const t4 = t3 + 0.60;            // 前空翻+重劈結束

      if (pTime < t1) {
        // [01. 後仰蓄力 / 抬右膝預備]
        const sub = Math.min(1, pTime / Math.min(0.18, t1));
        pelvis.position.set(0, 1.15 - sub * 0.05, 0);
        pelvis.rotation.set(-0.18 * sub, 0, 0);
        torso.rotation.set(-0.16 * sub, 0, 0);
        bones.legR.rotation.set(-1.42 * sub, 0, 0.08);
        bones.kneeR.rotation.x = 1.48 * sub;
        bones.legL.rotation.set(0.08 * sub, 0, -0.02);
        bones.armL.rotation.set(0.25 * sub, 0, -0.65 * sub);
        bones.armR.rotation.set(-0.35 * sub, 0, 0.55 * sub);
        updateHair(t, 0.48, 0.45, 9, 0.08);
        updateCoatFluidity(t, 0.35, 0, -1, 9, 0.10);

      } else if (pTime < t2) {
        // [02. 左腳骨盆高度橫向揮出]
        const sub = (pTime - t1) / 0.23;
        const swing = Math.sin(sub * Math.PI * 0.5);
        pelvis.position.set(0, 1.14, 0);
        pelvis.rotation.set(0.08, -0.4 + swing * 1.45, -0.18 * swing);
        torso.rotation.set(0.10, 0.2, 0.08);
        bones.legL.rotation.set(-1.52 * swing, 0, -0.35 * swing);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.12, 0, 0.05);
        bones.armL.rotation.set(0.2, 0, -1.05);
        bones.armR.rotation.set(-0.2, 0, 1.05);
        updateHair(t, 0.78, 0.65, 14, 0.12);
        updateCoatFluidity(t, 0.58, 0.6, -0.8, 14, 0.14);

      } else if (pTime < t3) {
        // [03. 迴旋半圈背對敵人 + 屈膝蓄力]
        const sub = (pTime - t2) / 0.27;
        pelvis.position.set(0, 1.12 - Math.sin(sub * Math.PI) * 0.24, 0);
        pelvis.rotation.set(0.22 * sub, Math.PI, 0);
        torso.rotation.set(0.26 * sub, 0, 0);
        bones.legL.rotation.set(-0.55 * sub, 0, -0.05);
        bones.kneeL.rotation.x = 0.85 * sub;
        bones.legR.rotation.set(-0.48 * sub, 0, 0.05);
        bones.kneeR.rotation.x = 0.78 * sub;
        bones.armL.rotation.set(0.4, 0, -0.6);
        bones.armR.rotation.set(0.4, 0, 0.6);
        updateHair(t, 0.72, 0.85, 12, 0.10);
        updateCoatFluidity(t, 0.55, 0, -1, 12, 0.12);

      } else if (pTime < t4) {
        // [04. 背對起跳前空翻 -> 左腳向前直伸用力劈下]
        const sub = (pTime - t3) / 0.60;
        if (sub < 0.68) {
          const flip = sub / 0.68;
          pelvis.position.set(0, 1.15 + Math.sin(flip * Math.PI) * 1.65, 0);
          pelvis.rotation.set(flip * Math.PI * 2, Math.PI, 0);
          bones.legL.rotation.set(-1.35 * flip, 0, -0.04);
          bones.kneeL.rotation.x = 0.0;
          bones.legR.rotation.set(0.55 * flip, 0, 0.06);
          bones.kneeR.rotation.x = 0.45;
          updateHair(t, 0.92, 1.15, 16, 0.12);
          updateCoatFluidity(t, 0.78, 0, -1, 16, 0.16);
        } else {
          // 下落劈下
          const slam = (sub - 0.68) / 0.32;
          pelvis.position.set(0, 1.15 + (1 - slam) * 0.45, 0);
          pelvis.rotation.set(0.28, 0, 0);
          torso.rotation.set(0.22, 0, 0);
          bones.legL.rotation.set(-1.42 * (1 - slam * 0.35), 0, -0.04);
          bones.kneeL.rotation.x = 0.0;
          bones.legR.rotation.set(0.35, 0, 0.08);
          bones.kneeR.rotation.x = 0.85;
          updateHair(t, 0.85, 1.05, 16, 0.12);
          updateCoatFluidity(t, 0.68, 0, -1, 16, 0.16);
        }

      } else {
        // [05. 下劈著地短暫維持 -> 優雅恢復站姿]
        const remain = totalDur - t4;
        const holdDur = 0.22; // 著地後維持下劈動作的時間（可依手感調整）
        const localT = pTime - t4;

        if (localT < holdDur) {
          // 短暫維持下劈落地瞬間的姿勢
          pelvis.position.set(0, 1.02, 0);
          pelvis.rotation.set(0.28, 0, 0);
          torso.rotation.set(0.22, 0, 0);
          bones.legL.rotation.set(-1.32, 0, -0.04);
          bones.kneeL.rotation.x = 0.0;
          bones.legR.rotation.set(0.35, 0, 0.08);
          bones.kneeR.rotation.x = 0.85;
          bones.armR.rotation.set(-1.85, 0, 0.48);
          bones.armL.rotation.set(0.25, 0, -0.95);
          updateHair(t, 0.72, 0.65, 9, 0.08);
          updateCoatFluidity(t, 0.58, 0, -1, 9, 0.10);
        } else {
          // 過渡回正常站姿
          const sub = Math.min(1, (localT - holdDur) / Math.max(0.01, remain - holdDur));
          const ease = 1 - Math.pow(1 - sub, 2);
          pelvis.position.set(0, 1.02 * (1 - ease) + 1.15 * ease, 0);
          pelvis.rotation.set(0.28 * (1 - ease), 0, 0);
          torso.rotation.set(0.22 * (1 - ease), 0, 0);
          bones.legL.rotation.set(-1.32 * (1 - ease), 0, -0.04 * (1 - ease));
          bones.kneeL.rotation.x = 0.0;
          bones.legR.rotation.set(0.35 * (1 - ease), 0, 0.08 * (1 - ease));
          bones.kneeR.rotation.x = 0.85 * (1 - ease);
          bones.armR.rotation.set(-1.85 * (1 - ease), 0, 0.48 * (1 - ease));
          bones.armL.rotation.set(0.25 * (1 - ease), 0, -0.95 * (1 - ease));
          updateHair(t, 0.72 * (1 - ease) + 0.24 * ease, 0.65 * (1 - ease), 8, 0.08);
          updateCoatFluidity(t, 0.58 * (1 - ease), 0, -1, 8, 0.10);
        }
      }

    } else if (state === 'skillQ_stance') {
      // [靈基 1 Q 魔劍反擊蓄力架勢（最長 2.5s）] progress = chargeRatio (0.0 -> 1.0)
      const charge = Math.max(0, Math.min(1, progress));
      const coil = Math.min(1, charge * 4.5);
      const tenseVib = charge >= 0.80 ? Math.sin(t * 48) * 0.012 : Math.sin(t * 10) * 0.008;
      pelvis.position.set(0, 1.12 - coil * 0.08 + tenseVib, 0);
      pelvis.rotation.set(-0.20 * coil, -0.26 * coil, 0.05 * coil);
      torso.rotation.set(-0.18 * coil, 0.24 * coil, 0);
      head.rotation.set(0.12 * coil, -0.10 * coil, 0);
      // 單足高抬提膝警戒架勢，蓄力越滿收腿越緊繃
      bones.legR.rotation.set((-1.36 - charge * 0.16) * coil, 0, 0.14 * coil);
      bones.kneeR.rotation.x = (1.46 + charge * 0.12) * coil;
      bones.legL.rotation.set(0.10 * coil, 0, -0.04 * coil);
      bones.kneeL.rotation.x = 0.14 * coil;
      bones.armL.rotation.set(0.35 * coil, -0.25 * coil, -0.78 * coil);
      bones.forearmL.rotation.set(-0.65 * coil, 0, 0.25 * coil);
      bones.armR.rotation.set(-0.48 * coil, 0.28 * coil, 0.68 * coil);
      bones.forearmR.rotation.set(-0.75 * coil, 0, -0.25 * coil);
      updateHair(t, 0.52 + charge * 0.35, 0.55 + charge * 0.3, 10 + charge * 8, 0.08);
      updateCoatFluidity(t, 0.38 + charge * 0.32, 0, -1, 10 + charge * 6, 0.11);

    } else if (state === 'skillQ_counter') {
      // [靈基 1 Q 魔劍反擊成功 3 段連擊（總長 2.25s）]
      // 0.00~0.16: 1段反擊橫掃 | 0.16~0.36: 2段迴旋逆斬 | 0.36~0.66: 第3段 360° 前空翻高舉右腿刀刃 | 0.66~0.78: 垂直全力下劈 | 0.78~1.00: 緩衝收勢
      if (progress < 0.16) {
        const sub = progress / 0.16;
        const sw = Math.sin(sub * Math.PI * 0.5);
        pelvis.position.set(0, 1.12, 0);
        pelvis.rotation.set(0.10, -0.55 + sw * 1.85, -0.20 * sw);
        torso.rotation.set(0.12, 0.28, 0.10);
        bones.legR.rotation.set(-1.54 * sw, 0, 0.36 * sw);
        bones.kneeR.rotation.x = 0.0;
        bones.legL.rotation.set(0.14, 0, -0.06);
        bones.armL.rotation.set(0.22, 0, -1.12);
        bones.armR.rotation.set(-0.22, 0, 1.12);
        updateHair(t, 0.82, 0.75, 16, 0.10);
        updateCoatFluidity(t, 0.62, 0.7, -0.7, 15, 0.14);
      } else if (progress < 0.36) {
        const sub = (progress - 0.16) / 0.20;
        pelvis.position.set(0, 1.14 + Math.sin(sub * Math.PI) * 0.22, 0);
        pelvis.rotation.set(0.16, 1.30 - sub * Math.PI * 1.4, 0.24 * Math.sin(sub * Math.PI));
        torso.rotation.set(0.14, -0.25, -0.10);
        bones.legL.rotation.set(-1.58 * Math.sin(sub * Math.PI), 0, -0.32);
        bones.kneeL.rotation.x = 0.04;
        bones.legR.rotation.set(0.18, 0, 0.08);
        bones.armL.rotation.set(-0.25, 0, -1.15);
        bones.armR.rotation.set(0.25, 0, 1.15);
        updateHair(t, 0.88, 0.85, 18, 0.11);
        updateCoatFluidity(t, 0.68, -0.6, -0.8, 16, 0.15);
      } else if (progress < 0.66) {
        // 第 3 段起跳：向前騰空 360° 前空翻，右腿刀刃（bones.legL -> GLB thigh_r）於頂點高舉過頭！
        const flip = (progress - 0.36) / 0.30;
        const arc = Math.sin(flip * Math.PI);
        pelvis.position.set(0, 1.15 + arc * 1.95, 0);
        pelvis.rotation.set(flip * Math.PI * 2, 0, 0);
        torso.rotation.set(0.22 * (1 - flip), 0, 0);
        head.rotation.set(-0.22, 0, 0);
        // 右腿刀刃（thigh_r / bones.legL）高舉伸直蓄力下劈
        bones.legL.rotation.set(-1.75 * Math.min(1, flip * 1.25), 0, -0.04);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.62 * arc, 0, 0.10);
        bones.kneeR.rotation.x = 0.72 * arc;
        bones.armL.rotation.set(-0.85, 0, -1.05);
        bones.armR.rotation.set(-0.85, 0, 1.05);
        updateHair(t, 0.96, 1.20, 20, 0.12);
        updateCoatFluidity(t, 0.84, 0, -1, 18, 0.18);
      } else if (progress < 0.78) {
        // 垂直重劈下落著地！
        const slam = (progress - 0.66) / 0.12;
        const ease = 1 - Math.pow(1 - slam, 3);
        pelvis.position.set(0, 1.15 + (1 - ease) * 0.72 - ease * 0.22, 0);
        pelvis.rotation.set(0.42 * ease, 0, 0);
        torso.rotation.set(0.32 * ease, 0, 0);
        head.rotation.set(-0.28 * ease, 0, 0);
        bones.legL.rotation.set(-1.62 + ease * 0.38, 0, -0.04);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.42, 0, 0.10);
        bones.kneeR.rotation.x = 0.96;
        bones.armR.rotation.set(-1.65, 0, 0.65);
        bones.armL.rotation.set(0.45, 0, -0.95);
        updateHair(t, 0.92, 1.10, 18, 0.12);
        updateCoatFluidity(t, 0.76, 0, -1, 16, 0.16);
      } else {
        // 著地重劈短暫定格 → 優雅回正站姿
        const rec = (progress - 0.78) / 0.22;
        const hold = rec < 0.38 ? 0 : (rec - 0.38) / 0.62;
        const ease = 1 - Math.pow(1 - hold, 2);
        pelvis.position.set(0, 0.93 * (1 - ease) + 1.15 * ease, 0);
        pelvis.rotation.set(0.42 * (1 - ease), 0, 0);
        torso.rotation.set(0.32 * (1 - ease), 0, 0);
        head.rotation.set(-0.28 * (1 - ease), 0, 0);
        bones.legL.rotation.set(-1.24 * (1 - ease), 0, -0.04 * (1 - ease));
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.42 * (1 - ease), 0, 0.10 * (1 - ease));
        bones.kneeR.rotation.x = 0.96 * (1 - ease);
        bones.armR.rotation.set(-1.65 * (1 - ease), 0, 0.65 * (1 - ease));
        bones.armL.rotation.set(0.45 * (1 - ease), 0, -0.95 * (1 - ease));
        updateHair(t, 0.75 * (1 - ease) + 0.24 * ease, 0.65 * (1 - ease), 10, 0.08);
        updateCoatFluidity(t, 0.60 * (1 - ease), 0, -1, 10, 0.10);
      }

    } else if (state === 'skillQ_follow') {
      // [靈基 1 Q 反擊追擊派生：高速鎖定跳躍 360° 前空翻 ＋ 垂直重擊下劈（總長 1.15s）]
      // 0.00~0.49: 騰空高速飛躍 360° 前空翻高舉右腿刀刃 | 0.49~0.64: 垂直全力下劈著地 | 0.64~1.00: 定格收勢站起
      if (progress < 0.49) {
        const flip = progress / 0.49;
        const arc = Math.sin(flip * Math.PI);
        pelvis.position.set(0, 1.15 + arc * 0.45, 0);
        pelvis.rotation.set(flip * Math.PI * 2, 0, 0);
        torso.rotation.set(0.24 * (1 - flip), 0, 0);
        head.rotation.set(-0.24, 0, 0);
        // 右腿刀刃（bones.legL -> GLB thigh_r）於頂點高舉伸直蓄力下劈
        bones.legL.rotation.set(-1.78 * Math.min(1, flip * 1.3), 0, -0.04);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.65 * arc, 0, 0.10);
        bones.kneeR.rotation.x = 0.78 * arc;
        bones.armL.rotation.set(-0.90, 0, -1.08);
        bones.armR.rotation.set(-0.90, 0, 1.08);
        updateHair(t, 0.96, 1.25, 22, 0.12);
        updateCoatFluidity(t, 0.86, 0, -1, 18, 0.18);
      } else if (progress < 0.64) {
        const slam = (progress - 0.49) / 0.15;
        const ease = 1 - Math.pow(1 - slam, 3);
        pelvis.position.set(0, 1.15 + (1 - ease) * 0.55 - ease * 0.24, 0);
        pelvis.rotation.set(0.45 * ease, 0, 0);
        torso.rotation.set(0.34 * ease, 0, 0);
        head.rotation.set(-0.30 * ease, 0, 0);
        bones.legL.rotation.set(-1.66 + ease * 0.40, 0, -0.04);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.44, 0, 0.10);
        bones.kneeR.rotation.x = 0.98;
        bones.armR.rotation.set(-1.68, 0, 0.68);
        bones.armL.rotation.set(0.46, 0, -0.96);
        updateHair(t, 0.94, 1.12, 18, 0.12);
        updateCoatFluidity(t, 0.78, 0, -1, 16, 0.16);
      } else {
        const rec = (progress - 0.64) / 0.36;
        const hold = rec < 0.36 ? 0 : (rec - 0.36) / 0.64;
        const ease = 1 - Math.pow(1 - hold, 2);
        pelvis.position.set(0, 0.91 * (1 - ease) + 1.15 * ease, 0);
        pelvis.rotation.set(0.45 * (1 - ease), 0, 0);
        torso.rotation.set(0.34 * (1 - ease), 0, 0);
        head.rotation.set(-0.30 * (1 - ease), 0, 0);
        bones.legL.rotation.set(-1.26 * (1 - ease), 0, -0.04 * (1 - ease));
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.44 * (1 - ease), 0, 0.10 * (1 - ease));
        bones.kneeR.rotation.x = 0.98 * (1 - ease);
        bones.armR.rotation.set(-1.68 * (1 - ease), 0, 0.68 * (1 - ease));
        bones.armL.rotation.set(0.46 * (1 - ease), 0, -0.96 * (1 - ease));
        updateHair(t, 0.76 * (1 - ease) + 0.24 * ease, 0.65 * (1 - ease), 10, 0.08);
        updateCoatFluidity(t, 0.62 * (1 - ease), 0, -1, 10, 0.10);
      }

    } else if (state === 'skillR_follow') {
      // [靈基 3 R 派生：敵人前後側快速 4 連穿梭踢擊（總長 1.44s）]
      // 0.00~0.21 前低掃踢 | 0.21~0.42 後高空中弦月踢 | 0.42~0.63 左側橫向旋踢 | 0.63~0.84 右斜劈斬擊 | 0.84~1.00 優雅站定收勢
      if (progress < 0.21) {
        // 第 1 擊：前低高速貼地橫掃踢
        const sub = progress / 0.21;
        const sw = Math.sin(sub * Math.PI * 0.85);
        pelvis.position.set(0, 0.92, 0);
        pelvis.rotation.set(0.38, -0.65 + sw * 1.95, -0.24);
        torso.rotation.set(0.22, 0.24, 0.12);
        bones.legR.rotation.set(-1.42 * sw, 0, 0.58 * sw);
        bones.kneeR.rotation.x = 0.0;
        bones.legL.rotation.set(0.48, 0, -0.14);
        bones.kneeL.rotation.x = 0.62;
        bones.armL.rotation.set(0.35, 0, -1.18);
        bones.armR.rotation.set(-0.35, 0, 1.18);
        updateHair(t, 0.86, 0.95, 18, 0.10);
        updateCoatFluidity(t, 0.70, 0.8, -0.6, 18, 0.16);
      } else if (progress < 0.42) {
        // 第 2 擊：後高凌空倒掛弦月踢
        const sub = (progress - 0.21) / 0.21;
        const sw = Math.sin(sub * Math.PI * 0.9);
        pelvis.position.set(0, 1.28, 0);
        pelvis.rotation.set(-0.46, 0.55 - sw * 1.95, 0.34);
        torso.rotation.set(-0.28, -0.26, -0.18);
        bones.legL.rotation.set(-1.72 * sw, 0, -0.45 * sw);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.55, 0, 0.22);
        bones.kneeR.rotation.x = 0.48;
        bones.armL.rotation.set(-0.75, 0, -1.15);
        bones.armR.rotation.set(0.45, 0, 1.15);
        updateHair(t, 0.94, 1.05, 20, 0.11);
        updateCoatFluidity(t, 0.78, -0.7, -0.7, 18, 0.16);
      } else if (progress < 0.63) {
        // 第 3 擊：左側高速水平迴旋橫踢
        const sub = (progress - 0.42) / 0.21;
        pelvis.position.set(0, 1.16, 0);
        pelvis.rotation.set(0.14, -sub * Math.PI * 2.0, 0.38);
        torso.rotation.set(-0.18, 0.22, 0.26);
        bones.legR.rotation.set(-0.24, -0.42, 1.66);
        bones.kneeR.rotation.x = 0.0;
        bones.legL.rotation.set(0.18, 0, -0.26);
        bones.kneeL.rotation.x = 0.22;
        bones.armL.rotation.set(0.20, 0, -1.25);
        bones.armR.rotation.set(0.20, 0, 1.25);
        updateHair(t, 0.92, 0.92, 20, 0.11);
        updateCoatFluidity(t, 0.74, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 18, 0.16);
      } else if (progress < 0.84) {
        // 第 4 擊：右斜劈終結斬擊（高舉右腿斜向斬落）
        const sub = (progress - 0.63) / 0.21;
        const cleave = 1 - Math.pow(1 - Math.min(1, sub / 0.62), 3);
        pelvis.position.set(0, 1.24 - cleave * 0.18, 0);
        pelvis.rotation.set(-0.22 + cleave * 0.56, 0.42 - cleave * 0.85, -0.36 + cleave * 0.52);
        torso.rotation.set(0.24 * cleave, -0.22 * cleave, 0.12 * cleave);
        bones.legL.rotation.set(-1.68 + cleave * 0.52, 0.14, -0.48 + cleave * 0.36);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.32 * cleave, 0, 0.16);
        bones.kneeR.rotation.x = 0.58 * cleave;
        bones.armR.rotation.set(-0.85, 0, 1.12);
        bones.armL.rotation.set(0.45, 0, -1.08);
        updateHair(t, 0.90, 0.88, 18, 0.10);
        updateCoatFluidity(t, 0.72, 0.5, -0.85, 16, 0.15);
      } else {
        // 優雅站定芭蕾收勢
        const rec = (progress - 0.84) / 0.16;
        const ease = 1 - Math.pow(1 - rec, 2.2);
        pelvis.position.set(0, 1.06 * (1 - ease) + 1.15 * ease, 0);
        pelvis.rotation.set(0.30 * (1 - ease), -0.35 * (1 - ease), 0.14 * (1 - ease));
        torso.rotation.set(0.20 * (1 - ease), -0.18 * (1 - ease), 0);
        bones.legL.rotation.set(-0.92 * (1 - ease), 0, -0.10 * (1 - ease));
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(0.28 * (1 - ease), 0, 0.14 * (1 - ease));
        bones.kneeR.rotation.x = 0.48 * (1 - ease);
        bones.armR.rotation.set(-0.55 * (1 - ease), 0, 0.88 * (1 - ease) + 0.14 * ease);
        bones.armL.rotation.set(0.32 * (1 - ease), 0, -0.88 * (1 - ease) - 0.14 * ease);
        updateHair(t, 0.72 * (1 - ease) + 0.24 * ease, 0.65 * (1 - ease), 10, 0.08);
        updateCoatFluidity(t, 0.55 * (1 - ease), 0, -1, 10, 0.10);
      }

    } else if (state === 'dodgeBackflip') {
      // [通用閃避派生：3 連後空翻踢擊 (0~0.533) -> 空中 0.25s 蓄力停頓 (0.533~0.672) -> 高速斜向飛踢突進 (0.672~0.82) -> 緩衝落地 (0.82~1.00)]
      if (progress < 0.533) {
        const flipPhase = (progress / 0.533) * 3.0;
        const flipIdx = Math.min(2, Math.floor(flipPhase));
        const flipT = flipPhase - flipIdx;
        const kickLegAlt = flipIdx % 2 === 0;
        pelvis.position.set(0, 1.15 + Math.sin(flipT * Math.PI) * 0.28, 0);
        // 俐落 360° 後空翻（rotation.x 負向整圈）
        pelvis.rotation.set(-flipT * Math.PI * 2, (kickLegAlt ? 0.16 : -0.16) * Math.sin(flipT * Math.PI), 0);
        torso.rotation.set(-0.24, 0, 0);
        head.rotation.set(0.22, 0, 0);
        if (kickLegAlt) {
          bones.legR.rotation.set(-1.62, 0, 0.18);
          bones.kneeR.rotation.x = 0.0;
          bones.legL.rotation.set(0.55, 0, -0.14);
          bones.kneeL.rotation.x = 0.85;
        } else {
          bones.legL.rotation.set(-1.62, 0, -0.18);
          bones.kneeL.rotation.x = 0.0;
          bones.legR.rotation.set(0.55, 0, 0.14);
          bones.kneeR.rotation.x = 0.85;
        }
        bones.armL.rotation.set(-0.45, 0, -1.12);
        bones.armR.rotation.set(-0.45, 0, 1.12);
        updateHair(t, 0.96, 1.15, 20, 0.12);
        updateCoatFluidity(t, 0.82, 0, 1, 18, 0.16);
      } else if (progress < 0.672) {
        // 空中短暫 0.25s 蓄力滯空姿勢（收腿聚氣）
        const ch = (progress - 0.533) / 0.139;
        const vib = Math.sin(t * 42) * 0.015;
        pelvis.position.set(0, 1.22 + vib, 0);
        pelvis.rotation.set(0.28 + ch * 0.24, -0.22, 0);
        torso.rotation.set(0.22, 0.22, 0);
        head.rotation.set(-0.34, 0, 0);
        bones.legR.rotation.set(-1.32, 0, 0.16);
        bones.kneeR.rotation.x = 1.56;
        bones.legL.rotation.set(-0.78, 0, -0.18);
        bones.kneeL.rotation.x = 1.12;
        bones.armL.rotation.set(0.85, 0, -0.95);
        bones.armR.rotation.set(0.85, 0, 0.95);
        updateHair(t, 0.85, 0.95, 16, 0.10);
        updateCoatFluidity(t, 0.68, 0, -1, 14, 0.12);
      } else if (progress < 0.82) {
        // 高速斜向下飛踢突進（雙刃化作尖銳飛箭）
        pelvis.position.set(0, 1.06, 0);
        pelvis.rotation.set(0.92, 0.14, -0.12);
        torso.rotation.set(0.28, -0.14, 0);
        head.rotation.set(-0.68, 0, 0);
        bones.legR.rotation.set(-1.62, 0, 0.06);
        bones.kneeR.rotation.x = 0.0;
        bones.legL.rotation.set(0.68, 0, -0.14);
        bones.kneeL.rotation.x = 0.92;
        bones.armL.rotation.set(1.18, 0, -0.78);
        bones.armR.rotation.set(1.18, 0, 0.78);
        updateHair(t, 0.98, 1.30, 22, 0.12);
        updateCoatFluidity(t, 0.88, 0, -1, 20, 0.18);
      } else {
        // 安全落地緩衝並優雅站起
        const land = (progress - 0.82) / 0.18;
        const ease = 1 - Math.pow(1 - land, 2.2);
        pelvis.position.set(0, 0.88 * (1 - ease) + 1.15 * ease, 0);
        pelvis.rotation.set(0.38 * (1 - ease), 0, 0);
        torso.rotation.set(0.24 * (1 - ease), 0, 0);
        head.rotation.set(-0.28 * (1 - ease), 0, 0);
        bones.legR.rotation.set(-0.85 * (1 - ease), 0, 0.12 * (1 - ease));
        bones.kneeR.rotation.x = 1.12 * (1 - ease);
        bones.legL.rotation.set(0.42 * (1 - ease), 0, -0.12 * (1 - ease));
        bones.kneeL.rotation.x = 0.78 * (1 - ease);
        bones.armL.rotation.set(0.65 * (1 - ease), 0, -0.82 * (1 - ease));
        bones.armR.rotation.set(0.65 * (1 - ease), 0, 0.82 * (1 - ease));
        updateHair(t, 0.70 * (1 - ease) + 0.24 * ease, 0.65 * (1 - ease), 10, 0.08);
        updateCoatFluidity(t, 0.55 * (1 - ease), 0, -1, 10, 0.10);
      }

} else if (state === 'perfectDodge') {
      // 完美閃避 5 階段後空翻演出（對應圖 5~10）
      if (progress < 0.16) {
        // [圖5] 向前俯衝壓低身姿，雙腿向後延伸、大衣高高揚起
        const sub = progress / 0.16;
        pelvis.position.set(0, 1.02 + sub * 0.12, 0);
        pelvis.rotation.set(0.68 - sub * 0.25, 0, 0);
        torso.rotation.set(0.28, 0, 0);
        head.rotation.set(-0.45, 0, 0);
        bones.legR.rotation.set(0.55, 0, 0.08);
        bones.kneeR.rotation.x = 0.25;
        bones.legL.rotation.set(0.95, 0, -0.08);
        bones.kneeL.rotation.x = 0.15;
        bones.armL.rotation.set(0.85, 0, -0.55);
        bones.armR.rotation.set(0.85, 0, 0.55);
        updateHair(t, 0.65, 1.1, 14, 0.10);
        updateCoatFluidity(t, 0.72, 0, -1, 14, 0.16);

      } else if (progress < 0.34) {
        // [圖6] 順勢起身後仰、右刃足向前上方劃弧提起
        const sub = (progress - 0.16) / 0.18;
        pelvis.position.set(0, 1.14 + sub * 0.58, 0);
        pelvis.rotation.set(0.43 - sub * 1.05, 0, 0);
        torso.rotation.set(-0.18 * sub, 0, 0);
        head.rotation.set(0.15 * sub, 0, 0);
        bones.legR.rotation.set(0.55 - sub * 1.65, 0, 0.14);
        bones.kneeR.rotation.x = 0.12;
        bones.legL.rotation.set(0.95 - sub * 0.55, 0, -0.10);
        bones.kneeL.rotation.x = 0.22;
        bones.armL.rotation.set(0.55, 0, -0.85);
        bones.armR.rotation.set(0.55, 0, 0.85);
        updateHair(t, 0.78, 0.95, 14, 0.10);
        updateCoatFluidity(t, 0.68, 0, -1, 14, 0.16);

      } else if (progress < 0.82) {
        // [圖7~9] 空中優雅後空翻（-0.62 -> -2*PI），雙腿呈現剪刀腳延伸與收腿
        const sub = (progress - 0.34) / 0.48;
        const arcY = Math.sin(sub * Math.PI);
        pelvis.position.set(0, 1.72 + arcY * 0.85 - sub * 0.35, 0);
        pelvis.rotation.set(-0.62 - sub * (Math.PI * 1.82), 0, 0);
        torso.rotation.set(-0.22 * (1 - sub), 0, 0);
        head.rotation.set(0.28, 0, 0);
        // 剪刀腳張角：一腿伸直向上、一腿微曲交錯
        bones.legR.rotation.set(-1.10 + sub * 1.25, 0, 0.18);
        bones.kneeR.rotation.x = 0.08;
        bones.legL.rotation.set(0.40 - sub * 0.55, 0, -0.18);
        bones.kneeL.rotation.x = 0.45 + arcY * 0.45;
        bones.armL.rotation.set(-0.35, 0, -1.15);
        bones.armR.rotation.set(-0.35, 0, 1.15);
        updateHair(t, 0.92, 0.85, 16, 0.12);
        updateCoatFluidity(t, 0.78, 0, -1, 16, 0.18);

      } else {
        // [圖10] 刃足點地著陸緩衝，衣擺向上飄散、準備接續反擊
        const sub = (progress - 0.82) / 0.18;
        pelvis.position.set(0, 1.37 * (1 - sub) + 1.08 * sub, 0);
        pelvis.rotation.set(0.28 * (1 - sub) + 0.14 * sub, 0, 0);
        torso.rotation.set(0.18 * sub, 0, 0);
        head.rotation.set(-0.22 * sub, 0, 0);
        bones.legR.rotation.set(-0.32 * sub, 0, 0.08);
        bones.kneeR.rotation.x = 0.35 * sub;
        bones.legL.rotation.set(0.28 * sub, 0, -0.08);
        bones.kneeL.rotation.x = 0.42 * sub;
        bones.armL.rotation.set(0.35, 0, -0.75);
        bones.armR.rotation.set(0.35, 0, 0.75);
        updateHair(t, 0.62, 0.75, 12, 0.10);
        updateCoatFluidity(t, 0.58 * (1 - sub * 0.5), 0, -1, 12, 0.14);
      }

      } else if (state === 'perfectCounter') {
      // 完美反擊（對應圖 1~6）：轉身背對敵人 -> 左腳橫向強力刺擊並停格約 1 秒 -> 逐步收腳轉回正面
      if (progress < 0.14) {
        // [圖1] 迅速轉身背對敵人，重心微沉蓄力
        const sub = progress / 0.14;
        pelvis.position.set(0, 1.15 - sub * 0.08, 0);
        pelvis.rotation.set(0.10 * sub, sub * (Math.PI * 0.92), 0);
        torso.rotation.set(0.12 * sub, -0.18 * sub, 0);
        head.rotation.set(0, 0.35 * sub, 0);
        bones.legL.rotation.set(-0.25 * sub, 0, -0.15 * sub);
        bones.kneeL.rotation.x = 0.55 * sub;
        bones.legR.rotation.set(0.12 * sub, 0, 0.08 * sub);
        bones.armL.rotation.set(0.25 * sub, 0, -0.65 * sub);
        bones.armR.rotation.set(-0.35 * sub, 0, 0.65 * sub);
        updateHair(t, 0.72, 0.65, 14, 0.10);
        updateCoatFluidity(t, 0.55 * sub, 0.6, -0.8, 14, 0.14);

      } else if (progress < 0.78) {
        // [圖2~4] 左腳用力向敵人方向橫向踢出刺擊，並保持姿勢停格約 1 秒（長髮自然向後方甩動）
        const sub = Math.min(1, (progress - 0.14) / 0.12);
        const holdTime = Math.max(0, (progress - 0.26) / 0.52);

        pelvis.position.set(0, 1.07 + sub * 0.16, 0);
        pelvis.rotation.set(0.18 * sub, Math.PI * 0.92, -0.32 * sub);
        torso.rotation.set(0.32 * sub, -0.22 * sub, -0.18 * sub);
        head.rotation.set(-0.12 * sub, 0.48 * sub, 0.22 * sub);

        // 左腳完全伸直橫向向後（敵人方向）刺出
        bones.legL.rotation.set(1.38 * sub, -0.15 * sub, -0.42 * sub);
        bones.kneeL.rotation.x = 0.0;
        // 右腳穩穩支撐地面
        bones.legR.rotation.set(-0.22 * sub, 0.12 * sub, 0.28 * sub);
        bones.kneeR.rotation.x = 0.18 * sub;

        bones.armR.rotation.set(-0.65 * sub, 0.25 * sub, 0.85 * sub);
        bones.forearmR.rotation.set(-0.75 * sub, 0, -0.25 * sub);
        bones.armL.rotation.set(0.45 * sub, -0.20 * sub, -0.95 * sub);

        // 停格期間頭髮與衣擺自然向後方甩動飄揚
        updateHair(t, 0.92, 0.88 + Math.sin(holdTime * Math.PI) * 0.25, 10, 0.12);
        updateCoatFluidity(t, 0.68, -0.5, -0.9, 10, 0.14);

      } else {
        // [圖5~6] 逐步收起左腳，身體轉回正面恢復站姿
        const sub = (progress - 0.78) / 0.22;
        const ease = 1 - Math.pow(1 - sub, 2);

        pelvis.position.set(0, 1.23 * (1 - ease) + 1.15 * ease, 0);
        pelvis.rotation.set(0.18 * (1 - ease), Math.PI * 0.92 * (1 - ease), -0.32 * (1 - ease));
        torso.rotation.set(0.32 * (1 - ease), -0.22 * (1 - ease), -0.18 * (1 - ease));
        head.rotation.set(-0.12 * (1 - ease), 0.48 * (1 - ease), 0.22 * (1 - ease));

        bones.legL.rotation.set(1.38 * (1 - ease), -0.15 * (1 - ease), -0.42 * (1 - ease));
        bones.kneeL.rotation.x = Math.sin(sub * Math.PI) * 0.65;
        bones.legR.rotation.set(-0.22 * (1 - ease), 0.12 * (1 - ease), 0.28 * (1 - ease));
        bones.kneeR.rotation.x = 0.18 * (1 - ease);

        bones.armR.rotation.set(-0.65 * (1 - ease), 0, 0.85 * (1 - ease) + 0.44 * ease);
        bones.armL.rotation.set(0.45 * (1 - ease), 0, -0.95 * (1 - ease) - 0.34 * ease);

        updateHair(t, 0.92 * (1 - ease) + 0.24 * ease, 0.88 * (1 - ease) + 0.20 * ease, 8, 0.08);
        updateCoatFluidity(t, 0.68 * (1 - ease), 0, -1, 8, 0.08);
      }

    } else if (state === 'attack1') {
      const snap = strikeCurve(progress);
      pelvis.position.set(0, 1.16, 0);
      pelvis.rotation.set(0.12, -Math.PI * 0.45 + snap * Math.PI * 1.45, -0.18 * Math.max(0, snap));
      bones.legR.rotation.set(-1.45 * Math.max(0, snap), 0, 0.38 * Math.max(0, snap));
      bones.legL.rotation.set(0.18 * Math.max(0, snap), 0, 0);
      bones.armL.rotation.set(0, 0, -1.05);
      bones.armR.rotation.set(0, 0, 1.05);
      updateHair(t, 0.65, 0.55, 11, 0.10);
      updateCoatFluidity(t, 0.38 * Math.max(0, snap), Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 10, 0.12);

    } else if (state === 'attack2') {
      const snap = Math.max(0, strikeCurve(progress));
      pelvis.position.set(0, 1.24 + snap * 0.22, 0);
      pelvis.rotation.set(-0.32 * snap, snap * Math.PI * 0.9, 0.22 * snap);
      bones.legL.rotation.set(-1.95 * snap, 0, -0.18 * snap);
      bones.legR.rotation.set(0.42 * snap, 0, 0);
      bones.armL.rotation.set(-0.5, 0, -1.15);
      bones.armR.rotation.set(0.5, 0, 1.15);
      updateHair(t, 0.62, 0.50, 11, 0.10);
      updateCoatFluidity(t, 0.44 * snap, 0.5, -0.8, 10, 0.12);

    } else if (state === 'attack3') {
      const p = Math.sin(progress * Math.PI);
      pelvis.position.set(0, 1.38 + p * 0.28, 0);
      pelvis.rotation.order = 'YXZ';
      pelvis.rotation.y = progress * Math.PI * 4;
      pelvis.rotation.z = 1.05 * p;
      bones.legL.rotation.set(-1.35 * p, 0, -0.35 * p);
      bones.legR.rotation.set(0.45 * p, 0, 0.35 * p);
      bones.armL.rotation.set(0.4, 0, -0.9);
      bones.armR.rotation.set(0.4, 0, 0.9);
      updateHair(t, 0.82, 0.58, 14, 0.10);
      updateCoatFluidity(t, 0.55 * p, -0.6, -0.7, 14, 0.16);

    } else if (state === 'attack4') {
      const p = Math.sin(progress * Math.PI);
      pelvis.position.set(0, 1.15 + p * 1.15, 0);
      pelvis.rotation.set(progress * Math.PI * 2, 0, 0);
      bones.legR.rotation.set(-1.65 * p, 0, 0);
      bones.legL.rotation.set(0.45 * p, 0, 0);
      updateHair(t, 0.60, 0.85, 12, 0.12);
      updateCoatFluidity(t, 0.48 * p, 0, -1, 12, 0.14);

    } else if (state === 'skillE') {
      // [灼燒臟腑 Lv.1] 前傾飛躍衝刺 + 右膝尖刺亮起紅光灼燒
      const isGlowingRed = progress >= 0.20 && progress < 0.78;
      if (tips.kneeSpikeMatR && tips.kneeSpikeMatR.emissive) {
        tips.kneeSpikeMatR.emissive.setHex(isGlowingRed ? 0xff2200 : 0x000000);
        tips.kneeSpikeMatR.emissiveIntensity = isGlowingRed ? 2.4 : 0;
      }

      if (progress < 0.22) {
        const t = progress / 0.22;
        pelvis.position.set(0, 1.15 - t * 0.14, 0);
        torso.rotation.x = -0.22 * t;
        bones.legR.rotation.x = -0.55 * t;
        bones.kneeR.rotation.x = 0.65 * t;
        bones.legL.rotation.x = 0.35 * t;
        updateHair(t, 0.45, 0.5, 10, 0.10);
        updateCoatFluidity(t, 0.25, 0, -1, 10, 0.10);
      } else if (progress < 0.72) {
        const t = (progress - 0.22) / 0.50;
        pelvis.position.set(0, 1.24 + Math.sin(t * Math.PI) * 0.28, 0);
        torso.rotation.x = 0.62;
        bones.legR.rotation.x = -1.25;
        bones.kneeR.rotation.x = 1.48;
        bones.legL.rotation.x = 0.58;
        bones.kneeL.rotation.x = 0.35;
        bones.armR.rotation.x = -0.45;
        bones.armL.rotation.x = 0.65;
        updateHair(t, 0.78, 1.15, 16, 0.12);
        updateCoatFluidity(t, 0.62, 0, -1, 16, 0.16);
      } else {
        const t = (progress - 0.72) / 0.28;
        const ease = 1 - t;
        pelvis.position.set(0, 1.15 + ease * 0.16, 0);
        torso.rotation.x = 0.62 * ease;
        bones.legR.rotation.x = -1.25 * ease;
        bones.kneeR.rotation.x = 1.48 * ease;
        bones.legL.rotation.x = 0.58 * ease;
        bones.kneeL.rotation.x = 0.35 * ease;
        bones.armR.rotation.x = -0.45 * ease;
        bones.armL.rotation.x = 0.65 * ease;
        updateHair(t, 0.45, 0.5 * ease, 10, 0.08);
        updateCoatFluidity(t, 0.25 * ease, 0, -1, 10, 0.08);
      }

    } else if (state === 'skillE_asc1') {
      // [靈基 1 強化連段] 總長統一為 2.25 秒（與 main.js 嚴格同步）
      // 01前空翻 -> 02空中定位 -> 03~05雙腳輪流下踩5次(鎖死滯空) -> 06蓄力停頓 -> 07全力重踩 -> 08落地緩衝
      const totalDur = 2.25;
      const pTime = progress * totalDur;

      if (tips.kneeSpikeMatR && tips.kneeSpikeMatR.emissive) {
        tips.kneeSpikeMatR.emissive.setHex(0x000000);
        tips.kneeSpikeMatR.emissiveIntensity = 0;
      }

      if (pTime < 0.28) {
        // [01. 前空翻] 0.00 ~ 0.28
        const sub = pTime / 0.28;
        pelvis.position.set(0, 1.15 + Math.sin(sub * Math.PI * 0.5) * 1.80, 0);
        pelvis.rotation.set(sub * Math.PI * 2, 0, 0);
        bones.legR.rotation.set(-0.85, 0, 0.06);
        bones.kneeR.rotation.x = 0.95;
        bones.legL.rotation.set(-0.45, 0, -0.06);
        bones.kneeL.rotation.x = 0.65;
        bones.armL.rotation.set(-0.3, 0, -0.85);
        bones.armR.rotation.set(-0.3, 0, 0.85);
        updateHair(pTime, 0.85, 0.95, 16, 0.12);
        updateCoatFluidity(pTime, 0.78, 0, -1, 16, 0.16);

      } else if (pTime < 0.42) {
        // [02. 空中定位] 0.28 ~ 0.42：鎖死在 y = 2.95
        pelvis.position.set(0, 2.95, 0);
        pelvis.rotation.set(0.18, 0, 0);
        torso.rotation.set(0.16, 0, 0);
        bones.legL.rotation.set(-0.75, 0, -0.08);
        bones.kneeL.rotation.x = 0.85;
        bones.legR.rotation.set(-0.35, 0, 0.08);
        bones.kneeR.rotation.x = 0.55;
        bones.armL.rotation.set(0.25, 0, -0.65);
        bones.armR.rotation.set(0.25, 0, 0.65);
        updateHair(pTime, 0.72, 0.65, 12, 0.10);
        updateCoatFluidity(pTime, 0.65, 0, -1, 12, 0.14);

      } else if (pTime < 1.32) {
        // [03~05. 雙腳輪流連續下踩 x 5 下] 0.42 ~ 1.32（每下 0.18s，全程鎖死滯空 y = 2.95）
        const localT = pTime - 0.42;
        const stepIdx = Math.min(4, Math.floor(localT / 0.18));
        const sub = (localT % 0.18) / 0.18;
        const thrust = Math.sin(sub * Math.PI); // 0 -> 1(踩下) -> 0
        const isLeftLeg = stepIdx % 2 === 0;

        pelvis.position.set(0, 2.95 - thrust * 0.14, 0);
        pelvis.rotation.set(0.20 + thrust * 0.10, isLeftLeg ? -0.10 : 0.10, 0);
        torso.rotation.set(0.18, isLeftLeg ? 0.08 : -0.08, 0);

        if (isLeftLeg) {
          // 左腳筆直向下刺踩，右腳抬高屈膝準備
          bones.legL.rotation.set(-0.15 + thrust * 0.35, 0, -0.05);
          bones.kneeL.rotation.x = 0.85 * (1 - thrust);
          bones.legR.rotation.set(-0.95, 0, 0.08);
          bones.kneeR.rotation.x = 1.05;
        } else {
          // 右腳筆直向下刺踩，左腳抬高屈膝準備
          bones.legR.rotation.set(-0.15 + thrust * 0.35, 0, 0.05);
          bones.kneeR.rotation.x = 0.85 * (1 - thrust);
          bones.legL.rotation.set(-0.95, 0, -0.08);
          bones.kneeL.rotation.x = 1.05;
        }
        bones.armL.rotation.set(-0.35, 0, -1.05);
        bones.armR.rotation.set(-0.35, 0, 1.05);
        updateHair(pTime, 0.85, 0.82, 16, 0.12);
        updateCoatFluidity(pTime, 0.78, 0, -1, 16, 0.16);

      } else if (pTime < 1.62) {
        // [06. 蓄力停頓] 1.32 ~ 1.62：微幅抬升至 y = 3.25 並短暫停頓蓄力
        const sub = (pTime - 1.32) / 0.30;
        pelvis.position.set(0, 2.95 + Math.sin(sub * Math.PI * 0.5) * 0.30, 0);
        pelvis.rotation.set(-0.15, 0, 0);
        torso.rotation.set(-0.12, 0, 0);
        bones.legR.rotation.set(-1.12, 0, 0.12);
        bones.kneeR.rotation.x = 1.25;
        bones.legL.rotation.set(0.38, 0, -0.10);
        bones.kneeL.rotation.x = 0.45;
        bones.armL.rotation.set(-0.75, 0, -1.25);
        bones.armR.rotation.set(-0.75, 0, 1.25);
        updateHair(pTime, 0.92, 0.75, 10, 0.10);
        updateCoatFluidity(pTime, 0.85, 0, -0.8, 10, 0.14);

      } else if (pTime < 1.88) {
        // [07. 最後全力重踩] 1.62 ~ 1.88：垂直猛砸地面
        const sub = (pTime - 1.62) / 0.26;
        const drop = Math.pow(sub, 1.8);
        pelvis.position.set(0, 3.25 * (1 - drop) + 1.00 * drop, 0);
        pelvis.rotation.set(0.32, 0, 0);
        torso.rotation.set(0.28, 0, 0);
        bones.legR.rotation.set(-0.22, 0, 0.04);
        bones.kneeR.rotation.x = 0.0;
        bones.legL.rotation.set(-0.85, 0, -0.06);
        bones.kneeL.rotation.x = 0.95;
        bones.armL.rotation.set(-0.55, 0, -1.18);
        bones.armR.rotation.set(-0.55, 0, 1.18);
        updateHair(pTime, 0.95, 1.25, 18, 0.14);
        updateCoatFluidity(pTime, 0.88, 0, -1.2, 18, 0.18);

      } else {
        // [08. 落地緩衝] 1.88 ~ 2.25：壓低重心吸收衝擊後回正
        const sub = (pTime - 1.88) / 0.37;
        const ease = 1 - Math.pow(1 - sub, 2);
        pelvis.position.set(0, 0.82 * (1 - ease) + 1.15 * ease, 0);
        pelvis.rotation.set(0.28 * (1 - ease), 0, 0);
        torso.rotation.set(0.32 * (1 - ease), 0, 0);
        bones.legR.rotation.set(-0.68 * (1 - ease), 0, 0.06);
        bones.kneeR.rotation.x = 1.05 * (1 - ease);
        bones.legL.rotation.set(-0.48 * (1 - ease), 0, -0.06);
        bones.kneeL.rotation.x = 0.85 * (1 - ease);
        bones.armL.rotation.set(0.35 * (1 - ease), 0, -0.75 * (1 - ease));
        bones.armR.rotation.set(0.35 * (1 - ease), 0, 0.75 * (1 - ease));
        updateHair(pTime, 0.55 * (1 - ease) + 0.24 * ease, 0.42 * (1 - ease), 8, 0.08);
        updateCoatFluidity(pTime, 0.45 * (1 - ease), 0, -1, 8, 0.10);
      }

    } else if (state === 'skillE_asc3') {
      // [靈基 3 強化連段] 總長 2.55 秒（與 main.js 嚴格同步）
      // 套用新骨架圖：收攏雙腳/右膝高抬藍光(圖1) -> 雙腿併攏尖刺狀飛踢(圖2) -> 單膝壓低觸地緩衝(圖3)
      const totalDur = 2.55;
      const pTime = progress * totalDur;

      // 動態藍光：從圖 1 右膝高抬（1.28s）亮起至圖 2 飛踢結束（1.88s）
      const asc3CrystalMat = glbRigs[3] && glbRigs[3].crystalBladeMat;
      if (tips.edgeGlowMat || asc3CrystalMat) {
        if (pTime >= 1.28 && pTime < 1.55) {
          const chargeRatio = (pTime - 1.28) / 0.27;
          if (tips.edgeGlowMat) {
            tips.edgeGlowMat.color.setHex(0x00f0ff);
            if (tips.edgeGlowMat.emissive) {
              tips.edgeGlowMat.emissive.setHex(0x00bfff);
              tips.edgeGlowMat.emissiveIntensity = 1.6 + chargeRatio * 3.8;
            }
          }
          if (asc3CrystalMat && currentDissolveRatio <= 0.01) {
            asc3CrystalMat.emissive.setHex(0x00bfff);
            asc3CrystalMat.emissiveIntensity = 0.75 + chargeRatio * 1.45;
          }
        } else if (pTime >= 1.55 && pTime < 1.88) {
          if (tips.edgeGlowMat) {
            tips.edgeGlowMat.color.setHex(0x38bdf8);
            if (tips.edgeGlowMat.emissive) {
              tips.edgeGlowMat.emissive.setHex(0x00f0ff);
              tips.edgeGlowMat.emissiveIntensity = 4.8;
            }
          }
          if (asc3CrystalMat && currentDissolveRatio <= 0.01) {
            asc3CrystalMat.emissive.setHex(0x00f0ff);
            asc3CrystalMat.emissiveIntensity = 2.2;
          }
        } else {
          if (tips.edgeGlowMat) {
            tips.edgeGlowMat.color.setHex(0x80f4ff);
            if (tips.edgeGlowMat.emissive) tips.edgeGlowMat.emissiveIntensity = 0;
          }
          if (asc3CrystalMat && currentDissolveRatio <= 0.01) {
            asc3CrystalMat.emissive.setHex(0x0284c7);
            asc3CrystalMat.emissiveIntensity = 0.28;
          }
        }
      }

      if (pTime < 0.24) {
        // [第 1 次後空翻] 0.00 ~ 0.24
        const sub = pTime / 0.24;
        pelvis.position.set(0, 1.15 + Math.sin(sub * Math.PI) * 1.55, 0);
        pelvis.rotation.set(-sub * Math.PI * 2, 0, 0);
        bones.legR.rotation.set(-0.72, 0, 0.02);
        bones.kneeR.rotation.x = 0.55;
        bones.legL.rotation.set(0.45, 0, -0.02);
        bones.kneeL.rotation.x = 0.25;
        updateHair(pTime, 0.82, 0.85, 14, 0.12);
        updateCoatFluidity(pTime, 0.72, 0, -1, 14, 0.15);

      } else if (pTime < 0.46) {
        // [第 1 次落地緩衝 + 起跳預備停頓] 0.24 ~ 0.46
        const sub = (pTime - 0.24) / 0.22;
        const crouch = Math.sin(sub * Math.PI);
        pelvis.position.set(0, 1.08 - crouch * 0.18, 0);
        pelvis.rotation.set(0.18 + crouch * 0.12, 0, 0);
        torso.rotation.set(0.24 + crouch * 0.12, 0, 0);
        bones.legR.rotation.set(-0.55 * crouch, 0, 0.02);
        bones.kneeR.rotation.x = 0.85 * crouch + 0.15;
        bones.legL.rotation.set(-0.45 * crouch, 0, -0.02);
        bones.kneeL.rotation.x = 0.75 * crouch + 0.15;
        bones.armL.rotation.set(0.35, 0, -0.45);
        bones.armR.rotation.set(0.35, 0, 0.45);
        updateHair(pTime, 0.40, 0.28, 7, 0.06);
        updateCoatFluidity(pTime, 0.28, 0, -1, 7, 0.08);

      } else if (pTime < 0.70) {
        // [第 2 次後空翻] 0.46 ~ 0.70
        const sub = (pTime - 0.46) / 0.24;
        pelvis.position.set(0, 1.15 + Math.sin(sub * Math.PI) * 1.65, 0);
        pelvis.rotation.set(-sub * Math.PI * 2, 0, 0);
        bones.legR.rotation.set(-0.72, 0, 0.02);
        bones.kneeR.rotation.x = 0.55;
        bones.legL.rotation.set(0.45, 0, -0.02);
        bones.kneeL.rotation.x = 0.25;
        updateHair(pTime, 0.86, 0.90, 14, 0.12);
        updateCoatFluidity(pTime, 0.75, 0, -1, 14, 0.15);

      } else if (pTime < 0.92) {
        // [第 2 次落地緩衝 + 大跳蓄力預備停頓] 0.70 ~ 0.92
        const sub = (pTime - 0.70) / 0.22;
        const crouch = Math.sin(sub * Math.PI);
        pelvis.position.set(0, 1.08 - crouch * 0.22, 0);
        pelvis.rotation.set(0.22 + crouch * 0.14, 0, 0);
        torso.rotation.set(0.28 + crouch * 0.14, 0, 0);
        bones.legR.rotation.set(-0.65 * crouch, 0, 0.02);
        bones.kneeR.rotation.x = 0.95 * crouch + 0.15;
        bones.legL.rotation.set(-0.55 * crouch, 0, -0.02);
        bones.kneeL.rotation.x = 0.85 * crouch + 0.15;
        bones.armL.rotation.set(0.45, 0, -0.55);
        bones.armR.rotation.set(0.45, 0, 0.55);
        updateHair(pTime, 0.42, 0.32, 7, 0.06);
        updateCoatFluidity(pTime, 0.30, 0, -1, 7, 0.08);

      } else if (pTime < 1.16) {
        // [第 3 次後空翻：2 倍高度直上最高點 y = 3.55] 0.92 ~ 1.16
        const sub = (pTime - 0.92) / 0.24;
        pelvis.position.set(0, 1.15 + Math.sin(sub * Math.PI * 0.5) * 2.40, 0);
        pelvis.rotation.set(-sub * Math.PI * 2, 0, 0);
        bones.legR.rotation.set(-0.72, 0, 0.02);
        bones.kneeR.rotation.x = 0.58;
        bones.legL.rotation.set(0.42, 0, -0.02);
        bones.kneeL.rotation.x = 0.28;
        updateHair(pTime, 0.95, 1.10, 16, 0.12);
        updateCoatFluidity(pTime, 0.85, 0, -1, 16, 0.16);

      } else if (pTime < 1.55) {
        // [圖 1 骨架：最高點鎖死滯空，雙腳收攏併攏 + 右膝高抬散發藍光] 1.16 ~ 1.55
        const sub = (pTime - 1.16) / 0.39;
        const kneeLift = Math.min(1, sub / 0.45);
        pelvis.position.set(0, 3.55, 0);
        pelvis.rotation.set(0.22, 0.10, -0.06);
        torso.rotation.set(0.18, -0.08, 0.04);
        head.rotation.set(-0.10, 0.06, 0);

        // 右膝略抬高超過骨盆、左腳微屈向內緊靠收攏（z 軸幾乎為 0）
        bones.legR.rotation.set(-0.35 - kneeLift * 1.40, 0, 0.02);
        bones.kneeR.rotation.x = 0.55 + kneeLift * 0.95;
        bones.legL.rotation.set(-0.22 - kneeLift * 0.35, 0, -0.02);
        bones.kneeL.rotation.x = 0.48 + kneeLift * 0.45;

        // 雙臂一高一低平衡展開（對齊圖 1 骨架）
        bones.armR.rotation.set(-1.35 * kneeLift, 0, 0.65);
        bones.forearmR.rotation.set(-0.45, 0, -0.15);
        bones.armL.rotation.set(0.32, 0, -1.05);
        bones.forearmL.rotation.set(-0.25, 0, 0.15);

        updateHair(pTime, 0.85 + sub * 0.10, 0.88, 12, 0.10);
        updateCoatFluidity(pTime, 0.70 + sub * 0.14, 0, -0.8, 12, 0.14);

      } else if (pTime < 1.88) {
        // [圖 2 骨架：雙腿筆直併攏、刃尖對齊的尖刺狀斜向飛踢] 1.55 ~ 1.88
        const sub = (pTime - 1.55) / 0.33;
        const descent = Math.min(1, sub / 0.82);
        pelvis.position.set(0, 3.55 * (1 - descent) + 1.05 * descent, 0);
        pelvis.rotation.set(0.62, 0, 0);
        torso.rotation.set(0.32, 0, 0);

        // 雙腿幾乎完全平行前伸，腳尖緊貼收攏成尖刺狀
        bones.legL.rotation.set(-1.38, 0, -0.015);
        bones.kneeL.rotation.x = 0.0;
        bones.legR.rotation.set(-1.30, 0, 0.015);
        bones.kneeR.rotation.x = 0.08;

        // 雙臂向兩側後方張開（對齊圖 2 骨架）
        bones.armL.rotation.set(-0.65, 0, -1.18);
        bones.forearmL.rotation.set(-0.25, 0, 0.15);
        bones.armR.rotation.set(-0.65, 0, 1.18);
        bones.forearmR.rotation.set(-0.25, 0, -0.15);

        updateHair(pTime, 0.95, 1.25, 16, 0.14);
        updateCoatFluidity(pTime, 0.78, 0, -1.2, 16, 0.18);

      } else if (pTime < 2.08) {
        // [圖 3 骨架：單膝壓低觸地緩衝] 1.88 ~ 2.08
        const sub = (pTime - 1.88) / 0.20;
        const crouch = 1 - sub * 0.35;
        pelvis.position.set(0, 0.84 + sub * 0.18, 0);
        pelvis.rotation.set(0.32 * crouch, 0, 0);
        torso.rotation.set(0.35 * crouch, 0, 0);
        head.rotation.set(-0.22 * crouch, 0, 0);

        // 右腳前踏撐地、左膝向下跪地緩衝
        bones.legR.rotation.set(-1.05 * crouch, 0, 0.12);
        bones.kneeR.rotation.x = 1.25 * crouch;
        bones.legL.rotation.set(0.28 * crouch, 0, -0.10);
        bones.kneeL.rotation.x = 1.45 * crouch;

        bones.armR.rotation.set(0.82 * crouch, 0, 0.35);
        bones.armL.rotation.set(-0.25 * crouch, 0, -0.95);

        updateHair(pTime, 0.58, 0.45, 8, 0.08);
        updateCoatFluidity(pTime, 0.45, 0, -1, 8, 0.10);

      } else {
        // [優雅後跳拉開距離] 2.08 ~ 2.55
        const sub = (pTime - 2.08) / 0.47;
        const arc = Math.sin(sub * Math.PI);
        pelvis.position.set(0, 1.12 + arc * 0.85, 0);
        pelvis.rotation.set(-0.18 * arc, 0.12 * arc, -0.08 * arc);
        torso.rotation.set(-0.22 * arc, -0.10 * arc, 0.05 * arc);
        bones.armL.rotation.set(-0.95 * arc, 0, -1.15 * arc);
        bones.forearmL.rotation.set(-0.35 * arc, 0, 0.25 * arc);
        bones.armR.rotation.set(-0.95 * arc, 0, 1.15 * arc);
        bones.forearmR.rotation.set(-0.35 * arc, 0, -0.25 * arc);
        bones.legR.rotation.set(-0.92 * arc, 0, 0.06);
        bones.kneeR.rotation.x = 1.15 * arc;
        bones.legL.rotation.set(0.45 * arc, 0, -0.06);
        bones.kneeL.rotation.x = 0.15 * arc;
        updateHair(pTime, 0.82, 0.65, 11, 0.10);
        updateCoatFluidity(pTime, 0.72 * arc, 0, -0.8, 11, 0.14);
      }

    } else if (state === 'skillE_follow') {
      // [灼燒臟腑・二段派生：雙重踏舞・連段派生]
      // 0.00 ~ 0.56: 凌空躍起 540° 空中迴旋雙刃斬
      // 0.56 ~ 0.80: 急墜戰斧式下劈重斬（觸發水波衝擊波）
      // 0.80 ~ 1.00: 輕盈單膝壓低落地收招
      const asc3CrystalMat = glbRigs[3] ? glbRigs[3].asc3CrystalMat : null;
      if (progress < 0.56) {
        const sub = progress / 0.56;
        const arc = Math.sin(sub * Math.PI * 0.85);
        pelvis.position.set(0, 1.18 + arc * 1.48, 0);
        pelvis.rotation.order = 'YXZ';
        pelvis.rotation.set(0.24, sub * Math.PI * 3.0, -0.22 * Math.sin(sub * Math.PI));
        torso.rotation.set(0.16, 0.18, 0.10);
        head.rotation.set(-0.12, -0.10, 0);

        // 雙刃剪刀腳凌空掃擊姿態
        bones.legR.rotation.set(-1.32, 0, 0.52);
        bones.kneeR.rotation.x = 0.08;
        bones.legL.rotation.set(0.42, 0, -0.46);
        bones.kneeL.rotation.x = 0.38;

        // 雙臂大幅舒展保持芭蕾空中旋轉軸線
        bones.armL.rotation.set(-0.55, 0, -1.35);
        bones.forearmL.rotation.set(-0.25, 0, 0.18);
        bones.armR.rotation.set(-0.55, 0, 1.35);
        bones.forearmR.rotation.set(-0.25, 0, -0.18);

        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(0x38bdf8);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(0x00f0ff);
            tips.edgeGlowMat.emissiveIntensity = 3.6;
          }
        }
        if (asc3CrystalMat && currentDissolveRatio <= 0.01) {
          asc3CrystalMat.emissive.setHex(0x00f0ff);
          asc3CrystalMat.emissiveIntensity = 1.65;
        }
        updateHair(t, 0.94, 0.92, 18, 0.14);
        updateCoatFluidity(t, 0.78, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 18, 0.18);

      } else if (progress < 0.80) {
        const sub = (progress - 0.56) / 0.24;
        const slamEase = sub * sub;
        pelvis.position.set(0, 2.38 * (1 - slamEase) + 0.96 * slamEase, 0);
        pelvis.rotation.order = 'YXZ';
        pelvis.rotation.set(0.68 * slamEase - 0.18 * (1 - slamEase), 0, 0);
        torso.rotation.set(0.42 * slamEase, 0, 0);
        head.rotation.set(-0.24, 0, 0);

        // 右腳刃高舉過頂並全力垂直下劈
        bones.legR.rotation.set(-2.05 * (1 - slamEase) + (-0.95) * slamEase, 0, 0.08);
        bones.kneeR.rotation.x = 0.06;
        bones.legL.rotation.set(0.32, 0, -0.14);
        bones.kneeL.rotation.x = 0.72 * slamEase;

        bones.armL.rotation.set(-1.05 * (1 - slamEase) + 0.65 * slamEase, 0, -1.12);
        bones.armR.rotation.set(-1.05 * (1 - slamEase) + 0.65 * slamEase, 0, 1.12);

        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(0xe0f2fe);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(0x38bdf8);
            tips.edgeGlowMat.emissiveIntensity = 5.0;
          }
        }
        if (asc3CrystalMat && currentDissolveRatio <= 0.01) {
          asc3CrystalMat.emissive.setHex(0x38bdf8);
          asc3CrystalMat.emissiveIntensity = 2.15;
        }
        updateHair(t, 0.96, 1.18, 16, 0.14);
        updateCoatFluidity(t, 0.82, 0, -1.2, 16, 0.18);

      } else {
        const sub = (progress - 0.80) / 0.20;
        const recover = 1 - sub;
        pelvis.position.set(0, 0.96 + sub * 0.20, 0);
        pelvis.rotation.order = 'YXZ';
        pelvis.rotation.set(0.30 * recover, 0, 0);
        torso.rotation.set(0.28 * recover, 0, 0);
        head.rotation.set(-0.14 * recover, 0, 0);

        bones.legR.rotation.set(-0.78 * recover, 0, 0.10 * recover);
        bones.kneeR.rotation.x = 0.95 * recover;
        bones.legL.rotation.set(0.22 * recover, 0, -0.08 * recover);
        bones.kneeL.rotation.x = 0.85 * recover;

        bones.armL.rotation.set(0.35 * recover, 0, -0.85 * recover);
        bones.armR.rotation.set(0.35 * recover, 0, 0.85 * recover);

        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(0x80f4ff);
          if (tips.edgeGlowMat.emissive) tips.edgeGlowMat.emissiveIntensity = 0;
        }
        if (asc3CrystalMat && currentDissolveRatio <= 0.01) {
          asc3CrystalMat.emissive.setHex(0x0284c7);
          asc3CrystalMat.emissiveIntensity = 0.28;
        }
        updateHair(t, 0.56, 0.42, 9, 0.08);
        updateCoatFluidity(t, 0.42 * recover + 0.12, 0, -1, 9, 0.10);
      }

    } else if (state === 'skillE_follow_asc1') {
      // [靈基 1 專屬 E 二段派生：凌空躍頂・交替重踩] 總長 1.48 秒
      // 0.00 ~ 0.24: 前空翻躍上目標頭頂高空
      // 0.24 ~ 0.88: 空中快速 4 次左右刀刃高跟交替垂直連環重踩（每下 0.16s）
      // 0.88 ~ 1.08: 高空微頓蓄力
      // 1.08 ~ 1.28: 雙足垂直下墜重踏衝擊波落地
      // 1.28 ~ 1.48: 單膝壓低緩衝恢復站姿
      const totalDur = 1.48;
      const pTime = progress * totalDur;

      if (pTime < 0.24) {
        const sub = pTime / 0.24;
        pelvis.position.set(0, 1.15 + Math.sin(sub * Math.PI * 0.5) * 1.72, 0);
        pelvis.rotation.set(sub * Math.PI * 2, 0, 0);
        torso.rotation.set(0.28, 0, 0);
        bones.legR.rotation.set(-0.95, 0, 0.08);
        bones.kneeR.rotation.x = 1.15;
        bones.legL.rotation.set(-0.75, 0, -0.08);
        bones.kneeL.rotation.x = 1.05;
        bones.armL.rotation.set(0.45, 0, -0.85);
        bones.armR.rotation.set(0.45, 0, 0.85);
        updateHair(t, 0.88, 1.08, 16, 0.12);
        updateCoatFluidity(t, 0.72, 0, -1, 16, 0.16);

      } else if (pTime < 0.88) {
        const localT = pTime - 0.24;
        const stepIdx = Math.min(3, Math.floor(localT / 0.16));
        const sub = (localT % 0.16) / 0.16;
        const thrust = Math.sin(sub * Math.PI);
        const rightStomp = (stepIdx % 2 === 0);

        pelvis.position.set(0, 2.75 - thrust * 0.56, 0);
        pelvis.rotation.set(0.18 + thrust * 0.14, rightStomp ? -0.18 : 0.18, rightStomp ? -0.08 : 0.08);
        torso.rotation.set(0.24, rightStomp ? 0.16 : -0.16, 0);
        head.rotation.set(0.32, 0, 0);

        if (rightStomp) {
          // 右刃足如利矛垂直下踩，左膝高收蓄力
          bones.legR.rotation.set(0.14 * thrust - 0.10, 0, 0.04);
          bones.kneeR.rotation.x = 0.03;
          bones.legL.rotation.set(-1.28, 0, -0.12);
          bones.kneeL.rotation.x = 1.48;
        } else {
          // 左刃足垂直下踩，右膝高收蓄力
          bones.legL.rotation.set(0.14 * thrust - 0.10, 0, -0.04);
          bones.kneeL.rotation.x = 0.03;
          bones.legR.rotation.set(-1.28, 0, 0.12);
          bones.kneeR.rotation.x = 1.48;
        }

        bones.armL.rotation.set(-0.35, 0, -1.25 - thrust * 0.18);
        bones.forearmL.rotation.set(-0.25, 0, 0.15);
        bones.armR.rotation.set(-0.35, 0, 1.25 + thrust * 0.18);
        bones.forearmR.rotation.set(-0.25, 0, -0.15);

        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(rightStomp ? 0x38bdf8 : 0xc084fc);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(rightStomp ? 0x6366f1 : 0xa855f7);
            tips.edgeGlowMat.emissiveIntensity = 3.2 + thrust * 2.0;
          }
        }
        updateHair(t, 0.94, 0.85, 18, 0.12);
        updateCoatFluidity(t, 0.78, 0, -0.8, 18, 0.16);

      } else if (pTime < 1.08) {
        // 高空微頓蓄力：雙膝收攏抬升，雙刃高蓄能量
        const sub = (pTime - 0.88) / 0.20;
        pelvis.position.set(0, 2.75 + Math.sin(sub * Math.PI * 0.5) * 0.48, 0);
        pelvis.rotation.set(-0.18 * sub, 0, 0);
        torso.rotation.set(-0.14 * sub, 0, 0);
        head.rotation.set(0.36, 0, 0);
        bones.legR.rotation.set(-1.35 * sub - 0.25, 0, 0.06);
        bones.kneeR.rotation.x = 1.52 * sub + 0.25;
        bones.legL.rotation.set(-1.35 * sub - 0.25, 0, -0.06);
        bones.kneeL.rotation.x = 1.52 * sub + 0.25;
        bones.armL.rotation.set(-1.35 * sub, 0, -1.05);
        bones.armR.rotation.set(-1.35 * sub, 0, 1.05);
        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(0xe0e7ff);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(0x818cf8);
            tips.edgeGlowMat.emissiveIntensity = 4.6;
          }
        }
        updateHair(t, 0.96, 0.92, 16, 0.10);
        updateCoatFluidity(t, 0.85, 0, -0.6, 16, 0.16);

      } else if (pTime < 1.28) {
        // 雙足併攏垂直下墜重踏衝擊波！
        const sub = (pTime - 1.08) / 0.20;
        const drop = sub * sub;
        pelvis.position.set(0, 3.23 * (1 - drop) + 0.94 * drop, 0);
        pelvis.rotation.set(0.36 * drop, 0, 0);
        torso.rotation.set(0.28 * drop, 0, 0);
        head.rotation.set(0.24 * (1 - drop) - 0.16 * drop, 0, 0);
        bones.legR.rotation.set(0.08, 0, 0.03);
        bones.kneeR.rotation.x = 0.03;
        bones.legL.rotation.set(0.08, 0, -0.03);
        bones.kneeL.rotation.x = 0.03;
        bones.armL.rotation.set(-0.65, 0, -1.42);
        bones.armR.rotation.set(-0.65, 0, 1.42);
        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(0xffffff);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(0x6366f1);
            tips.edgeGlowMat.emissiveIntensity = 5.4;
          }
        }
        updateHair(t, 0.98, 1.25, 18, 0.14);
        updateCoatFluidity(t, 0.88, 0, -1.2, 18, 0.18);

      } else {
        // 落地緩衝收招
        const sub = (pTime - 1.28) / 0.20;
        const rec = 1 - sub;
        pelvis.position.set(0, 0.94 + sub * 0.21, 0);
        pelvis.rotation.set(0.32 * rec, 0, 0);
        torso.rotation.set(0.28 * rec, 0, 0);
        head.rotation.set(-0.18 * rec, 0, 0);
        bones.legR.rotation.set(-0.68 * rec, 0, 0.08 * rec);
        bones.kneeR.rotation.x = 0.92 * rec;
        bones.legL.rotation.set(0.22 * rec, 0, -0.08 * rec);
        bones.kneeL.rotation.x = 0.78 * rec;
        bones.armL.rotation.set(0.32 * rec, 0, -0.95 * rec);
        bones.armR.rotation.set(0.32 * rec, 0, 0.95 * rec);
        if (tips.edgeGlowMat) {
          tips.edgeGlowMat.color.setHex(0x80f4ff);
          if (tips.edgeGlowMat.emissive) tips.edgeGlowMat.emissiveIntensity = 0;
        }
        updateHair(t, 0.58 * rec + 0.24, 0.45 * rec + 0.20, 9, 0.08);
        updateCoatFluidity(t, 0.45 * rec + 0.08, 0, -1, 9, 0.10);
      }

    } else if (state === 'skillR') {
      // [黑天鵝迴旋] 雙腳收攏旋轉 -> 雙手逐步往頭頂舉高 -> Ending Pose 橫向張開雙手
      if (progress < 0.80) {
        const sub = progress / 0.80;
        const riseY = Math.sin(sub * Math.PI) * 0.35;
        pelvis.position.set(0, 1.18 + riseY, 0);
        // 高速自轉，身體微微前傾展現芭蕾離心力
        pelvis.rotation.set(0.08, sub * Math.PI * 10, -0.06);
        torso.rotation.set(0.05, 0, 0);

        // 雙腳收攏站姿（右腳略微前屈展現膝刺，左腳筆直支撐，z 軸緊貼）
        bones.legL.rotation.set(0.04, 0, -0.02);
        bones.kneeL.rotation.x = 0.05;
        bones.legR.rotation.set(-0.22 * (1 - sub * 0.4), 0, 0.03);
        bones.kneeR.rotation.x = 0.28 * (1 - sub * 0.3);

        // 雙手從胸側「逐步往頭頂舉高」（對齊圖 1 階段 01 -> 04）
        const armRaise = sub;
        bones.armL.rotation.set(-armRaise * 2.45, 0, -0.55 - (1 - armRaise) * 0.45);
        bones.forearmL.rotation.set(-0.35 * (1 - armRaise * 0.5), 0, 0.15);
        bones.armR.rotation.set(-armRaise * 2.45, 0, 0.55 + (1 - armRaise) * 0.45);
        bones.forearmR.rotation.set(-0.35 * (1 - armRaise * 0.5), 0, -0.15);

        updateHair(t, 0.88, 0.72, 18, 0.12);
        updateCoatFluidity(t, 0.72 + sub * 0.12, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 16, 0.16);
      } else {
        // [Ending Pose]（對齊圖 2、圖 3）：定格正面、雙臂橫向優雅張開、雙腳收攏微屈
        const sub = (progress - 0.80) / 0.20;
        const ease = Math.min(1, sub / 0.35);
        pelvis.position.set(0, 1.18 + Math.sin(sub * Math.PI) * 0.12, 0);
        pelvis.rotation.set(-0.08 * ease, 0, -0.08 * ease);
        torso.rotation.set(-0.10 * ease, 0, 0.06 * ease);
        head.rotation.set(0.08 * ease, 0, 0);

        // 雙腳維持收攏優雅站姿
        bones.legR.rotation.set(-0.28 * ease, 0, 0.04);
        bones.kneeR.rotation.x = 0.35 * ease;
        bones.legL.rotation.set(0.12 * ease, 0, -0.04);
        bones.kneeL.rotation.x = 0.08 * ease;

        // 雙手由頭頂「橫向張開」定格
        bones.armL.rotation.set(-0.25 * ease, 0, -1.48 * ease);
        bones.forearmL.rotation.set(-0.15, 0, 0.10);
        bones.armR.rotation.set(-0.25 * ease, 0, 1.48 * ease);
        bones.forearmR.rotation.set(-0.15, 0, -0.10);

        updateHair(t, 0.92, 0.55, 10, 0.08);
        updateCoatFluidity(t, 0.65, 0, -1, 10, 0.12);
      }

    } else if (state === 'skillF') {
      pelvis.position.set(0, 1.22, 0);
      pelvis.rotation.y = progress * Math.PI * 4;
      bones.armL.rotation.set(-1.35, 0, -0.65);
      bones.forearmL.rotation.set(-0.55, 0, 0.35);
      bones.armR.rotation.set(-1.35, 0, 0.65);
      bones.forearmR.rotation.set(-0.55, 0, -0.35);
      bones.legR.rotation.set(-0.75, 0.45, 0.35);
      bones.kneeR.rotation.x = 1.35;
      updateHair(t, 0.68, 0.48, 10, 0.10);
      updateCoatFluidity(t, 0.46, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 10, 0.12);

    } else if (state === 'npMeltout') {
      if (progress < 0.14) {
        pelvis.position.set(0, 0.78 + Math.sin(t * 14) * 0.012, 0);
        pelvis.rotation.set(0.46, -0.32, 0);
        torso.rotation.set(0.22, 0.32, 0);
        head.rotation.set(-0.52, 0, 0);
        bones.legR.rotation.set(-1.32, 0, 0.08);
        bones.kneeR.rotation.x = 1.62;
        bones.legL.rotation.set(0.88, 0, -0.08);
        bones.kneeL.rotation.x = 0.25;
        bones.armL.rotation.set(1.05, 0, -0.58);
        bones.armR.rotation.set(1.05, 0, 0.58);
        updateHair(t, 0.52, 0.65, 8, 0.08);
        updateCoatFluidity(t, 0.32, 0, -1, 8, 0.10);

      } else if (progress < 0.30) {
        pelvis.position.set(0, 0.96, 0);
        pelvis.rotation.set(0.56, 0.24, -0.14);
        torso.rotation.set(0.14, -0.24, 0);
        head.rotation.set(-0.48, 0, 0);
        bones.legR.rotation.set(-1.56, 0, 0.06);
        bones.kneeR.rotation.x = 0.04;
        bones.legL.rotation.set(0.95, 0, -0.12);
        bones.kneeL.rotation.x = 0.35;
        bones.armL.rotation.set(0.85, 0, -0.95);
        bones.armR.rotation.set(-0.45, 0, 0.85);
        updateHair(t, 0.75, 1.05, 16, 0.08);
        updateCoatFluidity(t, 0.55, 0, -1, 14, 0.14);

      } else if (progress < 0.46) {
        pelvis.position.set(0, 1.18, 0);
        pelvis.rotation.set(-0.22, -0.34, 0.16);
        torso.rotation.set(-0.14, 0.34, 0);
        head.rotation.set(0.12, 0, 0);
        bones.legR.rotation.set(-1.68, 0, 0.14);
        bones.kneeR.rotation.x = 1.56;
        bones.legL.rotation.set(0.48, 0, -0.12);
        bones.kneeL.rotation.x = 0.28;
        bones.armL.rotation.set(-0.65, 0, -1.1);
        bones.armR.rotation.set(0.55, 0, 1.1);
        updateHair(t, 0.72, 0.95, 16, 0.08);
        updateCoatFluidity(t, 0.52, 0, -1, 14, 0.14);

      } else if (progress < 0.76) {
        const subP = (progress - 0.46) / 0.30;
        if (subP < 0.78) {
          // 漩渦前期貼地迴旋踢 → 中後期沿水龍捲螺旋盤旋上升
          const spinLaps = subP < 0.15
            ? (subP / 0.15) * Math.PI * 5.0
            : Math.PI * 5.0 + ((subP - 0.15) / 0.63) * Math.PI * 13.0;
          pelvis.position.set(0, 1.12 + Math.sin(subP * Math.PI) * 0.25, 0);
          pelvis.rotation.set(0.24, -spinLaps, 0.24);
          torso.rotation.set(-0.12, -0.18, 0.16);
          head.rotation.set(0.10, 0.12, -0.14);
          bones.legR.rotation.set(-1.52, 0, 0.54);
          bones.kneeR.rotation.x = 0.06;
          bones.legL.rotation.set(0.52, 0, -0.22);
          bones.kneeL.rotation.x = 0.24;
          bones.armL.rotation.set(0.22, 0, -1.36);
          bones.armR.rotation.set(0.22, 0, 1.36);
          updateHair(t, 0.94, 0.82, 18, 0.10);
          updateCoatFluidity(t, 0.72, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 18, 0.18);
        } else {
          // 漩渦頂端躍出 → 空中優雅收勢旋轉（結束旋轉）→ 平滑下落著地緩衝
          const landT = (subP - 0.78) / 0.22;
          if (landT < 0.48) {
            const airT = landT / 0.48;
            const airEase = 1 - Math.pow(1 - airT, 2.2);
            pelvis.position.set(0, 1.18 + Math.sin(airT * Math.PI) * 0.14, 0);
            pelvis.rotation.set(-0.14 * (1 - airT), -airEase * Math.PI * 2, 0.12 * (1 - airT));
            torso.rotation.set(-0.16 * (1 - airT), 0.22 * (1 - airT), -0.08 * (1 - airT));
            head.rotation.set(0.14 * (1 - airT), 0, 0);
            bones.legR.rotation.set(-0.85 * (1 - airT * 0.5), 0, 0.26 * (1 - airT * 0.4));
            bones.kneeR.rotation.x = 1.15 - airT * 0.45;
            bones.legL.rotation.set(0.45 * (1 - airT * 0.5), 0, -0.14);
            bones.kneeL.rotation.x = 0.28 + airT * 0.35;
            bones.armL.rotation.set(-0.28, 0, -1.24 + airT * 0.32);
            bones.armR.rotation.set(-0.28, 0, 1.24 - airT * 0.32);
            updateHair(t, 0.88, 0.72, 14, 0.10);
            updateCoatFluidity(t, 0.62, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 14, 0.14);
          } else {
            const decT = (landT - 0.48) / 0.52;
            const crouch = decT * decT;
            pelvis.position.set(0, 1.16 - crouch * 0.34, 0);
            pelvis.rotation.set(0.32 * crouch, 0.48 * crouch, 0);
            torso.rotation.set(0.18 * crouch, -0.48 * crouch, 0);
            head.rotation.set(-0.32 * crouch, 0.25 * crouch, 0);
            bones.legL.rotation.set(-0.98 * crouch, 0, -0.22 * crouch);
            bones.kneeL.rotation.x = 0.24 + crouch * 1.14;
            bones.legR.rotation.set(-0.68 * crouch, 0, 0.25 * crouch);
            bones.kneeR.rotation.x = 0.22 + crouch * 0.96;
            bones.armR.rotation.set(0.75 * crouch, 0, 0.92 - crouch * 0.27);
            bones.armL.rotation.set(-0.65 * crouch, -0.4 * crouch, -0.92 + crouch * 0.47);
            updateHair(t, 0.65 - crouch * 0.18, 0.55, 11, 0.08);
            updateCoatFluidity(t, 0.42 - crouch * 0.20, 0, -1, 11, 0.10);
          }
        }

      } else if (progress < 0.87) {
        const subP = (progress - 0.76) / 0.11;
        pelvis.position.set(0, 0.82 + Math.sin(t * 20) * 0.015, 0);
        pelvis.rotation.set(0.32, 0.48, 0);
        torso.rotation.set(0.18, -0.48, 0);
        head.rotation.set(-0.32, 0.25, 0);
        bones.legL.rotation.set(-0.98, 0, -0.22);
        bones.kneeL.rotation.x = 1.38;
        bones.legR.rotation.set(-0.68, 0, 0.25);
        bones.kneeR.rotation.x = 1.18;
        bones.armR.rotation.set(0.75, 0, 0.65);
        bones.armL.rotation.set(-0.65, -0.4, -0.45);
        updateHair(t, 0.48, 0.42, 10, 0.08);
        updateCoatFluidity(t, 0.22, 0.4 * subP, -0.9, 10, 0.08);

      } else {
        // 終結技：順時針 360° 迴旋蓄勢（rotation.y 遞減負向）→ 左腳（+X 側 thigh_l / legR）筆直高抬面向攝影機定格！
        const subP = (progress - 0.87) / 0.13;
        if (subP < 0.28) {
          const spinT = subP / 0.28;
          const easeSpin = 1 - Math.pow(1 - spinT, 2.2);
          pelvis.position.set(0, 0.92 + Math.sin(spinT * Math.PI) * 0.28, 0);
          // 順時針旋轉（俯視順時針 = rotation.y 負值遞減：0 -> -2π）
          pelvis.rotation.set(0.18 * (1 - spinT), -easeSpin * Math.PI * 2, 0.14 * spinT);
          torso.rotation.set(0.12 * (1 - spinT), 0.35 * Math.sin(spinT * Math.PI), 0.10 * spinT);
          head.rotation.set(-0.18 * (1 - spinT), -0.22 * (1 - spinT), -0.14 * spinT);

          // 左腳（bones.legR -> GLB thigh_l）芭蕾 Passe 提膝蓄力，右腳（bones.legL -> thigh_r）單足軸心順時針旋轉
          bones.legR.rotation.set(-1.18, 0, 0.38);
          bones.kneeR.rotation.x = 1.52;
          bones.legL.rotation.set(0.14, 0, -0.16);
          bones.kneeL.rotation.x = 0.16;

          bones.armR.rotation.set(0.35, 0.55, 0.92);
          bones.forearmR.rotation.set(-0.85, 0, -0.32);
          bones.armL.rotation.set(0.35, -0.55, -0.92);
          bones.forearmL.rotation.set(-0.85, 0, 0.32);

          updateHair(t, 0.95, 0.88, 20, 0.10);
          updateCoatFluidity(t, 0.68, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 18, 0.18);
        } else {
          const extRaw = Math.min(1, (subP - 0.28) / 0.16);
          const ext = 1 - Math.pow(1 - extRaw, 3);

          pelvis.position.set(0, 1.24 + Math.sin(ext * Math.PI * 0.5) * 0.12, 0);
          // 終結定格朝向往攝影機方向微轉 +30°（rotation.y: -0.34 -> +0.18，+Math.PI/6），讓胸口與臉龐正對鏡頭露出眼神
          pelvis.rotation.set(-0.18 * ext, 0.18 * ext, 0.38 * ext);

          // 稍微抬起下巴並轉向鏡頭，避免領口遮擋臉部
          torso.rotation.set(-0.20 * ext, 0.26 * ext, 0.28 * ext);
          head.rotation.set(0.08 * ext, 0.34 * ext, -0.32 * ext);

          // 左腳（bones.legR -> GLB thigh_l / foot_l）筆直高抬並向前微扣，維持腳尖刀刃與鞋跟直指攝影機！
          bones.legR.rotation.set(-0.24 * ext, -0.60 * ext, 1.54 * ext);
          bones.kneeR.rotation.x = 0.0;

          // 右腳（bones.legL -> GLB thigh_r）挺直支撐地面
          bones.legL.rotation.set(0.12 * ext, -0.08 * ext, -0.36 * ext);
          bones.kneeL.rotation.x = 0.04;

          // 雙臂優雅向外展開壓低（避免袖口與手臂擋住臉部與視線）
          bones.armL.rotation.set(0.18 * ext, 0.25 * ext, -1.05 * ext);
          bones.forearmL.rotation.set(-0.32 * ext, 0, 0.25 * ext);
          bones.armR.rotation.set(0.32 * ext, -0.22 * ext, 0.68 * ext);
          bones.forearmR.rotation.set(-0.22 * ext, 0, -0.18 * ext);

          updateHair(t, 0.96, 0.85, 15, 0.09);
          updateCoatFluidity(t, 0.55 * ext, 0.82, -0.58, 13, 0.15);
        }
      }
    }

    syncGlbPoseFromProcedural();
    updateFacialExpressions(dt, state, progress);
    updateAfterimages(dt);
  }

  return { root, bones: exportedBones, tips, updateAnimation, setAscension, setDissolveEffect, setHitFlash, spawnAfterimage };
}