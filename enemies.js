// =========================================================================
// [MODULE: ENEMIES & BOSS v28] 難度分級AI + 紅光前搖預警 + 小怪霧氣消散 + 魔神柱紫霧退場
// =========================================================================
import * as THREE from 'three';
import { CONFIG, SoundFX, showBanner, setBossMusicMode, getDifficultyConfig } from './config_audio.js';
import {
  scene, sharedMaterials, hash2D, isCellWalkable, isCorridorRampCell,
  isPositionClearOfObstacles, getGroundHeightAt, getPlayerPlatformStageId, getActiveStageId,
  lockCurrentPlatformAndRetirePrevious, unlockNextStageBridgeAndPlatform,
  moveEntitySafely, spawnSakuraShardAt, clearSakuraShards,
  createTaperedRibbonGeometry, spawnSlashWave, spawnShockwave, spawnSparks,
  spawnCrossGlint, spawnSlamImpactVFX, spawnBlackHoleField, clearBlackHoles,
  spawnShapeshifterRibbonCage, spawnDemonOrb, spawnDemonEyeBeam,
  spawnDenseMistCloud
} from './world_vfx.js';

export const floorState = {
  floor: 1,
  shardsCollected: 0,
  targetShards: 4,
  stageKills: 0,
  killsNeededForShard: 3,
  shardSpawnedInStage: false,
  awaitingBridgeTraversal: false,
  awaitingMidBossDefeat: false,
  lockedStageId: 0,
  explorationWalked: 0,
  explorationNeeded: 24,
  stageEnemiesUnlocked: false,
  shardRespawnKillsNeeded: 0,
  bossSpawned: false,
  bossDefeated: false,
  exitPortalPos: null
};

export const enemies = [];

function createEnemyToonGradient() {
  const colors = new Uint8Array([
    125, 130, 155, 255,
    205, 212, 230, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

const sharedToonGradient = createEnemyToonGradient();

function attachEnemyOutline(mesh, thickness = 0.016, colorHex = 0x090712) {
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

function createSmokeTexture(rgbStr = '190, 35, 78') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${rgbStr}, 0.65)`);
  grad.addColorStop(0.45, `rgba(${rgbStr}, 0.28)`);
  grad.addColorStop(1.0, 'rgba(20, 6, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAuraSmokeEmitter(rgbStr = '255, 140, 0') {
  const smokeCount = 48;
  const smokeGeo = new THREE.BufferGeometry();
  const smokePositions = new Float32Array(smokeCount * 3);
  const smokeMeta = [];
  for (let s = 0; s < smokeCount; s++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.85 + Math.random() * 1.15;
    const h = Math.random() * 2.6;
    smokePositions[s * 3] = Math.cos(ang) * rad;
    smokePositions[s * 3 + 1] = h;
    smokePositions[s * 3 + 2] = Math.sin(ang) * rad;
    smokeMeta.push({ ang, rad, speed: 0.6 + Math.random() * 0.8, rise: 0.6 + Math.random() * 0.9 });
  }
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
  const points = new THREE.Points(
    smokeGeo,
    new THREE.PointsMaterial({
      map: createSmokeTexture(rgbStr),
      size: 1.8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  return { points, smokeMeta };
}

export const exitPortalGroup = new THREE.Group();
exitPortalGroup.visible = false;
scene.add(exitPortalGroup);

const pPostL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.4, 0.32), sharedMaterials.redGate);
pPostL.position.set(-1.9, 2.2, 0);
const pPostR = pPostL.clone();
pPostR.position.set(1.9, 2.2, 0);
const pBeam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 0.32), sharedMaterials.redGate);
pBeam.position.set(0, 4.4, 0);

const portalCurtain = new THREE.Mesh(
  new THREE.PlaneGeometry(3.4, 4.1),
  new THREE.MeshBasicMaterial({ color: 0x5ce1e6, side: THREE.DoubleSide, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending })
);
portalCurtain.position.set(0, 2.1, 0);

export const portalRing = new THREE.Mesh(
  new THREE.RingGeometry(1.2, 2.3, 32),
  new THREE.MeshBasicMaterial({ color: 0xffd54f, side: THREE.DoubleSide, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
);
portalRing.rotation.x = -Math.PI / 2;
portalRing.position.y = 0.15;
exitPortalGroup.add(pPostL, pPostR, pBeam, portalCurtain, portalRing);

const bossWarningGroup = new THREE.Group();
scene.add(bossWarningGroup);

export function clearBossWarnings() {
  while (bossWarningGroup.children.length > 0) {
    bossWarningGroup.remove(bossWarningGroup.children[0]);
  }
}

// =========================================================================
// 1. 吞噬者系列（Eater）
// =========================================================================
const EATER_VARIANTS = [
  { type: 'TYPE I',   trimHex: '#FF7B00', glowHex: '#FFC300', trim: 0xff7b00, glow: 0xffc300, rgb: '255, 123, 0' },
  { type: 'TYPE II',  trimHex: '#00B4D8', glowHex: '#90E0EF', trim: 0x00b4d8, glow: 0x90e0ef, rgb: '0, 180, 216' },
  { type: 'TYPE III', trimHex: '#E11D48', glowHex: '#FF70A6', trim: 0xe11d48, glow: 0xff70a6, rgb: '225, 29, 72' },
  { type: 'TYPE X',   trimHex: '#AACC00', glowHex: '#EEF95C', trim: 0xaacc00, glow: 0xeef95c, rgb: '170, 204, 0' }
];

function createEaterArmorTexture(trimHex, glowHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#161722');
  grad.addColorStop(0.5, '#252838');
  grad.addColorStop(1, '#11121A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#090A0F';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 240);

  ctx.strokeStyle = trimHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(16, 42); ctx.lineTo(128, 42); ctx.lineTo(162, 78); ctx.lineTo(240, 78);
  ctx.moveTo(16, 158); ctx.lineTo(106, 158); ctx.lineTo(140, 124); ctx.lineTo(240, 124);
  ctx.stroke();

  ctx.strokeStyle = glowHex;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(64, 210, 16, 0, Math.PI * 2);
  ctx.arc(192, 210, 16, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createEaterModel(isMidBoss = false) {
  const variant = EATER_VARIANTS[Math.floor(Math.random() * EATER_VARIANTS.length)];
  const group = new THREE.Group();
  group.scale.setScalar(isMidBoss ? 2.15 : 1.5);

  const armorTex = createEaterArmorTexture(variant.trimHex, variant.glowHex);
  const bodyMat = new THREE.MeshToonMaterial({ map: armorTex, gradientMap: sharedToonGradient });
  const plateMat = new THREE.MeshToonMaterial({ color: 0x1c1e2b, gradientMap: sharedToonGradient });
  const trimMat = new THREE.MeshBasicMaterial({ color: variant.trim });
  const grilleMat = new THREE.MeshBasicMaterial({ color: variant.glow });

  let smokeAura = null;
  if (isMidBoss) {
    smokeAura = createAuraSmokeEmitter(variant.rgb);
    group.add(smokeAura.points);
  }

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.88;
  group.add(bodyGroup);

  const torsoShape = new THREE.Shape();
  torsoShape.moveTo(-0.66, -0.14);
  torsoShape.quadraticCurveTo(-0.68, 0.22, -0.44, 0.26);
  torsoShape.bezierCurveTo(-0.24, 0.28, -0.14, 0.04, 0.06, 0.14);
  torsoShape.bezierCurveTo(0.24, 0.24, 0.34, 0.44, 0.54, 0.38);
  torsoShape.quadraticCurveTo(0.66, 0.16, 0.56, -0.18);
  torsoShape.quadraticCurveTo(0.05, -0.26, -0.66, -0.14);

  const torsoDepth = 0.52;
  const torsoGeo = new THREE.ExtrudeGeometry(torsoShape, {
    depth: torsoDepth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 16
  });
  torsoGeo.translate(0, 0, -torsoDepth / 2);

  const torsoMesh = new THREE.Mesh(torsoGeo, bodyMat);
  torsoMesh.rotation.y = -Math.PI / 2;
  torsoMesh.castShadow = true;
  attachEnemyOutline(torsoMesh, 0.016);
  bodyGroup.add(torsoMesh);

  const spineGlow = new THREE.Mesh(
    createTaperedRibbonGeometry([
      new THREE.Vector3(0, 0.26, -0.52),
      new THREE.Vector3(0, 0.16, -0.22),
      new THREE.Vector3(0, 0.19,  0.06),
      new THREE.Vector3(0, 0.43,  0.38),
      new THREE.Vector3(0, 0.36,  0.56)
    ], 0.045, 0.035, 16, 8, 1.4, 0.35),
    trimMat
  );
  bodyGroup.add(spineGlow);

  function buildArticulatedLeg(lx, ly, lz) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(lx, ly, lz);
    bodyGroup.add(hipPivot);

    const hipCap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.22, 12), plateMat);
    hipCap.rotation.z = Math.PI / 2;
    attachEnemyOutline(hipCap, 0.014);
    hipPivot.add(hipCap);

    const hipRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 16), trimMat);
    hipRing.rotation.y = Math.PI / 2;
    hipRing.position.x = lx > 0 ? 0.115 : -0.115;
    hipPivot.add(hipRing);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.38, 0.22), bodyMat);
    thigh.position.set(0, -0.18, 0.03);
    thigh.rotation.x = -0.24;
    thigh.castShadow = true;
    attachEnemyOutline(thigh, 0.014);
    hipPivot.add(thigh);

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.35, 0.08);
    hipPivot.add(shinPivot);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.17), bodyMat);
    shin.position.set(0, -0.21, -0.04);
    shin.rotation.x = 0.22;
    shin.castShadow = true;
    attachEnemyOutline(shin, 0.014);
    shinPivot.add(shin);

    const ankleBand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.19), trimMat);
    ankleBand.position.set(0, -0.34, -0.06);
    shinPivot.add(ankleBand);

    return { hipPivot, shinPivot };
  }

  const legs = [
    buildArticulatedLeg(-0.34, -0.08,  0.34),
    buildArticulatedLeg( 0.34, -0.08,  0.34),
    buildArticulatedLeg(-0.34, -0.10, -0.44),
    buildArticulatedLeg( 0.34, -0.10, -0.44)
  ];

  const tailMesh = new THREE.Mesh(
    createTaperedRibbonGeometry([
      new THREE.Vector3(0, 0.22, -0.64),
      new THREE.Vector3(0, 0.96, -1.12),
      new THREE.Vector3(0, 1.38, -0.42),
      new THREE.Vector3(0, 1.24,  0.16)
    ], 0.062, 0.016, 16, 8, 0.9, 0.9),
    plateMat
  );
  attachEnemyOutline(tailMesh, 0.012);

  const spearTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.36, 4),
    new THREE.MeshToonMaterial({ color: 0xe2e8f0, gradientMap: sharedToonGradient })
  );
  spearTip.rotation.x = Math.PI * 0.58;
  spearTip.position.set(0, 1.22, 0.28);
  attachEnemyOutline(spearTip, 0.012);
  bodyGroup.add(tailMesh, spearTip);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.22, 0.54);
  bodyGroup.add(headGroup);

  const upperJawShape = new THREE.Shape();
  upperJawShape.moveTo(-0.08, -0.06);
  upperJawShape.quadraticCurveTo(-0.05, 0.28, 0.24, 0.26);
  upperJawShape.quadraticCurveTo(0.58, 0.22, 0.68, 0.14);
  upperJawShape.lineTo(0.64, -0.08);
  upperJawShape.closePath();

  const uDepth = 0.58;
  const upperJawGeo = new THREE.ExtrudeGeometry(upperJawShape, {
    depth: uDepth,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3
  });
  upperJawGeo.translate(0, 0, -uDepth / 2);
  const upperJaw = new THREE.Mesh(upperJawGeo, bodyMat);
  upperJaw.rotation.y = -Math.PI / 2;
  upperJaw.castShadow = true;
  attachEnemyOutline(upperJaw, 0.015);
  headGroup.add(upperJaw);

  for (let g = -3; g <= 3; g++) {
    const curveZ = 0.65 - Math.abs(g) * 0.022;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.19, 0.055), grilleMat);
    bar.position.set(g * 0.088, -0.08, curveZ);
    headGroup.add(bar);
  }

  [-1, 1].forEach(side => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), grilleMat);
    eye.position.set(side * 0.34, 0.16, 0.22);
    headGroup.add(eye);

    const hornPts = [
      new THREE.Vector3(side * 0.30,  0.16, 0.12),
      new THREE.Vector3(side * 0.64,  0.22, -0.04),
      new THREE.Vector3(side * 0.86,  0.12, 0.20),
      new THREE.Vector3(side * 0.68, -0.02, 0.62),
      new THREE.Vector3(side * 0.46, -0.08, 0.88)
    ];
    const hornGeo = createTaperedRibbonGeometry(hornPts, 0.135, 0.004, 22, 10, 1.05, 0.82);
    const hornMesh = new THREE.Mesh(hornGeo, plateMat);
    hornMesh.castShadow = true;
    attachEnemyOutline(hornMesh, 0.015);
    headGroup.add(hornMesh);

    [0.28, 0.42].forEach(tVal => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.022, 6, 16), trimMat);
      ring.position.set(side * (0.30 + tVal * 0.75), 0.16 + tVal * 0.12, 0.12 - tVal * 0.32);
      ring.rotation.y = side * 0.55;
      ring.rotation.x = 0.2;
      headGroup.add(ring);
    });
  });

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.08, 0.06);
  headGroup.add(jawPivot);

  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.62), bodyMat);
  lowerJaw.position.set(0, -0.12, 0.28);
  attachEnemyOutline(lowerJaw, 0.014);
  jawPivot.add(lowerJaw);

  for (let g = -3; g <= 3; g++) {
    const curveZ = 0.58 - Math.abs(g) * 0.02;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.15, 0.05), grilleMat);
    bar.position.set(g * 0.085, -0.01, curveZ);
    jawPivot.add(bar);
  }

  return { group, bodyGroup, headGroup, jawPivot, legs, bodyMat, variant, smokeAura };
}

// =========================================================================
// 2. 變形者系列（Shapeshifter）
// =========================================================================
const SHAPESHIFTER_VARIANTS = [
  { type: 'TYPE I',   edgeHex: '#E11D48', trimHex: '#FBBF24', edge: 0xe11d48, trim: 0xfbbf24, dots: 0xff85a1, ooze: 0x9f1239, rgb: '225, 29, 72' },
  { type: 'TYPE II',  edgeHex: '#06B6D4', trimHex: '#EAB308', edge: 0x06b6d4, trim: 0xeab308, dots: 0xfef08a, ooze: 0x0e7490, rgb: '6, 182, 212' },
  { type: 'TYPE III', edgeHex: '#3B82F6', trimHex: '#EC4899', edge: 0x3b82f6, trim: 0xec4899, dots: 0xf472b6, ooze: 0x1d4ed8, rgb: '168, 85, 247' }
];

function createShapeshifterBodyTexture(edgeHex, trimHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#0B0810');
  grad.addColorStop(0.52, '#1A1024');
  grad.addColorStop(1.0, edgeHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 8; i++) {
    const x = (i + 0.5) * 32;
    const foldGrad = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
    foldGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
    foldGrad.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    foldGrad.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(x - 16, 50, 32, 206);

    ctx.strokeStyle = i % 2 === 0 ? trimHex : edgeHex;
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(x, 65);
    ctx.quadraticCurveTo(x + (i % 2 === 0 ? 9 : -9), 160, x, 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;

  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 246, 256, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPleatedShapeshifterGeometry() {
  const segU = 36;
  const segV = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    let y, baseR;
    if (v < 0.68) {
      const t = v / 0.68;
      y = 0.04 + t * 1.58;
      baseR = 0.78 * Math.pow(1 - t, 1.35) + 0.17;
    } else if (v < 0.85) {
      const t = (v - 0.68) / 0.17;
      y = 1.62 + t * 0.36;
      baseR = 0.17 + Math.sin(t * Math.PI * 0.6) * 0.24;
    } else {
      const t = (v - 0.85) / 0.15;
      y = 1.98 + t * 0.38;
      baseR = 0.38 * Math.cos(t * Math.PI * 0.5);
    }

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = u * Math.PI * 2;
      const pleat = v < 0.72 ? Math.cos(theta * 8) * 0.06 * (1 - v / 0.72) : 0;
      const hoodLobe = (v >= 0.75 && v <= 0.96) ? Math.cos(theta * 2) * 0.04 : 0;
      const r = Math.max(0.005, baseR + pleat + hoodLobe);

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, 1 - v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = (iv + 1) * (segU + 1) + iu;
      const c = (iv + 1) * (segU + 1) + (iu + 1);
      const d = iv * (segU + 1) + (iu + 1);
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

function createShapeshifterModel(isMidBoss = false) {
  const variant = SHAPESHIFTER_VARIANTS[Math.floor(Math.random() * SHAPESHIFTER_VARIANTS.length)];
  const group = new THREE.Group();
  if (isMidBoss) group.scale.setScalar(2.0);

  const bodyTex = createShapeshifterBodyTexture(variant.edgeHex, variant.trimHex);
  const bodyMat = new THREE.MeshToonMaterial({ map: bodyTex, gradientMap: sharedToonGradient });
  const trimMat = new THREE.MeshBasicMaterial({ color: variant.trim });
  const dotMat = new THREE.MeshBasicMaterial({ color: variant.dots });
  const oozeMat = new THREE.MeshToonMaterial({ color: variant.ooze, gradientMap: sharedToonGradient });

  let smokeAura = null;
  if (isMidBoss) {
    smokeAura = createAuraSmokeEmitter(variant.rgb);
    group.add(smokeAura.points);
  }

  const oozeGroup = new THREE.Group();
  const oozeDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.08, 20), oozeMat);
  oozeDisc.position.y = 0.04;
  attachEnemyOutline(oozeDisc, 0.015);
  oozeGroup.add(oozeDisc);

  const oozeBlobs = [];
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2;
    const blob = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), oozeMat);
    blob.scale.set(1.3, 0.45, 1.3);
    blob.position.set(Math.cos(ang) * 0.78, 0.06, Math.sin(ang) * 0.78);
    attachEnemyOutline(blob, 0.014);
    oozeGroup.add(blob);
    oozeBlobs.push({ blob, ang });
  }
  group.add(oozeGroup);

  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const bodyMesh = new THREE.Mesh(createPleatedShapeshifterGeometry(), bodyMat);
  bodyMesh.scale.set(1.12, 1, 0.74);
  bodyMesh.castShadow = true;
  attachEnemyOutline(bodyMesh, 0.018);
  bodyGroup.add(bodyMesh);

  [
    [0, 2.08, 0.25],
    [-0.12, 1.96, 0.27],
    [0.12, 1.96, 0.27],
    [0, 1.84, 0.25]
  ].forEach(([dx, dy, dz]) => {
    const dot = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), dotMat);
    dot.position.set(dx, dy, dz);
    bodyGroup.add(dot);
  });

  const tentacles = [];
  [-1, 1].forEach(side => {
    for (let tIdx = 0; tIdx < 3; tIdx++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.16, 1.54 - tIdx * 0.15, (tIdx - 1) * 0.08);

      const pts = [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.42, -0.55, 0.05),
        new THREE.Vector3(side * 0.85, -1.15, -0.05),
        new THREE.Vector3(side * 1.25, -1.45, 0.08)
      ];
      const tMesh = new THREE.Mesh(createTaperedRibbonGeometry(pts, 0.082, 0.038, 14, 6, 1.2, 0.22), bodyMat);
      attachEnemyOutline(tMesh, 0.012);
      const trimMesh = new THREE.Mesh(createTaperedRibbonGeometry(pts, 0.088, 0.042, 14, 6, 1.25, 0.12), trimMat);
      pivot.add(tMesh, trimMesh);

      bodyGroup.add(pivot);
      tentacles.push({ pivot, side, idx: tIdx });
    }
  });

  return { group, bodyGroup, oozeBlobs, tentacles, bodyMat, variant, smokeAura };
}

// =========================================================================
// 2.5 深層櫻系敵人：櫻蠕蟲（Sakura Worm - 12方塊程序化變形陣列）
// =========================================================================
function createSakuraCubeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#24081c';
  ctx.fillRect(0, 0, 128, 128);

  // 電腦粉紅／洋紅發光邊框與電路紋理
  ctx.strokeStyle = '#ff66c4';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);

  ctx.strokeStyle = '#ffb3d9';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(18, 18, 92, 92);

  ctx.beginPath();
  ctx.moveTo(64, 4); ctx.lineTo(64, 124);
  ctx.moveTo(4, 64); ctx.lineTo(124, 64);
  ctx.stroke();

  ctx.fillStyle = '#ff2a85';
  ctx.fillRect(44, 44, 40, 40);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sharedSakuraCubeTex = createSakuraCubeTexture();

function createSakuraWormModel(isMidBoss = false) {
  const group = new THREE.Group();
  const baseScale = isMidBoss ? 1.55 : 1.05;
  group.scale.setScalar(baseScale);

  const bodyMat = new THREE.MeshToonMaterial({
    map: sharedSakuraCubeTex,
    color: 0xffffff,
    gradientMap: sharedToonGradient
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: isMidBoss ? 0xff1e8a : 0xff85c0
  });

  let smokeAura = null;
  if (isMidBoss) {
    smokeAura = createAuraSmokeEmitter('255, 102, 196');
    group.add(smokeAura.points);
  }

  // 中心發光核心（光彈與光束發射點）
  const coreObj = new THREE.Object3D();
  coreObj.position.set(0, 1.85, 0);
  const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
  coreObj.add(coreMesh);
  group.add(coreObj);

  // 12 顆獨立可變形的電腦方塊
  const cubes = [];
  const cubeGeo = new THREE.BoxGeometry(0.56, 0.56, 0.56);
  for (let i = 0; i < 12; i++) {
    const cMesh = new THREE.Mesh(cubeGeo, bodyMat);
    cMesh.castShadow = true;
    attachEnemyOutline(cMesh, 0.018, 0x3b0420);
    group.add(cMesh);
    cubes.push(cMesh);
  }

  return { group, coreObj, coreMesh, cubes, bodyMat, coreMat, smokeAura };
}

// =========================================================================
// 3. 多樓層魔神柱原型（Naberius / Flauros / Forneus / Barbatos / Amon）
// =========================================================================
const PILLAR_ARCHETYPES = [
  {
    id: 'naberius', title: '燒卻式 NABERIUS', traitTag: '追蹤光球＆三連光束',
    baseHex: '#191424', noiseA: 'rgba(62, 46, 78, 0.36)', noiseB: 'rgba(10, 7, 15, 0.58)',
    crackMain: '#FF1E56', crackCore: '#FF9EBB',
    spikeColor: 0xc026d3, eyeFrame: 0xfbbf24, eyeHorn: 0xe11d48,
    irisInner: '#FF9E00', irisMid: '#FF5400', irisOuter: '#C77DFF',
    outlineHex: 0x1a0510, ornament: 'spikes', slamColor: 0xff1e56
  },
  {
    id: 'flauros', title: '情報室 FLAUROS', traitTag: '分裂散彈＆血裂震波',
    baseHex: '#2E0914', noiseA: 'rgba(110, 22, 44, 0.42)', noiseB: 'rgba(24, 4, 10, 0.62)',
    crackMain: '#FF4D6D', crackCore: '#FFD166',
    spikeColor: 0xf43f5e, eyeFrame: 0xfde047, eyeHorn: 0xff758f,
    irisInner: '#FFF3B0', irisMid: '#FF2A6D', irisOuter: '#9D4EDD',
    outlineHex: 0x24040c, ornament: 'ribs', slamColor: 0xff4d6d
  },
  {
    id: 'forneus', title: '觀測所 FORNEUS', traitTag: '黑洞引力＆X交叉雷射',
    baseHex: '#120B2E', noiseA: 'rgba(88, 60, 175, 0.42)', noiseB: 'rgba(14, 18, 52, 0.62)',
    crackMain: '#38BDF8', crackCore: '#E0F2FE',
    spikeColor: 0x06b6d4, eyeFrame: 0xc084fc, eyeHorn: 0x38bdf8,
    irisInner: '#E0F2FE', irisMid: '#0284C7', irisOuter: '#A855F7',
    outlineHex: 0x09051f, ornament: 'astrolabe', slamColor: 0x38bdf8
  },
  {
    id: 'barbatos', title: '管制塔 BARBATOS', traitTag: '高頻超重壓粉碎震波',
    baseHex: '#D8D4E0', noiseA: 'rgba(175, 168, 190, 0.42)', noiseB: 'rgba(120, 112, 138, 0.35)',
    crackMain: '#BE123C', crackCore: '#FDA4AF',
    spikeColor: 0x4c0519, eyeFrame: 0x9f1239, eyeHorn: 0x1e1b2e,
    irisInner: '#FDA4AF', irisMid: '#E11D48', irisOuter: '#4C0519',
    outlineHex: 0x1e1629, ornament: 'bonePlates', slamColor: 0xe11d48
  },
  {
    id: 'amon', title: '覺醒星 AMON', traitTag: '全技能覺醒（散彈/黑洞/重壓）',
    baseHex: '#241D36', noiseA: 'rgba(218, 185, 105, 0.32)', noiseB: 'rgba(16, 12, 28, 0.58)',
    crackMain: '#FBBF24', crackCore: '#FEF9C3',
    spikeColor: 0xf59e0b, eyeFrame: 0xfef08a, eyeHorn: 0xd97706,
    irisInner: '#FFFFFF', irisMid: '#F59E0B', irisOuter: '#DC2626',
    outlineHex: 0x1c1405, ornament: 'crownHalo', slamColor: 0xfbbf24
  }
];

function createDemonPillarTexture(arch) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = arch.baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 2 + Math.random() * 6;
    ctx.fillStyle = Math.random() > 0.5 ? arch.noiseA : arch.noiseB;
    ctx.fillRect(x, y, s, s);
  }

  for (let k = 0; k < 4; k++) {
    const baseX = (k + 0.5) * 128;
    ctx.strokeStyle = arch.crackMain;
    ctx.lineWidth = 7;
    ctx.shadowColor = arch.crackMain;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 16) {
      const zig = ((y / 16) % 2 === 0 ? -1 : 1) * 11;
      if (y === 0) ctx.moveTo(baseX + zig, y);
      else ctx.lineTo(baseX + zig, y);
    }
    ctx.stroke();
    ctx.strokeStyle = arch.crackCore;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDemonEyeTexture(arch) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3B0A1E';
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128, cy = 128;
  const irisGrad = ctx.createRadialGradient(cx, cy, 14, cx, cy, 64);
  irisGrad.addColorStop(0.0, arch.irisInner);
  irisGrad.addColorStop(0.45, arch.irisMid);
  irisGrad.addColorStop(0.78, arch.irisOuter);
  irisGrad.addColorStop(1.0, '#1F0410');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 250, 220, 0.45)';
  ctx.lineWidth = 1.5;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24);
    ctx.lineTo(cx + Math.cos(a) * 56, cy + Math.sin(a) * 56);
    ctx.stroke();
  }

  ctx.fillStyle = '#07040A';
  ctx.beginPath();
  const outerR = 34, innerR = 8;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 4;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx - 18, cy - 18, 6.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDemonGodPillarModel(floorNum = 1) {
  const arch = PILLAR_ARCHETYPES[(floorNum - 1) % PILLAR_ARCHETYPES.length];
  const group = new THREE.Group();
  const pillarH = 8.6;
  const baseRadius = 1.65;
  const topRadius = 0.03;

  const tiltPivot = new THREE.Group();
  group.add(tiltPivot);

  const cylGeo = new THREE.CylinderGeometry(topRadius, baseRadius, pillarH, 32, 36, false);
  const pos = cylGeo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const normY = (y + pillarH / 2) / pillarH;
    const angle = Math.atan2(z, x);
    const twist = normY * Math.PI * 2.4;
    const ridge = 1 + 0.14 * Math.sin((angle + twist) * 4) + 0.04 * Math.sin(normY * 24);
    const r = Math.hypot(x, z) * ridge;
    const newAngle = angle + twist * 0.45;
    pos.setXYZ(i, Math.cos(newAngle) * r, y + pillarH / 2, Math.sin(newAngle) * r);
  }
  cylGeo.computeVertexNormals();

  const pillarMat = new THREE.MeshToonMaterial({
    map: createDemonPillarTexture(arch),
    gradientMap: sharedToonGradient
  });
  const pillarMesh = new THREE.Mesh(cylGeo, pillarMat);
  pillarMesh.castShadow = true;
  attachEnemyOutline(pillarMesh, 0.025, arch.outlineHex);
  tiltPivot.add(pillarMesh);

  const smokeCount = 65;
  const smokeGeo = new THREE.BufferGeometry();
  const smokePositions = new Float32Array(smokeCount * 3);
  const smokeMeta = [];
  for (let s = 0; s < smokeCount; s++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 1.4 + Math.random() * 1.8;
    const h = Math.random() * 5.8;
    smokePositions[s * 3] = Math.cos(ang) * rad;
    smokePositions[s * 3 + 1] = h;
    smokePositions[s * 3 + 2] = Math.sin(ang) * rad;
    smokeMeta.push({ ang, rad, speed: 0.5 + Math.random() * 0.7, rise: 0.8 + Math.random() * 1.2 });
  }
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
  const smokePoints = new THREE.Points(
    smokeGeo,
    new THREE.PointsMaterial({
      map: createSmokeTexture(arch.id === 'forneus' ? '56, 189, 248' : '190, 35, 78'),
      size: 2.3,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(smokePoints);

  const crystalSpikeMat = new THREE.MeshToonMaterial({
    color: arch.spikeColor,
    gradientMap: sharedToonGradient
  });
  const ridgeSpikeGeo = new THREE.ConeGeometry(0.22, 0.82, 4);

  for (let row = 0; row < 8; row++) {
    const normY = 0.08 + (row / 7) * 0.84;
    const y = normY * pillarH;
    const rAtY = (baseRadius * (1 - normY) + topRadius * normY) * 0.92;
    const scaleS = 1.15 - normY * 0.62;

    for (let k = 0; k < 4; k++) {
      const ridgeAngle = (k * Math.PI / 2) + normY * Math.PI * 1.35;
      const spike = new THREE.Mesh(ridgeSpikeGeo, crystalSpikeMat);
      spike.scale.set(scaleS, scaleS * 1.25, scaleS * 0.75);
      spike.position.set(Math.cos(ridgeAngle) * rAtY, y, Math.sin(ridgeAngle) * rAtY);
      const outDir = new THREE.Vector3(Math.cos(ridgeAngle), 0.38, Math.sin(ridgeAngle)).normalize();
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
      attachEnemyOutline(spike, 0.014, arch.outlineHex);
      pillarMesh.add(spike);
    }
  }

  let ornamentRing = null;
  if (arch.ornament === 'astrolabe' || arch.ornament === 'crownHalo') {
    ornamentRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.35, 0.06, 8, 32),
      new THREE.MeshBasicMaterial({ color: arch.ornament === 'astrolabe' ? 0x38bdf8 : 0xfbbf24 })
    );
    ornamentRing.position.y = 5.4;
    ornamentRing.rotation.x = Math.PI * 0.35;
    tiltPivot.add(ornamentRing);
  } else if (arch.ornament === 'bonePlates' || arch.ornament === 'ribs') {
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const ry = 2.0 + rIdx * 1.8;
      const rad = 1.35 - rIdx * 0.28;
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(rad, 0.09, 6, 16),
        crystalSpikeMat
      );
      rib.position.y = ry;
      rib.rotation.x = Math.PI / 2 + 0.12;
      pillarMesh.add(rib);
    }
  }

  const eyeTex = createDemonEyeTexture(arch);
  const eyeMat = new THREE.MeshToonMaterial({ map: eyeTex, gradientMap: sharedToonGradient });
  const goldDiamondMat = new THREE.MeshToonMaterial({ color: arch.eyeFrame, gradientMap: sharedToonGradient });
  const eyeCrystalMat = new THREE.MeshToonMaterial({ color: arch.eyeHorn, gradientMap: sharedToonGradient });

  const eyes = [];
  const eyeCount = 10;
  for (let i = 0; i < eyeCount; i++) {
    const normY = 0.12 + (i / (eyeCount - 1)) * 0.64;
    const y = normY * pillarH;
    const baseR = (baseRadius * (1 - normY) + topRadius * normY) * 0.96;
    const spiralAngle = (i * (Math.PI / 2)) + normY * Math.PI * 1.4;
    const eyeScale = 1.08 - normY * 0.35;

    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(Math.cos(spiralAngle) * baseR, y, Math.sin(spiralAngle) * baseR);
    eyeSocket.scale.setScalar(eyeScale);
    eyeSocket.lookAt(Math.cos(spiralAngle) * (baseR + 5), y, Math.sin(spiralAngle) * (baseR + 5));

    const diamondFrame = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.43, 4), goldDiamondMat);
    diamondFrame.position.z = 0.08;
    eyeSocket.add(diamondFrame);

    [-1, 1].forEach(side => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 4), eyeCrystalMat);
      horn.position.set(side * 0.44, 0.04, 0.02);
      horn.rotation.z = -side * (Math.PI * 0.42);
      horn.rotation.y = side * 0.25;
      attachEnemyOutline(horn, 0.012, arch.outlineHex);
      eyeSocket.add(horn);
    });

    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 18), eyeMat);
    eyeBall.rotation.y = -Math.PI / 2;

    const chargeFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffeb3b, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
    );
    chargeFlash.position.z = 0.36;
    chargeFlash.visible = false;

    const eyePivot = new THREE.Group();
    eyePivot.add(eyeBall, chargeFlash);
    eyeSocket.add(eyePivot);

    eyePivot.userData = {
      chargeFlash,
      wanderTimer: Math.random() * 1.8,
      randYaw: (Math.random() - 0.5) * 1.2,
      randPitch: (Math.random() - 0.5) * 0.8,
      curYaw: 0,
      curPitch: 0
    };

    pillarMesh.add(eyeSocket);
    eyes.push(eyePivot);
  }

  return { group, tiltPivot, pillarMesh, pillarMat, smokePoints, smokeMeta, eyes, ornamentRing, arch };
}

function createDemonScaleEntity(bossObj, index, x, z, hpScale) {
  const scaleGroup = new THREE.Group();
  const baseY = getGroundHeightAt(x, z);
  const orbitAngle = (index / 3) * Math.PI * 2;
  scaleGroup.position.set(x + Math.cos(orbitAngle) * 2.65, baseY + 1.38, z + Math.sin(orbitAngle) * 2.65);

  const coreMat = new THREE.MeshToonMaterial({
    color: 0xff2a6d,
    gradientMap: sharedToonGradient
  });
  const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), coreMat);
  crystalCore.scale.set(0.85, 1.45, 0.85);
  attachEnemyOutline(crystalCore, 0.016, 0x240410);

  const goldRing = new THREE.Mesh(
    new THREE.RingGeometry(0.52, 0.64, 4),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
  );

  scaleGroup.add(crystalCore, goldRing);
  scene.add(scaleGroup);

  const diff = getDifficultyConfig();
  const maxHp = Math.round(450 * hpScale * diff.hpMult);
  const scaleEntity = {
    kind: 'demonScale',
    displayName: `魔神鱗 #${index + 1} (破壞破防)`,
    group: scaleGroup,
    crystalCore,
    goldRing,
    coreMat,
    isBoss: false,
    parentBoss: bossObj,
    orbitAngle,
    hp: maxHp,
    maxHp,
    hitFlash: 0,
    dyingTimer: 0,
    knockback: new THREE.Vector3()
  };
  enemies.push(scaleEntity);
  return scaleEntity;
}

// =========================================================================
// 4. 櫻花碎片避障生成、分散刷怪與輪替中級 Boss 管理
// =========================================================================
function findClearSpotInPlatform(playerPos, minDist = 7, maxDist = 18) {
  for (let attempt = 0; attempt < 48; attempt++) {
    const ang = (attempt / 48) * Math.PI * 2 + Math.random() * 0.25;
    const dist = minDist + Math.random() * (maxDist - minDist);
    const tx = playerPos.x + Math.cos(ang) * dist;
    const tz = playerPos.z + Math.sin(ang) * dist;
    const gx = Math.floor((tx + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
    const gz = Math.floor((tz + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
    if (isCellWalkable(gx, gz) && !isCorridorRampCell(gx, gz)) {
      const wx = gx * CONFIG.CELL_SIZE;
      const wz = gz * CONFIG.CELL_SIZE;
      if (isPositionClearOfObstacles(wx, wz, 1.65)) {
        return new THREE.Vector3(wx, getGroundHeightAt(wx, wz), wz);
      }
    }
  }
  return new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z);
}

function scatterEnemiesAcrossPlatform(playerPos) {
  const quadrantAngles = [0.4, 2.0, 3.6, 5.2];
  quadrantAngles.forEach(baseAng => {
    for (let tryR = 14; tryR <= 26; tryR += 4) {
      const sx = playerPos.x + Math.cos(baseAng + (Math.random() - 0.5) * 0.45) * tryR;
      const sz = playerPos.z + Math.sin(baseAng + (Math.random() - 0.5) * 0.45) * tryR;
      const gx = Math.floor((sx + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
      const gz = Math.floor((sz + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
      if (isCellWalkable(gx, gz) && !isCorridorRampCell(gx, gz)) {
        const wx = gx * CONFIG.CELL_SIZE;
        const wz = gz * CONFIG.CELL_SIZE;
        if (isPositionClearOfObstacles(wx, wz, 1.4)) {
          spawnEnemy(wx, wz, false, false);
          break;
        }
      }
    }
  });
}

export function trySpawnStageSakuraShard(playerPos) {
  if (floorState.shardsCollected >= floorState.targetShards) return;
  if (floorState.awaitingBridgeTraversal || floorState.awaitingMidBossDefeat) return;
  if (floorState.shardSpawnedInStage) return;
  if (floorState.stageKills < floorState.killsNeededForShard) return;

  const spot = findClearSpotInPlatform(playerPos, 7, 16);
  spawnSakuraShardAt(spot.x, spot.y, spot.z, floorState.shardsCollected);
  floorState.shardSpawnedInStage = true;
  showBanner(
    `櫻花碎片現身 (${floorState.shardsCollected + 1}/${floorState.targetShards})`,
    '已清除區域警戒，前往拾取櫻花碎片！',
    2000,
    false
  );
}

export function onPlayerExplorationStep(playerPos, movedDist) {
  const platStage = getPlayerPlatformStageId(playerPos.x, playerPos.z);
  const activeStage = getActiveStageId();

  if (platStage === activeStage && platStage > floorState.lockedStageId && floorState.awaitingBridgeTraversal) {
    floorState.lockedStageId = platStage;
    floorState.awaitingBridgeTraversal = false;
    floorState.stageKills = 0;
    floorState.killsNeededForShard = 3;
    floorState.shardSpawnedInStage = false;
    floorState.shardRespawnKillsNeeded = 0;
    floorState.explorationWalked = 0;
    floorState.explorationNeeded = 24;
    floorState.stageEnemiesUnlocked = false;

    for (let i = enemies.length - 1; i >= 0; i--) {
      if (!enemies[i].isBoss && !enemies[i].isMidBoss) {
        scene.remove(enemies[i].group);
        enemies.splice(i, 1);
      }
    }
    lockCurrentPlatformAndRetirePrevious();

    const curH = getGroundHeightAt(playerPos.x, playerPos.z);
    showBanner(
      `抵達新樓層平面 (${curH >= 0 ? '+' : ''}${curH.toFixed(1)}m)`,
      '往平台深處探索前進一段距離後，將遭遇守護敵群！',
      2400,
      false
    );
    return;
  }

  if (!floorState.stageEnemiesUnlocked && platStage === floorState.lockedStageId) {
    floorState.explorationWalked += movedDist;
    if (floorState.explorationWalked >= floorState.explorationNeeded) {
      floorState.stageEnemiesUnlocked = true;
      scatterEnemiesAcrossPlatform(playerPos);
      showBanner('迷宮防衛程式啟動！', '平台各處出現守護敵人，擊敗 3 隻後將出現櫻花碎片', 2200, true);
    }
  }
}

export function onSakuraShardMissed() {
  floorState.shardSpawnedInStage = false;
  floorState.shardRespawnKillsNeeded = 2;
  showBanner('櫻花碎片已消散', '再擊敗 2 隻怪物後，將於附近重新生成櫻花碎片', 1800, true);
}

export function onSakuraShardCollected(playerPos, onShake) {
  floorState.shardsCollected++;
  floorState.shardSpawnedInStage = false;

  SoundFX.playSkillChime(740, 1480);
  spawnShockwave(playerPos, 0xff85c0, 4.5, 0.45);
  spawnSparks(playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 16, 0xff85c0, 6, 5);

  if (floorState.shardsCollected >= floorState.targetShards && !floorState.bossSpawned) {
    floorState.bossSpawned = true;
    const bossSpot = findClearSpotInPlatform(playerPos, 9, 15);
    spawnEnemy(bossSpot.x, bossSpot.z, true, false);
    SoundFX.playBeamLaser();
    if (onShake) onShake(0.38);
    showBanner('4 枚櫻花碎片集齊・魔神柱降臨！', '優先斬碎 3 顆【魔神鱗】可解除減傷並觸發核心暴露！', 2800, true);
  } else if (floorState.shardsCollected === 2 && !floorState.awaitingMidBossDefeat) {
    floorState.awaitingMidBossDefeat = true;
    const midSpot = findClearSpotInPlatform(playerPos, 9, 15);
    const midBossCycle = ['eater', 'shapeshifter', 'sakuraWorm'];
    const forceMidBossKind = midBossCycle[(floorState.floor - 1) % midBossCycle.length];
    spawnEnemy(midSpot.x, midSpot.z, false, true, forceMidBossKind);
    SoundFX.playChargeUp(1.1);
    if (onShake) onShake(0.32);
    const bossLabel = forceMidBossKind === 'eater'
      ? '狂暴吞噬者'
      : (forceMidBossKind === 'shapeshifter' ? '深淵變形者' : '深層核心・櫻蠕蟲');
    showBanner(`警告！中級守護者【${bossLabel}】現身！`, '擊敗中級守護者後，才會開放通往下一層的新樓梯！', 2800, true);
  } else {
    floorState.awaitingBridgeTraversal = true;
    const info = unlockNextStageBridgeAndPlatform(playerPos);
    const heightText = info.deltaY > 0 ? `上升 +${info.deltaY}m` : `下降 ${info.deltaY}m`;
    showBanner(
      `已開放獨立新樓梯（${heightText}）`,
      `依循上方箭頭往【${info.dirName}】走過獨木橋抵達新平台！`,
      3000,
      false
    );
  }
}

export function updateBossHUD(boss) {
  if (!boss) {
    document.getElementById('boss-hud').style.display = 'none';
    return;
  }
  if (boss.isMidBoss) {
    document.getElementById('boss-name').textContent =
      `MID-BOSS // ${boss.displayName}`;
    document.getElementById('boss-bar-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;
    return;
  }

  const aliveScales = boss.scales ? boss.scales.filter(s => s.hp > 0).length : 0;
  let statusTag = `[${boss.pillarModel.arch.traitTag}]`;
  if (boss.stunTimer > 0) statusTag = ' [核心暴露 CHANCE! 傷害200%]';
  else if (aliveScales > 0) statusTag = ` [魔神鱗x${aliveScales}減傷60%｜${boss.pillarModel.arch.traitTag}]`;

  document.getElementById('boss-name').textContent =
    `FLOOR ${String(floorState.floor).padStart(2, '0')} // ${boss.pillarModel.arch.title} ${statusTag}`;
  document.getElementById('boss-bar-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;
}

export function spawnEnemy(x, z, isBoss = false, isMidBoss = false, forcedKind = null) {
  if (!isBoss && !isMidBoss && !floorState.stageEnemiesUnlocked) return;
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  if (!isBoss && !isMidBoss && isCorridorRampCell(gx, gz)) return;

  const diff = getDifficultyConfig();
  const hpScale = 1 + (floorState.floor - 1) * 0.35;
  const maxHp = Math.round((isBoss ? 3200 : (isMidBoss ? 1600 : 420)) * hpScale * diff.hpMult);
  const baseY = getGroundHeightAt(x, z);

  if (isBoss) {
    const pillarModel = createDemonGodPillarModel(floorState.floor);
    pillarModel.group.position.set(x, baseY - 8.5, z);
    scene.add(pillarModel.group);

    spawnShockwave(new THREE.Vector3(x, baseY, z), 0xff1e56, 10.5, 0.85);
    spawnSparks(new THREE.Vector3(x, baseY + 0.5, z), 32, 0xff4d6d, 10, 12);

    const isBarbatos = pillarModel.arch.id === 'barbatos';
    const bossObj = {
      kind: 'boss',
      displayName: `${pillarModel.arch.title} 魔神柱`,
      group: pillarModel.group,
      pillarModel,
      baseY,
      isBoss: true,
      isMidBoss: false,
      emergeTimer: 0.85,
      dyingTimer: 0,
      _hp: maxHp,
      maxHp,
      hitFlash: 0,
      knockback: new THREE.Vector3(),
      orbTimer: 2.6 * diff.cdMult,
      beamTimer: 4.8 * diff.cdMult,
      beamChargeTimer: 0,
      slamTimer: (isBarbatos ? 4.2 : 6.2) * diff.cdMult,
      slamChargeTimer: 0,
      slamRecoverTimer: 0,
      slamTargetYaw: 0,
      blackHoleTimer: 3.5 * diff.cdMult,
      stunTimer: 0,
      scaleRespawnTimer: 0,
      scales: [],
      chargedEyes: [],
      chargedTargets: [],
      chargedSweeps: [],
      gazeFocusTimer: 0,
      get hp() { return this._hp; },
      set hp(val) {
        const rawDmg = this._hp - val;
        if (rawDmg <= 0) {
          this._hp = val;
          return;
        }
        const aliveScales = this.scales.filter(s => s.hp > 0).length;
        let finalDmg = rawDmg;
        if (aliveScales > 0) {
          finalDmg = Math.max(1, Math.round(rawDmg * 0.4));
        } else if (this.stunTimer > 0) {
          finalDmg = Math.round(rawDmg * 2.0);
        }
        this._hp = Math.max(0, this._hp - finalDmg);
      }
    };

    for (let i = 0; i < 3; i++) {
      bossObj.scales.push(createDemonScaleEntity(bossObj, i, x, z, hpScale));
    }

    enemies.push(bossObj);
    document.getElementById('boss-hud').style.display = 'block';
    updateBossHUD(bossObj);

    setBossMusicMode(true);
    if (window.switchYouTubeBGM) window.switchYouTubeBGM('boss', true);
    return;
  }

  let kind = forcedKind;
  if (!kind) {
    let sakuraChance = 0;
    if (floorState.floor >= 6) sakuraChance = 0.65;
    else if (floorState.floor >= 3) sakuraChance = 0.35;

    if (Math.random() < sakuraChance) {
      kind = 'sakuraWorm';
    } else {
      kind = Math.random() < 0.5 ? 'eater' : 'shapeshifter';
    }
  }

  if (kind === 'sakuraWorm') {
    const model = createSakuraWormModel(isMidBoss);
    model.group.position.set(x, baseY, z);
    scene.add(model.group);
    const enemyObj = {
      kind: 'sakuraWorm',
      displayName: isMidBoss ? '【中級BOSS】深層核心・櫻蠕蟲' : '櫻蠕蟲 (SAKURA WORM)',
      group: model.group,
      model,
      isBoss: false,
      isMidBoss,
      hp: isMidBoss ? Math.round(maxHp * 1.15) : Math.round(maxHp * 1.05),
      maxHp: isMidBoss ? Math.round(maxHp * 1.15) : Math.round(maxHp * 1.05),
      hitFlash: 0,
      dyingTimer: 0,
      knockback: new THREE.Vector3(),
      attackCooldown: 1.0 * diff.cdMult,
      attackState: 'none',
      attackAnimTimer: 0,
      attackDealt: false,
      bindTickTimer: 0,
      bindTargetPos: new THREE.Vector3(),
      dashDir: new THREE.Vector3()
    };
    enemies.push(enemyObj);
    if (isMidBoss) {
      spawnShockwave(new THREE.Vector3(x, baseY, z), 0xff66c4, 8.0, 0.65);
      document.getElementById('boss-hud').style.display = 'block';
      updateBossHUD(enemyObj);
    }
    return;
  }

  if (kind === 'eater') {
    const model = createEaterModel(isMidBoss);
    model.group.position.set(x, baseY, z);
    scene.add(model.group);
    const enemyObj = {
      kind: 'eater',
      displayName: isMidBoss ? `【中級BOSS】狂暴吞噬者 ${model.variant.type}` : `吞噬者 ${model.variant.type}`,
      group: model.group,
      model,
      isBoss: false,
      isMidBoss,
      hp: maxHp,
      maxHp,
      hitFlash: 0,
      dyingTimer: 0,
      knockback: new THREE.Vector3(),
      attackCooldown: 0.8 * diff.cdMult,
      attackState: 'none',
      attackAnimTimer: 0,
      attackDealt: false,
      chargeDir: new THREE.Vector3()
    };
    enemies.push(enemyObj);
    if (isMidBoss) {
      spawnShockwave(new THREE.Vector3(x, baseY, z), model.variant.trim, 7.5, 0.65);
      document.getElementById('boss-hud').style.display = 'block';
      updateBossHUD(enemyObj);
    }
  } else {
    const model = createShapeshifterModel(isMidBoss);
    model.group.position.set(x, baseY, z);
    scene.add(model.group);
    const enemyObj = {
      kind: 'shapeshifter',
      displayName: isMidBoss ? `【中級BOSS】深淵變形者 ${model.variant.type}` : `變形者 ${model.variant.type}`,
      group: model.group,
      model,
      isBoss: false,
      isMidBoss,
      hp: isMidBoss ? maxHp : Math.round(maxHp * 0.92),
      maxHp: isMidBoss ? maxHp : Math.round(maxHp * 0.92),
      hitFlash: 0,
      dyingTimer: 0,
      knockback: new THREE.Vector3(),
      attackCooldown: 0.8 * diff.cdMult,
      attackState: 'none',
      attackAnimTimer: 0,
      attackDealt: false,
      comboSecondHitDone: false,
      targetCagePos: new THREE.Vector3()
    };
    enemies.push(enemyObj);
    if (isMidBoss) {
      spawnShockwave(new THREE.Vector3(x, baseY, z), model.variant.edge, 7.5, 0.65);
      document.getElementById('boss-hud').style.display = 'block';
      updateBossHUD(enemyObj);
    }
  }
}

export function spawnEnemiesInChunk(baseGx, baseGz) {
  if (!floorState.stageEnemiesUnlocked || enemies.length > 12) return;
  for (let ix = 0; ix < 3; ix++) {
    for (let iz = 0; iz < 3; iz++) {
      const gx = baseGx + ix;
      const gz = baseGz + iz;
      if (isCellWalkable(gx, gz) && !isCorridorRampCell(gx, gz) && hash2D(gx * 3.1, gz * 5.7) > 0.84) {
        const wx = gx * CONFIG.CELL_SIZE;
        const wz = gz * CONFIG.CELL_SIZE;
        if (isPositionClearOfObstacles(wx, wz, 1.4)) {
          spawnEnemy(wx, wz, false, false);
        }
      }
    }
  }
}

export function triggerBossDyingSequence(boss, onShake) {
  if (boss.dyingTimer > 0) return;
  boss.dyingTimer = 3.0;
  clearBossWarnings();
  clearBlackHoles();
  SoundFX.playPillarWail();
  if (onShake) onShake(0.45);
  showBanner('魔神柱崩壞中...', '紫霧沸騰 // 靈基即將消散', 2200, true);
}

export function checkFloorEventsOnKill(killedEnemy, playerPos, onShake) {
  if (killedEnemy.kind === 'demonScale') {
    const boss = killedEnemy.parentBoss;
    if (boss && boss.hp > 0) {
      const remaining = boss.scales.filter(s => s.hp > 0).length;
      updateBossHUD(boss);
      if (remaining === 0) {
        boss.stunTimer = 4.8;
        boss.scaleRespawnTimer = 18.0;
        boss.beamChargeTimer = 0;
        boss.slamChargeTimer = 0;
        clearBossWarnings();
        boss.pillarModel.eyes.forEach(e => { e.userData.chargeFlash.visible = false; });
        SoundFX.playSkillChime(660, 1320);
        if (onShake) onShake(0.35);
        spawnShockwave(boss.group.position, 0xffd54f, 9.5, 0.65);
        showBanner('魔神鱗全數擊破！', 'CORE EXPOSED // 核心暴露（4.8秒內傷害 200%）', 2400, false);
      } else {
        showBanner(`魔神鱗破壞 (剩餘 ${remaining} 顆)`, '全部破壞可解除魔神柱 60% 減傷護盾', 1400, false);
      }
    }
    return;
  }

  if (killedEnemy.isMidBoss) {
    floorState.awaitingMidBossDefeat = false;
    floorState.awaitingBridgeTraversal = true;
    updateBossHUD(null);
    SoundFX.playSkillChime(587, 1174);

    const info = unlockNextStageBridgeAndPlatform(playerPos);
    const heightText = info.deltaY > 0 ? `上升 +${info.deltaY}m` : `下降 ${info.deltaY}m`;
    showBanner(
      `中級守護者擊破！已開放新樓梯（${heightText}）`,
      `依循上方箭頭往【${info.dirName}】前往下一層平台！`,
      3200,
      false
    );
    return;
  }

  if (killedEnemy.isBoss) {
    floorState.bossDefeated = true;
    clearBossWarnings();
    clearBlackHoles();
    updateBossHUD(null);

    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].kind === 'demonScale') {
        scene.remove(enemies[i].group);
        enemies.splice(i, 1);
      }
    }

    const portalSpot = findClearSpotInPlatform(playerPos, 7, 13);
    floorState.exitPortalPos = portalSpot;
    exitPortalGroup.position.copy(portalSpot);
    exitPortalGroup.visible = true;
    SoundFX.playSkillChime(523, 1046);
    showBanner('魔神柱已討伐', '紅色數位傳送門已啟動 // 前往光門進入下一層', 2600, false);
    setBossMusicMode(false);
    if (window.switchYouTubeBGM) window.switchYouTubeBGM('labyrinth', true);
    return;
  }

  floorState.stageKills++;
  if (floorState.shardRespawnKillsNeeded > 0) {
    floorState.shardRespawnKillsNeeded--;
    if (floorState.shardRespawnKillsNeeded === 0) {
      trySpawnStageSakuraShard(playerPos);
    }
  } else {
    trySpawnStageSakuraShard(playerPos);
  }
}

// =========================================================================
// 5. 敵人、中級 Boss 與魔神柱 AI 更新迴圈
// =========================================================================
export function updateEnemiesAndBoss(dt, elapsedTime, player, onPlayerHit, onShake, onPlayerStun) {
  const playerHeadTarget = player.pos.clone().add(new THREE.Vector3(0, 1.15, 0));
  const diff = getDifficultyConfig();

  for (let idx = enemies.length - 1; idx >= 0; idx--) {
    const en = enemies[idx];

    // 一般小怪／中級 Boss 死亡 0.42 秒霧氣碎裂消散動畫
    if (!en.isBoss && en.dyingTimer > 0) {
      en.dyingTimer -= dt;
      en.group.scale.multiplyScalar(Math.max(0.1, 1 - dt * 2.2));
      en.group.rotation.y += dt * 10;
      if (Math.random() < 0.65) {
        const mistCol = en.isMidBoss ? 0xffd54f : (en.kind === 'eater' ? 0xff7b00 : 0xc084fc);
        spawnDenseMistCloud(en.group.position, mistCol, 2, 0.9, en.isMidBoss ? 2.6 : 1.6, 0.55);
      }
      if (en.dyingTimer <= 0) {
        spawnShockwave(en.group.position, en.isMidBoss ? 0xffd54f : 0xff4d94, en.isMidBoss ? 11.0 : 3.5, 0.5);
        scene.remove(en.group);
        enemies.splice(idx, 1);
        if (player.lockedTarget === en) player.lockedTarget = null;
        player.kills++;
        document.getElementById('kill-val').textContent = player.kills;
        checkFloorEventsOnKill(en, player.pos, onShake);
      }
      continue;
    }

    if (en.kind === 'demonScale') {
      const boss = en.parentBoss;
      if (!boss || boss.hp <= 0) continue;
      en.knockback.set(0, 0, 0);
      en.orbitAngle += dt * 1.15;
      const bx = boss.group.position.x + Math.cos(en.orbitAngle) * 2.65;
      const bz = boss.group.position.z + Math.sin(en.orbitAngle) * 2.65;
      en.group.position.set(bx, boss.baseY + 1.38 + Math.sin(elapsedTime * 3.5 + en.orbitAngle) * 0.14, bz);
      en.crystalCore.rotation.y += dt * 2.5;
      en.goldRing.lookAt(playerHeadTarget);

      if (en.hitFlash > 0) {
        en.hitFlash -= dt;
        en.coreMat.color.setHex(0xffffff);
      } else {
        en.coreMat.color.setHex(0xff2a6d);
      }
      continue;
    }

    if (en.kind === 'boss') {
      const pm = en.pillarModel;
      const archId = pm.arch.id;

      // 魔神柱 3 秒紫色霧氣哀嚎消散演出
      if (en.dyingTimer > 0) {
        en.dyingTimer -= dt;
        const progress = Math.min(1, 1 - Math.max(0, en.dyingTimer / 3.0));
        pm.tiltPivot.rotation.z = Math.sin(elapsedTime * 28) * 0.08 * (1 - progress * 0.5);
        pm.tiltPivot.position.y = -progress * 3.2;
        pm.tiltPivot.scale.setScalar(Math.max(0.15, 1 - progress * 0.78));

        const purplePalette = [0xa855f7, 0xc084fc, 0x7e22ce, 0xe879f9];
        for (let m = 0; m < 3; m++) {
          const ang = Math.random() * Math.PI * 2;
          const rad = 0.6 + Math.random() * 2.8;
          const hOff = 0.6 + Math.random() * 5.2 * (1 - progress * 0.6);
          const puffPos = new THREE.Vector3(
            en.group.position.x + Math.cos(ang) * rad,
            en.baseY + hOff,
            en.group.position.z + Math.sin(ang) * rad
          );
          spawnSparks(puffPos, 2, purplePalette[Math.floor(Math.random() * purplePalette.length)], 4.8, 3.8);
        }

        if (Math.random() < 0.65) {
          const mistCol = purplePalette[Math.floor(Math.random() * purplePalette.length)];
          spawnDenseMistCloud(
            new THREE.Vector3(en.group.position.x, en.baseY + 0.8 + Math.random() * 3.8, en.group.position.z),
            mistCol, 3, 2.4, 3.6, 0.65
          );
        }

        if (en.dyingTimer <= 0) {
          spawnShockwave(en.group.position, 0xc084fc, 11.5, 0.65);
          scene.remove(en.group);
          enemies.splice(idx, 1);
          if (player.lockedTarget === en) player.lockedTarget = null;
          player.kills++;
          document.getElementById('kill-val').textContent = player.kills;
          checkFloorEventsOnKill(en, player.pos, onShake);
        }
        continue;
      }

      if (en.emergeTimer > 0) {
        en.emergeTimer = Math.max(0, en.emergeTimer - dt);
        en.group.position.y = en.baseY - (en.emergeTimer / 0.85) * 8.5;
      } else {
        en.group.position.y = en.baseY;
      }

      if (pm.ornamentRing) {
        pm.ornamentRing.rotation.z += dt * 1.2;
        pm.ornamentRing.rotation.y += dt * 0.6;
      }

      const sPosAttr = pm.smokePoints.geometry.attributes.position;
      for (let s = 0; s < pm.smokeMeta.length; s++) {
        const m = pm.smokeMeta[s];
        m.ang += dt * m.speed;
        let sy = sPosAttr.getY(s) + dt * m.rise;
        if (sy > 6.2) sy = 0.2;
        const rScale = 1 - (sy / 7.5) * 0.35;
        sPosAttr.setXYZ(s, Math.cos(m.ang) * m.rad * rScale, sy, Math.sin(m.ang) * m.rad * rScale);
      }
      sPosAttr.needsUpdate = true;

      if (en.hitFlash > 0) {
        en.hitFlash -= dt;
        pm.pillarMat.color.setHex(0xff99bb);
      } else if (en.stunTimer > 0) {
        pm.pillarMat.color.setHex(0xffe066);
      } else {
        pm.pillarMat.color.setHex(0xffffff);
      }

      if (en.scales.filter(s => s.hp > 0).length === 0 && en.stunTimer <= 0 && en.scaleRespawnTimer > 0) {
        en.scaleRespawnTimer -= dt;
        if (en.scaleRespawnTimer <= 0) {
          const hpScale = 1 + (floorState.floor - 1) * 0.35;
          en.scales = [];
          for (let i = 0; i < 3; i++) {
            en.scales.push(createDemonScaleEntity(en, i, en.group.position.x, en.group.position.z, hpScale));
          }
          updateBossHUD(en);
          showBanner('魔神鱗再生', '魔神柱重新展開了 3 顆結晶護盾！', 1800, true);
        }
      }

      const dx = player.pos.x - en.group.position.x;
      const dz = player.pos.z - en.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.15 && dist > 0.01 && Math.abs(player.pos.y - en.baseY) < 4.5) {
        const push = (2.15 - dist) / dist;
        player.pos.x += dx * push;
        player.pos.z += dz * push;
      }

      if (en.stunTimer > 0) {
        en.stunTimer -= dt;
        pm.tiltPivot.rotation.x = 0.24 + Math.sin(elapsedTime * 18) * 0.03;
        pm.tiltPivot.scale.set(1, 1, 1);
        if (en.stunTimer <= 0) {
          pm.tiltPivot.rotation.x = 0;
          updateBossHUD(en);
        }
        continue;
      }

      pm.pillarMesh.rotation.y += dt * 0.22;
      if (en.gazeFocusTimer > 0) en.gazeFocusTimer -= dt;

      const isFocusing = en.gazeFocusTimer > 0 || en.beamChargeTimer > 0 || (en.orbTimer > 0 && en.orbTimer < 0.75);
      for (const eyePivot of pm.eyes) {
        const ud = eyePivot.userData;
        if (isFocusing) {
          eyePivot.lookAt(playerHeadTarget);
          ud.curYaw = eyePivot.rotation.y;
          ud.curPitch = eyePivot.rotation.x;
        } else {
          ud.wanderTimer -= dt;
          if (ud.wanderTimer <= 0) {
            ud.wanderTimer = 0.7 + Math.random() * 1.6;
            ud.randYaw = (Math.random() - 0.5) * 1.35;
            ud.randPitch = (Math.random() - 0.5) * 0.95;
          }
          ud.curYaw += (ud.randYaw - ud.curYaw) * Math.min(1, dt * 4.5);
          ud.curPitch += (ud.randPitch - ud.curPitch) * Math.min(1, dt * 4.5);
          eyePivot.rotation.set(ud.curPitch, ud.curYaw, 0);
        }
      }

      if (diff.allowAdvancedMoves && (archId === 'forneus' || archId === 'amon') && en.emergeTimer <= 0 && dist < 24) {
        en.blackHoleTimer -= dt;
        if (en.blackHoleTimer <= 0) {
          en.blackHoleTimer = 9.5 * diff.cdMult;
          const midSpot = en.group.position.clone().lerp(player.pos, 0.55);
          spawnBlackHoleField(midSpot, 5.2, 13.0, 5.0);
          SoundFX.playChargeUp(0.8);
          showBanner('重力奇點展開', '黑洞引力場正在牽引！善用滑步 (Shift) 脫離中心', 1800, true);
        }
      }

      const isBarbatosOrAmon = archId === 'barbatos' || archId === 'amon';
      const slamRange = isBarbatosOrAmon ? 8.6 : 7.4;

      if (en.slamChargeTimer > 0) {
        en.slamChargeTimer -= dt;
        const p = 1 - (en.slamChargeTimer / (1.1 * diff.windupMult));
        pm.tiltPivot.rotation.y = en.slamTargetYaw;
        pm.tiltPivot.rotation.x = -Math.sin(Math.min(1, p) * Math.PI * 0.5) * 0.42;
        pm.tiltPivot.scale.set(1 - Math.min(1, p) * 0.08, 1 + Math.min(1, p) * 0.08, 1 - Math.min(1, p) * 0.08);

        if (en.slamChargeTimer <= 0) {
          pm.tiltPivot.rotation.x = 0.36;
          pm.tiltPivot.scale.set(1.18, 0.86, 1.18);
          en.slamRecoverTimer = 0.72;
          SoundFX.playHit(true);
          if (onShake) onShake(0.58);
          spawnSlamImpactVFX(en.group.position, pm.arch.slamColor, slamRange * 2.0);
          if (dist < slamRange && Math.abs(player.pos.y - en.baseY) < 1.8) {
            onPlayerHit(Math.round(((isBarbatosOrAmon ? 125 : 105) + (floorState.floor - 1) * 20) * diff.dmgMult), en.group.position);
          }
        }
        continue;
      } else if (en.slamRecoverTimer > 0) {
        en.slamRecoverTimer -= dt;
        pm.tiltPivot.rotation.x *= 0.86;
        pm.tiltPivot.scale.lerp(new THREE.Vector3(1, 1, 1), 0.18);
        if (en.slamRecoverTimer <= 0) {
          pm.tiltPivot.rotation.set(0, 0, 0);
          pm.tiltPivot.scale.set(1, 1, 1);
        }
      } else {
        en.slamTimer -= dt;
        if (en.slamTimer <= 0 && en.emergeTimer <= 0 && dist < slamRange && en.beamChargeTimer <= 0) {
          en.slamTimer = (isBarbatosOrAmon ? 4.8 : 6.8) * diff.cdMult;
          en.slamChargeTimer = 1.1 * diff.windupMult;
          en.slamTargetYaw = Math.atan2(dx, dz);
          SoundFX.playChargeUp(1.05 * diff.windupMult);
          spawnShockwave(en.group.position, pm.arch.slamColor, slamRange * 1.4, 1.05 * diff.windupMult);
          spawnSparks(en.group.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 18, pm.arch.slamColor, 4, 6);
          continue;
        }
      }

      en.orbTimer -= dt;
      if (en.orbTimer <= 0 && en.emergeTimer <= 0 && dist < 24 && en.beamChargeTimer <= 0) {
        const useSplitOrbs = diff.allowAdvancedMoves && (archId === 'flauros' || archId === 'amon');
        en.orbTimer = (useSplitOrbs ? 3.8 : 3.5) * diff.cdMult;
        en.gazeFocusTimer = 0.85;
        const eyeStart = new THREE.Vector3();

        if (useSplitOrbs) {
          for (let k = 0; k < 2; k++) {
            const eye = pm.eyes[(k * 4 + Math.floor(elapsedTime)) % pm.eyes.length];
            eye.getWorldPosition(eyeStart);
            const spreadTarget = player.pos.clone().add(new THREE.Vector3((k === 0 ? -1.8 : 1.8), 0, (k === 0 ? 1.4 : -1.4)));
            spawnDemonOrb(eyeStart, spreadTarget, Math.round((65 + (floorState.floor - 1) * 14) * diff.dmgMult), { isSplitParent: true, speed: 10.5 });
          }
        } else {
          for (let k = 0; k < 3; k++) {
            const eye = pm.eyes[(k * 3 + Math.floor(elapsedTime)) % pm.eyes.length];
            eye.getWorldPosition(eyeStart);
            const spreadTarget = player.pos.clone().add(new THREE.Vector3((k - 1) * 2.2, 0, (k - 1) * 1.8));
            spawnDemonOrb(eyeStart, spreadTarget, Math.round((55 + (floorState.floor - 1) * 12) * diff.dmgMult));
          }
        }
        SoundFX.playSkillChime(280, 140);
      }

      if (en.beamChargeTimer > 0) {
        en.beamChargeTimer -= dt;
        const pulse = 0.8 + Math.sin(elapsedTime * 36) * 0.45;
        clearBossWarnings();

        const warnMat = new THREE.LineBasicMaterial({ color: 0xff2a6d });
        en.chargedEyes.forEach((eye, iIdx) => {
          eye.userData.chargeFlash.visible = true;
          eye.userData.chargeFlash.scale.setScalar(pulse);
          const startP = new THREE.Vector3();
          eye.getWorldPosition(startP);
          const endP = en.chargedTargets[iIdx];
          bossWarningGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([startP, endP]), warnMat));
        });

        if (en.beamChargeTimer <= 0) {
          clearBossWarnings();
          en.chargedEyes.forEach(eye => { eye.userData.chargeFlash.visible = false; });
          SoundFX.playBeamLaser();
          if (onShake) onShake(0.28);
          en.gazeFocusTimer = 0.65;
          en.chargedEyes.forEach((eye, iIdx) => {
            spawnDemonEyeBeam(eye, en.chargedTargets[iIdx], Math.round((85 + (floorState.floor - 1) * 18) * diff.dmgMult), en.chargedSweeps[iIdx]);
          });
          en.chargedEyes = [];
          en.chargedTargets = [];
          en.chargedSweeps = [];
        }
      } else {
        en.beamTimer -= dt;
        if (en.beamTimer <= 0 && en.emergeTimer <= 0 && dist < 22) {
          const useCrossBeams = diff.allowAdvancedMoves && (archId === 'forneus' || archId === 'amon');
          en.beamTimer = 6.0 * diff.cdMult;
          en.beamChargeTimer = 1.1 * diff.windupMult;
          en.chargedEyes = [];
          en.chargedTargets = [];
          en.chargedSweeps = [];

          if (useCrossBeams) {
            const crossOffsets = [
              { aim: new THREE.Vector3(-4.2, 0.25, -4.2), sweep: new THREE.Vector3( 7.5, 0,  7.5) },
              { aim: new THREE.Vector3( 4.2, 0.25, -4.2), sweep: new THREE.Vector3(-7.5, 0,  7.5) },
              { aim: new THREE.Vector3(-4.2, 0.25,  4.2), sweep: new THREE.Vector3( 7.5, 0, -7.5) },
              { aim: new THREE.Vector3( 4.2, 0.25,  4.2), sweep: new THREE.Vector3(-7.5, 0, -7.5) }
            ];
            crossOffsets.forEach((cfg, cIdx) => {
              const eye = pm.eyes[(cIdx * 2) % pm.eyes.length];
              en.chargedEyes.push(eye);
              const tPos = player.pos.clone().add(cfg.aim);
              tPos.y = getGroundHeightAt(tPos.x, tPos.z) + 0.25;
              en.chargedTargets.push(tPos);
              en.chargedSweeps.push(cfg.sweep);
            });
          } else {
            for (let b = 0; b < 3; b++) {
              const eye = pm.eyes[(b * 2 + 1) % pm.eyes.length];
              const aimPos = player.pos.clone().add(new THREE.Vector3((b - 1) * 3.0, 0.25, (b - 1) * 2.5));
              aimPos.y = getGroundHeightAt(aimPos.x, aimPos.z) + 0.25;
              en.chargedEyes.push(eye);
              en.chargedTargets.push(aimPos);
              en.chargedSweeps.push(null);
            }
          }
          SoundFX.playChargeUp(1.05 * diff.windupMult);
        }
      }
      continue;
    }

    // --- C. 吞噬者 / 變形者（難度分級 + 紅光前搖預警） ---
    if (en.model.smokeAura) {
      const sa = en.model.smokeAura;
      const sAttr = sa.points.geometry.attributes.position;
      for (let s = 0; s < sa.smokeMeta.length; s++) {
        const m = sa.smokeMeta[s];
        m.ang += dt * m.speed;
        let sy = sAttr.getY(s) + dt * m.rise;
        if (sy > 2.8) sy = 0.1;
        sAttr.setXYZ(s, Math.cos(m.ang) * m.rad, sy, Math.sin(m.ang) * m.rad);
      }
      sAttr.needsUpdate = true;
    }

    if (en.hitFlash > 0) {
      en.hitFlash -= dt;
      en.model.bodyMat.color.setHex(0xffb3c6);
    } else {
      en.model.bodyMat.color.setHex(0xffffff);
    }

    if (en.knockback.lengthSq() > 0.01) {
      if (!en.isMidBoss) {
        moveEntitySafely(en.group.position, en.knockback.x * dt, en.knockback.z * dt, 0.75);
      }
      en.knockback.multiplyScalar(Math.pow(0.04, dt));
      if (!en.isMidBoss) continue;
    }

    if (en.attackCooldown > 0) en.attackCooldown -= dt;

    const toPlayer = new THREE.Vector3().subVectors(player.pos, en.group.position).setY(0);
    const dist = toPlayer.length();
    if (dist > 0.05 && en.attackState !== 'chargeDash') {
      en.group.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    }

    if (en.kind === 'eater') {
      const m = en.model;
      const dmgMult = (en.isMidBoss ? 1.45 : 1.0) * diff.dmgMult;

      if (en.attackState === 'none') {
        m.bodyGroup.rotation.set(0, 0, 0);
        m.jawPivot.rotation.x = 0.08 + Math.sin(elapsedTime * 5 + en.group.position.x) * 0.06;

        if (dist > 2.8 && dist < 22 && player.state !== 'npMeltout') {
          toPlayer.normalize();
          const spd = en.isMidBoss ? 4.3 : 3.9;
          moveEntitySafely(en.group.position, toPlayer.x * spd * dt, toPlayer.z * spd * dt, 0.8);

          const runPhase = elapsedTime * 11;
          const phaseOffsets = [0, Math.PI, Math.PI * 0.85, Math.PI * 1.85];
          m.legs.forEach((leg, lIdx) => {
            const ph = runPhase + phaseOffsets[lIdx];
            const swing = Math.sin(ph);
            const lift = Math.max(0, Math.cos(ph));
            leg.hipPivot.rotation.x = swing * 0.48;
            leg.shinPivot.rotation.x = -0.15 + lift * 0.72;
          });
          m.bodyGroup.position.y = 0.88 + Math.abs(Math.sin(runPhase)) * 0.09;
        } else {
          m.legs.forEach(leg => {
            leg.hipPivot.rotation.x *= 0.85;
            leg.shinPivot.rotation.x *= 0.85;
          });
        }

        if (en.attackCooldown <= 0 && Math.abs(player.pos.y - en.group.position.y) < 2.2) {
          if (en.isMidBoss && dist <= 7.8 && Math.random() < 0.38) {
            en.attackState = 'roarStun';
            en.attackAnimTimer = 0;
            en.attackDealt = false;
            SoundFX.playChargeUp(0.95 * diff.windupMult);
            spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 0xff2a6d, 4.2, 0.65);
            spawnShockwave(en.group.position, m.variant.trim, 9.5, 0.95 * diff.windupMult);
          } else if (diff.allowAdvancedMoves && dist > 4.2 && dist <= 14.5) {
            en.attackState = 'chargeWindup';
            en.attackAnimTimer = 0;
            en.attackDealt = false;
            en.chargeDir.copy(toPlayer).normalize();
            SoundFX.playChargeUp(1.1 * diff.windupMult);
            spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xff2a6d, 3.6, 0.65);
            spawnShockwave(en.group.position, m.variant.glow, 5.4, 1.15 * diff.windupMult);
          } else if (dist <= 3.8) {
            en.attackState = Math.random() < 0.5 ? 'bite' : 'headbutt';
            en.attackAnimTimer = 0;
            en.attackDealt = false;
            spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xff4d6d, 2.8, 0.45);
          }
        }
      } else if (en.attackState === 'chargeWindup') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (1.2 * diff.windupMult));
        m.bodyGroup.position.y = 0.88 - p * 0.24;
        m.bodyGroup.rotation.x = -p * 0.28;
        if (Math.random() < 0.48) {
          spawnSparks(en.group.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 2, m.variant.glow, 4, 3);
        }
        if (p >= 1) {
          en.attackState = 'chargeDash';
          en.attackAnimTimer = 0;
          SoundFX.playSlash(360, 0.25);
          spawnSlashWave(en.group.position, en.group.rotation.y, 0.1, m.variant.glow, 1.75);
        }
      } else if (en.attackState === 'chargeDash') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / 0.62);
        const dashSpd = en.isMidBoss ? 27.0 : 23.5;
        moveEntitySafely(en.group.position, en.chargeDir.x * dashSpd * dt, en.chargeDir.z * dashSpd * dt, 0.85);
        m.bodyGroup.position.y = 0.88;
        m.bodyGroup.rotation.x = 0.24;
        if (Math.random() < 0.55) spawnSparks(en.group.position, 2, m.variant.trim, 5, 3);

        if (!en.attackDealt && player.pos.distanceTo(en.group.position) < (en.isMidBoss ? 3.0 : 2.3)) {
          en.attackDealt = true;
          spawnShockwave(en.group.position, m.variant.glow, 4.8, 0.38);
          SoundFX.playHit(true);
          onPlayerHit(Math.round((72 + (floorState.floor - 1) * 16) * dmgMult), en.group.position);
          const push = en.chargeDir.clone().multiplyScalar(2.4);
          moveEntitySafely(player.pos, push.x, push.z, 0.5);
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.45 * diff.cdMult;
        }
      } else if (en.attackState === 'roarStun') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (1.15 * diff.windupMult));
        if (p < 0.55) {
          m.jawPivot.rotation.x = (p / 0.55) * 0.95;
          m.bodyGroup.rotation.x = -(p / 0.55) * 0.35;
        } else {
          m.jawPivot.rotation.x = 0.95;
          if (!en.attackDealt) {
            en.attackDealt = true;
            SoundFX.playBeamLaser();
            if (onShake) onShake(0.45);
            spawnShockwave(en.group.position, m.variant.glow, 11.5, 0.55);
            spawnShockwave(en.group.position, 0xffffff, 8.5, 0.45);
            spawnSparks(en.group.position.clone().add(new THREE.Vector3(0, 1.8, 0)), 26, m.variant.glow, 10, 6);
            if (dist < 7.8) {
              onPlayerHit(Math.round(62 * dmgMult), en.group.position);
              if (onPlayerStun) onPlayerStun(1.35);
            }
          }
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.75 * diff.cdMult;
        }
      } else if (en.attackState === 'bite') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (0.58 * diff.windupMult));
        if (p < 0.5) {
          m.jawPivot.rotation.x = (p / 0.5) * 0.75;
          m.bodyGroup.position.y = 0.88 + (p / 0.5) * 0.25;
        } else {
          m.jawPivot.rotation.x = Math.max(0, (1 - (p - 0.5) / 0.5) * 0.75);
          moveEntitySafely(en.group.position, Math.sin(en.group.rotation.y) * 6.5 * dt, Math.cos(en.group.rotation.y) * 6.5 * dt, 0.75);
          if (!en.attackDealt) {
            en.attackDealt = true;
            const bitePos = en.group.position.clone().add(new THREE.Vector3(Math.sin(en.group.rotation.y) * 1.4, 0.8, Math.cos(en.group.rotation.y) * 1.4));
            spawnSparks(bitePos, 10, m.variant.glow, 5, 4);
            SoundFX.playSlash(420, 0.14);
            if (player.pos.distanceTo(bitePos) < (en.isMidBoss ? 2.6 : 2.1)) {
              onPlayerHit(Math.round((50 + (floorState.floor - 1) * 14) * dmgMult), en.group.position);
            }
          }
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.35 * diff.cdMult;
        }
      } else if (en.attackState === 'headbutt') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (0.66 * diff.windupMult));
        if (p < 0.55) {
          m.bodyGroup.rotation.x = -(p / 0.55) * 0.55;
          m.bodyGroup.position.y = 0.88 + (p / 0.55) * 0.35;
        } else {
          m.bodyGroup.rotation.x = 0.25 * (1 - (p - 0.55) / 0.45);
          m.bodyGroup.position.y = 0.88;
          if (!en.attackDealt) {
            en.attackDealt = true;
            spawnSlashWave(en.group.position, en.group.rotation.y, Math.PI / 2, m.variant.glow, 1.35);
            spawnShockwave(en.group.position, m.variant.trim, 3.8, 0.35);
            SoundFX.playHit(true);
            if (player.pos.distanceTo(en.group.position) < (en.isMidBoss ? 3.5 : 2.9)) {
              onPlayerHit(Math.round((64 + (floorState.floor - 1) * 16) * dmgMult), en.group.position);
            }
          }
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.55 * diff.cdMult;
        }
      }
    }

if (en.kind === 'sakuraWorm') {
      const m = en.model;
      const dmgMult = (en.isMidBoss ? 1.4 : 1.0) * diff.dmgMult;
      const cubes = m.cubes;
      const lerpSpd = Math.min(1, dt * 8.5);

      m.coreMesh.rotation.y += dt * 2.2;
      m.coreMesh.rotation.x += dt * 1.4;

      // 輔助函式：將 12 顆方塊平滑移動到目標陣列座標
      const setCubeTarget = (i, tx, ty, tz, rx = 0, ry = 0) => {
        cubes[i].position.lerp(new THREE.Vector3(tx, ty, tz), lerpSpd);
        cubes[i].rotation.x += (rx - cubes[i].rotation.x) * lerpSpd;
        cubes[i].rotation.y += (ry - cubes[i].rotation.y) * lerpSpd;
      };

      if (en.attackState === 'none') {
        // [1] 待機：立體 X 字交叉爪狀陣列 + 呼吸浮動
        const breath = Math.sin(elapsedTime * 3.0 + en.group.position.x) * 0.14;
        for (let i = 0; i < 12; i++) {
          const arm = i % 4;
          const seg = Math.floor(i / 4) + 1;
          const ang = (arm * Math.PI) / 2 + Math.PI / 4 + Math.sin(elapsedTime * 1.5) * 0.12;
          const r = 0.65 + seg * 0.58;
          const yOff = (arm % 2 === 0 ? 1 : -1) * seg * 0.42 + breath;
          setCubeTarget(i, Math.cos(ang) * r, 1.85 + yOff, Math.sin(ang) * 0.55, elapsedTime * 0.6, ang);
        }

        if (dist > 7.5 && dist < 24 && player.state !== 'npMeltout') {
          toPlayer.normalize();
          const spd = en.isMidBoss ? 3.8 : 3.2;
          moveEntitySafely(en.group.position, toPlayer.x * spd * dt, toPlayer.z * spd * dt, 0.8);
        } else if (dist < 4.8 && player.state !== 'npMeltout') {
          toPlayer.normalize();
          moveEntitySafely(en.group.position, -toPlayer.x * 1.5 * dt, -toPlayer.z * 1.5 * dt, 0.8);
        }

        if (en.attackCooldown <= 0 && Math.abs(player.pos.y - en.group.position.y) < 3.0) {
          const roll = Math.random();
          if (en.isMidBoss && diff.allowAdvancedMoves && dist <= 13.5 && roll < 0.34) {
            // 中級 Boss 專屬：衝刺 + 方塊牢籠綑綁
            en.attackState = 'dashBindWindup';
            en.attackAnimTimer = 0;
            en.attackDealt = false;
            en.dashDir.copy(toPlayer).normalize();
            SoundFX.playChargeUp(0.95 * diff.windupMult);
            spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 0xff2a6d, 4.2, 0.7);
            spawnShockwave(en.group.position, 0xff2a85, 6.2, 0.85 * diff.windupMult);
          } else if (diff.allowAdvancedMoves && dist <= 18.0 && roll < 0.62) {
            // 雙環旋轉光束
            en.attackState = 'beamSpin';
            en.attackAnimTimer = 0;
            en.attackDealt = false;
            SoundFX.playChargeUp(1.1 * diff.windupMult);
            spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 1.9, 0)), 0xff66c4, 3.8, 0.75);
          } else if (dist <= 19.0) {
            // 弧形光彈
            en.attackState = 'orbVolley';
            en.attackAnimTimer = 0;
            en.attackDealt = false;
            spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 1.9, 0)), 0xff85c0, 2.8, 0.45);
          }
        }
      } else if (en.attackState === 'orbVolley') {
        // [2] 基本攻擊：方塊重組為弧形弓狀發射架，射出櫻色光彈
        en.attackAnimTimer += dt;
        const dur = 0.95 * diff.windupMult;
        const p = Math.min(1, en.attackAnimTimer / dur);

        for (let i = 0; i < 12; i++) {
          const t = (i / 11) - 0.5;
          const tx = Math.sin(t * Math.PI * 1.15) * 2.1;
          const ty = 1.85 + Math.cos(t * Math.PI * 0.9) * 1.15 - 0.5;
          const tz = 0.85 - Math.abs(t) * 0.9;
          setCubeTarget(i, tx, ty, tz, 0, t * 1.2);
        }

        if (p >= 0.58 && !en.attackDealt) {
          en.attackDealt = true;
          const origin = new THREE.Vector3();
          m.coreObj.getWorldPosition(origin);
          SoundFX.playSkillChime(520, 980);
          const count = en.isMidBoss ? 3 : 1;
          for (let k = 0; k < count; k++) {
            const spread = (k - (count - 1) * 0.5) * 1.8;
            const aim = player.pos.clone().add(new THREE.Vector3(spread, 0, 0));
            spawnDemonOrb(origin, aim, Math.round((48 + (floorState.floor - 1) * 10) * dmgMult), {
              speed: 11.5,
              scale: 0.9,
              coreColor: 0xffe4f3,
              ringColor: 0xff2a85
            });
          }
        }

        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.6 * diff.cdMult;
        }
      } else if (en.attackState === 'beamSpin') {
        // [3] 蓄力攻擊：前後雙層旋轉加速環 + 核心射出櫻色光束
        en.attackAnimTimer += dt;
        const dur = 1.55 * diff.windupMult;
        const p = Math.min(1, en.attackAnimTimer / dur);
        const spinSpd = 2.5 + p * 12.0;

        for (let i = 0; i < 12; i++) {
          const isFront = i < 6;
          const idxInRing = i % 6;
          const ang = (idxInRing / 6) * Math.PI * 2 + elapsedTime * (isFront ? spinSpd : -spinSpd);
          const r = isFront ? 1.15 : 1.75;
          const zOff = isFront ? 1.05 : -0.45;
          setCubeTarget(i, Math.cos(ang) * r, 1.85 + Math.sin(ang) * r, zOff, elapsedTime * 4, ang);
        }

        if (p >= 0.72 && !en.attackDealt) {
          en.attackDealt = true;
          SoundFX.playBeamLaser();
          if (onShake) onShake(0.28);
          const aimGround = player.pos.clone();
          aimGround.y = getGroundHeightAt(aimGround.x, aimGround.z) + 0.25;
          spawnDemonEyeBeam(m.coreObj, aimGround, Math.round((78 + (floorState.floor - 1) * 14) * dmgMult), null);
        }

        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 2.0 * diff.cdMult;
        }
      } else if (en.attackState === 'dashBindWindup') {
        // [4-A] 中級 Boss 專屬：方塊大範圍擴散蓄力
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (0.85 * diff.windupMult));
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          setCubeTarget(i, Math.cos(ang) * (2.6 + p * 0.6), 1.85 + Math.sin(ang) * 1.4, -0.4, elapsedTime * 3, ang);
        }
        if (p >= 1) {
          en.attackState = 'dashBindLunge';
          en.attackAnimTimer = 0;
          SoundFX.playSlash(420, 0.22);
        }
      } else if (en.attackState === 'dashBindLunge') {
        // [4-B] 向前突進，命中玩家則展開方塊牢籠禁錮
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / 0.55);
        moveEntitySafely(en.group.position, en.dashDir.x * 22.0 * dt, en.dashDir.z * 22.0 * dt, 0.85);

        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          setCubeTarget(i, Math.cos(ang) * 1.5, 1.85 + Math.sin(ang) * 1.2, 1.35, elapsedTime * 5, ang);
        }

        if (!en.attackDealt && player.pos.distanceTo(en.group.position) < 2.8) {
          en.attackDealt = true;
          const isDodging = player.state === 'dash' || player.dodgeWindowTimer > 0 || player.state === 'perfectDodge' || player.state === 'perfectCounter' || player.state === 'npMeltout';
          if (isDodging) {
            // 觸發完美閃避（免疫綑綁）
            onPlayerHit(0, en.group.position);
            en.attackState = 'none';
            en.attackCooldown = 1.6 * diff.cdMult;
          } else {
            en.attackState = 'dashBindHold';
            en.attackAnimTimer = 0;
            en.bindTickTimer = 0;
            en.bindTargetPos.copy(player.pos);
            if (onPlayerStun) onPlayerStun(1.8);
            showBanner('櫻之束縛！', '遭受多段禁錮傷害（善用 Shift 閃避突進）', 1600, true);
          }
        } else if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.8 * diff.cdMult;
        }
      } else if (en.attackState === 'dashBindHold') {
        // [4-C] 旋轉方塊牢籠包覆玩家 1.8 秒並造成連續多段跳字傷害
        en.attackAnimTimer += dt;
        en.bindTickTimer += dt;
        const dur = 1.8;

        for (let i = 0; i < 12; i++) {
          const layer = i < 6 ? 0.85 : 1.75;
          const ang = (i % 6) * (Math.PI / 3) + elapsedTime * 5.2;
          const worldTarget = new THREE.Vector3(
            player.pos.x + Math.cos(ang) * 1.25,
            player.pos.y + layer,
            player.pos.z + Math.sin(ang) * 1.25
          );
          const localTarget = en.group.worldToLocal(worldTarget.clone());
          setCubeTarget(i, localTarget.x, localTarget.y, localTarget.z, elapsedTime * 4, ang);
        }

        if (en.bindTickTimer >= 0.42) {
          en.bindTickTimer = 0;
          SoundFX.playHit(false);
          spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 8, 0xff66c4, 5, 4);
          onPlayerHit(Math.round(36 * dmgMult), en.group.position);
        }

        if (en.attackAnimTimer >= dur) {
          en.attackState = 'none';
          en.attackCooldown = 2.4 * diff.cdMult;
        }
      }
      continue;
    }

    if (en.kind === 'shapeshifter') {
      const m = en.model;
      const dmgMult = (en.isMidBoss ? 1.45 : 1.0) * diff.dmgMult;

      m.oozeBlobs.forEach((b, bIdx) => {
        const s = 1 + Math.sin(elapsedTime * 3.5 + bIdx) * 0.18;
        b.blob.scale.set(1.3 * s, 0.45, 1.3 * s);
      });

      if (en.attackState === 'none') {
        m.bodyGroup.rotation.set(0, 0, 0);
        m.bodyGroup.position.y = Math.sin(elapsedTime * 2.5 + en.group.position.x) * 0.10;
        m.tentacles.forEach(tc => {
          tc.pivot.rotation.z = tc.side * (0.08 + Math.sin(elapsedTime * 3 + tc.idx) * 0.06);
          tc.pivot.rotation.x = 0;
        });

        if (dist > 6.8 && dist < 20 && player.state !== 'npMeltout') {
          toPlayer.normalize();
          moveEntitySafely(en.group.position, toPlayer.x * 2.9 * dt, toPlayer.z * 2.9 * dt, 0.75);
        } else if (dist < 4.5 && player.state !== 'npMeltout') {
          toPlayer.normalize();
          moveEntitySafely(en.group.position, -toPlayer.x * 1.4 * dt, -toPlayer.z * 1.4 * dt, 0.75);
        }

        if (en.attackCooldown <= 0 && Math.abs(player.pos.y - en.group.position.y) < 2.5) {
          if (en.isMidBoss) {
            if (dist > 7.5 || !diff.allowAdvancedMoves) {
              if (diff.allowAdvancedMoves && dist <= 14.5 && Math.random() < 0.42) {
                en.attackState = 'spreadOrbs';
                en.attackAnimTimer = 0;
                en.attackDealt = false;
                SoundFX.playChargeUp(0.75 * diff.windupMult);
                spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xff2a6d, 3.6, 0.55);
              } else if (dist <= 13.5) {
                en.attackState = 'tentacleSlam';
                en.attackAnimTimer = 0;
                en.attackDealt = false;
                en.targetCagePos.copy(player.pos);
                spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xff2a6d, 3.2, 0.5);
                spawnShockwave(en.targetCagePos, m.variant.edge, 3.8, 0.75 * diff.windupMult);
              }
            } else {
              en.attackState = 'vortexSpin';
              en.attackAnimTimer = 0;
              en.attackDealt = false;
              en.spinTickTimer = 0;
              SoundFX.playChargeUp(0.7);
              spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 0xff2a6d, 4.0, 0.6);
              spawnShockwave(en.group.position, m.variant.edge, 7.5, 0.65);
            }
          } else {
            const closeMeleeRange = 5.6;
            if (dist <= closeMeleeRange && Math.random() < 0.82) {
              en.attackState = 'ribbonCombo2';
              en.attackAnimTimer = 0;
              en.attackDealt = false;
              en.comboSecondHitDone = false;
              spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 1.9, 0)), 0xff2a6d, 3.0, 0.48);
            } else if (dist <= 10.5) {
              en.attackState = 'tentacleSlam';
              en.attackAnimTimer = 0;
              en.attackDealt = false;
              en.targetCagePos.copy(player.pos);
              spawnCrossGlint(en.group.position.clone().add(new THREE.Vector3(0, 1.9, 0)), 0xff2a6d, 2.8, 0.48);
              spawnShockwave(en.targetCagePos, m.variant.edge, 3.6, 0.75 * diff.windupMult);
            }
          }
        }
      } else if (en.attackState === 'vortexSpin') {
        en.attackAnimTimer += dt;
        en.spinTickTimer = (en.spinTickTimer || 0) + dt;
        const dur = 1.45;
        const p = Math.min(1, en.attackAnimTimer / dur);

        m.bodyGroup.rotation.y = p * Math.PI * 7.0;
        m.tentacles.forEach(tc => {
          tc.pivot.rotation.z = tc.side * 1.28;
          tc.pivot.rotation.x = Math.sin(elapsedTime * 18 + tc.idx) * 0.22;
        });

        if (dist > 1.8 && dist < 10.5 && player.state !== 'npMeltout') {
          const pullDir = en.group.position.clone().sub(player.pos).setY(0).normalize();
          moveEntitySafely(player.pos, pullDir.x * 5.2 * dt, pullDir.z * 5.2 * dt, 0.5);
          if (Math.random() < 0.45) {
            spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 1, m.variant.trim, 3, 2);
          }
        }

        if (en.spinTickTimer >= 0.34) {
          en.spinTickTimer = 0;
          SoundFX.playSlash(620, 0.12);
          spawnSlashWave(en.group.position, m.bodyGroup.rotation.y, 0.08, m.variant.trim, 2.25);
          if (dist < 4.6) {
            onPlayerHit(Math.round(32 * dmgMult), en.group.position);
          }
        }

        if (p >= 1) {
          m.bodyGroup.rotation.y = 0;
          en.attackState = 'ribbonCombo2';
          en.attackAnimTimer = 0;
          en.attackDealt = false;
          en.comboSecondHitDone = false;
        }
      } else if (en.attackState === 'tentacleSlam') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (0.95 * diff.windupMult));
        if (p < 0.72) {
          const spread = Math.sin((p / 0.72) * (Math.PI / 2));
          m.tentacles.forEach(tc => {
            tc.pivot.rotation.z = tc.side * (0.25 + spread * (0.95 - tc.idx * 0.16));
            tc.pivot.rotation.x = Math.sin(elapsedTime * 14 + tc.idx) * 0.12;
          });
        } else {
          m.tentacles.forEach(tc => { tc.pivot.rotation.z = tc.side * 0.12; });
          if (!en.attackDealt) {
            en.attackDealt = true;
            spawnShapeshifterRibbonCage(
              en.targetCagePos,
              m.variant.trim,
              Math.round((62 + (floorState.floor - 1) * 16) * dmgMult),
              player.pos,
              onPlayerHit
            );
          }
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.45 * diff.cdMult;
        }
      } else if (en.attackState === 'ribbonCombo2') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (0.92 * diff.windupMult));
        const reach = en.isMidBoss ? 7.2 : 5.4;

        if (p < 0.48) {
          const sub = p / 0.48;
          m.bodyGroup.rotation.y = Math.sin(sub * Math.PI) * 0.75;
          m.tentacles.forEach(tc => {
            tc.pivot.rotation.x = -Math.sin(sub * Math.PI) * 1.45;
            tc.pivot.rotation.z = tc.side * 0.55;
          });
          if (sub >= 0.42 && !en.attackDealt) {
            en.attackDealt = true;
            SoundFX.playSlash(540, 0.14);
            spawnSlashWave(en.group.position, en.group.rotation.y, 0.25, m.variant.trim, 1.85);
            if (dist < reach) {
              onPlayerHit(Math.round((46 + (floorState.floor - 1) * 12) * dmgMult), en.group.position);
              const push = toPlayer.clone().normalize().multiplyScalar(3.4);
              moveEntitySafely(player.pos, push.x, push.z, 0.5);
            }
          }
        } else {
          const sub = (p - 0.48) / 0.52;
          m.bodyGroup.rotation.y = -Math.sin(sub * Math.PI) * 0.95;
          m.tentacles.forEach(tc => {
            tc.pivot.rotation.x = -Math.sin(sub * Math.PI) * 1.55;
            tc.pivot.rotation.z = -tc.side * 0.35;
          });
          if (sub >= 0.42 && !en.comboSecondHitDone) {
            en.comboSecondHitDone = true;
            SoundFX.playSlash(660, 0.16);
            spawnSlashWave(en.group.position, en.group.rotation.y, -0.35, m.variant.edge, 2.15);
            if (dist < reach + 0.5) {
              onPlayerHit(Math.round((58 + (floorState.floor - 1) * 14) * dmgMult), en.group.position);
              const push = toPlayer.clone().normalize().multiplyScalar(5.8);
              moveEntitySafely(player.pos, push.x, push.z, 0.5);
            }
          }
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.5 * diff.cdMult;
        }
      } else if (en.attackState === 'spreadOrbs') {
        en.attackAnimTimer += dt;
        const p = Math.min(1, en.attackAnimTimer / (1.05 * diff.windupMult));
        const spread = Math.sin(Math.min(1, p / 0.65) * (Math.PI / 2));
        m.tentacles.forEach(tc => {
          tc.pivot.rotation.z = tc.side * (0.45 + spread * 1.15);
          tc.pivot.rotation.x = -0.15;
        });

        if (p >= 0.62 && !en.attackDealt) {
          en.attackDealt = true;
          SoundFX.playSkillChime(380, 760);
          const origin = en.group.position.clone().add(new THREE.Vector3(0, 2.2, 0));
          const baseYaw = en.group.rotation.y;
          for (let s = -2; s <= 2; s++) {
            const ang = baseYaw + s * 0.22;
            const aimPos = new THREE.Vector3(
              origin.x + Math.sin(ang) * 12,
              player.pos.y,
              origin.z + Math.cos(ang) * 12
            );
            spawnDemonOrb(origin, aimPos, Math.round(58 * dmgMult), {
              speed: 12.5,
              scale: 0.85,
              coreColor: 0xfef08a,
              ringColor: m.variant.trim
            });
          }
        }
        if (p >= 1) {
          en.attackState = 'none';
          en.attackCooldown = 1.55 * diff.cdMult;
        }
      }
    }
  }
}