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
  spawnSakuraCannonBeam, spawnDenseMistCloud,
  spawnSupportTether, attachSupportBuffHalo, spawnSakuraDebuffZone, spawnSakuraPetalBurst,
  applyKiaraPhase2Atmosphere, palmArenaState, activateKiaraPalmArena, warmUpMeshInScene,
  createKiaraCradlingHandsPair,
  spawnKiaraPalmWave, spawnKiaraPillarLightning,
  spawnKiaraHexSigil, spawnKiaraHiganBeam, spawnKiaraBreathWave,
  spawnKiaraGoteishinkanVFX, spawnKiaraNpWhiteArms, stopKiaraNpWhiteArms,
  spawnKiaraGroundRift, stopKiaraGroundRift, getKiaraGroundRiftState, spawnDamageNumber,
  spawnPoisonPoolZone, spawnPillarShockRing, spawnPillarSweepLaser, clearPillarSpecialVFX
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

// =========================================================================
// [EXIT PORTAL] 賽博神道鳥居（SE.RA.PH Torii）+ 青紫火焰漩渦 Shader + 魔法陣
// =========================================================================
export const exitPortalGroup = new THREE.Group();
exitPortalGroup.visible = false;
scene.add(exitPortalGroup);

function createCurvedToriiBeamGeometry(width, height, depth, segX, curveHeight, tipFlare = 0.04) {
  const geo = new THREE.BoxGeometry(width, height, depth, segX, 2, 2);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);
    const absNx = Math.min(1, Math.abs(x) / halfW);
    const lift = curveHeight * Math.pow(absNx, 2.35);
    // 頂面兩端微向外展，呈現傳統明神鳥居笠木／島木反翹剪影
    if (y > 0) {
      x *= 1 + tipFlare * Math.pow(absNx, 2.0);
    }
    pos.setXYZ(i, x, y + lift, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCyberRunePlaqueTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#071124';
  ctx.fillRect(0, 0, 256, 384);

  // 外框金青雙線
  ctx.strokeStyle = '#38C6F4';
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 228, 356);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, 204, 332);

  // SE.RA.PH 幾何賽博符文（菱形核心 + 光路刻紋）
  ctx.save();
  ctx.translate(128, 192);
  ctx.shadowColor = '#38C6F4';
  ctx.shadowBlur = 18;
  ctx.strokeStyle = '#AEEFFF';
  ctx.lineWidth = 5;

  // 外菱形
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.lineTo(66, 0);
  ctx.lineTo(0, 118);
  ctx.lineTo(-66, 0);
  ctx.closePath();
  ctx.stroke();

  // 中央聖徽交叉與雙環
  ctx.strokeStyle = '#5CE8FF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -90);
  ctx.lineTo(0, 90);
  ctx.moveTo(-48, -32);
  ctx.lineTo(48, -32);
  ctx.moveTo(-48, 32);
  ctx.lineTo(48, 32);
  ctx.stroke();

  // 核心金色節點
  ctx.fillStyle = '#FDE047';
  ctx.shadowColor = '#FDE047';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCyberMagicCircleTexture(mode = 'outer') {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);
  ctx.translate(cx, cy);

  if (mode === 'outer') {
    // 柔和青紫發光光暈底
    const bg = ctx.createRadialGradient(0, 0, 40, 0, 0, 245);
    bg.addColorStop(0.0, 'rgba(56, 198, 244, 0.24)');
    bg.addColorStop(0.55, 'rgba(138, 124, 224, 0.16)');
    bg.addColorStop(0.85, 'rgba(56, 198, 244, 0.28)');
    bg.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, 248, 0, Math.PI * 2);
    ctx.fill();

    // 雙層精密電子主環
    ctx.shadowColor = '#38C6F4';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#6CE8FF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#8A7CE0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 206, 0, Math.PI * 2);
    ctx.stroke();

    // 外圈 36 刻度與 12 個賽博符文節點
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const r0 = isMajor ? 206 : 214;
      const r1 = 232;
      ctx.strokeStyle = isMajor ? '#FDE047' : 'rgba(174, 239, 255, 0.72)';
      ctx.lineWidth = isMajor ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();

      if (isMajor) {
        const rx = Math.cos(a + Math.PI / 12) * 219;
        const ry = Math.sin(a + Math.PI / 12) * 219;
        ctx.fillStyle = '#AEEFFF';
        ctx.beginPath();
        ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 交錯八芒賽博幾何陣
    ctx.strokeStyle = 'rgba(92, 232, 255, 0.82)';
    ctx.lineWidth = 2.6;
    for (let rot = 0; rot < 2; rot++) {
      ctx.save();
      ctx.rotate((rot * Math.PI) / 4);
      ctx.strokeRect(-142, -142, 284, 284);
      ctx.restore();
    }

    // 內圓電子虛線環
    ctx.save();
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 142, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    // 內層反向旋轉六芒賽博符文陣
    ctx.shadowColor = '#8A7CE0';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#AEEFFF';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 210, 0, Math.PI * 2);
    ctx.stroke();

    // 雙三角六芒陣
    for (let k = 0; k < 2; k++) {
      ctx.strokeStyle = k === 0 ? '#38C6F4' : '#A78BFA';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + (k * Math.PI) / 3;
        const px = Math.cos(a) * 204;
        const py = Math.sin(a) * 204;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // 6 道徑向數據光弧
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2 + 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, 165, a0, a0 + 0.45);
      ctx.stroke();
    }

    // 中心發光點陣環
    ctx.strokeStyle = '#E0F7FF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPortalGlowSpriteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.32, 'rgba(220, 248, 255, 0.85)');
  g.addColorStop(0.7, 'rgba(140, 190, 255, 0.25)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPortalDepthBackdropTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  g.addColorStop(0.0, 'rgba(6, 16, 46, 0.72)');
  g.addColorStop(0.55, 'rgba(18, 22, 64, 0.44)');
  g.addColorStop(0.85, 'rgba(34, 18, 72, 0.14)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPortalVortexShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          val += amp * valueNoise(p);
          p = rot * p * 2.04 + vec2(1.7, 9.2);
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        // 中心標準化座標與極座標轉換
        vec2 p = (vUv - 0.5) * 2.0;
        vec2 ep = vec2(p.x * 1.05, p.y * 0.96);
        float r = length(ep);
        float angle = atan(ep.y, ep.x);

        // 極座標深海星雲漩渦 ＋ 水波折射流場
        float swirl = angle + 2.35 / (r + 0.34) - uTime * 1.35;
        vec2 swirlUv = vec2(cos(swirl), sin(swirl)) * (1.35 + r * 1.65);
        float n1 = fbm(swirlUv + vec2(r * 2.2 - uTime * 0.95, uTime * 0.42));
        float n2 = fbm(ep * 3.4 + vec2(n1 * 1.5 - uTime * 0.58, -n1 * 1.1 + uTime * 0.48));

        // 細膩水波折射干擾紋
        float waterRipple = 0.5 + 0.5 * sin(r * 19.0 - uTime * 4.2 + n1 * 5.2);
        float spiralArm = 0.5 + 0.5 * sin(angle * 3.0 + r * 6.5 - uTime * 2.6 + n2 * 3.8);

        // 內外雙色電漿火焰擾動半徑
        float flameJitter = (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.14;
        float rWarp = r + flameJitter;

        // Meltryllis 主題色：深海星雲基底 -> 內圈亮青 (#38C6F4 / #AEEFFF) -> 外圈紫羅蘭 (#8A7CE0)
        vec3 deepSeaCol   = vec3(0.05, 0.16, 0.42);
        vec3 cyanBright   = vec3(0.22, 0.78, 0.96);  // #38C6F4
        vec3 iceWhite     = vec3(0.68, 0.94, 1.00);  // #AEEFFF
        vec3 violetHalo   = vec3(0.54, 0.49, 0.88);  // #8A7CE0
        vec3 sakuraAccent = vec3(0.86, 0.46, 0.88);

        // 漩渦內部深海星雲發光絲帶
        float coreRegion = 1.0 - smoothstep(0.0, 0.82, rWarp);
        float nebulaRibbon = pow(clamp(n2 * 0.75 + spiralArm * 0.42, 0.0, 1.0), 1.55);
        float centerEye = exp(-r * 4.2) * (0.65 + 0.35 * sin(uTime * 3.2));

        vec3 coreColor = mix(deepSeaCol, cyanBright, nebulaRibbon * 0.85 + waterRipple * 0.24);
        coreColor = mix(coreColor, violetHalo, clamp((r * 0.95) * (0.45 + 0.55 * n1), 0.0, 0.78));
        coreColor += iceWhite * (centerEye * 0.75 + pow(nebulaRibbon * waterRipple, 2.2) * 0.55);

        // 內圈高亮度青色電漿火環
        float innerFlame = exp(-pow((rWarp - 0.66) / 0.135, 2.0));
        float innerSparks = smoothstep(0.45, 0.85, n1) * innerFlame;

        // 外圈紫羅蘭不規則火焰光暈
        float outerFlame = exp(-pow((rWarp - 0.80) / 0.155, 2.0));
        float outerFlicker = (0.72 + 0.42 * n2) * outerFlame;

        vec3 color = coreColor * coreRegion * 1.05;
        color += mix(cyanBright, iceWhite, 0.45 + 0.55 * innerSparks) * innerFlame * 1.28;
        color += mix(violetHalo, sakuraAccent, 0.28 * n1) * outerFlicker * 1.15;

        // 四邊自然羽化 ＋ 橢圓邊界柔化（徹底消除生硬矩形切割線）
        float edgeX = smoothstep(0.0, 0.20, vUv.x) * smoothstep(0.0, 0.20, 1.0 - vUv.x);
        float edgeY = smoothstep(0.0, 0.16, vUv.y) * smoothstep(0.0, 0.20, 1.0 - vUv.y);
        float radialFade = 1.0 - smoothstep(0.66, 0.99, rWarp);
        float softMask = edgeX * edgeY * radialFade;

        float intensity = clamp(coreRegion * 0.72 + innerFlame * 0.95 + outerFlicker * 0.80, 0.0, 1.0);
        float alpha = clamp(intensity * softMask * 1.15, 0.0, 1.0);

        gl_FragColor = vec4(color * softMask, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

const exitPortalVFX = {
  time: 0,
  shaderMat: null,
  groundOuterRing: null,
  groundInnerRing: null,
  spatialRingFront: null,
  spatialRingBack: null,
  plaqueMat: null,
  portalLight: null,
  particles: null,
  particleMeta: []
};

function buildCyberToriiExitPortal() {
  // 材質定義：微金屬光澤朱紅 + 賽博深黑 + 青藍／金光發光描邊
  const vermilionMat = new THREE.MeshStandardMaterial({
    color: 0xd92638,
    emissive: 0x420814,
    emissiveIntensity: 0.48,
    metalness: 0.48,
    roughness: 0.34
  });
  const darkCyberMat = new THREE.MeshStandardMaterial({
    color: 0x0b1122,
    emissive: 0x101c3a,
    emissiveIntensity: 0.38,
    metalness: 0.76,
    roughness: 0.26
  });
  const cyanTrimMat = new THREE.MeshBasicMaterial({
    color: 0x5ce8ff,
    transparent: true,
    opacity: 0.94
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    metalness: 0.78,
    roughness: 0.22
  });

  // 1. 兩側龜腹柱腳（Kamebara）與主圓柱（Hashira）
  const pillarSpan = 2.08;
  const pillarHeight = 4.78;
  [-1, 1].forEach((side) => {
    const xBase = side * pillarSpan;

    // 階梯式深黑金屬龜腹底座
    const plinthLower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.50, 0.34, 14), darkCyberMat);
    plinthLower.position.set(xBase, 0.17, 0);
    const plinthUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.40, 0.44, 14), darkCyberMat);
    plinthUpper.position.set(xBase, 0.56, 0);
    // 柱腳青藍與金色發光環
    const plinthCyanRing = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.022, 8, 24), cyanTrimMat);
    plinthCyanRing.rotation.x = Math.PI / 2;
    plinthCyanRing.position.set(xBase, 0.34, 0);
    const plinthGoldRing = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.020, 8, 24), goldTrimMat);
    plinthGoldRing.rotation.x = Math.PI / 2;
    plinthGoldRing.position.set(xBase, 0.77, 0);

    // 微向內傾的主圓柱
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.225, pillarHeight, 18), vermilionMat);
    pillar.position.set(xBase - side * 0.07, 2.48, 0);
    pillar.rotation.z = side * 0.032;

    // 主柱內側縱向賽博發光細條
    const pillarStrip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 3.35, 0.045), cyanTrimMat);
    pillarStrip.position.set(xBase - side * 0.27, 2.25, 0);
    pillarStrip.rotation.z = side * 0.032;

    // 主柱頂端台輪（Daiwa）金屬環
    const daiwa = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.22, 0.20, 16), darkCyberMat);
    daiwa.position.set(xBase - side * 0.14, 4.66, 0);
    const daiwaGold = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.018, 8, 20), goldTrimMat);
    daiwaGold.rotation.x = Math.PI / 2;
    daiwaGold.position.set(xBase - side * 0.14, 4.56, 0);

    // 貫楔（Kusabi）固定塊
    const kusabi = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.32), darkCyberMat);
    kusabi.position.set(xBase - side * 0.11, 3.88, 0);

    exitPortalGroup.add(plinthLower, plinthUpper, plinthCyanRing, plinthGoldRing, pillar, pillarStrip, daiwa, daiwaGold, kusabi);
  });

  // 2. 中間橫貫「貫」（Nuki）＋ 下緣發光青光條 ＋ 兩端金色端蓋
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(5.65, 0.28, 0.24), vermilionMat);
  nuki.position.set(0, 3.88, 0);
  const nukiTrim = new THREE.Mesh(new THREE.BoxGeometry(5.52, 0.042, 0.27), cyanTrimMat);
  nukiTrim.position.set(0, 3.725, 0);
  const nukiCapL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.30, 0.27), goldTrimMat);
  nukiCapL.position.set(-2.84, 3.88, 0);
  const nukiCapR = nukiCapL.clone();
  nukiCapR.position.x = 2.84;
  exitPortalGroup.add(nuki, nukiTrim, nukiCapL, nukiCapR);

  // 3. 中央連結塊「額束」（Gakuzuka）＋ 發光青色幾何賽博符文牌匾
  const gakuzukaFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.84, 0.22), goldTrimMat);
  gakuzukaFrame.position.set(0, 4.34, 0);
  const gakuzukaCore = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.76, 0.28), darkCyberMat);
  gakuzukaCore.position.set(0, 4.34, 0);
  const plaqueTex = createCyberRunePlaqueTexture();
  const plaqueMat = new THREE.MeshBasicMaterial({
    map: plaqueTex,
    transparent: true,
    opacity: 0.98
  });
  exitPortalVFX.plaqueMat = plaqueMat;
  const plaqueFront = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.70), plaqueMat);
  plaqueFront.position.set(0, 4.34, 0.146);
  const plaqueBack = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.70), plaqueMat);
  plaqueBack.position.set(0, 4.34, -0.146);
  plaqueBack.rotation.y = Math.PI;
  exitPortalGroup.add(gakuzukaFrame, gakuzukaCore, plaqueFront, plaqueBack);

  // 4. 雙層微向上翹起「島木」（Shimaki）與「笠木」（Kasagi）
  const shimakiGeo = createCurvedToriiBeamGeometry(6.35, 0.25, 0.42, 24, 0.48, 0.045);
  const shimaki = new THREE.Mesh(shimakiGeo, vermilionMat);
  shimaki.position.set(0, 4.82, 0);

  const shimakiCyanTrimGeo = createCurvedToriiBeamGeometry(6.22, 0.045, 0.45, 24, 0.46, 0.045);
  const shimakiCyanTrim = new THREE.Mesh(shimakiCyanTrimGeo, cyanTrimMat);
  shimakiCyanTrim.position.set(0, 4.68, 0);

  const kasagiGeo = createCurvedToriiBeamGeometry(6.98, 0.26, 0.58, 28, 0.62, 0.065);
  const kasagi = new THREE.Mesh(kasagiGeo, darkCyberMat);
  kasagi.position.set(0, 5.08, 0);

  const kasagiGoldEdgeGeo = createCurvedToriiBeamGeometry(6.88, 0.048, 0.61, 28, 0.60, 0.065);
  const kasagiGoldEdge = new THREE.Mesh(kasagiGoldEdgeGeo, goldTrimMat);
  kasagiGoldEdge.position.set(0, 4.95, 0);

  exitPortalGroup.add(shimaki, shimakiCyanTrim, kasagi, kasagiGoldEdge);

  // 5. 傳送門內側：深海景深柔邊襯底 ＋ 青紫火焰漩渦 ShaderMaterial
  const backdropMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.75, 3.65),
    new THREE.MeshBasicMaterial({
      map: createPortalDepthBackdropTexture(),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  backdropMesh.position.set(0, 1.98, 0);

  const vortexShaderMat = createPortalVortexShaderMaterial();
  exitPortalVFX.shaderMat = vortexShaderMat;
  const portalVortexMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.92, 3.88), vortexShaderMat);
  portalVortexMesh.position.set(0, 1.98, 0);
  exitPortalGroup.add(backdropMesh, portalVortexMesh);

  // 6. 傳送門前後雙層傾斜反向旋轉細光環（增強空間裂隙立體張力）
  const frontRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.76, 0.024, 10, 64),
    new THREE.MeshBasicMaterial({
      color: 0x6ce8ff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  frontRing.position.set(0, 1.98, 0.34);
  frontRing.rotation.set(0.24, 0.32, 0);

  const backRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.96, 0.022, 10, 64),
    new THREE.MeshBasicMaterial({
      color: 0x8a7ce0,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  backRing.position.set(0, 1.98, -0.34);
  backRing.rotation.set(-0.22, -0.36, 0);

  exitPortalVFX.spatialRingFront = frontRing;
  exitPortalVFX.spatialRingBack = backRing;
  exitPortalGroup.add(frontRing, backRing);

  // 7. 地面多層反向旋轉發光賽博魔法陣
  const outerCircleMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.9, 5.9),
    new THREE.MeshBasicMaterial({
      map: createCyberMagicCircleTexture('outer'),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    })
  );
  outerCircleMesh.rotation.x = -Math.PI / 2;
  outerCircleMesh.position.y = 0.11;

  const innerCircleMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 3.6),
    new THREE.MeshBasicMaterial({
      map: createCyberMagicCircleTexture('inner'),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    })
  );
  innerCircleMesh.rotation.x = -Math.PI / 2;
  innerCircleMesh.position.y = 0.14;

  const groundHaloRing = new THREE.Mesh(
    new THREE.RingGeometry(2.85, 3.04, 48),
    new THREE.MeshBasicMaterial({
      color: 0x8a7ce0,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    })
  );
  groundHaloRing.rotation.x = -Math.PI / 2;
  groundHaloRing.position.y = 0.09;

  exitPortalVFX.groundOuterRing = groundHaloRing;
  exitPortalVFX.groundInnerRing = innerCircleMesh;
  exitPortalGroup.add(outerCircleMesh, innerCircleMesh, groundHaloRing);

  // 8. 傳送門周圍飄散微粒（青 #38C6F4 / 紫 #8A7CE0 / 櫻花粉 #FF85C0 零配置物件池）
  const pCount = 72;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  const pCol = new Float32Array(pCount * 3);
  const palette = [
    new THREE.Color(0x38c6f4),
    new THREE.Color(0xaeefff),
    new THREE.Color(0x8a7ce0),
    new THREE.Color(0xff85c0)
  ];
  for (let i = 0; i < pCount; i++) {
    const isRise = i < 34; // 一半從地面魔法陣上升，一半從傳送門周圍向外飄散
    const angle = Math.random() * Math.PI * 2;
    const rad = isRise ? (1.1 + Math.random() * 1.95) : (0.55 + Math.random() * 1.55);
    const y = isRise ? (Math.random() * 4.4) : (0.45 + Math.random() * 3.25);
    const zDrift = isRise ? 0 : (Math.random() - 0.5) * 1.9;
    pPos[i * 3] = Math.cos(angle) * rad;
    pPos[i * 3 + 1] = y;
    pPos[i * 3 + 2] = isRise ? Math.sin(angle) * rad : zDrift;

    const c = palette[i % palette.length];
    pCol[i * 3] = c.r;
    pCol[i * 3 + 1] = c.g;
    pCol[i * 3 + 2] = c.b;

    exitPortalVFX.particleMeta.push({
      isRise,
      angle,
      rad,
      y,
      zDrift,
      zDir: (i % 2 === 0 ? 1 : -1) * (0.35 + Math.random() * 0.55),
      speed: 0.45 + Math.random() * 0.75,
      rise: 0.55 + Math.random() * 0.85,
      phase: Math.random() * Math.PI * 2
    });
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const pPoints = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      map: createPortalGlowSpriteTexture(),
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  exitPortalVFX.particles = pPoints;
  exitPortalGroup.add(pPoints);

  return outerCircleMesh;
}

export const portalRing = buildCyberToriiExitPortal();

export function updateExitPortalVFX(dt) {
  if (!exitPortalGroup.visible) return;
  exitPortalVFX.time += dt;
  const t = exitPortalVFX.time;

  if (exitPortalVFX.shaderMat) {
    exitPortalVFX.shaderMat.uniforms.uTime.value = t;
  }

  // 地面多層賽博魔法陣反向慢速旋轉與呼吸脈動
  portalRing.rotation.z += dt * 0.52;
  if (exitPortalVFX.groundInnerRing) {
    exitPortalVFX.groundInnerRing.rotation.z -= dt * 1.05;
    const pulse = 1.0 + Math.sin(t * 2.4) * 0.035;
    exitPortalVFX.groundInnerRing.scale.set(pulse, pulse, 1);
  }
  if (exitPortalVFX.groundOuterRing) {
    exitPortalVFX.groundOuterRing.rotation.z -= dt * 0.72;
  }

  // 前後立體空間光環反向自轉與微幅進動
  if (exitPortalVFX.spatialRingFront) {
    exitPortalVFX.spatialRingFront.rotation.z += dt * 0.68;
    exitPortalVFX.spatialRingFront.rotation.y = 0.30 + Math.sin(t * 0.85) * 0.14;
  }
  if (exitPortalVFX.spatialRingBack) {
    exitPortalVFX.spatialRingBack.rotation.z -= dt * 0.54;
    exitPortalVFX.spatialRingBack.rotation.y = -0.34 + Math.cos(t * 0.72) * 0.14;
  }

  // 更新青／紫／櫻粉發光飄散粒子（零配置原地更新）
  if (exitPortalVFX.particles) {
    const posAttr = exitPortalVFX.particles.geometry.attributes.position;
    const meta = exitPortalVFX.particleMeta;
    for (let i = 0; i < meta.length; i++) {
      const m = meta[i];
      if (m.isRise) {
        m.angle += dt * m.speed;
        m.y += dt * m.rise;
        if (m.y > 4.65) {
          m.y = 0.12;
          m.rad = 1.05 + Math.random() * 1.95;
        }
        const swirlR = m.rad * (1.0 - (m.y / 5.4) * 0.22);
        posAttr.setXYZ(i, Math.cos(m.angle) * swirlR, m.y, Math.sin(m.angle) * swirlR);
      } else {
        m.angle += dt * m.speed * 0.75;
        m.zDrift += dt * m.zDir;
        m.y += Math.sin(t * 1.8 + m.phase) * dt * 0.32 + dt * 0.14;
        if (Math.abs(m.zDrift) > 1.85 || m.y > 4.15) {
          m.zDrift = (Math.random() - 0.5) * 0.45;
          m.y = 0.55 + Math.random() * 2.85;
          m.rad = 0.45 + Math.random() * 1.55;
        }
        const px = Math.cos(m.angle) * m.rad;
        const py = m.y + Math.sin(m.angle * 1.5) * 0.18;
        posAttr.setXYZ(i, px, py, m.zDrift);
      }
    }
    posAttr.needsUpdate = true;
  }
}

const bossWarningGroup = new THREE.Group();
scene.add(bossWarningGroup);

export function clearBossWarnings(disposeTelegraphs = false) {
  while (bossWarningGroup.children.length > 0) {
    bossWarningGroup.remove(bossWarningGroup.children[0]);
  }
  for (const en of enemies) {
    if (en && en.kind === 'sakuraBot') {
      clearSakuraBotTelegraphs(en, disposeTelegraphs);
    }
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
// 3. Floor 1~6 專屬魔神柱變體（赤炎 / 雷鳴 / 毒瘴 / 喚影 / 重壓 / 強化型・終焉前哨）
// =========================================================================
const PILLAR_ARCHETYPES = [
  {
    // Floor 1（赤炎）：暗紅柱體 ＋ 亮紅／橘紅發光紋路與眼睛
    id: 'crimson', floorNum: 1, title: '魔神柱・赤炎', traitTag: '赤炎衝擊環（慢速紅環練習閃避）',
    baseHex: '#330B0F', noiseA: 'rgba(138, 28, 36, 0.42)', noiseB: 'rgba(26, 4, 8, 0.62)',
    crackMain: '#FF3B30', crackCore: '#FFA94D',
    emissiveHex: 0x6b1218, emissiveIntensity: 0.44,
    spikeColor: 0xe11d48, eyeFrame: 0xf97316, eyeHorn: 0xff3b30,
    irisInner: '#FFF3B0', irisMid: '#FF5722', irisOuter: '#B91C1C',
    smokeRgb: '255, 78, 48', ringColor: 0xff4500,
    outlineHex: 0x240408, ornament: 'spikes', slamColor: 0xff3b30, scale: 1.0
  },
  {
    // Floor 2（雷鳴）：深紫藍柱體 ＋ 青藍色（#4FD6FF）發光電弧紋路
    id: 'thunder', floorNum: 2, title: '魔神柱・雷鳴', traitTag: '雷霆掃射（180°青藍電弧光束）',
    baseHex: '#15103B', noiseA: 'rgba(72, 58, 168, 0.42)', noiseB: 'rgba(12, 10, 42, 0.62)',
    crackMain: '#4FD6FF', crackCore: '#E0F7FF',
    emissiveHex: 0x0c4270, emissiveIntensity: 0.48,
    spikeColor: 0x38bdf8, eyeFrame: 0x4fd6ff, eyeHorn: 0x6366f1,
    irisInner: '#FFFFFF', irisMid: '#4FD6FF', irisOuter: '#312E81',
    smokeRgb: '79, 214, 255', ringColor: 0x4fd6ff,
    outlineHex: 0x090624, ornament: 'astrolabe', slamColor: 0x4fd6ff, scale: 1.0
  },
  {
    // Floor 3（毒瘴）：墨綠／深青柱體 ＋ 螢光青綠（#5EFFB0）發光紋路
    id: 'miasma', floorNum: 3, title: '魔神柱・毒瘴', traitTag: '蝕毒領域（毒沼緩速與持續扣血）',
    baseHex: '#0A2622', noiseA: 'rgba(16, 122, 92, 0.42)', noiseB: 'rgba(4, 22, 20, 0.62)',
    crackMain: '#5EFFB0', crackCore: '#D1FAE5',
    emissiveHex: 0x08523d, emissiveIntensity: 0.48,
    spikeColor: 0x10b981, eyeFrame: 0x5effb0, eyeHorn: 0x059669,
    irisInner: '#ECFDF5', irisMid: '#5EFFB0', irisOuter: '#065F46',
    smokeRgb: '94, 255, 176', ringColor: 0x5effb0,
    outlineHex: 0x031814, ornament: 'ribs', slamColor: 0x5effb0, scale: 1.0
  },
  {
    // Floor 4（喚影）：漆黑紫柱體 ＋ 紫紅色（#D94DFF）發光紋路
    id: 'shadow', floorNum: 4, title: '魔神柱・喚影', traitTag: '眷屬召喚（60%血量召喚援軍）',
    baseHex: '#14081F', noiseA: 'rgba(116, 36, 152, 0.44)', noiseB: 'rgba(10, 3, 18, 0.65)',
    crackMain: '#D94DFF', crackCore: '#F5D0FE',
    emissiveHex: 0x4b1268, emissiveIntensity: 0.50,
    spikeColor: 0xa855f7, eyeFrame: 0xd94dff, eyeHorn: 0x7e22ce,
    irisInner: '#FAE8FF', irisMid: '#D94DFF', irisOuter: '#581C87',
    smokeRgb: '217, 77, 255', ringColor: 0xd94dff,
    outlineHex: 0x0d0318, ornament: 'bonePlates', slamColor: 0xd94dff, scale: 1.0
  },
  {
    // Floor 5（重壓）：古銅暗金柱體 ＋ 耀眼金黃（#FFD15C）發光紋路
    id: 'gravity', floorNum: 5, title: '魔神柱・重壓', traitTag: '重力震盪波（引力牽引＋雙連金波）',
    baseHex: '#2B1F0F', noiseA: 'rgba(168, 122, 46, 0.40)', noiseB: 'rgba(24, 16, 6, 0.60)',
    crackMain: '#FFD15C', crackCore: '#FFFBEB',
    emissiveHex: 0x6b470c, emissiveIntensity: 0.48,
    spikeColor: 0xf59e0b, eyeFrame: 0xffd15c, eyeHorn: 0xb45309,
    irisInner: '#FFFBEB', irisMid: '#FFD15C', irisOuter: '#92400E',
    smokeRgb: '255, 209, 92', ringColor: 0xffd15c,
    outlineHex: 0x1a1104, ornament: 'crownHalo', slamColor: 0xffd15c, scale: 1.0
  },
  {
    // Floor 6（強化型・終焉前哨）：黑金交錯柱體 ＋ 極亮白金／青白光暈，體型放大 1.15x
    id: 'vanguard', floorNum: 6, title: '魔神柱・強化型', traitTag: '終焉前哨 BREAK（雙血條・雙向雷射＆赤炎環）',
    baseHex: '#121018', noiseA: 'rgba(255, 209, 92, 0.44)', noiseB: 'rgba(8, 8, 14, 0.68)',
    crackMain: '#E0F7FF', crackCore: '#FFD15C',
    emissiveHex: 0x3f546b, emissiveIntensity: 0.58,
    spikeColor: 0xfde047, eyeFrame: 0xe0f7ff, eyeHorn: 0xf59e0b,
    irisInner: '#FFFFFF', irisMid: '#BAE6FD', irisOuter: '#F59E0B',
    smokeRgb: '224, 247, 255', ringColor: 0xe0f7ff,
    outlineHex: 0x181206, ornament: 'vanguardHalo', slamColor: 0xfde047, scale: 1.15
  }
];

// 全域共用魔神柱基礎幾何體快取（零重複配置、穩定 60 FPS）
const PILLAR_SHARED_GEOS = (() => {
  const pillarH = 8.6;
  const baseRadius = 1.65;
  const topRadius = 0.03;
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
  return {
    pillarH,
    baseRadius,
    topRadius,
    cylGeo,
    ridgeSpikeGeo: new THREE.ConeGeometry(0.22, 0.82, 4),
    ornamentTorusGeo: new THREE.TorusGeometry(1.42, 0.065, 8, 32),
    ornamentInnerTorusGeo: new THREE.TorusGeometry(1.78, 0.055, 8, 32),
    ribTorusGeos: [0, 1, 2].map(rIdx => new THREE.TorusGeometry(1.35 - rIdx * 0.28, 0.09, 6, 16)),
    diamondFrameGeo: new THREE.RingGeometry(0.32, 0.43, 4),
    hornGeo: new THREE.ConeGeometry(0.14, 0.56, 4),
    eyeBallGeo: new THREE.SphereGeometry(0.33, 14, 14),
    chargeFlashGeo: new THREE.SphereGeometry(0.24, 10, 10)
  };
})();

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
  const safeIdx = Math.min(PILLAR_ARCHETYPES.length - 1, Math.max(0, floorNum - 1));
  const arch = PILLAR_ARCHETYPES[safeIdx];
  const group = new THREE.Group();
  const pillarH = PILLAR_SHARED_GEOS.pillarH;
  const baseRadius = PILLAR_SHARED_GEOS.baseRadius;
  const topRadius = PILLAR_SHARED_GEOS.topRadius;

  const tiltPivot = new THREE.Group();
  group.add(tiltPivot);

  const pillarTex = createDemonPillarTexture(arch);
  const pillarMat = new THREE.MeshToonMaterial({
    map: pillarTex,
    emissive: new THREE.Color(arch.emissiveHex || 0x220812),
    emissiveIntensity: arch.emissiveIntensity || 0.42,
    gradientMap: sharedToonGradient
  });
  const pillarMesh = new THREE.Mesh(PILLAR_SHARED_GEOS.cylGeo, pillarMat);
  pillarMesh.castShadow = true;
  attachEnemyOutline(pillarMesh, 0.025, arch.outlineHex);
  tiltPivot.add(pillarMesh);

  const smokeCount = 56;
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
      map: createSmokeTexture(arch.smokeRgb || '255, 78, 48'),
      size: arch.id === 'vanguard' ? 2.65 : 2.3,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  group.add(smokePoints);

  const crystalSpikeMat = new THREE.MeshToonMaterial({
    color: arch.spikeColor,
    emissive: new THREE.Color(arch.emissiveHex || 0x220812),
    emissiveIntensity: 0.35,
    gradientMap: sharedToonGradient
  });
  const ridgeSpikeGeo = PILLAR_SHARED_GEOS.ridgeSpikeGeo;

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
  let ornamentRing2 = null;
  if (arch.ornament === 'astrolabe' || arch.ornament === 'crownHalo' || arch.ornament === 'vanguardHalo') {
    ornamentRing = new THREE.Mesh(
      PILLAR_SHARED_GEOS.ornamentTorusGeo,
      new THREE.MeshBasicMaterial({ color: arch.ringColor || 0x4fd6ff })
    );
    ornamentRing.position.y = 5.4;
    ornamentRing.rotation.x = Math.PI * 0.35;
    tiltPivot.add(ornamentRing);

    if (arch.ornament === 'vanguardHalo') {
      // Floor 6 強化型・終焉前哨專屬：第二道交錯白金／黃金雙光輪
      ornamentRing2 = new THREE.Mesh(
        PILLAR_SHARED_GEOS.ornamentInnerTorusGeo,
        new THREE.MeshBasicMaterial({ color: 0xffd15c, transparent: true, opacity: 0.90, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ornamentRing2.position.y = 4.5;
      ornamentRing2.rotation.x = -Math.PI * 0.28;
      tiltPivot.add(ornamentRing2);
    }
  } else if (arch.ornament === 'bonePlates' || arch.ornament === 'ribs') {
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const ry = 2.0 + rIdx * 1.8;
      const rib = new THREE.Mesh(
        PILLAR_SHARED_GEOS.ribTorusGeos[rIdx],
        crystalSpikeMat
      );
      rib.position.y = ry;
      rib.rotation.x = Math.PI / 2 + 0.12;
      pillarMesh.add(rib);
    }
  }

  const eyeTex = createDemonEyeTexture(arch);
  const eyeMat = new THREE.MeshToonMaterial({
    map: eyeTex,
    emissive: new THREE.Color(arch.ringColor || 0xff4500),
    emissiveIntensity: 0.28,
    gradientMap: sharedToonGradient
  });
  const goldDiamondMat = new THREE.MeshToonMaterial({
    color: arch.eyeFrame,
    emissive: new THREE.Color(arch.eyeFrame),
    emissiveIntensity: 0.32,
    gradientMap: sharedToonGradient
  });
  const eyeCrystalMat = new THREE.MeshToonMaterial({
    color: arch.eyeHorn,
    emissive: new THREE.Color(arch.emissiveHex || 0x220812),
    emissiveIntensity: 0.30,
    gradientMap: sharedToonGradient
  });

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

    const diamondFrame = new THREE.Mesh(PILLAR_SHARED_GEOS.diamondFrameGeo, goldDiamondMat);
    diamondFrame.position.z = 0.08;
    eyeSocket.add(diamondFrame);

    [-1, 1].forEach(side => {
      const horn = new THREE.Mesh(PILLAR_SHARED_GEOS.hornGeo, eyeCrystalMat);
      horn.position.set(side * 0.44, 0.04, 0.02);
      horn.rotation.z = -side * (Math.PI * 0.42);
      horn.rotation.y = side * 0.25;
      attachEnemyOutline(horn, 0.012, arch.outlineHex);
      eyeSocket.add(horn);
    });

    const eyeBall = new THREE.Mesh(PILLAR_SHARED_GEOS.eyeBallGeo, eyeMat);
    eyeBall.rotation.y = -Math.PI / 2;

    const chargeFlash = new THREE.Mesh(
      PILLAR_SHARED_GEOS.chargeFlashGeo,
      new THREE.MeshBasicMaterial({ color: arch.ringColor || 0xffeb3b, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending })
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

  // Floor 6 強化型體型放大 1.15x，展現終焉前哨 BOSS 壓迫感
  if (arch.scale && arch.scale !== 1.0) {
    group.scale.setScalar(arch.scale);
  }

  return { group, tiltPivot, pillarMesh, pillarMat, smokePoints, smokeMeta, eyes, ornamentRing, ornamentRing2, arch };
}

// =========================================================================
// 4.5 菁英重裝單位：Sakura Bot（櫻水壺／櫻機器人，ID: 9939190）
// 【效能優化】全域共用低面數 Geometry 快取 + 預警物件池 + 腳下簡易陰影貼片
// =========================================================================
const SAKURA_BOT_GEOS = (() => {
  const lineStrip = new THREE.PlaneGeometry(1.65, 19.5);
  lineStrip.rotateX(-Math.PI / 2);
  lineStrip.translate(0, 0, 9.75);

  const lineCore = new THREE.PlaneGeometry(0.40, 19.5);
  lineCore.rotateX(-Math.PI / 2);
  lineCore.translate(0, 0.02, 9.75);

  const circleOuter = new THREE.RingGeometry(3.52, 3.70, 24);
  circleOuter.rotateX(-Math.PI / 2);

  const circleFill = new THREE.CircleGeometry(3.70, 22);
  circleFill.rotateX(-Math.PI / 2);

  const circlePulse = new THREE.RingGeometry(0.10, 0.28, 20);
  circlePulse.rotateX(-Math.PI / 2);

  const groundShadow = new THREE.CircleGeometry(1.18, 16);
  groundShadow.rotateX(-Math.PI / 2);

  return {
    // 預警共用幾何體（全域唯一次建立）
    lineStrip,
    lineCore,
    circleOuter,
    circleFill,
    circlePulse,
    groundShadow,
    // 腿部（精簡分段 8~10）
    thighCyl: new THREE.CylinderGeometry(0.20, 0.23, 0.30, 10),
    kneeCap: new THREE.BoxGeometry(0.26, 0.20, 0.18),
    shinPink: new THREE.CylinderGeometry(0.21, 0.34, 0.48, 8),
    shinFront: new THREE.BoxGeometry(0.26, 0.40, 0.14),
    footPad: new THREE.BoxGeometry(0.46, 0.15, 0.66),
    jetNozzle: new THREE.CylinderGeometry(0.085, 0.115, 0.24, 8),
    jetFlame: new THREE.ConeGeometry(0.11, 0.52, 8),
    // 軀幹與圓弧層疊裙甲
    pelvisCore: new THREE.CylinderGeometry(0.46, 0.50, 0.34, 10),
    waistRing: new THREE.TorusGeometry(0.49, 0.032, 6, 16),
    chestCore: new THREE.CylinderGeometry(0.58, 0.52, 0.54, 12),
    chestFront: new THREE.BoxGeometry(0.64, 0.44, 0.24),
    chestSlit: new THREE.BoxGeometry(0.36, 0.06, 0.05),
    backpack: new THREE.BoxGeometry(0.68, 0.50, 0.32),
    frontApronCenter: new THREE.BoxGeometry(0.34, 0.56, 0.09),
    frontApronSide: new THREE.BoxGeometry(0.30, 0.56, 0.09),
    skirtSide: new THREE.BoxGeometry(0.50, 0.66, 0.11),
    skirtRear: new THREE.BoxGeometry(0.58, 0.66, 0.11),
    skirtFlange: new THREE.BoxGeometry(0.60, 0.14, 0.10),
    // 頭部（招牌微上寬圓筒 + 弧形白護板 + 4 顆垂直菱形光學孔）
    headCyl: new THREE.CylinderGeometry(0.57, 0.47, 0.72, 12),
    headLid: new THREE.CylinderGeometry(0.46, 0.57, 0.14, 12),
    headKnob: new THREE.CylinderGeometry(0.14, 0.18, 0.12, 8),
    earPod: new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8),
    faceplate: new THREE.CylinderGeometry(0.585, 0.485, 0.58, 10, 1, false, -0.62, 1.24),
    opticLens: new THREE.CylinderGeometry(0.060, 0.060, 0.045, 8),
    opticPupil: new THREE.SphereGeometry(0.026, 6, 6),
    // 雙臂與武器
    shoulderOuter: new THREE.SphereGeometry(0.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    shoulderInner: new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    sleeve: new THREE.CylinderGeometry(0.21, 0.39, 0.72, 10),
    sleeveCuff: new THREE.TorusGeometry(0.37, 0.045, 6, 12),
    fistPalm: new THREE.BoxGeometry(0.44, 0.34, 0.42),
    fistKnuckles: new THREE.BoxGeometry(0.48, 0.22, 0.20),
    gunBody: new THREE.BoxGeometry(0.44, 0.72, 0.46),
    gunSide: new THREE.BoxGeometry(0.48, 0.44, 0.28),
    ammoDrum: new THREE.CylinderGeometry(0.17, 0.17, 0.24, 10),
    gunRail: new THREE.BoxGeometry(0.10, 0.56, 0.05),
    barrelCollar: new THREE.CylinderGeometry(0.21, 0.23, 0.16, 10),
    barrelTube: new THREE.CylinderGeometry(0.052, 0.058, 0.74, 8),
    barrelShroud: new THREE.CylinderGeometry(0.18, 0.16, 0.24, 10),
    muzzleFlash: new THREE.SphereGeometry(0.28, 8, 6),
    // 強化光環
    buffRing1: new THREE.TorusGeometry(1.38, 0.045, 6, 20),
    buffRing2: new THREE.TorusGeometry(1.16, 0.036, 6, 20)
  };
})();

const SAKURA_SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x050816,
  transparent: true,
  opacity: 0.42,
  depthWrite: false
});

const SAKURA_JET_FLAME_MAT = new THREE.MeshBasicMaterial({
  color: 0xff66c4,
  transparent: true,
  opacity: 0.88,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});

const SAKURA_MUZZLE_FLASH_MAT = new THREE.MeshBasicMaterial({
  color: 0xffb3de,
  transparent: true,
  opacity: 0.92,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});

const SAKURA_BUFF_RING1_MAT = new THREE.MeshBasicMaterial({
  color: 0x9b2c8e,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});

const SAKURA_BUFF_RING2_MAT = new THREE.MeshBasicMaterial({
  color: 0xf4a6c5,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false
});

// 模組級暫存向量（updateSakuraBot 零配置使用）
const _sbToPlayer = new THREE.Vector3();
const _sbMuzzlePos = new THREE.Vector3();
const _sbAimTarget = new THREE.Vector3();
const _sbEndPos = new THREE.Vector3();
const _sbSparkPos = new THREE.Vector3();
const _sbLeapVec = new THREE.Vector3();

function clearSakuraBotTelegraphs(en, removeFromScene = false) {
  if (!en) return;
  if (en.lineWarnMesh) {
    en.lineWarnMesh.visible = false;
    if (removeFromScene) {
      scene.remove(en.lineWarnMesh);
      if (en.lineWarnMesh.userData) {
        en.lineWarnMesh.userData.stripMat.dispose();
        en.lineWarnMesh.userData.coreMat.dispose();
      }
      en.lineWarnMesh = null;
    }
  }
  if (en.circleWarnGroup) {
    en.circleWarnGroup.visible = false;
    if (removeFromScene) {
      scene.remove(en.circleWarnGroup);
      if (en.circleWarnGroup.userData) {
        en.circleWarnGroup.userData.outerMat.dispose();
        en.circleWarnGroup.userData.fillMat.dispose();
        en.circleWarnGroup.userData.pulseMat.dispose();
      }
      en.circleWarnGroup = null;
    }
  }
}

function createPooledSakuraLineWarning() {
  const grp = new THREE.Group();
  grp.visible = false;
  const stripMat = new THREE.MeshBasicMaterial({
    color: 0xff2a85,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xf4a6c5,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  grp.add(
    new THREE.Mesh(SAKURA_BOT_GEOS.lineStrip, stripMat),
    new THREE.Mesh(SAKURA_BOT_GEOS.lineCore, coreMat)
  );
  grp.userData = { stripMat, coreMat };
  scene.add(grp);
  return grp;
}

function createPooledSakuraLeapWarning() {
  const grp = new THREE.Group();
  grp.visible = false;
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff2a55,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: 0xff1e56,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xf4a6c5,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const outerRing = new THREE.Mesh(SAKURA_BOT_GEOS.circleOuter, outerMat);
  const fillDisc = new THREE.Mesh(SAKURA_BOT_GEOS.circleFill, fillMat);
  fillDisc.position.y = -0.01;
  const pulseRing = new THREE.Mesh(SAKURA_BOT_GEOS.circlePulse, pulseMat);
  pulseRing.position.y = 0.02;
  grp.add(outerRing, fillDisc, pulseRing);
  grp.userData = { outerMat, fillMat, pulseMat, pulseRing, radius: 3.7 };
  scene.add(grp);
  return grp;
}

function createSakuraBotModel(isMidBoss = false) {
  const G = SAKURA_BOT_GEOS;
  const group = new THREE.Group();
  const scaleFactor = isMidBoss ? 1.26 : 1.0;

  // 每個單位僅建 5 個共用材質（供各自獨立呈現受擊白閃與 BUFF 自發光，零冗餘材質）
  const pinkMat = new THREE.MeshStandardMaterial({
    color: 0xf4a6c5,
    emissive: 0x330b20,
    emissiveIntensity: 0.18,
    metalness: 0.28,
    roughness: 0.40
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf7f7fa,
    emissive: 0x1c1428,
    emissiveIntensity: 0.14,
    metalness: 0.22,
    roughness: 0.34
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xa8aab2,
    emissive: 0x10121c,
    emissiveIntensity: 0.12,
    metalness: 0.72,
    roughness: 0.30
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xb938ab });
  const lensDarkMat = new THREE.MeshBasicMaterial({ color: 0x220726 });

  const armorMaterials = [pinkMat, whiteMat, metalMat];
  const baseColors = [0xf4a6c5, 0xf7f7fa, 0xa8aab2];
  const baseEmissives = [0x330b20, 0x1c1428, 0x10121c];

  // 腳下輕量圓形陰影貼片（取代高耗能全零件即時陰影投射）
  const groundShadow = new THREE.Mesh(G.groundShadow, SAKURA_SHADOW_MAT);
  groundShadow.position.y = 0.04;
  group.add(groundShadow);

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  // ================= 1. 雙腿（leftLeg / rightLeg） =================
  const buildLeg = (side) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.42, 0.84, 0);
    legPivot.rotation.y = side * -0.14;

    const thighCyl = new THREE.Mesh(G.thighCyl, metalMat);
    thighCyl.position.y = -0.16;

    const shinPivot = new THREE.Group();
    shinPivot.position.set(0, -0.30, 0);

    const kneeCap = new THREE.Mesh(G.kneeCap, whiteMat);
    kneeCap.position.set(0, -0.02, 0.20);
    kneeCap.rotation.x = -0.18;

    const shinPink = new THREE.Mesh(G.shinPink, pinkMat);
    shinPink.position.set(0, -0.24, 0.02);
    shinPink.rotation.y = Math.PI / 8;

    const shinFront = new THREE.Mesh(G.shinFront, whiteMat);
    shinFront.position.set(0, -0.25, 0.24);
    shinFront.rotation.x = -0.16;

    const footPad = new THREE.Mesh(G.footPad, metalMat);
    footPad.position.set(0, -0.47, 0.12);

    const jetNozzle = new THREE.Mesh(G.jetNozzle, metalMat);
    jetNozzle.position.set(0, -0.22, -0.29);
    jetNozzle.rotation.x = 0.52;

    const jetFlame = new THREE.Mesh(G.jetFlame, SAKURA_JET_FLAME_MAT);
    jetFlame.position.set(0, -0.52, -0.48);
    jetFlame.rotation.x = Math.PI + 0.52;
    jetFlame.visible = false;

    shinPivot.add(kneeCap, shinPink, shinFront, footPad, jetNozzle, jetFlame);
    legPivot.add(thighCyl, shinPivot);
    bodyRoot.add(legPivot);
    return { pivot: legPivot, shinPivot, jetFlame, baseX: side * 0.42, baseYaw: side * -0.14 };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // ================= 2. 軀幹與圓弧層疊裙甲（torso & skirt） =================
  const torso = new THREE.Group();
  torso.position.set(0, 0.86, 0);
  bodyRoot.add(torso);

  const pelvisCore = new THREE.Mesh(G.pelvisCore, metalMat);
  pelvisCore.position.y = 0.14;
  const waistGlowRing = new THREE.Mesh(G.waistRing, glowMat);
  waistGlowRing.rotation.x = Math.PI / 2;
  waistGlowRing.position.y = 0.32;

  const chestCore = new THREE.Mesh(G.chestCore, pinkMat);
  chestCore.position.y = 0.58;
  attachEnemyOutline(chestCore, 0.016, 0x260c20);

  const chestFrontPlate = new THREE.Mesh(G.chestFront, whiteMat);
  chestFrontPlate.position.set(0, 0.58, 0.44);

  const chestSlit = new THREE.Mesh(G.chestSlit, glowMat);
  chestSlit.position.set(0, 0.62, 0.56);

  const backpack = new THREE.Mesh(G.backpack, whiteMat);
  backpack.position.set(0, 0.60, -0.52);

  torso.add(pelvisCore, waistGlowRing, chestCore, chestFrontPlate, chestSlit, backpack);

  // 圓弧形層疊裙甲（前側 3 片白甲；兩側與後方 5 片大弧形粉色層疊裙甲，大幅減少 Draw Calls）
  const skirt = new THREE.Group();
  skirt.position.set(0, 0.26, 0);
  torso.add(skirt);

  [-0.30, 0, 0.30].forEach((ang, idx) => {
    const plate = new THREE.Mesh(idx === 1 ? G.frontApronCenter : G.frontApronSide, whiteMat);
    const holder = new THREE.Group();
    holder.rotation.y = ang;
    plate.position.set(0, -0.24, 0.56);
    plate.rotation.x = -0.22;
    holder.add(plate);
    skirt.add(holder);
  });

  [-1.22, -2.08, Math.PI, 2.08, 1.22].forEach((ang, idx) => {
    const panelGrp = new THREE.Group();
    panelGrp.rotation.y = ang;
    const isRear = Math.abs(ang) > 2.0;
    const outerSkirt = new THREE.Mesh(isRear ? G.skirtRear : G.skirtSide, pinkMat);
    outerSkirt.position.set(0, -0.26, 0.60);
    outerSkirt.rotation.x = -0.34;

    if (idx % 2 === 0) {
      const lowerFlange = new THREE.Mesh(G.skirtFlange, whiteMat);
      lowerFlange.position.set(0, -0.56, 0.72);
      lowerFlange.rotation.x = -0.40;
      panelGrp.add(lowerFlange);
    }
    panelGrp.add(outerSkirt);
    skirt.add(panelGrp);
  });

  // ================= 3. 頭部（head：大型微上寬圓筒 + 白色護板 + 4 顆垂直菱形光學孔） =================
  const head = new THREE.Group();
  head.position.set(0, 0.90, 0.02);
  torso.add(head);

  const headCyl = new THREE.Mesh(G.headCyl, pinkMat);
  headCyl.position.y = 0.36;
  attachEnemyOutline(headCyl, 0.016, 0x260c20);

  const headLid = new THREE.Mesh(G.headLid, whiteMat);
  headLid.position.y = 0.78;
  const headKnob = new THREE.Mesh(G.headKnob, metalMat);
  headKnob.position.y = 0.90;

  [-1, 1].forEach(side => {
    const earPod = new THREE.Mesh(G.earPod, metalMat);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(side * 0.56, 0.40, -0.02);
    head.add(earPod);
  });

  const faceplate = new THREE.Mesh(G.faceplate, whiteMat);
  faceplate.position.y = 0.36;

  // 4 個垂直菱形排列的深紫黑色光學孔（單組精簡網格保留高辨識度）
  const opticCoords = [
    { x: 0.00, y: 0.52, z: 0.562, ry: 0 },
    { x: -0.155, y: 0.36, z: 0.525, ry: -0.28 },
    { x: 0.155, y: 0.36, z: 0.525, ry: 0.28 },
    { x: 0.00, y: 0.20, z: 0.520, ry: 0 }
  ];
  opticCoords.forEach(oc => {
    const lens = new THREE.Mesh(G.opticLens, lensDarkMat);
    lens.position.set(oc.x, oc.y, oc.z);
    lens.rotation.set(Math.PI / 2, 0, -oc.ry);
    const pupil = new THREE.Mesh(G.opticPupil, glowMat);
    pupil.position.set(oc.x, oc.y, oc.z + 0.024);
    head.add(lens, pupil);
  });

  head.add(headCyl, headLid, headKnob, faceplate);

  // ================= 4. 左臂（leftArm：雙層半球肩甲 + 粉色砲袖 + 方正灰白巨拳） =================
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.78, 0.72, 0.02);
  torso.add(leftArm);

  const lShoulderOuter = new THREE.Mesh(G.shoulderOuter, pinkMat);
  lShoulderOuter.position.set(-0.08, 0.04, 0);
  lShoulderOuter.rotation.z = 0.32;
  attachEnemyOutline(lShoulderOuter, 0.015, 0x260c20);

  const lShoulderInner = new THREE.Mesh(G.shoulderInner, whiteMat);
  lShoulderInner.position.set(-0.05, -0.04, 0);
  lShoulderInner.rotation.z = 0.25;

  const lSleeve = new THREE.Mesh(G.sleeve, pinkMat);
  lSleeve.position.set(-0.06, -0.54, 0.04);

  const lSleeveCuff = new THREE.Mesh(G.sleeveCuff, whiteMat);
  lSleeveCuff.rotation.x = Math.PI / 2;
  lSleeveCuff.position.set(-0.06, -0.88, 0.04);

  const leftFist = new THREE.Group();
  leftFist.position.set(-0.06, -1.04, 0.06);
  const fistPalm = new THREE.Mesh(G.fistPalm, whiteMat);
  const fistKnuckles = new THREE.Mesh(G.fistKnuckles, metalMat);
  fistKnuckles.position.set(0, -0.04, 0.16);
  leftFist.add(fistPalm, fistKnuckles);

  leftArm.add(lShoulderOuter, lShoulderInner, lSleeve, lSleeveCuff, leftFist);

  // ================= 5. 右臂（rightArm：雙層半球肩甲 + 粉紅重型連裝機關槍／加農砲） =================
  const rightArm = new THREE.Group();
  rightArm.position.set(0.78, 0.72, 0.02);
  torso.add(rightArm);

  const rShoulderOuter = new THREE.Mesh(G.shoulderOuter, pinkMat);
  rShoulderOuter.position.set(0.08, 0.04, 0);
  rShoulderOuter.rotation.z = -0.32;
  attachEnemyOutline(rShoulderOuter, 0.015, 0x260c20);

  const rShoulderInner = new THREE.Mesh(G.shoulderInner, whiteMat);
  rShoulderInner.position.set(0.05, -0.04, 0);
  rShoulderInner.rotation.z = -0.25;

  const cannonMount = new THREE.Group();
  cannonMount.position.set(0.08, -0.56, 0.04);
  rightArm.add(cannonMount);

  const gunBody = new THREE.Mesh(G.gunBody, pinkMat);
  const gunSidePlate = new THREE.Mesh(G.gunSide, whiteMat);
  gunSidePlate.position.set(0, 0.06, 0.04);
  const ammoDrum = new THREE.Mesh(G.ammoDrum, metalMat);
  ammoDrum.rotation.z = Math.PI / 2;
  ammoDrum.position.set(0.28, 0.08, -0.04);
  const gunGlowRail = new THREE.Mesh(G.gunRail, glowMat);
  gunGlowRail.position.set(0, -0.02, 0.24);
  cannonMount.add(gunBody, gunSidePlate, ammoDrum, gunGlowRail);

  const cannonBarrels = new THREE.Group();
  cannonBarrels.position.set(0, -0.44, 0.02);
  cannonMount.add(cannonBarrels);

  cannonBarrels.add(new THREE.Mesh(G.barrelCollar, pinkMat));
  [
    { x: 0.00, z: 0.095 },
    { x: -0.088, z: -0.06 },
    { x: 0.088, z: -0.06 }
  ].forEach(bo => {
    const barrel = new THREE.Mesh(G.barrelTube, metalMat);
    barrel.position.set(bo.x, -0.36, bo.z);
    cannonBarrels.add(barrel);
  });

  const mainBarrelShroud = new THREE.Mesh(G.barrelShroud, pinkMat);
  mainBarrelShroud.position.set(0, -0.52, 0);
  cannonBarrels.add(mainBarrelShroud);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, -0.78, 0);
  cannonBarrels.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(G.muzzleFlash, SAKURA_MUZZLE_FLASH_MAT);
  muzzleFlash.position.set(0, -0.80, 0);
  muzzleFlash.visible = false;
  cannonBarrels.add(muzzleFlash);

  rightArm.add(rShoulderOuter, rShoulderInner);

  // ================= 6. 自我強化能量光環（共用幾何體與材質） =================
  const buffAuraGroup = new THREE.Group();
  buffAuraGroup.visible = false;
  const buffRing1 = new THREE.Mesh(G.buffRing1, SAKURA_BUFF_RING1_MAT);
  buffRing1.rotation.x = Math.PI / 2;
  buffRing1.position.y = 0.25;
  const buffRing2 = new THREE.Mesh(G.buffRing2, SAKURA_BUFF_RING2_MAT);
  buffRing2.rotation.x = Math.PI / 2;
  buffRing2.position.y = 0.95;
  buffAuraGroup.add(buffRing1, buffRing2);
  group.add(buffAuraGroup);

  // 全數關閉 Sakura Bot 零件之昂貴即時陰影投射／接收（改由腳下簡易陰影貼片處理）
  group.traverse(obj => {
    obj.castShadow = false;
    obj.receiveShadow = false;
  });

  group.scale.setScalar(scaleFactor);

  return {
    group,
    groundShadow,
    bodyRoot,
    torso,
    skirt,
    head,
    leftArm,
    leftFist,
    rightArm,
    cannonMount,
    cannonBarrels,
    muzzlePoint,
    muzzleFlash,
    leftLeg,
    rightLeg,
    buffAuraGroup,
    buffRing1,
    buffRing2,
    armorMaterials,
    baseColors,
    baseEmissives,
    glowMat,
    bodyMat: pinkMat
  };
}

// =========================================================================
// 4.55 固定式戰術支援／控場單位：Sakura Hand（櫻手腕，ID: 9939200）
// 【效能優化】全域共用低面數 Geometry 快取 + 零即時陰影／零 PointLight
// =========================================================================
const SAKURA_HAND_GEOS = (() => {
  // 低多邊形折面五瓣花瓣（外層與內層各共用一組幾何體）
  const petalOuter = new THREE.ConeGeometry(0.24, 0.56, 4);
  petalOuter.scale(1.0, 1.0, 0.28);
  petalOuter.translate(0, 0.28, 0);

  const petalInner = new THREE.ConeGeometry(0.18, 0.42, 4);
  petalInner.scale(1.0, 1.0, 0.30);
  petalInner.translate(0, 0.21, 0);

  return {
    rootMound: new THREE.CylinderGeometry(0.46, 0.80, 0.44, 10),
    rootTendril: new THREE.CylinderGeometry(0.06, 0.17, 1.10, 6),
    rootVein: new THREE.BoxGeometry(0.042, 0.028, 0.98),
    lowerArm: new THREE.CylinderGeometry(0.36, 0.48, 0.96, 10),
    upperArm: new THREE.CylinderGeometry(0.31, 0.38, 0.96, 10),
    armVein: new THREE.BoxGeometry(0.045, 0.88, 0.036),
    palmBase: new THREE.CylinderGeometry(0.55, 0.36, 0.26, 10),
    palmMagicRing: new THREE.TorusGeometry(0.34, 0.030, 6, 16),
    palmInnerRing: new THREE.RingGeometry(0.12, 0.21, 6),
    fingerBase: new THREE.CylinderGeometry(0.088, 0.115, 0.44, 6),
    fingerTip: new THREE.CylinderGeometry(0.052, 0.086, 0.36, 6),
    petalOuter,
    petalInner,
    coreGem: new THREE.OctahedronGeometry(0.14, 0)
  };
})();

const SAKURA_HAND_VEIN_MAT = new THREE.MeshBasicMaterial({
  color: 0xffd1e3,
  transparent: true,
  opacity: 0.92
});

const SAKURA_HAND_PETAL_OUTER_MAT = new THREE.MeshBasicMaterial({
  color: 0xffc2d9,
  transparent: true,
  opacity: 0.74,
  side: THREE.DoubleSide,
  depthWrite: false
});

const SAKURA_HAND_PETAL_INNER_MAT = new THREE.MeshStandardMaterial({
  color: 0xd6457a,
  emissive: 0x9e285e,
  emissiveIntensity: 0.65,
  roughness: 0.30,
  metalness: 0.15
});

const SAKURA_HAND_CORE_GEM_MAT = new THREE.MeshBasicMaterial({ color: 0xffd1e3 });

const _shToPlayer = new THREE.Vector3();
const _shCoreWorld = new THREE.Vector3();
const _shSparkPos = new THREE.Vector3();
const _shPushVec = new THREE.Vector3();

function createSakuraHandModel(isMidBoss = false) {
  const G = SAKURA_HAND_GEOS;
  const group = new THREE.Group();
  const scaleFactor = isMidBoss ? 1.24 : 1.0;

  // 配色：手臂主體 #E86A9C / 根部陰影 #9E285E / 發光脈絡 #FFD1E3
  const armMat = new THREE.MeshStandardMaterial({
    color: 0xe86a9c,
    emissive: 0x3b0b24,
    emissiveIntensity: 0.20,
    metalness: 0.18,
    roughness: 0.44
  });
  const rootMat = new THREE.MeshStandardMaterial({
    color: 0x9e285e,
    emissive: 0x2a0618,
    emissiveIntensity: 0.26,
    metalness: 0.22,
    roughness: 0.48
  });
  const palmRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd1e3,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  // 腳下輕量陰影貼片
  const groundShadow = new THREE.Mesh(SAKURA_BOT_GEOS.groundShadow, SAKURA_SHADOW_MAT);
  groundShadow.scale.setScalar(1.18);
  groundShadow.position.y = 0.04;
  group.add(groundShadow);

  // ================= 1. 紮根底座與樹根觸鬚（rootBase） =================
  const rootBase = new THREE.Group();
  group.add(rootBase);

  const mound = new THREE.Mesh(G.rootMound, rootMat);
  mound.position.y = 0.22;
  rootBase.add(mound);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.2;
    const holder = new THREE.Group();
    holder.rotation.y = ang;

    const tendril = new THREE.Mesh(G.rootTendril, rootMat);
    tendril.rotation.x = Math.PI * 0.40;
    tendril.position.set(0, 0.16, 0.78);

    const vein = new THREE.Mesh(G.rootVein, SAKURA_HAND_VEIN_MAT);
    vein.rotation.x = 0.26;
    vein.position.set(0, 0.28, 0.78);

    holder.add(tendril, vein);
    rootBase.add(holder);
  }

  // ================= 2. 粗壯微彎手臂主幹與五指手掌（armPivot） =================
  const armPivot = new THREE.Group();
  armPivot.position.set(0, 0.30, 0);
  group.add(armPivot);

  const lowerArm = new THREE.Mesh(G.lowerArm, rootMat);
  lowerArm.position.set(0, 0.44, -0.04);
  lowerArm.rotation.x = 0.12;
  attachEnemyOutline(lowerArm, 0.015, 0x260618);

  const upperArm = new THREE.Mesh(G.upperArm, armMat);
  upperArm.position.set(0, 1.24, 0.04);
  upperArm.rotation.x = -0.09;
  attachEnemyOutline(upperArm, 0.015, 0x260618);

  // 延伸至手臂上的 3 道發光粉白脈絡
  [-0.55, 0, 0.55].forEach(ry => {
    const vHolder = new THREE.Group();
    vHolder.rotation.y = ry;
    const vStrip = new THREE.Mesh(G.armVein, SAKURA_HAND_VEIN_MAT);
    vStrip.position.set(0, 0.96, 0.38);
    vHolder.add(vStrip);
    armPivot.add(vHolder);
  });

  armPivot.add(lowerArm, upperArm);

  // 微張朝上的五指手掌（palmGroup）
  const palmGroup = new THREE.Group();
  palmGroup.position.set(0, 1.78, 0.02);
  palmGroup.rotation.x = 0.12;
  armPivot.add(palmGroup);

  const palmBase = new THREE.Mesh(G.palmBase, armMat);
  attachEnemyOutline(palmBase, 0.014, 0x260618);
  palmGroup.add(palmBase);

  // 掌心發光圓環法陣
  const palmMagicGroup = new THREE.Group();
  palmMagicGroup.position.set(0, 0.16, 0);
  const palmRing = new THREE.Mesh(G.palmMagicRing, palmRingMat);
  palmRing.rotation.x = Math.PI / 2;
  const palmInner = new THREE.Mesh(G.palmInnerRing, palmRingMat);
  palmInner.rotation.x = -Math.PI / 2;
  palmMagicGroup.add(palmRing, palmInner);
  palmGroup.add(palmMagicGroup);

  // 五根獨立微張朝上彎曲的手指（拇指 + 食/中/無名/小指）
  const fingerSpecs = [
    { ang: -1.45, rad: 0.44, scale: 0.86, splay: 0.62 }, // 拇指
    { ang: -0.58, rad: 0.48, scale: 1.00, splay: 0.46 }, // 食指
    { ang: 0.00,  rad: 0.50, scale: 1.08, splay: 0.42 }, // 中指
    { ang: 0.56,  rad: 0.48, scale: 0.98, splay: 0.46 }, // 無名指
    { ang: 1.12,  rad: 0.44, scale: 0.84, splay: 0.54 }  // 小指
  ];
  const fingers = [];
  fingerSpecs.forEach(fs => {
    const fBasePivot = new THREE.Group();
    fBasePivot.position.set(Math.sin(fs.ang) * fs.rad, 0.08, -Math.cos(fs.ang) * fs.rad);
    fBasePivot.rotation.y = -fs.ang;
    fBasePivot.rotation.x = -fs.splay; // 向外微張
    fBasePivot.scale.setScalar(fs.scale);

    const seg1 = new THREE.Mesh(G.fingerBase, armMat);
    seg1.position.y = 0.22;

    const tipPivot = new THREE.Group();
    tipPivot.position.y = 0.42;
    tipPivot.rotation.x = 0.48; // 指尖微向掌心內勾托舉櫻花
    const seg2 = new THREE.Mesh(G.fingerTip, armMat);
    seg2.position.y = 0.18;
    tipPivot.add(seg2);

    fBasePivot.add(seg1, tipPivot);
    palmGroup.add(fBasePivot);
    fingers.push({ base: fBasePivot, tip: tipPivot, baseSplay: fs.splay });
  });

  // ================= 3. 浮空雙層幾何折面五瓣櫻花核心（sakuraCore） =================
  const sakuraCore = new THREE.Group();
  sakuraCore.position.set(0, 2.74, 0.08);
  group.add(sakuraCore);

  const outerLayer = new THREE.Group();
  const innerLayer = new THREE.Group();
  innerLayer.rotation.y = Math.PI / 5; // 錯開 36° 呈現雙層折面櫻花層次
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pOutHolder = new THREE.Group();
    pOutHolder.rotation.y = a;
    const pOut = new THREE.Mesh(G.petalOuter, SAKURA_HAND_PETAL_OUTER_MAT);
    pOut.rotation.x = 1.08;
    pOutHolder.add(pOut);
    outerLayer.add(pOutHolder);

    const pInHolder = new THREE.Group();
    pInHolder.rotation.y = a;
    const pIn = new THREE.Mesh(G.petalInner, SAKURA_HAND_PETAL_INNER_MAT);
    pIn.rotation.x = 0.72;
    pInHolder.add(pIn);
    innerLayer.add(pInHolder);
  }
  const coreGem = new THREE.Mesh(G.coreGem, SAKURA_HAND_CORE_GEM_MAT);
  sakuraCore.add(outerLayer, innerLayer, coreGem);

  // 全數關閉小零件陰影投射與接收
  group.traverse(obj => {
    obj.castShadow = false;
    obj.receiveShadow = false;
  });

  group.scale.setScalar(scaleFactor);

  return {
    group,
    rootBase,
    armPivot,
    palmGroup,
    palmMagicGroup,
    palmRingMat,
    fingers,
    sakuraCore,
    outerLayer,
    innerLayer,
    armMat,
    rootMat,
    bodyMat: armMat
  };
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

  SoundFX.playSkillChime(880, 1568);
  spawnShockwave(playerPos, 0xffd1e3, 4.6, 0.45);
  spawnSakuraPetalBurst(playerPos, 14);
  spawnSparks(playerPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 10, 0xffc2d9, 5.5, 4.5);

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
    // 依 1~6 層正式進程對應中級守護者：1F吞噬者 / 2F變形者 / 3F櫻蠕蟲 / 4F櫻機器人 / 5F櫻蠕蟲 / 6F櫻機器人菁英
    const midBossByFloor = ['eater', 'shapeshifter', 'sakuraWorm', 'sakuraBot', 'sakuraWorm', 'sakuraBot'];
    const forceMidBossKind = midBossByFloor[Math.min(midBossByFloor.length - 1, Math.max(0, floorState.floor - 1))];
    spawnEnemy(midSpot.x, midSpot.z, false, true, forceMidBossKind);
    SoundFX.playChargeUp(1.1);
    if (typeof window.playMeltBossIntroVoice === 'function') window.playMeltBossIntroVoice();
    if (onShake) onShake(0.32);
    const bossLabel = forceMidBossKind === 'eater'
      ? '狂暴吞噬者'
      : (forceMidBossKind === 'shapeshifter'
          ? '深淵變形者'
          : (forceMidBossKind === 'sakuraBot' ? '重裝櫻機器人' : '深層核心・櫻蠕蟲'));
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

let _bossBreakFxTimer = null;
function playBossBreakStampFX(labelText = 'BREAK!') {
  const el = document.getElementById('boss-break-fx');
  if (!el) return;
  el.textContent = labelText;
  el.classList.remove('active');
  void el.offsetWidth;
  el.classList.add('active');
  if (_bossBreakFxTimer) clearTimeout(_bossBreakFxTimer);
  _bossBreakFxTimer = setTimeout(() => {
    el.classList.remove('active');
    _bossBreakFxTimer = null;
  }, 1280);
}

export function updateBossHUD(boss) {
  const barFill = document.getElementById('boss-bar-fill');
  const breakRow = document.getElementById('boss-break-row');
  const breakPips = document.getElementById('boss-break-pips');
  const breakLabel = document.getElementById('boss-break-label');
  if (!boss) {
    document.getElementById('boss-hud').style.display = 'none';
    if (breakRow) breakRow.classList.remove('visible');
    if (barFill) barFill.classList.remove('bar-violet', 'bar-gold', 'bar-final', 'bar-locked');
    return;
  }
  if (barFill) barFill.classList.remove('bar-violet', 'bar-gold', 'bar-final', 'bar-locked');
  if (breakRow) breakRow.classList.remove('visible');

  if (boss.isMidBoss) {
    document.getElementById('boss-name').textContent =
      `MID-BOSS // ${boss.displayName}`;
    barFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;
    return;
  }

  if (boss.kind === 'kiaraBoss') {
    const phaseLabel = boss.phase === 'PHASE_2_GIANT'
      ? 'PHASE 2 // 魔性菩薩・殺生院祈荒 [巨型化・金色之海]'
      : 'PHASE 1 // 魔性菩薩・殺生院祈荒 [Beast III/R]';
    const lockTag = boss.npHpLocked ? ' [🔒 鎖血詠唱]' : '';
    const stagTag = boss.staggerTimer > 0 ? ' [破防硬直! 傷害150%]' : '';
    const defTag = boss.defBuffTimer > 0 ? ` [🛡 五停心觀・防禦強化 ${Math.ceil(boss.defBuffTimer)}s]` : '';
    document.getElementById('boss-name').textContent = `${phaseLabel}${lockTag}${stagTag}${defTag}`;
    barFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;

    if (boss.npHpLocked) barFill.classList.add('bar-locked');

    // SE.RA.PH 最高難度專屬：FGO 經典菱形 BREAK 多血條指示器（Phase 1 × 2條 + Phase 2 × 2條 = 共 4 條）
    if (boss.useBreakGauge) {
      if (boss.barStage === 1) barFill.classList.add('bar-violet');
      else if (boss.barStage === 2) barFill.classList.add('bar-gold');
      else if (boss.barStage >= 3) barFill.classList.add('bar-final');

      if (breakRow && breakPips) {
        breakRow.classList.add('visible');
        const isP2 = boss.phase === 'PHASE_2_GIANT';
        const stageInPhase = isP2 ? (boss.barStage - 2) : boss.barStage; // 0 或 1
        // 顯示剩餘菱形 BREAK 槽（右側先碎裂，呈現經典 FGO 多血條感）
        const p1Left = boss.barStage === 0 ? 2 : (boss.barStage === 1 ? 1 : 0);
        const p2Left = boss.barStage < 2 ? 2 : (boss.barStage === 2 ? 2 : 1);
        const pipsHtml = [];
        for (let i = 0; i < 2; i++) {
          const broken = isP2 ? (i >= p2Left) : (i >= p1Left);
          pipsHtml.push(`<span class="break-pip${isP2 ? ' gold' : ''}${broken ? ' broken' : ''}"></span>`);
        }
        breakPips.innerHTML = pipsHtml.join('');
        if (breakLabel) {
          const curBarNum = Math.min(4, boss.barStage + 1);
          breakLabel.textContent = `SE.RA.PH BREAK GAUGE // ${isP2 ? 'P2' : 'P1'} BAR ${stageInPhase + 1}/2 (TOTAL ${curBarNum}/4)`;
        }
      }
    }
    return;
  }

  const aliveScales = boss.scales ? boss.scales.filter(s => s.hp > 0).length : 0;
  let statusTag = `[${boss.pillarModel.arch.traitTag}]`;
  if (boss.stunTimer > 0) statusTag = ' [核心暴露 CHANCE! 傷害200%]';
  else if (aliveScales > 0) statusTag = ` [魔神鱗x${aliveScales}減傷60%｜${boss.pillarModel.arch.traitTag}]`;

  document.getElementById('boss-name').textContent =
    `FLOOR ${String(floorState.floor).padStart(2, '0')} // ${boss.pillarModel.arch.title} ${statusTag}`;
  barFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  document.getElementById('boss-hp-text').textContent = `${Math.max(0, Math.round(boss.hp))} / ${boss.maxHp}`;

  // Floor 6 強化型・終焉前哨專屬：FGO BREAK 雙血條指示器
  if (boss.useBreakGauge) {
    if (boss.barStage >= 1) barFill.classList.add('bar-gold');
    if (breakRow && breakPips) {
      breakRow.classList.add('visible');
      const pipsLeft = boss.barStage === 0 ? 2 : 1;
      const pipsHtml = [];
      for (let i = 0; i < 2; i++) {
        const broken = i >= pipsLeft;
        pipsHtml.push(`<span class="break-pip gold${broken ? ' broken' : ''}"></span>`);
      }
      breakPips.innerHTML = pipsHtml.join('');
      if (breakLabel) {
        breakLabel.textContent = boss.barStage === 0
          ? 'VANGUARD BREAK GAUGE // BAR 1/2 (破血後解放強化階段)'
          : 'BREAK! 終焉前哨解放 // BAR 2/2 (雙向旋轉雷射＆赤炎衝擊環)';
      }
    }
  }
}

export function spawnEnemy(x, z, isBoss = false, isMidBoss = false, forcedKind = null) {
  if (!isBoss && !isMidBoss && !forcedKind && !floorState.stageEnemiesUnlocked) return;
  const gx = Math.floor((x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  if (!isBoss && !isMidBoss && !forcedKind && isCorridorRampCell(gx, gz)) return;

  const diff = getDifficultyConfig();
  const hpScale = 1 + (floorState.floor - 1) * 0.35;
  // 第 6 層「強化魔神柱」與櫻系列菁英混編額外強化生命值
  const floor6BossBoost = (isBoss && floorState.floor === 6) ? 1.35 : 1.0;
  const floor6EliteBoost = (!isBoss && !isMidBoss && floorState.floor === 6) ? 1.18 : 1.0;
  const maxHp = Math.round((isBoss ? 3200 : (isMidBoss ? 1600 : 420)) * hpScale * diff.hpMult * floor6BossBoost * floor6EliteBoost);
  const baseY = getGroundHeightAt(x, z);

  if (isBoss) {
    const floorVariant = Math.min(6, Math.max(1, floorState.floor));
    const pillarModel = createDemonGodPillarModel(floorVariant);
    pillarModel.group.position.set(x, baseY - 8.5, z);
    scene.add(pillarModel.group);

    const ringHex = pillarModel.arch.ringColor || 0xff1e56;
    spawnShockwave(new THREE.Vector3(x, baseY, z), ringHex, 10.5, 0.85);
    spawnSparks(new THREE.Vector3(x, baseY + 0.5, z), 32, ringHex, 10, 12);

    const isGravityPillar = floorVariant === 5;
    const isVanguardF6 = floorVariant === 6;
    const bar1Hp = isVanguardF6 ? Math.round(maxHp * 0.56) : maxHp;
    const bar2Hp = isVanguardF6 ? Math.round(maxHp * 0.64) : maxHp;
    const bossObj = {
      kind: 'boss',
      floorVariant,
      displayName: pillarModel.arch.title,
      group: pillarModel.group,
      pillarModel,
      baseY,
      isBoss: true,
      isMidBoss: false,
      useBreakGauge: isVanguardF6,
      barStage: 0,
      bar2Hp,
      breakEnhanced: false,
      breakInvulnTimer: 0,
      emergeTimer: 1.05,
      cutsceneFreezeTimer: 2.20,
      dyingTimer: 0,
      _hp: bar1Hp,
      maxHp: bar1Hp,
      hitFlash: 0,
      knockback: new THREE.Vector3(),
      orbTimer: 2.6 * diff.cdMult,
      beamTimer: 4.8 * diff.cdMult,
      beamChargeTimer: 0,
      slamTimer: (isGravityPillar ? 4.4 : 6.2) * diff.cdMult,
      slamChargeTimer: 0,
      slamRecoverTimer: 0,
      slamTargetYaw: 0,
      blackHoleTimer: 4.5 * diff.cdMult,
      specialTimer: (floorVariant === 1 ? 3.2 : 4.0) * diff.cdMult,
      gravityPullTimer: 0,
      gravityWave2Timer: 0,
      f6SecondRingTimer: 0,
      f6AltToggle: 0,
      summonedAdds: false,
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
      },
      // Floor 6 強化型魔神柱專屬 BREAK 機制：破除第 1 條血量彈開玩家、進入強化階段並解鎖雙向旋轉雷射＋赤炎衝擊環
      handleZeroHp(playerPos, onShake) {
        if (!this.useBreakGauge || this.barStage >= 1) return false;
        this.barStage = 1;
        this.breakEnhanced = true;
        this.maxHp = this.bar2Hp;
        this._hp = this.bar2Hp;
        this.breakInvulnTimer = 1.15;
        this.stunTimer = 0;
        this.specialTimer = 1.35;
        this.pillarModel.tiltPivot.rotation.set(0, 0, 0);

        if (playerPos) {
          const rx = playerPos.x - this.group.position.x;
          const rz = playerPos.z - this.group.position.z;
          const rLen = Math.hypot(rx, rz);
          const nx = rLen > 0.05 ? rx / rLen : 0;
          const nz = rLen > 0.05 ? rz / rLen : 1;
          moveEntitySafely(playerPos, nx * 4.8, nz * 4.8, 0.5);
        }

        playBossBreakStampFX('BREAK!');
        SoundFX.playBeamLaser();
        SoundFX.playHit(true);
        if (onShake) onShake(0.65);
        spawnShockwave(this.group.position, 0xe0f7ff, 15.5, 0.72);
        spawnShockwave(this.group.position, 0xffd15c, 11.8, 0.58);
        spawnSparks(this.group.position.clone().add(new THREE.Vector3(0, 2.2, 0)), 34, 0xfde047, 11, 8);
        updateBossHUD(this);
        showBanner(
          'BREAK! 魔神柱・強化型 解放！',
          '終焉前哨進入強化階段：解鎖【雙向旋轉雷射掃射】與【赤炎衝擊環】！',
          3200,
          true
        );
        return true;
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
    if (typeof window.playDemonPillarIntro === 'function') {
      const floorNumStr = String(floorState.floor).padStart(2, '0');
      window.playDemonPillarIntro(
        pillarModel.arch.title,
        `DEMON GOD PILLAR // FLOOR ${floorNumStr} · ${pillarModel.arch.traitTag}`
      );
    }
    return;
  }

  let kind = forcedKind;
  if (!kind) {
    // 正式 7 層怪物分層解鎖表：
    // F1: 吞噬者 | F2: 吞噬者+變形者 | F3: +櫻蠕蟲 | F4: 變形者+櫻蠕蟲+櫻機器人
    // F5: 櫻蠕蟲+櫻機器人+櫻手腕 | F6: 櫻系列全種類菁英混編 | F7: 最終戰不刷小怪
    const fl = floorState.floor;
    const roll = Math.random();
    if (fl <= 1) {
      kind = 'eater';
    } else if (fl === 2) {
      kind = roll < 0.55 ? 'eater' : 'shapeshifter';
    } else if (fl === 3) {
      if (roll < 0.34) kind = 'eater';
      else if (roll < 0.67) kind = 'shapeshifter';
      else kind = 'sakuraWorm';
    } else if (fl === 4) {
      if (roll < 0.32) kind = 'shapeshifter';
      else if (roll < 0.66) kind = 'sakuraWorm';
      else kind = 'sakuraBot';
    } else if (fl === 5) {
      if (isMidBoss) {
        kind = roll < 0.5 ? 'sakuraBot' : 'sakuraWorm';
      } else if (roll < 0.34) {
        kind = 'sakuraWorm';
      } else if (roll < 0.72) {
        kind = 'sakuraBot';
      } else {
        kind = 'sakuraHand';
      }
    } else {
      // Floor 6：櫻系列全種類菁英混編（櫻蠕蟲 / 櫻機器人 / 櫻手腕）
      if (isMidBoss) {
        kind = roll < 0.55 ? 'sakuraBot' : 'sakuraWorm';
      } else if (roll < 0.32) {
        kind = 'sakuraWorm';
      } else if (roll < 0.72) {
        kind = 'sakuraBot';
      } else {
        kind = 'sakuraHand';
      }
    }
  }

  if (kind === 'sakuraHand') {
    const model = createSakuraHandModel(isMidBoss);
    model.group.position.set(x, baseY, z);
    scene.add(model.group);
    const handMaxHp = isMidBoss ? Math.round(maxHp * 1.15) : Math.round(maxHp * 1.18);
    const enemyObj = {
      kind: 'sakuraHand',
      unitId: '9939200',
      displayName: isMidBoss ? '【中級BOSS】深層櫻手腕 (ID:9939200)' : '櫻手腕 Sakura Hand',
      group: model.group,
      model,
      isBoss: false,
      isMidBoss,
      hp: handMaxHp,
      maxHp: handMaxHp,
      hitFlash: 0,
      dyingTimer: 0,
      knockback: new THREE.Vector3(),
      supportBuffTimer: 0,
      // 5 種動作狀態機：IDLE | SKILL_SUPPORT | SKILL_DEBUFF_ZONE | SKILL_PULSE | HIT
      handState: 'IDLE',
      stateTimer: 0,
      skillCooldown: 1.5 * diff.cdMult,
      supportCooldown: 2.2 * diff.cdMult,
      debuffCooldown: 3.4 * diff.cdMult,
      pulseCooldown: 0,
      closeTimer: 0,
      castExecuted: false,
      hitLeanSide: 1,
      coreSpinVel: 0.85,
      // 外部受擊通知：大幅彎折傾倒＋近戰打斷蓄力施法機制
      onHit(pushVec, isMelee = true) {
        if (this.hp <= 0 || this.dyingTimer > 0) return;
        this.hitFlash = 0.15;
        // 固定紮根於地面，不產生位移擊退
        this.knockback.set(0, 0, 0);
        this.hitLeanSide = Math.random() < 0.5 ? -1 : 1;

        const isChargingSkill =
          (this.handState === 'SKILL_SUPPORT' && this.stateTimer < 1.0) ||
          (this.handState === 'SKILL_DEBUFF_ZONE' && this.stateTimer < 1.5);

        if (isChargingSkill && isMelee !== false) {
          // 近戰直接打斷蓄力施法並強制進入 HIT
          this.handState = 'HIT';
          this.stateTimer = 0;
          this.castExecuted = false;
          this.skillCooldown = Math.max(this.skillCooldown, 1.85);
          SoundFX.playSkillChime(740, 1180);
          _shSparkPos.set(this.group.position.x, this.group.position.y + 2.3, this.group.position.z);
          spawnCrossGlint(_shSparkPos, 0x7df9ff, 3.8, 0.36);
          spawnDamageNumber(_shSparkPos, 'CAST INTERRUPTED!', '#7df9ff', true);
          return;
        }

        if (this.handState === 'IDLE' || this.handState === 'HIT') {
          this.handState = 'HIT';
          this.stateTimer = 0;
        }
      }
    };
    enemies.push(enemyObj);
    spawnShockwave(new THREE.Vector3(x, baseY + 0.1, z), 0xe86a9c, isMidBoss ? 7.5 : 4.4, 0.50);
    if (isMidBoss) {
      document.getElementById('boss-hud').style.display = 'block';
      updateBossHUD(enemyObj);
    }
    return enemyObj;
  }

  if (kind === 'sakuraBot') {
    const model = createSakuraBotModel(isMidBoss);
    model.group.position.set(x, baseY, z);
    scene.add(model.group);
    const botMaxHp = isMidBoss ? Math.round(maxHp * 1.25) : Math.round(maxHp * 1.35);
    const enemyObj = {
      kind: 'sakuraBot',
      unitId: '9939190',
      displayName: isMidBoss ? '【中級BOSS】重裝櫻機器人 (ID:9939190)' : '櫻水壺機器人 Sakura Bot',
      group: model.group,
      model,
      isBoss: false,
      isMidBoss,
      hp: botMaxHp,
      maxHp: botMaxHp,
      hitFlash: 0,
      dyingTimer: 0,
      knockback: new THREE.Vector3(),
      // 7 種動作狀態機：IDLE, MOVE, BUFF, HIT, ATK_RAPID, ATK_HEAVY, ATK_LEAP
      botState: 'IDLE',
      stateTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      attackCooldown: 1.15 * diff.cdMult,
      leapCooldown: 2.5 * diff.cdMult,
      buffTimer: 0,
      hasUsedBuff: false,
      buffBeatsDone: [false, false],
      // 連射狀態資料
      rapidShotsTotal: 4,
      rapidShotsFired: 0,
      rapidShotTimer: 0,
      barrelRecoil: 0,
      muzzleFlashTimer: 0,
      // 重砲狀態資料（預載共用預警條，禁止攻擊時動態建置）
      heavyFired: false,
      heavyAimYaw: 0,
      heavyDir: new THREE.Vector3(0, 0, 1),
      lineWarnMesh: createPooledSakuraLineWarning(),
      // 跳躍重擊＋補射連段資料（預載共用紅圈預警）
      leapStartPos: new THREE.Vector3(x, baseY, z),
      leapTargetPos: new THREE.Vector3(x, baseY, z),
      leapLanded: false,
      leapFollowTotal: 2,
      leapFollowFired: 0,
      leapFollowTimer: 0,
      circleWarnGroup: createPooledSakuraLeapWarning(),
      // 外部受擊通知（高霸體重裝回饋 + 自我強化減傷）
      onHit(pushVec) {
        if (this.hp <= 0 || this.dyingTimer > 0) return;
        this.hitFlash = 0.14;
        // 重裝高霸體：僅輕微後滑（約一般小怪的 32%）
        if (pushVec && !this.isMidBoss) {
          this.knockback.copy(pushVec).multiplyScalar(0.32);
        }
        // 僅在 IDLE / MOVE 狀態切入短促 HIT 硬直，攻擊或跳躍期間保有重裝霸體
        if (this.botState === 'IDLE' || this.botState === 'MOVE') {
          this.botState = 'HIT';
          this.stateTimer = 0;
        }
      }
    };
    enemies.push(enemyObj);
    spawnShockwave(new THREE.Vector3(x, baseY + 0.1, z), 0xf4a6c5, isMidBoss ? 8.2 : 4.6, 0.55);
    if (isMidBoss) {
      document.getElementById('boss-hud').style.display = 'block';
      updateBossHUD(enemyObj);
    }
    return enemyObj;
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
  // 第 7 層為殺生院祈荒最終決戰層，絕不刷新一般小怪
  if (floorState.floor >= 7) return;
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
  if (boss.kind === 'kiaraBoss') {
    showBanner('魔性菩薩・靈基崩壞！', 'BEAST III/R DEFEATED // 金色之海即將迎來純白謝幕...', 2800, true);
  } else {
    showBanner('魔神柱崩壞中...', '紫霧沸騰 // 靈基即將消散', 2200, true);
  }
}

export function checkFloorEventsOnKill(killedEnemy, playerPos, onShake) {
  if (killedEnemy.kind === 'kiaraPillar') {
    if (killedEnemy.parentKiara && killedEnemy.parentKiara.hp > 0) {
      killedEnemy.parentKiara.onPillarDestroyed(onShake);
    }
    return;
  }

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

    // Boss Rush 或 孤挺花的誓言守護戰模式下不開啟傳送門，由對應模式狀態機接管波次與下階段切換
    if (
      (window.__isBossRushActive && window.__isBossRushActive()) ||
      (window.__isMasterDefenseActive && window.__isMasterDefenseActive())
    ) {
      return;
    }

    const portalSpot = findClearSpotInPlatform(playerPos, 7, 13);
    floorState.exitPortalPos = portalSpot;
    exitPortalGroup.position.copy(portalSpot);
    // 讓賽博鳥居正面朝向玩家當前方向，呈現最佳視覺角度
    exitPortalGroup.rotation.y = Math.atan2(playerPos.x - portalSpot.x, playerPos.z - portalSpot.z);
    exitPortalGroup.visible = true;
    SoundFX.playSkillChime(523, 1046);
    showBanner('魔神柱已討伐', '賽博神道傳送門已啟動 // 踏入青紫光門進入下一層', 2600, false);
    setBossMusicMode(false);
    if (window.switchYouTubeBGM) window.switchYouTubeBGM('labyrinth', true);
    return;
  }

  // 孤挺花的誓言守護戰模式下不觸發櫻花碎片生成
  if (window.__isMasterDefenseActive && window.__isMasterDefenseActive()) {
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
// 4.6 Sakura Bot（ID: 9939190）7 種動作狀態機與 AI 更新
// 狀態：IDLE | MOVE | BUFF | HIT | ATK_RAPID | ATK_HEAVY | ATK_LEAP
// =========================================================================
function updateSakuraBot(en, dt, elapsedTime, player, diff, onPlayerHit, onShake) {
  const m = en.model;
  const supportAtkMult = (en.supportBuffTimer > 0) ? 1.22 : 1.0;
  const dmgMult = (en.isMidBoss ? 1.38 : 1.0) * diff.dmgMult * supportAtkMult;
  const isBuffed = en.buffTimer > 0;
  const rateMult = isBuffed ? 1.32 : 1.0;

  if (en.buffTimer > 0) en.buffTimer = Math.max(0, en.buffTimer - dt);
  if (en.attackCooldown > 0) en.attackCooldown = Math.max(0, en.attackCooldown - dt * rateMult);
  if (en.leapCooldown > 0) en.leapCooldown = Math.max(0, en.leapCooldown - dt * rateMult);

  // 槍管後座力彈回 & 槍口火光淡出
  if (en.barrelRecoil > 0) {
    en.barrelRecoil = Math.max(0, en.barrelRecoil - dt * 1.45);
  }
  m.cannonBarrels.position.y = -0.44 + en.barrelRecoil;
  if (en.muzzleFlashTimer > 0) {
    en.muzzleFlashTimer -= dt;
    m.muzzleFlash.visible = en.muzzleFlashTimer > 0;
    const fs = 0.85 + Math.random() * 0.45;
    m.muzzleFlash.scale.setScalar(fs);
  } else {
    m.muzzleFlash.visible = false;
  }

  // 受擊白閃 / 強化狀態裝甲微發光提示
  if (en.hitFlash > 0) {
    en.hitFlash = Math.max(0, en.hitFlash - dt);
    m.armorMaterials.forEach(mat => {
      mat.color.setHex(0xffffff);
      mat.emissive.setHex(0xffd6ec);
      mat.emissiveIntensity = 0.88;
    });
  } else if (isBuffed || en.botState === 'BUFF') {
    const buffPulse = 0.42 + 0.24 * Math.sin(elapsedTime * 7.5);
    m.armorMaterials.forEach((mat, i) => {
      mat.color.setHex(m.baseColors[i]);
      mat.emissive.setHex(i === 0 ? 0x9b2c8e : 0xd946a8);
      mat.emissiveIntensity = i === 0 ? buffPulse : buffPulse * 0.65;
    });
  } else {
    m.armorMaterials.forEach((mat, i) => {
      mat.color.setHex(m.baseColors[i]);
      mat.emissive.setHex(m.baseEmissives[i]);
      mat.emissiveIntensity = i === 0 ? 0.18 : 0.13;
    });
  }

  // Buff 光環顯示控制
  if (en.botState === 'BUFF') {
    m.buffAuraGroup.visible = true;
  } else if (isBuffed) {
    m.buffAuraGroup.visible = true;
    m.buffRing1.position.y = 0.20 + Math.sin(elapsedTime * 3.5) * 0.08;
    m.buffRing1.rotation.z += dt * 2.2;
    m.buffRing1.scale.setScalar(1.0);
    m.buffRing2.position.y = 0.95 + Math.cos(elapsedTime * 4.2) * 0.12;
    m.buffRing2.rotation.z -= dt * 3.0;
    m.buffRing2.scale.setScalar(0.95);
  } else {
    m.buffAuraGroup.visible = false;
  }

  // 重裝輕微受擊後滑（非跳躍中）
  if (en.knockback.lengthSq() > 0.008 && en.botState !== 'ATK_LEAP') {
    moveEntitySafely(en.group.position, en.knockback.x * dt, en.knockback.z * dt, 0.85);
    en.knockback.multiplyScalar(Math.pow(0.015, dt));
  } else if (en.botState !== 'ATK_LEAP') {
    en.knockback.set(0, 0, 0);
  }

  // 預設關閉小腿噴射焰（僅 ATK_LEAP 躍起時點亮）
  m.leftLeg.jetFlame.visible = false;
  m.rightLeg.jetFlame.visible = false;

  const toPlayer = _sbToPlayer.subVectors(player.pos, en.group.position).setY(0);
  const dist = toPlayer.length();
  const targetYaw = dist > 0.05 ? Math.atan2(toPlayer.x, toPlayer.z) : en.group.rotation.y;

  // 腳下簡易陰影貼片隨跳躍高度縮放
  if (m.groundShadow) {
    const gyNow = getGroundHeightAt(en.group.position.x, en.group.position.z);
    const heightAbove = Math.max(0, en.group.position.y - gyNow);
    m.groundShadow.position.y = -heightAbove / (en.group.scale.y || 1) + 0.04;
    const shScale = Math.max(0.45, 1 - heightAbove * 0.09);
    m.groundShadow.scale.setScalar(shScale);
  }

  const lerpAngle = (cur, tgt, alpha) => {
    let d = tgt - cur;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return cur + d * Math.min(1, alpha);
  };

  const smoothResetPose = (alpha = 10 * dt) => {
    const a = Math.min(1, alpha);
    m.bodyRoot.position.y += (0 - m.bodyRoot.position.y) * a;
    m.torso.rotation.x += (0 - m.torso.rotation.x) * a;
    m.torso.rotation.z += (0 - m.torso.rotation.z) * a;
    m.head.rotation.x += (0 - m.head.rotation.x) * a;
    m.leftArm.rotation.x += (0.06 - m.leftArm.rotation.x) * a;
    m.leftArm.rotation.y += (0 - m.leftArm.rotation.y) * a;
    m.leftArm.rotation.z += (0.08 - m.leftArm.rotation.z) * a;
    m.rightArm.rotation.x += (0.12 - m.rightArm.rotation.x) * a;
    m.rightArm.rotation.y += (0 - m.rightArm.rotation.y) * a;
    m.rightArm.rotation.z += (-0.08 - m.rightArm.rotation.z) * a;
    m.leftLeg.pivot.position.x += (m.leftLeg.baseX - m.leftLeg.pivot.position.x) * a;
    m.rightLeg.pivot.position.x += (m.rightLeg.baseX - m.rightLeg.pivot.position.x) * a;
    m.leftLeg.pivot.rotation.x += (0 - m.leftLeg.pivot.rotation.x) * a;
    m.rightLeg.pivot.rotation.x += (0 - m.rightLeg.pivot.rotation.x) * a;
    m.leftLeg.pivot.rotation.z += (0 - m.leftLeg.pivot.rotation.z) * a;
    m.rightLeg.pivot.rotation.z += (0 - m.rightLeg.pivot.rotation.z) * a;
    m.leftLeg.shinPivot.rotation.x += (0 - m.leftLeg.shinPivot.rotation.x) * a;
    m.rightLeg.shinPivot.rotation.x += (0 - m.rightLeg.shinPivot.rotation.x) * a;
  };

  const fireSakuraShot = (damageAmt, spreadRad = 0.03) => {
    m.muzzlePoint.getWorldPosition(_sbMuzzlePos);
    const yaw = en.group.rotation.y + (Math.random() - 0.5) * spreadRad;
    _sbAimTarget.copy(player.pos);
    if (dist > 0.5) {
      _sbAimTarget.x = _sbMuzzlePos.x + Math.sin(yaw) * Math.max(6, dist);
      _sbAimTarget.z = _sbMuzzlePos.z + Math.cos(yaw) * Math.max(6, dist);
    }
    spawnDemonOrb(_sbMuzzlePos, _sbAimTarget, damageAmt, {
      speed: isBuffed ? 18.5 : 15.8,
      scale: 0.80,
      coreColor: 0xf4a6c5,
      ringColor: 0x9b2c8e
    });
    spawnSparks(_sbMuzzlePos, 3, 0xf4a6c5, 4.2, 2.6);
    SoundFX.playSlash(680, 0.08);
    en.barrelRecoil = 0.21;
    en.muzzleFlashTimer = 0.08;
  };

  en.stateTimer += dt;

  // =========================================================================
  // 1. 狀態：HIT（受擊短促後仰、高霸體雙腳穩貼地）
  // =========================================================================
  if (en.botState === 'HIT') {
    const dur = 0.26;
    const p = Math.min(1, en.stateTimer / dur);
    const snap = Math.sin(p * Math.PI);
    m.torso.rotation.x = -snap * 0.24;
    m.head.rotation.x = -snap * 0.20;
    m.leftArm.rotation.x = 0.06 - snap * 0.26;
    m.rightArm.rotation.x = 0.12 - snap * 0.22;
    // 雙腳牢牢貼地不動，體現重裝霸體感
    m.bodyRoot.position.y = -snap * 0.04;
    m.leftLeg.pivot.rotation.x = 0;
    m.rightLeg.pivot.rotation.x = 0;
    if (p >= 1) {
      en.botState = 'IDLE';
      en.stateTimer = 0;
    }
    return;
  }

  // =========================================================================
  // 2. 狀態：BUFF（自我強化：微蹲、左拳右砲對齊胸前兩次頓點蓄力＋紫粉光環）
  // =========================================================================
  if (en.botState === 'BUFF') {
    const dur = 1.68;
    const p = Math.min(1, en.stateTimer / dur);
    en.group.rotation.y = lerpAngle(en.group.rotation.y, targetYaw, dt * 4);

    // 兩次前推／上舉蓄力頓點曲線（約 0.22~0.48 及 0.56~0.84）
    const beat1 = (p > 0.18 && p < 0.48) ? Math.sin(((p - 0.18) / 0.30) * Math.PI) : 0;
    const beat2 = (p > 0.54 && p < 0.86) ? Math.sin(((p - 0.54) / 0.32) * Math.PI) : 0;
    const thrust = Math.max(beat1, beat2 * 1.18);

    // 身體微蹲並略開雙腿蓄力
    m.bodyRoot.position.y = -0.15 - thrust * 0.06;
    m.leftLeg.pivot.position.x = m.leftLeg.baseX - 0.08;
    m.rightLeg.pivot.position.x = m.rightLeg.baseX + 0.08;
    m.leftLeg.pivot.rotation.x = -0.22;
    m.rightLeg.pivot.rotation.x = -0.22;
    m.leftLeg.shinPivot.rotation.x = 0.24;
    m.rightLeg.shinPivot.rotation.x = 0.24;

    // 左拳與右砲抬高至胸前對齊並做兩次前推/上舉頓點
    m.torso.rotation.x = 0.08 - thrust * 0.18;
    m.leftArm.rotation.x = -1.25 - thrust * 0.48;
    m.leftArm.rotation.y = 0.38;
    m.leftArm.rotation.z = 0.12 - thrust * 0.10;
    m.rightArm.rotation.x = -1.25 - thrust * 0.48;
    m.rightArm.rotation.y = -0.38;
    m.rightArm.rotation.z = -0.12 + thrust * 0.10;

    // 周圍升起紫紅／粉紅能量光環
    m.buffRing1.position.y = ((p * 2.2) % 1.0) * 2.1 + 0.15;
    m.buffRing1.rotation.z += dt * 5.2;
    m.buffRing1.scale.setScalar(1.0 + thrust * 0.22);
    m.buffRing2.position.y = (((p * 2.2) + 0.5) % 1.0) * 2.1 + 0.15;
    m.buffRing2.rotation.z -= dt * 6.4;
    m.buffRing2.scale.setScalar(0.92 + thrust * 0.24);

    if (p >= 0.30 && !en.buffBeatsDone[0]) {
      en.buffBeatsDone[0] = true;
      SoundFX.playChargeUp(0.45);
      spawnShockwave(en.group.position, 0x9b2c8e, 4.6, 0.42);
      _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.35, en.group.position.z);
      spawnSparks(_sbSparkPos, 8, 0xf4a6c5, 5.5, 4.2);
    }
    if (p >= 0.68 && !en.buffBeatsDone[1]) {
      en.buffBeatsDone[1] = true;
      SoundFX.playSkillChime(440, 880);
      spawnShockwave(en.group.position, 0xf4a6c5, 6.2, 0.48);
      _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.5, en.group.position.z);
      spawnSparks(_sbSparkPos, 12, 0x9b2c8e, 7.2, 5.5);
    }

    if (p >= 1) {
      en.buffTimer = 14.0;
      en.hasUsedBuff = true;
      en.botState = 'IDLE';
      en.stateTimer = 0;
      en.attackCooldown = 0.55 * diff.cdMult;
      _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.65, en.group.position.z);
      spawnCrossGlint(_sbSparkPos, 0xf4a6c5, 3.6, 0.45);
    }
    return;
  }

  // =========================================================================
  // 3. 狀態：ATK_RAPID（連續射擊：0.4s 舉臂前搖 -> 3~5 發粉紫光彈＋高頻震動）
  // =========================================================================
  if (en.botState === 'ATK_RAPID') {
    const windupDur = 0.40 * diff.windupMult;
    const shotInterval = isBuffed ? 0.135 : 0.185;
    const recoverDur = 0.30;

    en.group.rotation.y = lerpAngle(en.group.rotation.y, targetYaw, dt * 8.5);

    if (en.stateTimer < windupDur) {
      const p = en.stateTimer / windupDur;
      m.bodyRoot.position.y = -0.05 * p;
      m.torso.rotation.x = 0.05 * p;
      m.rightArm.rotation.x = 0.12 + (-Math.PI / 2 - 0.12) * Math.min(1, p * 1.15);
      m.rightArm.rotation.z = -0.08 * (1 - p);
      m.leftArm.rotation.x = 0.06 + 0.18 * p;
    } else if (en.rapidShotsFired < en.rapidShotsTotal) {
      en.rapidShotTimer -= dt;
      if (en.rapidShotTimer <= 0) {
        en.rapidShotsFired++;
        en.rapidShotTimer = shotInterval;
        const shotDmg = Math.round((42 + (floorState.floor - 1) * 9) * dmgMult);
        fireSakuraShot(shotDmg, 0.055);
      }
      // 高頻短距後座力震動
      const vib = en.barrelRecoil * 0.55;
      m.rightArm.rotation.x = -Math.PI / 2 - vib;
      m.torso.rotation.x = 0.04 - vib * 0.35;
      m.bodyRoot.position.y = -0.05;
    } else {
      const recElapsed = en.stateTimer - (windupDur + en.rapidShotsTotal * shotInterval);
      const rp = Math.min(1, Math.max(0, recElapsed / recoverDur));
      m.rightArm.rotation.x = -Math.PI / 2 + (0.12 + Math.PI / 2) * rp;
      m.torso.rotation.x = 0.04 * (1 - rp);
      m.bodyRoot.position.y = -0.05 * (1 - rp);
      if (rp >= 1) {
        en.botState = 'IDLE';
        en.stateTimer = 0;
        en.attackCooldown = 1.45 * diff.cdMult;
      }
    }
    return;
  }

  // =========================================================================
  // 4. 狀態：ATK_HEAVY（高後座力砲擊：0.8s 紮馬步蓄力＋直線預警 -> 擊發＋45°高揚後座力 0.6s）
  // =========================================================================
  if (en.botState === 'ATK_HEAVY') {
    const chargeDur = 0.80 * diff.windupMult;
    const recoverDur = 0.62;

    if (en.stateTimer < chargeDur) {
      const p = en.stateTimer / chargeDur;
      // 前 70% 蓄力稍微追蹤，最後 30% 鎖定方向給玩家閃避空間
      if (p < 0.72) {
        en.group.rotation.y = lerpAngle(en.group.rotation.y, targetYaw, dt * 6.0);
        en.heavyAimYaw = en.group.rotation.y;
        en.heavyDir.set(Math.sin(en.heavyAimYaw), 0, Math.cos(en.heavyAimYaw)).normalize();
        if (en.lineWarnMesh) {
          en.lineWarnMesh.position.set(en.group.position.x, getGroundHeightAt(en.group.position.x, en.group.position.z) + 0.14, en.group.position.z);
          en.lineWarnMesh.rotation.y = en.heavyAimYaw;
        }
      }

      // 雙腿大步張開紮馬步蓄力姿勢
      const brace = Math.sin(Math.min(1, p * 1.4) * (Math.PI / 2));
      m.bodyRoot.position.y = -0.20 * brace;
      m.leftLeg.pivot.position.x = m.leftLeg.baseX - 0.18 * brace;
      m.rightLeg.pivot.position.x = m.rightLeg.baseX + 0.18 * brace;
      m.leftLeg.pivot.rotation.z = -0.20 * brace;
      m.rightLeg.pivot.rotation.z = 0.20 * brace;
      m.leftLeg.pivot.rotation.x = -0.24 * brace;
      m.rightLeg.pivot.rotation.x = -0.24 * brace;
      m.leftLeg.shinPivot.rotation.x = 0.28 * brace;
      m.rightLeg.shinPivot.rotation.x = 0.28 * brace;

      m.torso.rotation.x = 0.10 * brace;
      m.rightArm.rotation.x = -Math.PI / 2;
      m.leftArm.rotation.x = -0.52 * brace;
      m.leftArm.rotation.y = 0.25 * brace;

      if (en.lineWarnMesh && en.lineWarnMesh.userData) {
        const blink = 0.55 + 0.45 * Math.sin(elapsedTime * 26);
        en.lineWarnMesh.userData.stripMat.opacity = 0.24 + p * 0.34 * blink;
        en.lineWarnMesh.userData.coreMat.opacity = 0.48 + p * 0.48;
      }
      if (Math.random() < 0.32) {
        m.muzzlePoint.getWorldPosition(_sbMuzzlePos);
        spawnSparks(_sbMuzzlePos, 1, 0xf4a6c5, 4.5, 2.2);
      }
    } else {
      if (!en.heavyFired) {
        en.heavyFired = true;
        clearSakuraBotTelegraphs(en, false);
        m.muzzlePoint.getWorldPosition(_sbMuzzlePos);
        const beamLen = 19.5;
        _sbEndPos.copy(_sbMuzzlePos).addScaledVector(en.heavyDir, beamLen);
        _sbEndPos.y = getGroundHeightAt(_sbEndPos.x, _sbEndPos.z) + 0.95;

        spawnSakuraCannonBeam(_sbMuzzlePos, _sbEndPos);
        SoundFX.playBeamLaser();
        if (onShake) onShake(0.36);
        en.barrelRecoil = 0.30;
        en.muzzleFlashTimer = 0.14;

        // 直線砲道傷害判定
        const relX = player.pos.x - en.group.position.x;
        const relZ = player.pos.z - en.group.position.z;
        const proj = relX * en.heavyDir.x + relZ * en.heavyDir.z;
        const perp = Math.abs(relX * (-en.heavyDir.z) + relZ * en.heavyDir.x);
        if (proj > 0.3 && proj < beamLen + 0.6 && perp < 1.38 && Math.abs(player.pos.y - en.group.position.y) < 2.4) {
          const heavyDmg = Math.round((92 + (floorState.floor - 1) * 18) * dmgMult);
          onPlayerHit(heavyDmg, en.group.position);
        }
      }

      // 高後座力動畫：右臂大幅向上高揚（約 45°）＋ 上半身明顯後仰，後搖約 0.62s
      const rp = Math.min(1, (en.stateTimer - chargeDur) / recoverDur);
      const kick = Math.pow(1 - rp, 1.55); // 擊發瞬間最大，隨後平滑回落
      m.rightArm.rotation.x = -Math.PI / 2 - kick * 0.80; // -PI/2 再向上高揚 ~46°
      m.torso.rotation.x = -kick * 0.36;                  // 上半身劇烈後仰
      m.head.rotation.x = -kick * 0.22;
      m.leftArm.rotation.x = -0.35 * kick + 0.06 * (1 - kick);
      m.bodyRoot.position.y = -0.18 * (1 - rp * 0.85);

      // 輕微後座力滑退
      if (rp < 0.28) {
        moveEntitySafely(en.group.position, -en.heavyDir.x * 2.2 * dt, -en.heavyDir.z * 2.2 * dt, 0.85);
      }

      if (rp >= 1) {
        en.botState = 'IDLE';
        en.stateTimer = 0;
        en.attackCooldown = 1.95 * diff.cdMult;
      }
    }
    return;
  }

  // =========================================================================
  // 5. 狀態：ATK_LEAP（跳躍重擊＋補射連段：0.5s 蓄力紅圈 -> 拋物線砸地 -> 左拳衝擊波 -> 1~2 發水平補射）
  // =========================================================================
  if (en.botState === 'ATK_LEAP') {
    const crouchDur = 0.50 * diff.windupMult;
    const airDur = 0.60;
    const slamHoldDur = 0.36;
    const followShotInterval = isBuffed ? 0.20 : 0.26;
    const t = en.stateTimer;

    if (t < crouchDur) {
      // Phase 1: 壓低重心蓄力＋地面紅光圓形預警圈
      const p = t / crouchDur;
      en.group.rotation.y = lerpAngle(en.group.rotation.y, Math.atan2(en.leapTargetPos.x - en.group.position.x, en.leapTargetPos.z - en.group.position.z), dt * 9);
      m.bodyRoot.position.y = -0.30 * p;
      m.torso.rotation.x = 0.28 * p;
      m.leftLeg.pivot.rotation.x = -0.36 * p;
      m.rightLeg.pivot.rotation.x = -0.36 * p;
      m.leftLeg.shinPivot.rotation.x = 0.44 * p;
      m.rightLeg.shinPivot.rotation.x = 0.44 * p;
      m.leftArm.rotation.x = 0.35 * p;
      m.rightArm.rotation.x = 0.22 * p;
      m.leftLeg.jetFlame.visible = p > 0.45;
      m.rightLeg.jetFlame.visible = p > 0.45;

      if (en.circleWarnGroup && en.circleWarnGroup.userData) {
        const rMax = en.circleWarnGroup.userData.radius;
        en.circleWarnGroup.userData.pulseRing.scale.setScalar(1 + p * (rMax / 0.28));
        en.circleWarnGroup.userData.fillMat.opacity = 0.16 + p * 0.26;
      }
    } else if (t < crouchDur + airDur) {
      // Phase 2: 高高躍起拋物線砸向目標點（左拳高舉過頂）
      const p = (t - crouchDur) / airDur;
      const startY = en.leapStartPos.y;
      const endY = en.leapTargetPos.y;
      const arcH = 5.2 * Math.sin(p * Math.PI);
      en.group.position.x = en.leapStartPos.x + (en.leapTargetPos.x - en.leapStartPos.x) * p;
      en.group.position.z = en.leapStartPos.z + (en.leapTargetPos.z - en.leapStartPos.z) * p;
      en.group.position.y = startY + (endY - startY) * p + arcH;

      m.bodyRoot.position.y = 0;
      m.torso.rotation.x = -0.18 + p * 0.52;
      m.leftArm.rotation.x = -2.72 + Math.pow(p, 2.2) * 1.65; // 空中高舉左巨拳，落地前猛劈而下
      m.rightArm.rotation.x = 0.42;
      m.leftLeg.pivot.rotation.x = -0.25;
      m.rightLeg.pivot.rotation.x = 0.22;
      m.leftLeg.jetFlame.visible = true;
      m.rightLeg.jetFlame.visible = true;

      if (Math.random() < 0.38) {
        _sbSparkPos.set(en.group.position.x, en.group.position.y + 0.4, en.group.position.z);
        spawnSparks(_sbSparkPos, 1, 0xf4a6c5, 4.5, 3.0);
      }
      if (en.circleWarnGroup && en.circleWarnGroup.userData) {
        en.circleWarnGroup.userData.outerMat.opacity = 0.65 + 0.35 * Math.sin(elapsedTime * 30);
        en.circleWarnGroup.userData.fillMat.opacity = 0.32 + p * 0.25;
      }
    } else if (t < crouchDur + airDur + slamHoldDur) {
      // Phase 3: 落地瞬間身體前傾、左拳重砸地面＋擴散衝擊波與範圍傷害
      if (!en.leapLanded) {
        en.leapLanded = true;
        en.group.position.copy(en.leapTargetPos);
        clearSakuraBotTelegraphs(en, false);
        SoundFX.playHit(true);
        if (onShake) onShake(0.46);
        spawnSlamImpactVFX(en.group.position, 0xf4a6c5, 7.6);
        spawnShockwave(en.group.position, 0x9b2c8e, 7.8, 0.52);
        _sbSparkPos.set(en.group.position.x, en.group.position.y + 0.3, en.group.position.z);
        spawnSparks(_sbSparkPos, 12, 0xf4a6c5, 9, 6);

        const landDist = Math.hypot(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z);
        if (landDist < 3.9 && Math.abs(player.pos.y - en.group.position.y) < 2.2) {
          const slamDmg = Math.round((86 + (floorState.floor - 1) * 16) * dmgMult);
          onPlayerHit(slamDmg, en.group.position);
        }
      }
      const sp = (t - (crouchDur + airDur)) / slamHoldDur;
      // 身體前傾左拳壓地 -> 後半緩緩撐起
      const hold = 1 - Math.max(0, (sp - 0.45) / 0.55);
      m.bodyRoot.position.y = -0.26 * hold;
      m.torso.rotation.x = 0.54 * hold;
      m.leftArm.rotation.x = -0.62 * hold;
      m.leftArm.rotation.z = 0.14 * hold;
      m.rightArm.rotation.x = 0.32 * hold - Math.PI / 2 * (1 - hold);
      m.leftLeg.pivot.rotation.x = -0.35 * hold;
      m.rightLeg.pivot.rotation.x = 0.25 * hold;
    } else {
      // Phase 4: 落地起身立即接續 1~2 發右臂水平補射
      en.group.rotation.y = lerpAngle(en.group.rotation.y, targetYaw, dt * 10);
      m.bodyRoot.position.y += (0 - m.bodyRoot.position.y) * Math.min(1, dt * 12);
      m.torso.rotation.x += (0.04 - m.torso.rotation.x) * Math.min(1, dt * 12);
      m.leftArm.rotation.x += (0.08 - m.leftArm.rotation.x) * Math.min(1, dt * 10);
      m.leftLeg.pivot.rotation.x += (0 - m.leftLeg.pivot.rotation.x) * Math.min(1, dt * 10);
      m.rightLeg.pivot.rotation.x += (0 - m.rightLeg.pivot.rotation.x) * Math.min(1, dt * 10);

      if (en.leapFollowFired < en.leapFollowTotal) {
        m.rightArm.rotation.x = -Math.PI / 2 - en.barrelRecoil * 0.55;
        en.leapFollowTimer -= dt;
        if (en.leapFollowTimer <= 0) {
          en.leapFollowFired++;
          en.leapFollowTimer = followShotInterval;
          const followDmg = Math.round((46 + (floorState.floor - 1) * 9) * dmgMult);
          fireSakuraShot(followDmg, 0.04);
        }
      } else {
        en.leapFollowTimer -= dt;
        m.rightArm.rotation.x += (0.12 - m.rightArm.rotation.x) * Math.min(1, dt * 9);
        if (en.leapFollowTimer <= -0.28) {
          en.botState = 'IDLE';
          en.stateTimer = 0;
          en.leapCooldown = 6.2 * diff.cdMult;
          en.attackCooldown = 1.75 * diff.cdMult;
        }
      }
    }
    return;
  }

  // =========================================================================
  // 6 & 7. 狀態：IDLE / MOVE 與 AI 決策切換
  // =========================================================================
  en.group.rotation.y = lerpAngle(en.group.rotation.y, targetYaw, dt * 5.2);

  // AI 決策：冷卻完成且玩家在戰鬥範圍內
  if (en.attackCooldown <= 0 && dist < 24 && Math.abs(player.pos.y - en.group.position.y) < 3.0 && player.state !== 'npMeltout') {
    // (1) 血量低於 60% 時優先觸發一次自我強化 BUFF
    if (!en.hasUsedBuff && en.hp < en.maxHp * 0.60) {
      en.botState = 'BUFF';
      en.stateTimer = 0;
      en.buffBeatsDone = [false, false];
      return;
    }

    // (2) 遠距離（>= 9.5m）：優先 ATK_RAPID 或 ATK_HEAVY
    if (dist >= 9.5) {
      if (Math.random() < 0.56) {
        en.botState = 'ATK_RAPID';
        en.stateTimer = 0;
        en.rapidShotsTotal = isBuffed ? 5 : (3 + Math.floor(Math.random() * 3)); // 3~5 發
        en.rapidShotsFired = 0;
        en.rapidShotTimer = 0;
        _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.55, en.group.position.z);
        spawnCrossGlint(_sbSparkPos, 0xf4a6c5, 2.8, 0.36);
        return;
      } else {
        en.botState = 'ATK_HEAVY';
        en.stateTimer = 0;
        en.heavyFired = false;
        en.heavyAimYaw = targetYaw;
        en.heavyDir.set(Math.sin(targetYaw), 0, Math.cos(targetYaw)).normalize();
        clearSakuraBotTelegraphs(en, false);
        if (en.lineWarnMesh) {
          en.lineWarnMesh.position.set(en.group.position.x, getGroundHeightAt(en.group.position.x, en.group.position.z) + 0.14, en.group.position.z);
          en.lineWarnMesh.rotation.y = targetYaw;
          en.lineWarnMesh.visible = true;
        }
        SoundFX.playChargeUp(0.78 * diff.windupMult);
        _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.55, en.group.position.z);
        spawnCrossGlint(_sbSparkPos, 0x9b2c8e, 3.6, 0.55);
        return;
      }
    }

    // (3) 中／近距離（< 9.5m）：冷卻就緒時有機率發動 ATK_LEAP 跳躍重擊＋補射壓制
    if (en.leapCooldown <= 0 && dist >= 2.8 && Math.random() < 0.48) {
      en.botState = 'ATK_LEAP';
      en.stateTimer = 0;
      en.leapLanded = false;
      en.leapFollowTotal = 1 + Math.floor(Math.random() * 2); // 1~2 發補射
      en.leapFollowFired = 0;
      en.leapFollowTimer = 0.08;
      en.leapStartPos.copy(en.group.position);

      // 鎖定玩家當前位置（限制最遠距離並確保落點可行走）
      _sbLeapVec.subVectors(player.pos, en.group.position).setY(0);
      const leapDist = Math.min(11.5, _sbLeapVec.length());
      if (_sbLeapVec.lengthSq() > 0.001) _sbLeapVec.normalize().multiplyScalar(leapDist);
      const candX = en.group.position.x + _sbLeapVec.x;
      const candZ = en.group.position.z + _sbLeapVec.z;
      const cgx = Math.floor((candX + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
      const cgz = Math.floor((candZ + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
      if (isCellWalkable(cgx, cgz)) {
        en.leapTargetPos.set(candX, getGroundHeightAt(candX, candZ), candZ);
      } else {
        en.leapTargetPos.copy(en.group.position);
      }
      clearSakuraBotTelegraphs(en, false);
      if (en.circleWarnGroup) {
        en.circleWarnGroup.position.set(en.leapTargetPos.x, getGroundHeightAt(en.leapTargetPos.x, en.leapTargetPos.z) + 0.14, en.leapTargetPos.z);
        en.circleWarnGroup.userData.pulseRing.scale.setScalar(1);
        en.circleWarnGroup.visible = true;
      }
      SoundFX.playChargeUp(0.48 * diff.windupMult);
      _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.75, en.group.position.z);
      spawnCrossGlint(_sbSparkPos, 0xff2a55, 3.6, 0.48);
      return;
    }

    // 中／近距備選：快速連射或重砲
    if (Math.random() < 0.62) {
      en.botState = 'ATK_RAPID';
      en.stateTimer = 0;
      en.rapidShotsTotal = isBuffed ? 5 : (3 + Math.floor(Math.random() * 3));
      en.rapidShotsFired = 0;
      en.rapidShotTimer = 0;
      _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.55, en.group.position.z);
      spawnCrossGlint(_sbSparkPos, 0xf4a6c5, 2.8, 0.36);
      return;
    } else {
      en.botState = 'ATK_HEAVY';
      en.stateTimer = 0;
      en.heavyFired = false;
      en.heavyAimYaw = targetYaw;
      en.heavyDir.set(Math.sin(targetYaw), 0, Math.cos(targetYaw)).normalize();
      clearSakuraBotTelegraphs(en, false);
      if (en.lineWarnMesh) {
        en.lineWarnMesh.position.set(en.group.position.x, getGroundHeightAt(en.group.position.x, en.group.position.z) + 0.14, en.group.position.z);
        en.lineWarnMesh.rotation.y = targetYaw;
        en.lineWarnMesh.visible = true;
      }
      SoundFX.playChargeUp(0.78 * diff.windupMult);
      _sbSparkPos.set(en.group.position.x, en.group.position.y + 1.55, en.group.position.z);
      spawnCrossGlint(_sbSparkPos, 0x9b2c8e, 3.6, 0.55);
      return;
    }
  }

  // 狀態切換：遠離時緩步重裝逼近（MOVE），進入理想中距離或過遠則穩定待機（IDLE）
  if (dist > 6.2 && dist < 23 && player.state !== 'npMeltout') {
    en.botState = 'MOVE';
    const moveSpd = (en.isMidBoss ? 2.85 : 2.55) * (isBuffed ? 1.16 : 1.0);
    const dir = toPlayer.clone().normalize();
    moveEntitySafely(en.group.position, dir.x * moveSpd * dt, dir.z * moveSpd * dt, 0.88);

    // 沉重低抬交替踏步動畫＋上半身略前傾
    en.walkPhase += dt * (isBuffed ? 6.2 : 5.2);
    const s = Math.sin(en.walkPhase);
    const c = Math.cos(en.walkPhase);
    m.bodyRoot.position.y = Math.abs(s) * 0.055;
    m.torso.rotation.x = 0.13;
    m.torso.rotation.z = s * 0.055;
    m.head.rotation.x = -0.05;

    m.leftLeg.pivot.position.x = m.leftLeg.baseX;
    m.rightLeg.pivot.position.x = m.rightLeg.baseX;
    m.leftLeg.pivot.rotation.z = 0;
    m.rightLeg.pivot.rotation.z = 0;
    m.leftLeg.pivot.rotation.x = s * 0.28;
    m.leftLeg.shinPivot.rotation.x = Math.max(0, c) * 0.26;
    m.rightLeg.pivot.rotation.x = -s * 0.28;
    m.rightLeg.shinPivot.rotation.x = Math.max(0, -c) * 0.26;

    m.leftArm.rotation.x = 0.08 - s * 0.18;
    m.leftArm.rotation.y = 0;
    m.leftArm.rotation.z = 0.08;
    m.rightArm.rotation.x = 0.16 + s * 0.10;
    m.rightArm.rotation.y = 0;
    m.rightArm.rotation.z = -0.08;
  } else {
    en.botState = 'IDLE';
    smoothResetPose(8 * dt);
    // 雙腳微八字穩站、右臂垂掛身側、極小幅度重裝呼吸起伏
    m.bodyRoot.position.y = Math.sin(elapsedTime * 2.2 + en.group.position.x) * 0.025;
  }
}

// =========================================================================
// 4.65 Sakura Hand（ID: 9939200）5 種動作狀態機與戰術支援／控場 AI
// 狀態：IDLE | SKILL_SUPPORT | SKILL_DEBUFF_ZONE | SKILL_PULSE | HIT
// =========================================================================
function updateSakuraHand(en, dt, elapsedTime, player, diff, onPlayerHit, onShake) {
  const m = en.model;
  const dmgMult = (en.isMidBoss ? 1.32 : 1.0) * diff.dmgMult;

  // 固定紮根地面（清空任何位移殘留）
  en.knockback.set(0, 0, 0);
  if (en.skillCooldown > 0) en.skillCooldown = Math.max(0, en.skillCooldown - dt);
  if (en.supportCooldown > 0) en.supportCooldown = Math.max(0, en.supportCooldown - dt);
  if (en.debuffCooldown > 0) en.debuffCooldown = Math.max(0, en.debuffCooldown - dt);
  if (en.pulseCooldown > 0) en.pulseCooldown = Math.max(0, en.pulseCooldown - dt);

  // 受擊瞬間白閃／平常櫻粉深玫紅質感
  if (en.hitFlash > 0) {
    en.hitFlash = Math.max(0, en.hitFlash - dt);
    m.armMat.color.setHex(0xffffff);
    m.armMat.emissive.setHex(0xffd1e3);
    m.armMat.emissiveIntensity = 0.92;
    m.rootMat.color.setHex(0xffd1e3);
    m.rootMat.emissive.setHex(0xe86a9c);
    m.rootMat.emissiveIntensity = 0.72;
  } else {
    m.armMat.color.setHex(0xe86a9c);
    m.armMat.emissive.setHex(0x3b0b24);
    m.armMat.emissiveIntensity = 0.20;
    m.rootMat.color.setHex(0x9e285e);
    m.rootMat.emissive.setHex(0x2a0618);
    m.rootMat.emissiveIntensity = 0.26;
  }

  _shToPlayer.subVectors(player.pos, en.group.position).setY(0);
  const dist = _shToPlayer.length();
  const targetYaw = dist > 0.05 ? Math.atan2(_shToPlayer.x, _shToPlayer.z) : en.group.rotation.y;

  // 追蹤玩家是否長時間貼臉（半徑 2.5 內）以觸發近身反制 SKILL_PULSE
  if (dist <= 2.55 && Math.abs(player.pos.y - en.group.position.y) < 2.4 && player.state !== 'npMeltout') {
    en.closeTimer += dt;
  } else {
    en.closeTimer = Math.max(0, en.closeTimer - dt * 1.4);
  }

  en.stateTimer += dt;

  // =========================================================================
  // 1. 狀態：HIT（受擊大幅向側後方彎折傾倒後彈回，sakuraCore 同步偏移晃動）
  // =========================================================================
  if (en.handState === 'HIT') {
    const dur = 0.46;
    const p = Math.min(1, en.stateTimer / dur);
    // 急劇傾倒後彈性回彈阻尼曲線
    const bend = Math.sin(p * Math.PI) * Math.pow(1 - p * 0.45, 0.7);
    const wobble = Math.sin(p * Math.PI * 2.5) * (1 - p) * 0.16;

    m.armPivot.rotation.z = en.hitLeanSide * (bend * 0.68 + wobble);
    m.armPivot.rotation.x = -(bend * 0.44) + wobble * 0.5;
    m.sakuraCore.position.set(
      -en.hitLeanSide * (bend * 0.72 + wobble * 0.6),
      2.66 - bend * 0.28,
      -bend * 0.46
    );
    m.sakuraCore.rotation.z = en.hitLeanSide * bend * 0.55;
    m.sakuraCore.rotation.y += dt * 3.5;
    m.palmMagicGroup.scale.setScalar(1.0);

    if (p >= 1) {
      en.handState = 'IDLE';
      en.stateTimer = 0;
      m.sakuraCore.rotation.z = 0;
    }
    return;
  }

  // =========================================================================
  // 2. 狀態：SKILL_SUPPORT（技能 1：櫻脈共振 — 1.0s 短促蓄力脈衝 -> 回血＋粉紅護盾＋連線）
  // =========================================================================
  if (en.handState === 'SKILL_SUPPORT') {
    const chargeDur = 1.0;
    const totalDur = 1.38;
    const t = en.stateTimer;

    if (t < chargeDur) {
      const p = t / chargeDur;
      // 掌心法陣亮起放大、櫻花短促脈衝震動蓄力
      const pulse = 1.0 + 0.35 * Math.sin(t * 36);
      m.palmMagicGroup.scale.setScalar(1.0 + p * 0.65 * pulse);
      m.palmMagicGroup.rotation.y += dt * 6.5;
      m.palmRingMat.opacity = 0.75 + 0.25 * Math.sin(t * 38);

      const jitter = (0.04 + p * 0.08) * Math.sin(t * 52);
      m.armPivot.rotation.x = -0.06 + jitter * 0.4;
      m.armPivot.rotation.z = jitter * 0.3;
      m.sakuraCore.position.set(jitter * 0.65, 2.74 + p * 0.24 + Math.abs(jitter), 0.08);
      m.sakuraCore.rotation.y += dt * (3.5 + p * 7.5);
      m.sakuraCore.scale.setScalar(1.0 + p * 0.22 + Math.sin(t * 38) * 0.07);

      if (Math.random() < 0.30) {
        m.sakuraCore.getWorldPosition(_shCoreWorld);
        spawnSparks(_shCoreWorld, 1, 0xffd1e3, 3.8, 3.2);
      }
    } else {
      if (!en.castExecuted) {
        en.castExecuted = true;
        m.sakuraCore.getWorldPosition(_shCoreWorld);
        SoundFX.playSkillChime(587, 1046);
        spawnShockwave(en.group.position, 0xffd1e3, 7.6, 0.52);
        spawnSparks(_shCoreWorld, 10, 0xffd1e3, 6.2, 4.5);

        // 搜尋場上其他存活友軍，依距離排序取最近 1~2 名
        let best1 = null, d1 = Infinity;
        let best2 = null, d2 = Infinity;
        for (let i = 0; i < enemies.length; i++) {
          const ally = enemies[i];
          if (!ally || ally === en || ally.hp <= 0 || ally.dyingTimer > 0 || ally.kind === 'demonScale') continue;
          const ad = en.group.position.distanceTo(ally.group.position);
          if (ad < d1) {
            best2 = best1; d2 = d1;
            best1 = ally; d1 = ad;
          } else if (ad < d2) {
            best2 = ally; d2 = ad;
          }
        }

        const targets = [];
        if (best1) targets.push(best1);
        if (best2) targets.push(best2);

        if (targets.length > 0) {
          for (let i = 0; i < targets.length; i++) {
            const ally = targets[i];
            const healAmt = Math.max(15, Math.round(ally.maxHp * 0.15));
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            if (ally.isBoss || ally.isMidBoss) updateBossHUD(ally);
            attachSupportBuffHalo(ally, 10.0);
            spawnSupportTether(_shCoreWorld, ally, 1.15);
            _shSparkPos.set(ally.group.position.x, ally.group.position.y + 1.8, ally.group.position.z);
            spawnDamageNumber(_shSparkPos, `+${healAmt} HP`, '#ff99cc', true);
            spawnShockwave(ally.group.position, 0xffc2d9, 3.8, 0.38);
          }
        } else {
          // 無其他友軍時替自身回血 10% 並展開粉紅護盾
          const selfHeal = Math.max(15, Math.round(en.maxHp * 0.10));
          en.hp = Math.min(en.maxHp, en.hp + selfHeal);
          if (en.isMidBoss) updateBossHUD(en);
          attachSupportBuffHalo(en, 10.0);
          _shSparkPos.set(en.group.position.x, en.group.position.y + 2.1, en.group.position.z);
          spawnDamageNumber(_shSparkPos, `+${selfHeal} SHIELD`, '#ffd1e3', true);
        }
      }

      const rp = Math.min(1, (t - chargeDur) / (totalDur - chargeDur));
      m.sakuraCore.scale.setScalar(1.22 - rp * 0.22);
      m.palmMagicGroup.scale.setScalar(1.65 - rp * 0.65);
      m.sakuraCore.rotation.y += dt * 4.5;
      if (t >= totalDur) {
        en.handState = 'IDLE';
        en.stateTimer = 0;
        en.castExecuted = false;
        en.supportCooldown = 7.5 * diff.cdMult;
        en.skillCooldown = 2.2 * diff.cdMult;
        m.sakuraCore.scale.setScalar(1.0);
      }
    }
    return;
  }

  // =========================================================================
  // 3. 狀態：SKILL_DEBUFF_ZONE（技能 2：花瓣泥沼 — 1.5s 櫻花高速旋轉蓄力 -> 玩家腳下 3.5m 緩速結界）
  // =========================================================================
  if (en.handState === 'SKILL_DEBUFF_ZONE') {
    const chargeDur = 1.5;
    const totalDur = 1.88;
    const t = en.stateTimer;

    if (t < chargeDur) {
      const p = t / chargeDur;
      // 櫻花核心繞垂直軸高速旋轉蓄力，外層內層反向狂轉
      const spinSpeed = 4.0 + p * 22.0;
      m.sakuraCore.rotation.y += dt * spinSpeed;
      m.innerLayer.rotation.y -= dt * (spinSpeed * 0.45);
      m.sakuraCore.position.set(0, 2.76 + p * 0.36, 0.08);
      m.sakuraCore.scale.setScalar(1.0 + p * 0.28);

      m.palmMagicGroup.rotation.y -= dt * (5.0 + p * 12.0);
      m.palmMagicGroup.scale.setScalar(1.0 + p * 0.55);
      m.armPivot.rotation.x = -0.10 * p;
      m.armPivot.rotation.z = Math.sin(t * 16) * 0.04 * p;

      if (Math.random() < 0.35) {
        m.sakuraCore.getWorldPosition(_shCoreWorld);
        spawnSparks(_shCoreWorld, 1, 0xe86a9c, 5.0, 2.6);
      }
    } else {
      if (!en.castExecuted) {
        en.castExecuted = true;
        SoundFX.playSkillChime(392, 659);
        const dotDps = Math.round((18 + (floorState.floor - 1) * 4) * dmgMult);
        spawnSakuraDebuffZone(player.pos, 3.5, 6.0, dotDps);
        m.sakuraCore.getWorldPosition(_shCoreWorld);
        spawnSparks(_shCoreWorld, 8, 0xe86a9c, 6.5, 4.0);
      }

      const rp = Math.min(1, (t - chargeDur) / (totalDur - chargeDur));
      m.sakuraCore.rotation.y += dt * (18.0 * (1 - rp) + 1.0);
      m.sakuraCore.scale.setScalar(1.28 - rp * 0.28);
      m.palmMagicGroup.scale.setScalar(1.55 - rp * 0.55);

      if (t >= totalDur) {
        en.handState = 'IDLE';
        en.stateTimer = 0;
        en.castExecuted = false;
        en.debuffCooldown = 8.5 * diff.cdMult;
        en.skillCooldown = 2.0 * diff.cdMult;
        m.sakuraCore.scale.setScalar(1.0);
      }
    }
    return;
  }

  // =========================================================================
  // 4. 狀態：SKILL_PULSE（近身反制：櫻根震波 — 後縮蓄力再重拍地面，擊退貼身玩家）
  // =========================================================================
  if (en.handState === 'SKILL_PULSE') {
    const windupDur = 0.38;
    const slamDur = 0.14;
    const recoverDur = 0.44;
    const t = en.stateTimer;

    // 朝向玩家方向準備重拍
    if (t < windupDur) {
      let dYaw = targetYaw - en.group.rotation.y;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      en.group.rotation.y += dYaw * Math.min(1, dt * 10);

      const p = t / windupDur;
      // 手臂短暫後縮、五指微微收緊蓄力
      m.armPivot.rotation.x = -0.38 * p;
      m.armPivot.rotation.z = 0;
      m.sakuraCore.position.set(0, 2.74 - 0.16 * p, -0.22 * p);
      m.sakuraCore.rotation.y += dt * 9.0;
      for (let i = 0; i < m.fingers.length; i++) {
        m.fingers[i].base.rotation.x = -m.fingers[i].baseSplay * (1 - p * 0.55);
      }
    } else if (t < windupDur + slamDur) {
      const p = (t - windupDur) / slamDur;
      // 猛然往地面方向重拍
      m.armPivot.rotation.x = -0.38 + 0.96 * p;
      m.sakuraCore.position.set(0, 2.58 + 0.22 * p, -0.22 + 0.65 * p);

      if (!en.castExecuted && p >= 0.72) {
        en.castExecuted = true;
        SoundFX.playHit(true);
        if (onShake) onShake(0.28);
        spawnShockwave(en.group.position, 0xe86a9c, 7.6, 0.46);
        spawnShockwave(en.group.position, 0xffd1e3, 5.2, 0.36);
        _shSparkPos.set(en.group.position.x, en.group.position.y + 0.6, en.group.position.z);
        spawnSparks(_shSparkPos, 12, 0xffc2d9, 8.2, 4.5);

        if (dist < 3.65 && Math.abs(player.pos.y - en.group.position.y) < 2.2) {
          const pulseDmg = Math.round((34 + (floorState.floor - 1) * 6) * dmgMult);
          onPlayerHit(pulseDmg, en.group.position);
          if (dist > 0.05) {
            _shPushVec.copy(_shToPlayer).divideScalar(dist).multiplyScalar(3.3);
          } else {
            _shPushVec.set(Math.sin(en.group.rotation.y) * 3.3, 0, Math.cos(en.group.rotation.y) * 3.3);
          }
          moveEntitySafely(player.pos, _shPushVec.x, _shPushVec.z, 0.5);
        }
      }
    } else {
      const rp = Math.min(1, (t - windupDur - slamDur) / recoverDur);
      m.armPivot.rotation.x = 0.58 * (1 - rp);
      m.sakuraCore.position.set(0, 2.74, 0.08 + 0.35 * (1 - rp));
      for (let i = 0; i < m.fingers.length; i++) {
        m.fingers[i].base.rotation.x = -m.fingers[i].baseSplay * (0.45 + 0.55 * rp);
      }
      if (rp >= 1) {
        en.handState = 'IDLE';
        en.stateTimer = 0;
        en.castExecuted = false;
        en.closeTimer = 0;
        en.pulseCooldown = 5.5 * diff.cdMult;
        en.skillCooldown = Math.max(en.skillCooldown, 1.2);
      }
    }
    return;
  }

  // =========================================================================
  // 5. 狀態：IDLE（紮根待機、浮空櫻花緩慢上下浮動並微幅自轉＋技能決策）
  // =========================================================================
  const aReset = Math.min(1, dt * 8);
  m.armPivot.rotation.x += (Math.sin(elapsedTime * 1.6 + en.group.position.x) * 0.03 - m.armPivot.rotation.x) * aReset;
  m.armPivot.rotation.z += (Math.cos(elapsedTime * 1.3 + en.group.position.z) * 0.025 - m.armPivot.rotation.z) * aReset;
  m.palmMagicGroup.rotation.y += dt * 1.1;
  m.palmMagicGroup.scale.setScalar(1.0 + Math.sin(elapsedTime * 2.6) * 0.06);
  m.palmRingMat.opacity = 0.78 + Math.sin(elapsedTime * 3.0) * 0.14;
  for (let i = 0; i < m.fingers.length; i++) {
    m.fingers[i].base.rotation.x += (-m.fingers[i].baseSplay - m.fingers[i].base.rotation.x) * aReset;
  }

  m.sakuraCore.position.x += (0 - m.sakuraCore.position.x) * aReset;
  m.sakuraCore.position.z += (0.08 - m.sakuraCore.position.z) * aReset;
  m.sakuraCore.position.y = 2.74 + Math.sin(elapsedTime * 2.3 + en.group.position.x) * 0.13;
  m.sakuraCore.rotation.y += dt * 0.92;
  m.sakuraCore.rotation.z += (0 - m.sakuraCore.rotation.z) * aReset;

  if (player.state === 'npMeltout' || dist > 26 || Math.abs(player.pos.y - en.group.position.y) > 4.0) return;

  // (1) 近身反制優先：玩家貼臉半徑 2.5 內超過 1.1s 且冷卻完成 -> SKILL_PULSE
  if (en.closeTimer >= 1.1 && en.pulseCooldown <= 0) {
    en.handState = 'SKILL_PULSE';
    en.stateTimer = 0;
    en.castExecuted = false;
    _shSparkPos.set(en.group.position.x, en.group.position.y + 1.9, en.group.position.z);
    spawnCrossGlint(_shSparkPos, 0xff4d94, 3.2, 0.36);
    SoundFX.playChargeUp(0.36);
    return;
  }

  // (2) 戰術支援／控場技能決策
  if (en.skillCooldown <= 0) {
    // 檢查場上是否有其他存活友軍（有受傷或未掛護盾友軍時提高支援優先度）
    let hasAlly = false;
    let hasInjuredAlly = false;
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i];
      if (!a || a === en || a.hp <= 0 || a.dyingTimer > 0 || a.kind === 'demonScale') continue;
      hasAlly = true;
      if (a.hp < a.maxHp * 0.92 || !(a.supportBuffTimer > 0)) hasInjuredAlly = true;
    }

    const canSupport = en.supportCooldown <= 0 && (hasInjuredAlly || (!hasAlly && en.hp < en.maxHp * 0.85) || Math.random() < 0.42);
    const canDebuff = en.debuffCooldown <= 0 && dist < 21;

    if (canSupport && (!canDebuff || hasInjuredAlly || Math.random() < 0.55)) {
      en.handState = 'SKILL_SUPPORT';
      en.stateTimer = 0;
      en.castExecuted = false;
      SoundFX.playChargeUp(0.95);
      _shSparkPos.set(en.group.position.x, en.group.position.y + 2.5, en.group.position.z);
      spawnCrossGlint(_shSparkPos, 0xffd1e3, 3.4, 0.52);
      return;
    }

    if (canDebuff) {
      en.handState = 'SKILL_DEBUFF_ZONE';
      en.stateTimer = 0;
      en.castExecuted = false;
      SoundFX.playChargeUp(1.35);
      _shSparkPos.set(en.group.position.x, en.group.position.y + 2.6, en.group.position.z);
      spawnCrossGlint(_shSparkPos, 0xe86a9c, 3.8, 0.65);
      return;
    }
  }
}

// =========================================================================
// 4.7 最終 BOSS：殺生院祈荒（魔性菩薩 / Beast III/R）預載快取 ＋ 精細骨架 ＋ 兩階段控制器
// =========================================================================
function createKiaraAuxRuneTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 120);
  glow.addColorStop(0.0, 'rgba(255, 62, 165, 0.42)');
  glow.addColorStop(0.55, 'rgba(155, 44, 142, 0.24)');
  glow.addColorStop(1.0, 'rgba(155, 44, 142, 0.0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 120, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = 'rgba(255, 92, 178, 0.92)';
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(0, 0, 110, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 6]);
  ctx.beginPath(); ctx.arc(0, 0, 96, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  // 紫紅電子六芒召喚陣
  ctx.strokeStyle = 'rgba(255, 132, 206, 0.85)';
  ctx.lineWidth = 2.4;
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 + (t === 0 ? -Math.PI / 2 : Math.PI / 2);
      const px = Math.cos(a) * 86;
      const py = Math.sin(a) * 86;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 98, Math.sin(a) * 98);
    ctx.lineTo(Math.cos(a) * 112, Math.sin(a) * 112);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const KIARA_ASSETS = (() => {
  // 複用正規魔神柱風格：建立螺旋稜柱幾何與紫紅魔神柱表皮貼圖（全域共用零重複建立）
  const auxArch = PILLAR_ARCHETYPES[3] || PILLAR_ARCHETYPES[0];
  const auxH = 5.0;
  const auxBodyGeo = new THREE.CylinderGeometry(0.24, 0.88, auxH, 16, 14, false);
  const pos = auxBodyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const normY = (y + auxH * 0.5) / auxH;
    const ang = Math.atan2(z, x);
    const twist = normY * Math.PI * 2.2;
    const ridge = 1 + 0.14 * Math.sin((ang + twist) * 4) + 0.04 * Math.sin(normY * 22);
    const r = Math.hypot(x, z) * ridge;
    const nAng = ang + twist * 0.42;
    pos.setXYZ(i, Math.cos(nAng) * r, y + auxH * 0.5, Math.sin(nAng) * r);
  }
  auxBodyGeo.computeVertexNormals();

  return {
    // 魔性菩薩背後金紫光輪（共用幾何與材質）
    haloOuterGeo: new THREE.TorusGeometry(1.18, 0.048, 6, 24),
    haloInnerGeo: new THREE.TorusGeometry(0.84, 0.032, 6, 20),
    palmGlowGeo: new THREE.SphereGeometry(0.22, 8, 6),
    chargeOrbGeo: new THREE.SphereGeometry(0.24, 8, 8),
    chargeRingGeo: new THREE.TorusGeometry(0.34, 0.032, 5, 14),
    // 金色蓮花光柱登場過場共用幾何與材質（取代簡陋剪影）
    entranceOuterGeo: new THREE.CylinderGeometry(1.55, 2.35, 15.0, 18, 1, true),
    entranceInnerGeo: new THREE.CylinderGeometry(0.55, 0.92, 15.0, 12, 1, true),
    entranceRingGeo: new THREE.TorusGeometry(1.95, 0.075, 6, 24),
    entranceOuterMat: new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    entranceInnerMat: new THREE.MeshBasicMaterial({
      color: 0xffc6ec,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    // 強化版輔助魔神柱共用幾何與貼圖（正規魔神柱紋理＋多層節點環裝甲＋頂部旋轉眼球核心＋底座召喚陣）
    auxBodyGeo,
    auxPillarTex: createDemonPillarTexture(auxArch),
    auxEyeTex: createDemonEyeTexture(auxArch),
    auxArmorRingGeo: new THREE.TorusGeometry(0.76, 0.10, 6, 16),
    auxTrimRingGeo: new THREE.TorusGeometry(0.84, 0.038, 6, 18),
    auxSpikeGeo: new THREE.ConeGeometry(0.15, 0.64, 4),
    auxEyeGeo: new THREE.SphereGeometry(0.38, 12, 10),
    auxCoreHaloGeo: new THREE.TorusGeometry(0.58, 0.042, 6, 18),
    auxBaseRuneGeo: new THREE.PlaneGeometry(3.8, 3.8),
    auxArmorMat: new THREE.MeshStandardMaterial({
      color: 0x2a0b22,
      emissive: 0x4c1038,
      emissiveIntensity: 0.40,
      metalness: 0.68,
      roughness: 0.30
    }),
    auxSpikeMat: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
      metalness: 0.58,
      roughness: 0.28
    }),
    auxBaseRuneMat: new THREE.MeshBasicMaterial({
      map: createKiaraAuxRuneTexture(),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    }),
    // 共用發光材質（零 PointLight）
    haloGoldMat: new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    haloMagMat: new THREE.MeshBasicMaterial({
      color: 0xff4fa3,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    // 五停心觀（SE.RA.PH 難度限定）：柔和青金／淡白蓮花護盾光暈（共用材質、零 PointLight）
    goteiCyanMat: new THREE.MeshBasicMaterial({
      color: 0x99f6e4,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    goteiWhiteMat: new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    palmGlowMat: new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    chargeOrbMat: new THREE.MeshBasicMaterial({ color: 0x9b2c8e }),
    chargeRingMat: new THREE.MeshBasicMaterial({
      color: 0xff4fa3,
      transparent: true,
      opacity: 0.90,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }),
    pillarRuneMat: new THREE.MeshBasicMaterial({
      color: 0xff2a85,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  };
})();

const _krToPlayer = new THREE.Vector3();
const _krWorldPos = new THREE.Vector3();
const _krTmpPos = new THREE.Vector3();
const _krAimPos = new THREE.Vector3();

// PMX 單例預載快取（於開局背景即預載並完成著色器預編譯，消除召喚瞬間掉幀至 3 FPS）
const kiaraPmxCache = {
  loading: false,
  loaded: false,
  failed: false,
  promise: null,
  mesh: null,
  bones: null,
  morphs: null,
  baseScale: 1.0,
  yOffset: 0
};

function findMmdBone(skeleton, names) {
  if (!skeleton || !skeleton.bones) return null;
  for (let i = 0; i < names.length; i++) {
    const target = names[i];
    for (let b = 0; b < skeleton.bones.length; b++) {
      if (skeleton.bones[b].name === target) return skeleton.bones[b];
    }
  }
  return null;
}

// 供 main.js 於遊戲初始化期間在背景靜默預載 Godless_Kiara.pmx 並執行隱藏 Shader Warm-up
export function preloadKiaraAssets() {
  if (kiaraPmxCache.loaded && kiaraPmxCache.mesh) {
    return Promise.resolve(kiaraPmxCache);
  }
  if (kiaraPmxCache.promise) return kiaraPmxCache.promise;

  kiaraPmxCache.loading = true;
  kiaraPmxCache.failed = false;

  kiaraPmxCache.promise = (async () => {
    try {
      const { MMDLoader } = await import('three/addons/loaders/MMDLoader.js');
      const manager = new THREE.LoadingManager();
      // 確保 PMX 內 Windows 反斜線 textures\*.png 正確轉為正斜線 URL
      manager.setURLModifier((url) => url.replace(/\\/g, '/'));
      const loader = new MMDLoader(manager);

      const mesh = await new Promise((resolve, reject) => {
        loader.load(
          './assets/models/kiara/Godless_Kiara.pmx',
          (mmdMesh) => resolve(mmdMesh),
          undefined,
          (err) => reject(err)
        );
      });

      // 關閉 74 萬面模型的昂貴即時陰影，確保 60 FPS 穩定運行
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (let i = 0; i < mats.length; i++) {
        const mt = mats[i];
        if (!mt) continue;
        mt.side = THREE.DoubleSide;
        if (mt.emissive) {
          mt.emissive.setHex(0x280d1c);
          mt.emissiveIntensity = 0.24;
        }
        mt.needsUpdate = true;
      }

      // 僅載入時計算一次包圍盒，縮放為 Meltryllis（1.9m）的 1.32 倍（約 2.51 單位高）
      const box = new THREE.Box3().setFromObject(mesh);
      const size = new THREE.Vector3();
      box.getSize(size);
      const rawH = Math.max(0.1, size.y);
      const targetH = 1.9 * 1.32;
      const baseScale = targetH / rawH;
      mesh.scale.setScalar(baseScale);
      mesh.position.set(0, -box.min.y * baseScale, 0);

      // 取得完整 MMD 骨架（含腰、上半身、上半身2、首、頭、雙肩、雙腕、雙肘、雙手腕、雙足）
      const skel = mesh.skeleton;
      const bones = {
        waist:      findMmdBone(skel, ['腰', 'waist', '下半身']),
        upperBody:  findMmdBone(skel, ['上半身', 'upper body']),
        upperBody2: findMmdBone(skel, ['上半身2', 'upper body 2']),
        neck:       findMmdBone(skel, ['首', 'neck']),
        head:       findMmdBone(skel, ['頭', 'head']),
        shoulderL:  findMmdBone(skel, ['左肩', 'shoulder L']),
        armL:       findMmdBone(skel, ['左腕', 'arm L', 'left arm']),
        elbowL:     findMmdBone(skel, ['左ひじ', 'elbow L', 'left elbow']),
        wristL:     findMmdBone(skel, ['左手首', 'wrist L', 'left wrist']),
        shoulderR:  findMmdBone(skel, ['右肩', 'shoulder R']),
        armR:       findMmdBone(skel, ['右腕', 'arm R', 'right arm']),
        elbowR:     findMmdBone(skel, ['右ひじ', 'elbow R', 'right elbow']),
        wristR:     findMmdBone(skel, ['右手首', 'wrist R', 'right wrist']),
        legL:       findMmdBone(skel, ['左足', 'legL', 'left leg']),
        kneeL:      findMmdBone(skel, ['左ひざ', 'kneeL', 'left knee']),
        legR:       findMmdBone(skel, ['右足', 'legR', 'right leg']),
        kneeR:      findMmdBone(skel, ['右ひざ', 'kneeR', 'right knee'])
      };
      const restRot = {};
      Object.keys(bones).forEach(k => {
        if (bones[k]) {
          restRot[k] = { x: bones[k].rotation.x, y: bones[k].rotation.y, z: bones[k].rotation.z };
        }
      });
      bones._rest = restRot;

      // 安全搜尋 PMX 臉部 Morph（張口吹氣 / 閉眼微笑；若模型未含對應 Morph 亦絕不報錯）
      const dict = mesh.morphTargetDictionary || null;
      const findMorphIdx = (names) => {
        if (!dict) return -1;
        for (let i = 0; i < names.length; i++) {
          if (dict[names[i]] !== undefined) return dict[names[i]];
        }
        const dictKeys = Object.keys(dict);
        for (let i = 0; i < names.length; i++) {
          const hit = dictKeys.find(k => k.includes(names[i]));
          if (hit !== undefined) return dict[hit];
        }
        return -1;
      };
      const morphs = {
        mouthIdx: findMorphIdx(['あ', 'お', 'わ', '口開け', 'a', 'o', 'mouth_open']),
        smileIdx: findMorphIdx(['笑い', 'まばたき', 'にこり', '微笑', 'smile', 'blink', 'wink'])
      };

      kiaraPmxCache.mesh = mesh;
      kiaraPmxCache.bones = bones;
      kiaraPmxCache.morphs = morphs;
      kiaraPmxCache.baseScale = baseScale;
      kiaraPmxCache.yOffset = -box.min.y * baseScale;
      kiaraPmxCache.loaded = true;
      kiaraPmxCache.loading = false;

      // 執行背景著色器預編譯（Shader Warm-up），徹底消除召喚瞬間 GPU 停頓
      warmUpMeshInScene(mesh);
      console.log('[Kiara PMX] 已於背景完成 Godless_Kiara.pmx 預載快取與著色器預編譯');
      return kiaraPmxCache;
    } catch (err) {
      kiaraPmxCache.loading = false;
      kiaraPmxCache.failed = true;
      kiaraPmxCache.promise = null;
      console.error(
        '[Kiara PMX] 載入 assets/models/kiara/Godless_Kiara.pmx 失敗（請確認本機 HTTP 伺服器與貼圖路徑）：',
        err
      );
      return null;
    }
  })();

  return kiaraPmxCache.promise;
}

function attachCachedKiaraPMX(kiaraBoss) {
  if (!kiaraPmxCache.loaded || !kiaraPmxCache.mesh || !kiaraBoss || !kiaraBoss.modelHolder) return false;
  if (!kiaraBoss.kiaraRoot || !kiaraBoss.kiaraRoot.parent) return false;
  const mesh = kiaraPmxCache.mesh;
  if (mesh.parent) mesh.parent.remove(mesh);
  mesh.visible = true;
  kiaraBoss.modelHolder.add(mesh);
  kiaraBoss.modelReady = true;
  // 立刻寫入自然待機骨架姿勢，避免首幀出現僵硬 A-Pose
  lerpKiaraBonePose(getKiaraIdlePose(0, kiaraBoss.phase === 'PHASE_2_GIANT'), 1.0);
  return true;
}

// 強化版輔助魔神柱：正規螺旋魔神柱紋理 ＋ 多層節點環裝甲與尖刺 ＋ 頂部旋轉眼球核心 ＋ 底座紫紅召喚陣
function spawnKiaraAuxPillar(parentKiara, x, z, sideIndex) {
  const A = KIARA_ASSETS;
  const baseY = getGroundHeightAt(x, z);
  const grp = new THREE.Group();
  grp.position.set(x, baseY, z);

  // 1. 螺旋稜柱主體（沿用正規魔神柱高精細紋理，支援受擊瞬閃）
  const shaftMat = new THREE.MeshStandardMaterial({
    map: A.auxPillarTex,
    color: 0xffe4f2,
    emissive: 0x5c0f3c,
    emissiveIntensity: 0.36,
    metalness: 0.25,
    roughness: 0.45
  });
  const bodyMesh = new THREE.Mesh(A.auxBodyGeo, shaftMat);
  grp.add(bodyMesh);

  // 2. 多層節點環裝甲與發光金紅稜刺
  const bands = [];
  for (let i = 0; i < 3; i++) {
    const ringPivot = new THREE.Group();
    const yPos = 1.05 + i * 1.25;
    const sc = 1.08 - i * 0.18;
    ringPivot.position.y = yPos;
    ringPivot.scale.setScalar(sc);

    const armorRing = new THREE.Mesh(A.auxArmorRingGeo, A.auxArmorMat);
    armorRing.rotation.x = Math.PI / 2;
    const trimRing = new THREE.Mesh(A.auxTrimRingGeo, A.pillarRuneMat);
    trimRing.rotation.x = Math.PI / 2;
    ringPivot.add(armorRing, trimRing);

    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + i * 0.4;
      const sp = new THREE.Mesh(A.auxSpikeGeo, A.auxSpikeMat);
      sp.position.set(Math.cos(ang) * 0.86, 0, Math.sin(ang) * 0.86);
      sp.rotation.z = -Math.PI * 0.38;
      sp.rotation.y = -ang;
      ringPivot.add(sp);
    }
    grp.add(ringPivot);
    bands.push(ringPivot);
  }

  // 3. 頂部旋轉紫紅發光核心／魔神柱眼球
  const eyeCrown = new THREE.Group();
  eyeCrown.position.y = 5.38;
  const eyeMat = new THREE.MeshBasicMaterial({ map: A.auxEyeTex });
  const eyeSphere = new THREE.Mesh(A.auxEyeGeo, eyeMat);
  const coreHaloA = new THREE.Mesh(A.auxCoreHaloGeo, A.pillarRuneMat);
  const coreHaloB = new THREE.Mesh(A.auxCoreHaloGeo, A.haloGoldMat);
  coreHaloB.rotation.x = Math.PI / 2;
  coreHaloB.scale.setScalar(0.84);
  eyeCrown.add(eyeSphere, coreHaloA, coreHaloB);
  grp.add(eyeCrown);

  // 4. 底部紫紅電子召喚魔法陣
  const baseRune = new THREE.Mesh(A.auxBaseRuneGeo, A.auxBaseRuneMat);
  baseRune.rotation.x = -Math.PI / 2;
  baseRune.position.y = 0.06;
  grp.add(baseRune);

  grp.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  scene.add(grp);

  const diff = getDifficultyConfig();
  const hpScale = 1 + (floorState.floor - 1) * 0.35;
  const pMaxHp = Math.round(520 * hpScale * diff.hpMult);

  const pillarObj = {
    kind: 'kiaraPillar',
    displayName: `輔助魔神柱 #${sideIndex + 1} (擊破破防)`,
    group: grp,
    shaftMat,
    bands,
    eyeCrown,
    eyeSphere,
    coreHaloA,
    coreHaloB,
    baseRune,
    parentKiara,
    isBoss: false,
    isMidBoss: false,
    hp: pMaxHp,
    maxHp: pMaxHp,
    hitFlash: 0,
    dyingTimer: 0,
    knockback: new THREE.Vector3(),
    lightningTimer: 2.2 + sideIndex * 1.2,
    onHit() {
      this.hitFlash = 0.14;
      this.knockback.set(0, 0, 0);
    }
  };
  enemies.push(pillarObj);
  spawnShockwave(new THREE.Vector3(x, baseY + 0.1, z), 0xff2a85, 5.8, 0.52);
  spawnShockwave(new THREE.Vector3(x, baseY + 0.14, z), 0xfde047, 4.2, 0.42);
  return pillarObj;
}

export function spawnKiaraBoss(x, z, playerPos = null, opts = {}) {
  // 清除場上既有殺生院與其輔助魔神柱，確保唯一性
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.kind === 'kiaraBoss' || e.kind === 'kiaraPillar') {
      scene.remove(e.group);
      enemies.splice(i, 1);
    }
  }

  const A = KIARA_ASSETS;
  const baseY = getGroundHeightAt(x, z);
  const diff = getDifficultyConfig();
  const hpScale = 1 + (floorState.floor - 1) * 0.35;
  // 血量全面上調（~1.7x），SE.RA.PH 最高難度額外啟用 FGO 多血條 Break Gauge（P1×2 + P2×2 = 4 條）
  const useBreakGauge = diff.id === 'seraph';
  const p1BarHp = Math.round((useBreakGauge ? 3600 : 6500) * hpScale * diff.hpMult);
  const p2BarHp = Math.round((useBreakGauge ? 3800 : 6500) * hpScale * diff.hpMult);
  const maxHp = p1BarHp;

  // 一模多用根群組 kiaraRoot（PHASE_1_HUMAN 1.0x <-> PHASE_2_GIANT 38.0x 僅露出胸部以上）
  const kiaraRoot = new THREE.Group();
  kiaraRoot.position.set(x, baseY + 0.55, z);
  if (playerPos) {
    kiaraRoot.rotation.y = Math.atan2(playerPos.x - x, playerPos.z - z);
  }

  const modelHolder = new THREE.Group();
  // Phase 1 本體抬升至 0.78 單位，腳尖與水平朝上純白雙掌表面 (~0.53) 保留優雅的懸浮間隙
  modelHolder.position.y = 0.78;
  kiaraRoot.add(modelHolder);

  // Phase 1 專屬：左右對稱鏡像「純白發光＋亮黑尖銳指甲」雙手捧持（取代舊款背後雙色圓環）
  const cradlingHands = createKiaraCradlingHandsPair();
  kiaraRoot.add(cradlingHands.group);

  // 金色蓮花光柱登場過場特效（移除簡陋備援剪影，改以金色蓮花光柱承接預載快取顯現）
  const entranceGroup = new THREE.Group();
  const entOuterMat = A.entranceOuterMat.clone();
  const entInnerMat = A.entranceInnerMat.clone();
  const entOuterBeam = new THREE.Mesh(A.entranceOuterGeo, entOuterMat);
  entOuterBeam.position.y = 7.0;
  const entInnerBeam = new THREE.Mesh(A.entranceInnerGeo, entInnerMat);
  entInnerBeam.position.y = 7.0;
  const entRingA = new THREE.Mesh(A.entranceRingGeo, A.haloGoldMat);
  entRingA.rotation.x = Math.PI / 2;
  entRingA.position.y = 0.25;
  const entRingB = new THREE.Mesh(A.entranceRingGeo, A.haloMagMat);
  entRingB.rotation.x = Math.PI / 2;
  entRingB.position.y = 1.65;
  entRingB.scale.setScalar(0.76);
  entranceGroup.add(entOuterBeam, entInnerBeam, entRingA, entRingB);
  kiaraRoot.add(entranceGroup);

  // 背後金紫光輪（Phase 1 停用改由純白雙手捧持取代，僅於 Phase 2 巨型菩薩狀態背後顯現）
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 2.02, -0.44);
  haloGroup.visible = false;
  const haloOuter = new THREE.Mesh(A.haloOuterGeo, A.haloGoldMat);
  const haloInner = new THREE.Mesh(A.haloInnerGeo, A.haloMagMat);
  haloGroup.add(haloOuter, haloInner);
  kiaraRoot.add(haloGroup);

  // 五停心觀專屬：青金／淡白蓮花護盾光環（僅於 SE.RA.PH 難度施放防禦強化期間顯示）
  const defShieldHalo = new THREE.Group();
  defShieldHalo.position.set(0, 1.88, 0.12);
  defShieldHalo.visible = false;
  const defRingOuter = new THREE.Mesh(A.haloOuterGeo, A.goteiCyanMat);
  defRingOuter.scale.setScalar(1.06);
  const defRingInner = new THREE.Mesh(A.haloInnerGeo, A.goteiWhiteMat);
  defRingInner.scale.setScalar(1.12);
  defShieldHalo.add(defRingOuter, defRingInner);
  kiaraRoot.add(defShieldHalo);

  // 推掌蓄力掌心紫金光球（對齊 Phase 1 抬升後之雙掌高度，共用幾何與材質）
  const palmGlowL = new THREE.Mesh(A.palmGlowGeo, A.palmGlowMat);
  palmGlowL.position.set(-0.55, 2.22, 0.48);
  palmGlowL.visible = false;
  const palmGlowR = new THREE.Mesh(A.palmGlowGeo, A.palmGlowMat);
  palmGlowR.position.set(0.55, 2.22, 0.48);
  palmGlowR.visible = false;
  kiaraRoot.add(palmGlowL, palmGlowR);

  // 身側 5 顆預載浮空蓄力能量球（ATK_ENERGY_ORBS 零配置重用）
  const chargeOrbs = [];
  for (let i = 0; i < 5; i++) {
    const orbGrp = new THREE.Group();
    orbGrp.visible = false;
    const core = new THREE.Mesh(A.chargeOrbGeo, A.chargeOrbMat);
    const ring = new THREE.Mesh(A.chargeRingGeo, A.chargeRingMat);
    orbGrp.add(core, ring);
    kiaraRoot.add(orbGrp);
    chargeOrbs.push({ group: orbGrp, ring, launched: false });
  }

  kiaraRoot.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
  scene.add(kiaraRoot);

  const kiaraBoss = {
    kind: 'kiaraBoss',
    displayName: '魔性菩薩・殺生院祈荒',
    group: kiaraRoot,
    kiaraRoot,
    modelHolder,
    cradlingHands,
    modelReady: false,
    cutsceneFreezeTimer: opts.skipCutscene ? 0 : 4.25,
    entranceGroup,
    entOuterMat,
    entInnerMat,
    entRingA,
    entRingB,
    entranceTimer: 1.05,
    entranceDur: 1.05,
    haloGroup,
    haloOuter,
    haloInner,
    defShieldHalo,
    defRingOuter,
    defRingInner,
    palmGlowL,
    palmGlowR,
    chargeOrbs,
    baseY,
    isBoss: true,
    isMidBoss: false,
    hp: maxHp,
    maxHp,
    p1BarHp,
    p2BarHp,
    useBreakGauge,
    barStage: 0, // SE.RA.PH 多血條進度：0=P1條1, 1=P1條2, 2=P2條1, 3=P2最終條
    breakInvulnTimer: 0,
    np70ThresholdHp: Math.round(p1BarHp * 0.70),
    npHpLocked: false,
    pendingForcedNp: false,
    hitFlash: 0,
    dyingTimer: 0,
    knockback: new THREE.Vector3(),
    // 兩階段控制狀態（Phase 2：38 倍超巨型、置中於手掌正後方並下沉對齊，僅顯現胸部以上、巨角與微笑臉龐）
    phase: 'PHASE_1_HUMAN', // 'PHASE_1_HUMAN' | 'PHASE_2_GIANT'
    phase2TransitionTimer: 0,
    phase2TransitionDur: 1.55,
    phase2StartPos: new THREE.Vector3(x, baseY + 0.55, z),
    phase2TargetPos: new THREE.Vector3(palmArenaState.centerX, palmArenaState.floorY - 62.5, palmArenaState.centerZ - 32.0),
    phase2StartScale: 1.0,
    phase2TargetScale: 38.0,
    // 動作狀態機：IDLE | MOVE | HIT | STAGGER | ATK_PALM_WAVE | ATK_ENERGY_ORBS | ATK_SUMMON_PILLAR | ATK_NP_HEAVENS_HOLE | P2_SIGIL | P2_BEAM | P2_BREATH | P2_GOTEISHINKAN
    bossState: 'IDLE',
    stateTimer: 0,
    attackCooldown: 1.8 * diff.cdMult,
    pillarCooldown: 3.5 * diff.cdMult,
    staggerTimer: 0,
    defBuffTimer: 0,
    goteiCooldown: 0,
    npUsedOnce: false,
    npCooldown: 0,
    npHitStepsDone: 0,
    npRiftResolved: false,
    npPullDur: 2.8,
    castDone: false,
    orbTotal: 4,
    orbLaunchedCount: 0,
    orbLaunchTimer: 0,
    p2CycleIdx: 0,
    auxPillars: [],

    // 二階段寬幅受擊判定對齊：回傳沿著手掌平台靠向殺生院前緣的最近受擊點（普攻／技能／寶具皆穩定命中）
    getHitPoint(refPos, outVec) {
      if (this.phase === 'PHASE_2_GIANT' && palmArenaState.active) {
        const cx = palmArenaState.centerX;
        const cz = palmArenaState.centerZ;
        const rx = refPos ? Math.max(cx - 6.6, Math.min(cx + 6.6, refPos.x)) : cx;
        const rz = refPos ? Math.max(cz - 6.6, Math.min(cz - 2.8, refPos.z)) : (cz - 5.0);
        outVec.set(rx, palmArenaState.floorY, rz);
        return outVec;
      }
      outVec.copy(this.kiaraRoot.position);
      return outVec;
    },

    // 第二階段切換函式：強制切換至「真實女性手掌戰鬥平台」＋ 38 倍巨型上半身（僅顯示胸部以上）正對掌心
    enterPhase2Giant(refPlayerPos = null, onShake = null) {
      if (this.phase === 'PHASE_2_GIANT') return;
      this.phase = 'PHASE_2_GIANT';
      this.phase2TransitionTimer = 0.001;
      this.entranceTimer = 0;
      this.cutsceneFreezeTimer = 0;
      stopKiaraNpWhiteArms();
      stopKiaraGroundRift();
      if (typeof window.__onKiaraPhase1NPEnd === 'function') window.__onKiaraPhase1NPEnd();
      // 進入 Phase 2 巨型化時重置 modelHolder 偏移，維持精準胸部以上海平面構圖
      if (this.modelHolder) this.modelHolder.position.y = 0;
      if (this.entranceGroup) this.entranceGroup.visible = false;
      if (this.cradlingHands && this.cradlingHands.group) this.cradlingHands.group.visible = false;
      if (this.haloGroup) this.haloGroup.visible = true;

      // 1. 啟動金色之海真實女性手掌平台並切換暖金色光影氛圍
      const arena = activateKiaraPalmArena(true);
      this.baseY = arena.floorY;

      // 清除第一階段殘留之舊場地輔助魔神柱與彈幕
      for (let k = enemies.length - 1; k >= 0; k--) {
        if (enemies[k].kind === 'kiaraPillar') {
          scene.remove(enemies[k].group);
          enemies.splice(k, 1);
        }
      }
      clearBlackHoles();

      // 2. 還原 FGO 魔性菩薩掌上決戰壓迫比例：縮小手掌並將殺生院放大至 38 倍，胸部以下沒入雲海，僅顯示胸部以上、巨角、頭紗與微笑臉龐
      this.phase2StartScale = 16.0;
      this.phase2TargetScale = 38.0;
      this.phase2StartPos.set(arena.centerX, arena.floorY - 82.0, arena.centerZ - 35.0);
      this.phase2TargetPos.set(arena.centerX, arena.floorY - 62.5, arena.centerZ - 32.0);
      this.kiaraRoot.position.copy(this.phase2StartPos);
      this.kiaraRoot.scale.setScalar(this.phase2StartScale);
      this.kiaraRoot.rotation.set(0, 0, 0); // 正面 (+Z) 置中俯視手掌平台

      const p2Diff = getDifficultyConfig();
      this.bossState = 'IDLE';
      this.stateTimer = 0;
      this.attackCooldown = (p2Diff && p2Diff.id === 'seraph') ? 1.75 : 2.3;
      this.npHpLocked = false;
      this.pendingForcedNp = false;
      this.breakInvulnTimer = 0.9;
      if (this.useBreakGauge) {
        this.barStage = 2;
        this.maxHp = this.p2BarHp;
        this.hp = this.p2BarHp;
      }
      this.palmGlowL.visible = false;
      this.palmGlowR.visible = false;
      this.chargeOrbs.forEach(o => { o.group.visible = false; });

      // 3. 通知 main.js 將玩家強制傳送至手掌平台中央並正面仰望巨型殺生院
      if (typeof window.__onEnterKiaraPalmArena === 'function') {
        window.__onEnterKiaraPalmArena(arena);
      }

      SoundFX.playBeamLaser();
      if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('phase2');
      if (onShake) onShake(0.62);
      spawnShockwave(new THREE.Vector3(arena.centerX, arena.floorY + 0.1, arena.centerZ), 0xfde047, 15.0, 0.85);
      spawnShockwave(new THREE.Vector3(arena.centerX, arena.floorY + 0.2, arena.centerZ - 5.0), 0xff4fa3, 12.0, 0.72);
      showBanner('魔性菩薩・天上天下唯我獨尊', 'PHASE 2 // 掌上決戰！靠向掌心粉金光帶可直擊本體', 3600, true);
      updateBossHUD(this);
    },

    onPillarDestroyed(onShake = null) {
      if (this.hp <= 0 || this.dyingTimer > 0 || this.npHpLocked || this.breakInvulnTimer > 0) return;
      const breakDmg = Math.round(this.maxHp * 0.08);
      let nextHp = Math.max(1, this.hp - breakDmg);
      // 70% 鎖血保護：未開過寶具前破柱傷害也不會跳過 70% 強制寶具
      if (this.phase === 'PHASE_1_HUMAN' && !this.npUsedOnce && nextHp <= this.np70ThresholdHp) {
        nextHp = this.np70ThresholdHp;
        this.npHpLocked = true;
        this.pendingForcedNp = true;
      }
      this.hp = nextHp;
      this.staggerTimer = this.npHpLocked ? 0 : 3.2;
      if (!this.npHpLocked) {
        this.bossState = 'STAGGER';
        this.stateTimer = 0;
      }
      this.palmGlowL.visible = false;
      this.palmGlowR.visible = false;
      this.chargeOrbs.forEach(o => { o.group.visible = false; });
      SoundFX.playSkillChime(660, 1320);
      if (onShake) onShake(0.32);
      _krTmpPos.set(this.kiaraRoot.position.x, this.kiaraRoot.position.y + 1.8 * this.kiaraRoot.scale.x, this.kiaraRoot.position.z);
      spawnDamageNumber(_krTmpPos, `-${breakDmg} 破防!`, '#fde047', true);
      spawnShockwave(this.kiaraRoot.position, 0xfde047, 8.5, 0.55);
      showBanner('輔助魔神柱破壞！', this.npHpLocked ? '觸發 70% 鎖血結界 // 殺生院即將強制解放寶具！' : '魔性菩薩破防硬直（3.2 秒內承受傷害 150%）', 2200, false);
      updateBossHUD(this);
    },

    // SE.RA.PH 難度多血條 Break 結算（回傳 true 代表血條碎裂並補滿下一條血繼續戰鬥；false 代表正式擊破）
    handleZeroHp(playerPos = null, onShake = null) {
      if (!this.useBreakGauge) return false;

      const pushPlayerAway = (originPos) => {
        if (!playerPos) return;
        const dx = playerPos.x - originPos.x;
        const dz = playerPos.z - originPos.z;
        const d = Math.hypot(dx, dz);
        const dirX = d > 0.05 ? dx / d : 0;
        const dirZ = d > 0.05 ? dz / d : 1;
        moveEntitySafely(playerPos, dirX * 4.5, dirZ * 4.5, 0.7);
      };

      if (this.barStage === 0) {
        // Phase 1 第 1 條血擊破 -> BREAK! 切入紫紅第 2 條滿血
        this.barStage = 1;
        this.maxHp = this.p1BarHp;
        this.hp = this.p1BarHp;
        this.breakInvulnTimer = 0.95;
        this.staggerTimer = 0;
        this.npHpLocked = false;
        this.bossState = 'IDLE';
        this.stateTimer = 0;
        this.attackCooldown = 1.6;
        SoundFX.playHit(true);
        SoundFX.playSkillChime(880, 1760);
        SoundFX.playBeamLaser();
        if (onShake) onShake(0.58);
        playBossBreakStampFX('BREAK!');
        spawnShockwave(this.kiaraRoot.position, 0xff2a6d, 11.5, 0.65);
        spawnShockwave(this.kiaraRoot.position, 0xfde047, 8.5, 0.50);
        spawnSparks(this.kiaraRoot.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 26, 0xfde047, 10, 8);
        pushPlayerAway(this.kiaraRoot.position);
        showBanner('BREAK!! // PHASE 1 第二血條解放', '魔性菩薩靈基脈動強化！擊破本血條將迎來巨型化轉場', 2600, true);
        updateBossHUD(this);
        return true;
      }

      if (this.barStage === 1) {
        // Phase 1 第 2 條血擊破 -> PHASE BREAK! 立即轉入 Phase 2 巨型化手掌決戰（滿血條 3）
        SoundFX.playHit(true);
        SoundFX.playSkillChime(988, 1976);
        playBossBreakStampFX('PHASE BREAK!');
        this.enterPhase2Giant(playerPos, onShake);
        return true;
      }

      if (this.barStage === 2) {
        // Phase 2 第 1 條血擊破 -> FINAL BREAK! 切入最終紅金滿血條 4
        this.barStage = 3;
        this.maxHp = this.p2BarHp;
        this.hp = this.p2BarHp;
        this.breakInvulnTimer = 0.95;
        this.staggerTimer = 0;
        this.bossState = 'IDLE';
        this.stateTimer = 0;
        this.attackCooldown = 1.8;
        SoundFX.playHit(true);
        SoundFX.playSkillChime(1046, 2093);
        SoundFX.playBeamLaser();
        if (onShake) onShake(0.62);
        playBossBreakStampFX('FINAL BREAK!');
        const palmCenter = new THREE.Vector3(palmArenaState.centerX, palmArenaState.floorY + 0.2, palmArenaState.centerZ - 2.0);
        spawnShockwave(palmCenter, 0xfde047, 13.5, 0.72);
        spawnShockwave(palmCenter, 0xff2a6d, 10.0, 0.56);
        spawnSparks(palmCenter.clone().add(new THREE.Vector3(0, 1.4, 0)), 30, 0xfde047, 11, 9);
        pushPlayerAway(palmCenter);
        showBanner('FINAL BREAK!! // 最終血條解放', '魔性菩薩迎來最後抗衡！徹底斬斷金色之海的執念！', 2800, true);
        updateBossHUD(this);
        return true;
      }

      // barStage >= 3：第 4 條最終血條耗盡 -> 正式通關！
      return false;
    },

    onHit(pushVec) {
      if (this.hp <= 0 || this.dyingTimer > 0) return;
      this.hitFlash = 0.12;
      this.knockback.set(0, 0, 0);
      if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('hit');
      if (this.bossState === 'IDLE' || this.bossState === 'MOVE') {
        this.bossState = 'HIT';
        this.stateTimer = 0;
      }
      // 一般／休閒難度（單血條）：寶具結束且解鎖後，血量低於 50% 自動觸發 Phase 2 巨型化
      if (
        !this.useBreakGauge && this.phase === 'PHASE_1_HUMAN' &&
        this.npUsedOnce && !this.npHpLocked && this.bossState !== 'ATK_NP_HEAVENS_HOLE' &&
        this.hp <= this.maxHp * 0.50 && this.hp > 0
      ) {
        this.enterPhase2Giant(null, null);
      }
      updateBossHUD(this);
    }
  };

  // 直接從預載快取掛載 PMX；若尚未完成背景下載則以金色蓮花光柱優雅等待，絕不顯示簡陋剪影
  if (kiaraPmxCache.loaded && kiaraPmxCache.mesh) {
    attachCachedKiaraPMX(kiaraBoss);
  } else {
    preloadKiaraAssets().then((cache) => {
      if (cache && cache.loaded && cache.mesh) {
        attachCachedKiaraPMX(kiaraBoss);
        kiaraBoss.entranceTimer = 0.72;
        kiaraBoss.entranceDur = 0.72;
        spawnShockwave(kiaraBoss.kiaraRoot.position, 0xfde047, 10.5, 0.65);
      } else if (kiaraBoss.kiaraRoot && kiaraBoss.kiaraRoot.parent) {
        showBanner('殺生院模型載入失敗', '請檢查本機伺服器與 assets/models/kiara/Godless_Kiara.pmx（詳見 Console）', 4200, true);
      }
    });
  }

  enemies.push(kiaraBoss);
  document.getElementById('boss-hud').style.display = 'block';
  updateBossHUD(kiaraBoss);
  setBossMusicMode(true);
  if (typeof window.__onKiaraEntranceCutscene === 'function') {
    window.__onKiaraEntranceCutscene(kiaraBoss, !!opts.skipCutscene);
  }
  spawnShockwave(new THREE.Vector3(x, baseY + 0.1, z), 0xfde047, 10.5, 0.72);
  spawnShockwave(new THREE.Vector3(x, baseY + 0.16, z), 0xff4fa3, 8.2, 0.62);
  if (opts.skipCutscene) {
    showBanner('最終決戰：殺生院祈荒降臨', 'BEAST III/R // 魔性菩薩顯現', 2600, true);
  }
  return kiaraBoss;
}

export function triggerActiveKiaraPhase2(playerPos, onShake) {
  let kiara = null;
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].kind === 'kiaraBoss' && enemies[i].hp > 0) {
      kiara = enemies[i];
      break;
    }
  }
  if (!kiara) {
    const spot = findClearSpotInPlatform(playerPos, 9, 14);
    kiara = spawnKiaraBoss(spot.x, spot.z, playerPos, { skipCutscene: true });
  }
  kiara.enterPhase2Giant(playerPos, onShake);
  return kiara;
}

// 觸發 Phase 1 殺生院寶具「快楽天・胎蔵曼荼羅（Heaven's Hole）」（Stage 1.5 黑洞引力逃生判定 -> 完整 Stage 2~4 宇宙過場）
function startKiaraNpSequence(kiara, playerPos, onShake) {
  kiara.cutsceneFreezeTimer = 0;
  kiara.bossState = 'ATK_NP_HEAVENS_HOLE';
  kiara.stateTimer = 0;
  kiara.npHitStepsDone = 0;
  kiara.npRiftResolved = false;
  kiara.npPullDur = 2.8;
  kiara.npUsedOnce = true;
  kiara.npCooldown = 35.0;
  kiara.palmGlowL.visible = false;
  kiara.palmGlowR.visible = false;
  kiara.chargeOrbs.forEach(o => { o.group.visible = false; });

  // 在殺生院與玩家之間劃開大型地面黑洞空間裂縫（偏向玩家身旁約 1.8 單位，確保有緊張拉扯感與逃脫空間）
  const kPos = kiara.kiaraRoot.position;
  let rx = playerPos ? (kPos.x * 0.32 + playerPos.x * 0.68) : kPos.x;
  let rz = playerPos ? (kPos.z * 0.32 + playerPos.z * 0.68) : (kPos.z + 3.5);
  const gx = Math.floor((rx + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const gz = Math.floor((rz + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  if (!isCellWalkable(gx, gz) && playerPos) {
    rx = playerPos.x;
    rz = playerPos.z;
  }
  const riftYaw = playerPos ? Math.atan2(playerPos.x - kPos.x, playerPos.z - kPos.z) + Math.PI / 2 : 0;
  _krTmpPos.set(rx, getGroundHeightAt(rx, rz), rz);

  spawnKiaraNpWhiteArms(kPos);
  spawnKiaraGroundRift(_krTmpPos, riftYaw, 4.8, kiara.npPullDur);
  if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('np');
  if (typeof window.__onKiaraPhase1NPPullStart === 'function') {
    window.__onKiaraPhase1NPPullStart(kiara, _krTmpPos, 4.8, kiara.npPullDur);
  }
  if (onShake) onShake(0.26);
}

export function triggerKiaraPhase1NP(playerPos, onShake = null) {
  let kiara = null;
  for (let i = 0; i < enemies.length; i++) {
    if (enemies[i].kind === 'kiaraBoss' && enemies[i].hp > 0) {
      kiara = enemies[i];
      break;
    }
  }
  if (!kiara || kiara.phase === 'PHASE_2_GIANT') {
    if (palmArenaState.active) activateKiaraPalmArena(false);
    const spot = findClearSpotInPlatform(playerPos, 7, 11);
    kiara = spawnKiaraBoss(spot.x, spot.z, playerPos, { skipCutscene: true });
  }
  startKiaraNpSequence(kiara, playerPos, onShake);
  return kiara;
}

// 平滑插值驅動殺生院 MMD 主骨架（含腰、胸、肩、肘、腕多層次關節連動，擺脫僵硬感）
function lerpKiaraBonePose(poseOffsets, alpha) {
  const b = kiaraPmxCache.bones;
  if (!b || !b._rest) return;
  const a = Math.min(1, alpha);
  const rest = b._rest;
  const keys = [
    'waist', 'upperBody', 'upperBody2', 'neck', 'head',
    'shoulderL', 'armL', 'elbowL', 'wristL',
    'shoulderR', 'armR', 'elbowR', 'wristR',
    'legL', 'kneeL', 'legR', 'kneeR'
  ];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const bone = b[k];
    const r = rest[k];
    if (!bone || !r) continue;
    const off = poseOffsets[k];
    const tx = r.x + (off ? (off.x || 0) : 0);
    const ty = r.y + (off ? (off.y || 0) : 0);
    const tz = r.z + (off ? (off.z || 0) : 0);
    bone.rotation.x += (tx - bone.rotation.x) * a;
    bone.rotation.y += (ty - bone.rotation.y) * a;
    bone.rotation.z += (tz - bone.rotation.z) * a;
  }
}

function lerpKiaraFaceMorph(mouthTarget = 0, smileTarget = 0, alpha = 0.15) {
  const mesh = kiaraPmxCache.mesh;
  const m = kiaraPmxCache.morphs;
  if (!mesh || !mesh.morphTargetInfluences || !m) return;
  const inf = mesh.morphTargetInfluences;
  const a = Math.min(1, alpha);
  if (m.mouthIdx >= 0 && m.mouthIdx < inf.length) {
    inf[m.mouthIdx] += (mouthTarget - inf[m.mouthIdx]) * a;
  }
  if (m.smileIdx >= 0 && m.smileIdx < inf.length) {
    inf[m.smileIdx] += (smileTarget - inf[m.smileIdx]) * a;
  }
}

// Phase 2 通用俯身施法／吹氣動作（可複用於「傲慢的吐息」「轉華的微笑」「獸的權能」「五停心觀」）
function playKiaraBreathPose(mode = 'breath', elapsedTime = 0, alpha = 0.14) {
  const sway = Math.sin(elapsedTime * 2.2) * 0.03;
  if (mode === 'breath') {
    // 俯身前傾約 14°~17° 俯視掌心 ＋ 微張口吹氣 Morph
    lerpKiaraBonePose({
      waist:      { x: 0.08, y: sway * 0.5 },
      upperBody:  { x: 0.24, y: 0, z: sway * 0.4 },
      upperBody2: { x: 0.14, y: 0 },
      neck:       { x: 0.22, y: 0 },
      head:       { x: 0.36, y: sway },
      shoulderL:  { x: 0.10, z: -0.06 },
      armL:       { x: 0.12, y: -0.36, z: -0.36 },
      elbowL:     { y: -0.52 },
      shoulderR:  { x: 0.10, z: 0.06 },
      armR:       { x: 0.12, y: 0.36, z: 0.36 },
      elbowR:     { y: 0.52 }
    }, alpha);
    lerpKiaraFaceMorph(0.68, 0.22, alpha);
    return;
  }
  if (mode === 'smile') {
    // 柔和前傾約 11°~13° 閉眼微笑姿態（轉華的微笑／五停心觀）
    lerpKiaraBonePose({
      waist:      { x: 0.05, y: sway * 0.4 },
      upperBody:  { x: 0.16, y: 0, z: sway * 0.3 },
      upperBody2: { x: 0.10, y: 0 },
      neck:       { x: 0.18, y: 0 },
      head:       { x: 0.30, y: sway * 1.1, z: 0.05 },
      shoulderL:  { z: -0.08 },
      armL:       { x: 0.08, y: -0.78, z: 0.16 },
      elbowL:     { y: -0.62 },
      shoulderR:  { z: 0.08 },
      armR:       { x: 0.08, y: 0.78, z: -0.16 },
      elbowR:     { y: 0.62 }
    }, alpha);
    lerpKiaraFaceMorph(0.06, 0.85, alpha);
    return;
  }
  lerpKiaraFaceMorph(0.0, 0.18, alpha);
}

function getKiaraIdlePose(elapsedTime, isGiant = false) {
  const br = Math.sin(elapsedTime * 1.9);
  const brChest = Math.sin(elapsedTime * 1.9 - 0.45);
  const brHead = Math.sin(elapsedTime * 1.9 - 0.85);
  const sway = Math.sin(elapsedTime * 0.88);
  const swayLag = Math.sin(elapsedTime * 0.88 - 0.4);
  return {
    // 腰部與胸腔分層呼吸起伏與柔和扭轉
    waist:      { x: br * 0.025, y: sway * 0.055, z: sway * 0.024 },
    upperBody:  { x: br * 0.052, y: swayLag * 0.042, z: -sway * 0.022 },
    upperBody2: { x: brChest * 0.058, y: 0, z: swayLag * 0.018 },
    neck:       { x: (isGiant ? 0.16 : -0.02) + brHead * 0.032, y: -sway * 0.03, z: sway * 0.02 },
    head:       { x: (isGiant ? 0.28 : 0.04) + brHead * 0.038, y: Math.sin(elapsedTime * 0.72) * 0.075, z: -sway * 0.032 },
    // 肩部隨呼吸微微起伏旋轉 ＋ 雙臂優雅微張 ＋ 手肘自然微彎
    shoulderL:  { x: brChest * 0.042, y: -0.05 + sway * 0.03, z: -0.10 - br * 0.04 },
    armL:       { x: 0.08 + brChest * 0.03, y: -0.18, z: -0.48 + br * 0.055 },
    elbowL:     { x: 0.06, y: -0.46 - brChest * 0.065, z: -0.10 },
    wristL:     { x: 0.10, y: 0.04, z: 0.15 + brHead * 0.04 },
    shoulderR:  { x: brChest * 0.042, y: 0.05 + sway * 0.03, z: 0.10 + br * 0.04 },
    armR:       { x: 0.08 + brChest * 0.03, y: 0.18, z: 0.48 - br * 0.055 },
    elbowR:     { x: 0.06, y: 0.46 + brChest * 0.065, z: 0.10 },
    wristR:     { x: 0.10, y: -0.04, z: -0.15 - brHead * 0.04 },
    // 優雅浮空雙腿
    legL:       { x: -0.14 + br * 0.04, y: 0, z: -0.04 },
    kneeL:      { x: 0.26, y: 0, z: 0 },
    legR:       { x: 0.08 - br * 0.04, y: 0, z: 0.04 },
    kneeR:      { x: 0.32, y: 0, z: 0 }
  };
}

function updateKiaraBoss(en, dt, elapsedTime, player, diff, onPlayerHit, onShake) {
  // 1. 死亡消散演出（金色蓮華粒子消散並恢復場景氛圍）
  if (en.dyingTimer > 0) {
    en.dyingTimer -= dt;
    en.haloGroup.rotation.z += dt * 6.0;
    en.kiaraRoot.position.y += dt * 0.65;
    lerpKiaraBonePose({
      upperBody: { x: -0.25 }, head: { x: -0.28 },
      armL: { y: -0.3, z: -0.25 }, armR: { y: 0.3, z: 0.25 }
    }, dt * 5);
    if (Math.random() < 0.45) {
      _krTmpPos.set(
        player.pos.x + (Math.random() - 0.5) * 6.0,
        player.pos.y + 1.2 + Math.random() * 3.5,
        player.pos.z + (Math.random() - 0.5) * 6.0
      );
      spawnDenseMistCloud(_krTmpPos, Math.random() < 0.5 ? 0xfde047 : 0xff4fa3, 1, 1.5, 2.8, 0.55);
      spawnSparks(_krTmpPos, 2, 0xfde047, 5.5, 4.5);
    }
    if (en.dyingTimer <= 0) {
      for (let k = enemies.length - 1; k >= 0; k--) {
        if (enemies[k].kind === 'kiaraPillar') {
          scene.remove(enemies[k].group);
          enemies.splice(k, 1);
        }
      }
      clearBlackHoles();
      if (en.phase === 'PHASE_2_GIANT') activateKiaraPalmArena(false);
      spawnShockwave(player.pos, 0xfde047, 14.0, 0.85);
      scene.remove(en.group);
      const idx = enemies.indexOf(en);
      if (idx !== -1) enemies.splice(idx, 1);
      if (player.lockedTarget === en) player.lockedTarget = null;
      updateBossHUD(null);
      setBossMusicMode(false);
      if (window.switchYouTubeBGM) window.switchYouTubeBGM('labyrinth', true);
      if (typeof window.__onKiaraBossDefeated === 'function') {
        window.__onKiaraBossDefeated();
      }
    }
    return;
  }

  // 2. 光輪旋轉（Phase 2）、純白雙手捧持微幅呼吸浮動（Phase 1）與金色蓮花光柱過場
  if (en.haloGroup && en.haloGroup.visible) {
    en.haloOuter.rotation.z += dt * 0.9;
    en.haloInner.rotation.z -= dt * 1.4;
  }
  if (en.cradlingHands && en.cradlingHands.ready && en.cradlingHands.group.visible) {
    // 雙手與殺生院本體同步做柔和上下浮動呼吸（帶細微相位延遲，營造被純白蓮掌托舉的失重莊嚴感）
    const floatY = Math.sin(elapsedTime * 1.95 - 0.35) * 0.065;
    const cupTilt = Math.sin(elapsedTime * 1.45) * 0.042;
    const lh = en.cradlingHands.leftHand;
    const rh = en.cradlingHands.rightHand;
    if (lh && lh.userData) {
      lh.position.y = lh.userData.baseY + floatY;
      lh.rotation.z = lh.userData.baseRz + cupTilt;
      lh.rotation.x = lh.userData.baseRx + Math.cos(elapsedTime * 1.95) * 0.024;
    }
    if (rh && rh.userData) {
      rh.position.y = rh.userData.baseY + Math.sin(elapsedTime * 1.95 - 0.15) * 0.065;
      rh.rotation.z = rh.userData.baseRz - cupTilt;
      rh.rotation.x = rh.userData.baseRx + Math.cos(elapsedTime * 1.95 - 0.15) * 0.024;
    }
  }
  if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);

  // 「人類惡 變生」2.5 秒登場過場期間：暫停攻擊判定，僅呈現莊嚴浮空與雙手捧持呼吸
  if (en.cutsceneFreezeTimer > 0) {
    en.cutsceneFreezeTimer = Math.max(0, en.cutsceneFreezeTimer - dt);
    en.kiaraRoot.position.y = en.baseY + 0.55 + Math.sin(elapsedTime * 2.2) * 0.18;
    lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, false), dt * 6);
    if (en.entranceGroup && en.entranceGroup.visible) {
      en.entRingA.rotation.z += dt * 2.8;
      en.entRingB.rotation.z -= dt * 3.4;
      if (en.modelReady && en.entranceTimer > 0) {
        en.entranceTimer = Math.max(0, en.entranceTimer - dt);
        const p = 1 - en.entranceTimer / Math.max(0.01, en.entranceDur);
        const fade = 1 - p * p;
        en.entOuterMat.opacity = 0.44 * fade;
        en.entInnerMat.opacity = 0.65 * fade;
        en.entranceGroup.scale.set(1 + p * 0.45, 1, 1 + p * 0.45);
        en.entRingB.position.y = 0.4 + p * 3.2;
        if (en.entranceTimer <= 0) en.entranceGroup.visible = false;
      }
    }
    return;
  }

  if (en.entranceGroup && en.entranceGroup.visible) {
    en.entRingA.rotation.z += dt * 2.8;
    en.entRingB.rotation.z -= dt * 3.4;
    if (!en.modelReady && !kiaraPmxCache.failed) {
      // 背景模型仍在最後載入中：維持柔和金色蓮花光柱呼吸等待
      const pulse = 0.72 + Math.sin(elapsedTime * 5.0) * 0.18;
      en.entOuterMat.opacity = 0.38 * pulse;
      en.entInnerMat.opacity = 0.56 * pulse;
      en.entRingB.position.y = 1.4 + Math.sin(elapsedTime * 3.2) * 0.35;
      return;
    }
    if (en.entranceTimer > 0) {
      en.entranceTimer = Math.max(0, en.entranceTimer - dt);
      const p = 1 - en.entranceTimer / Math.max(0.01, en.entranceDur);
      const fade = 1 - p * p;
      en.entOuterMat.opacity = 0.44 * fade;
      en.entInnerMat.opacity = 0.65 * fade;
      en.entranceGroup.scale.set(1 + p * 0.45, 1, 1 + p * 0.45);
      en.entRingB.position.y = 0.4 + p * 3.2;
      if (en.entranceTimer <= 0) {
        en.entranceGroup.visible = false;
      }
    }
  }

  if (en.attackCooldown > 0) en.attackCooldown = Math.max(0, en.attackCooldown - dt);
  if (en.pillarCooldown > 0) en.pillarCooldown = Math.max(0, en.pillarCooldown - dt);
  if (en.goteiCooldown > 0) en.goteiCooldown = Math.max(0, en.goteiCooldown - dt);
  if (en.npCooldown > 0) en.npCooldown = Math.max(0, en.npCooldown - dt);

  // 五停心觀 8 秒防禦強化 Buff 倒數與青金／淡白蓮花護盾視覺
  if (en.defBuffTimer > 0) {
    const prevSec = Math.ceil(en.defBuffTimer);
    en.defBuffTimer = Math.max(0, en.defBuffTimer - dt);
    if (en.defShieldHalo) {
      en.defShieldHalo.visible = true;
      en.defRingOuter.rotation.z += dt * 1.6;
      en.defRingInner.rotation.z -= dt * 2.2;
      const pulse = 1.0 + Math.sin(elapsedTime * 5.2) * 0.045;
      en.defShieldHalo.scale.setScalar(pulse);
    }
    if (Math.ceil(en.defBuffTimer) !== prevSec || en.defBuffTimer <= 0) {
      updateBossHUD(en);
    }
  } else if (en.defShieldHalo && en.defShieldHalo.visible) {
    en.defShieldHalo.visible = false;
  }

  const isGiant = en.phase === 'PHASE_2_GIANT';

  // 3. Phase 2 巨型化平滑升起俯視演出（從金色雲海探出 20 倍震撼上半身）
  if (isGiant && en.phase2TransitionTimer > 0 && en.phase2TransitionTimer < en.phase2TransitionDur) {
    en.phase2TransitionTimer = Math.min(en.phase2TransitionDur, en.phase2TransitionTimer + dt);
    const t = en.phase2TransitionTimer / en.phase2TransitionDur;
    const ease = 1 - Math.pow(1 - t, 3);
    const sc = en.phase2StartScale + (en.phase2TargetScale - en.phase2StartScale) * ease;
    en.kiaraRoot.scale.setScalar(sc);
    en.kiaraRoot.position.lerpVectors(en.phase2StartPos, en.phase2TargetPos, ease);
    en.kiaraRoot.rotation.set(0, 0, 0);
    lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, true), dt * 6);
    if (Math.random() < 0.45) {
      spawnSparks(player.pos, 2, 0xfde047, 8, 6);
    }
    return;
  }

  // SE.RA.PH 最高難度下 Phase 2（巨型化）專屬強化：基礎招式傷害上調 +30%（不影響 CASUAL / STANDARD）
  const p2SeraphDmgBoost = (isGiant && diff.id === 'seraph') ? 1.30 : 1.0;
  const dmgMult = (isGiant ? 1.22 : 1.0) * diff.dmgMult * p2SeraphDmgBoost;

  _krToPlayer.subVectors(player.pos, en.kiaraRoot.position).setY(0);
  const dist = _krToPlayer.length();
  const targetYaw = isGiant ? 0 : (dist > 0.05 ? Math.atan2(_krToPlayer.x, _krToPlayer.z) : en.kiaraRoot.rotation.y);

  if (isGiant) {
    // 巨型殺生院正中坐鎮於真實女性手掌後方 (-Z)，38 倍壓迫比例僅露出胸部以上、巨角、頭紗與微笑臉龐
    en.kiaraRoot.rotation.y += (0 - en.kiaraRoot.rotation.y) * Math.min(1, dt * 4);
    en.kiaraRoot.position.x = palmArenaState.centerX;
    en.kiaraRoot.position.z = palmArenaState.centerZ - 32.0;
    en.kiaraRoot.position.y = en.phase2TargetPos.y + Math.sin(elapsedTime * 1.35) * 0.55;
  } else {
    let dYaw = targetYaw - en.kiaraRoot.rotation.y;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    en.kiaraRoot.rotation.y += dYaw * Math.min(1, dt * 5.5);
    en.kiaraRoot.position.y = en.baseY + 0.55 + Math.sin(elapsedTime * 2.2) * 0.18;
  }

  if (en.breakInvulnTimer > 0) en.breakInvulnTimer = Math.max(0, en.breakInvulnTimer - dt);

  // 70% 鎖血強制寶具：一旦血量觸及 70% 鎖血門檻，無視硬直與冷卻立即強制展開「快楽天・胎蔵曼荼羅」！
  if (en.phase === 'PHASE_1_HUMAN' && en.pendingForcedNp && en.bossState !== 'ATK_NP_HEAVENS_HOLE') {
    en.pendingForcedNp = false;
    en.staggerTimer = 0;
    en.npHpLocked = true;
    startKiaraNpSequence(en, player.pos, onShake);
    updateBossHUD(en);
    return;
  }

  en.stateTimer += dt;

  // --- 狀態：STAGGER（輔助魔神柱擊破硬直，持續 3.2s） ---
  if (en.bossState === 'STAGGER') {
    en.staggerTimer = Math.max(0, en.staggerTimer - dt);
    const sway = Math.sin(elapsedTime * 12) * 0.05;
    en.modelHolder.rotation.x = -0.18;
    en.modelHolder.rotation.z = sway;
    lerpKiaraBonePose({
      upperBody: { x: -0.26, z: sway },
      head: { x: -0.22 },
      armL: { y: -0.20, z: -0.28 },
      armR: { y: 0.20, z: 0.28 },
      elbowL: { y: -0.25 },
      elbowR: { y: 0.25 }
    }, dt * 8);
    if (en.staggerTimer <= 0) {
      en.bossState = 'IDLE';
      en.stateTimer = 0;
      en.modelHolder.rotation.set(0, 0, 0);
      updateBossHUD(en);
    }
    return;
  }

  // --- 狀態：HIT（輕微受擊回饋） ---
  if (en.bossState === 'HIT') {
    const p = Math.min(1, en.stateTimer / 0.22);
    const kick = Math.sin(p * Math.PI);
    en.modelHolder.rotation.x = -kick * 0.12;
    lerpKiaraBonePose({
      upperBody: { x: -kick * 0.16 },
      head: { x: -kick * 0.14 },
      armL: { y: -0.15, z: -0.42 },
      armR: { y: 0.15, z: 0.42 },
      elbowL: { y: -0.35 },
      elbowR: { y: 0.35 }
    }, dt * 14);
    if (p >= 1) {
      en.modelHolder.rotation.x = 0;
      en.bossState = 'IDLE';
      en.stateTimer = 0;
    }
    return;
  }

  // =========================================================================
  // Phase 2 掌上決戰專屬技能：轉華的微笑 / 傲慢的吐息 / 獸的權能 / (SE.RA.PH限定) 五停心觀
  // =========================================================================
  if (isGiant) {
    // SE.RA.PH 最高難度專屬：Phase 2 技能冷卻縮短 22%，讓輪替更緊湊（不影響 CASUAL / STANDARD）
    const p2CdMult = diff.cdMult * (diff.id === 'seraph' ? 0.78 : 1.0);
    if (en.bossState === 'P2_SIGIL') {
      // 轉華的微笑：俯身閉眼微笑畫印，於掌心生成 2 座大範圍六芒星法陣，1.5s 後爆發
      const t = en.stateTimer;
      playKiaraBreathPose('smile', elapsedTime, dt * 6);
      if (!en.castDone && t >= 0.45) {
        en.castDone = true;
        SoundFX.playChargeUp(1.4);
        if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('skill');
        const sigilDmg = Math.round(92 * dmgMult);
        spawnKiaraHexSigil(player.pos, sigilDmg, 1.5, 4.3);
        const altX = player.pos.x > palmArenaState.centerX ? palmArenaState.centerX - 3.6 : palmArenaState.centerX + 3.6;
        const altZ = palmArenaState.centerZ + (Math.random() - 0.5) * 4.6;
        _krTmpPos.set(altX, palmArenaState.floorY, altZ);
        spawnKiaraHexSigil(_krTmpPos, sigilDmg, 1.5, 3.8);
        showBanner('轉華的微笑', '遠離掌心發光區域，1.5 秒後爆發大範圍傷害', 1650, false);
      }
      if (t >= 2.15) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.castDone = false;
        en.attackCooldown = 2.0 * p2CdMult;
      }
      return;
    }

    if (en.bossState === 'P2_BEAM') {
      // 傲慢的吐息：前傾張口由上往下吹出 3 層淡綠色流動風暴＋高速淡綠光粒
      const t = en.stateTimer;
      playKiaraBreathPose('breath', elapsedTime, dt * 7);
      if (!en.castDone && t >= 0.38) {
        en.castDone = true;
        SoundFX.playChargeUp(1.05);
        if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('atk');
        const laneX = Math.max(palmArenaState.centerX - 5.2, Math.min(palmArenaState.centerX + 5.2, player.pos.x));
        const stormDmg = Math.round(108 * dmgMult);
        spawnKiaraHiganBeam(laneX, palmArenaState.centerZ, palmArenaState.floorY, stormDmg, 1.15 * diff.windupMult);
        showBanner('傲慢的吐息', '由上而下的淡綠風暴，抓準時機以 [Shift] 閃避或拉開', 1750, false);
      }
      if (t >= 2.35) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.castDone = false;
        en.attackCooldown = 2.1 * p2CdMult;
      }
      return;
    }

    if (en.bossState === 'P2_BREATH') {
      // 獸的權能：蓄力後俯身張口釋放席捲全場的衝擊波，未以 Shift 閃避則陷入 1.5 秒暈眩
      const t = en.stateTimer;
      if (t < 0.85) {
        lerpKiaraBonePose({
          upperBody: { x: -0.16 },
          neck: { x: -0.06 },
          head: { x: -0.10 },
          armL: { y: 0.25, z: 0.10 },
          elbowL: { y: -0.20 },
          armR: { y: -0.25, z: -0.10 },
          elbowR: { y: 0.20 }
        }, dt * 6);
        lerpKiaraFaceMorph(0.32, 0.35, dt * 6);
      } else {
        playKiaraBreathPose('breath', elapsedTime, dt * 8);
        if (!en.castDone) {
          en.castDone = true;
          SoundFX.playSlash(320, 0.35);
          if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('atk');
          if (onShake) onShake(0.42);
          const breathDmg = Math.round(92 * dmgMult);
          spawnKiaraBreathWave(palmArenaState.centerX, palmArenaState.centerZ, palmArenaState.floorY, breathDmg);
          showBanner('獸的權能', '看準波峰按下 [Shift] 無敵幀穿越，否則將陷入暈眩', 1800, false);
        }
      }
      if (t >= 2.35) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.castDone = false;
        en.attackCooldown = 2.2 * p2CdMult;
      }
      return;
    }

    if (en.bossState === 'P2_GOTEISHINKAN') {
      // 五停心觀（僅 SE.RA.PH 最高難度啟用）：回復約 9% HP ＋ 8 秒防禦強化（減傷 30%）
      const t = en.stateTimer;
      playKiaraBreathPose('smile', elapsedTime, dt * 6);
      if (!en.castDone && t >= 0.65) {
        en.castDone = true;
        if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('skill');
        const healAmt = Math.round(en.maxHp * 0.09);
        en.hp = Math.min(en.maxHp, en.hp + healAmt);
        en.defBuffTimer = 8.0;
        en.goteiCooldown = 14.5;
        SoundFX.playSkillChime(528, 1056);
        spawnKiaraGoteishinkanVFX(palmArenaState.centerX, palmArenaState.centerZ, palmArenaState.floorY);
        _krTmpPos.set(palmArenaState.centerX, palmArenaState.floorY + 3.2, palmArenaState.centerZ - 5.2);
        spawnDamageNumber(_krTmpPos, `+${healAmt} 五停心觀`, '#6ee7b7', true);
        showBanner('五停心觀', '殺生院施放精神治療術式：回復生命並獲得防禦強化', 2200, false);
        updateBossHUD(en);
      }
      if (t >= 1.95) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.castDone = false;
        en.attackCooldown = 2.0 * p2CdMult;
      }
      return;
    }

    // Phase 2 待機呼吸＋循環出招（SE.RA.PH 最高難度且 HP <= 60% 時自動加入「五停心觀」）
    lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, true), dt * 6);
    lerpKiaraFaceMorph(0.0, 0.18, dt * 5);
    if (en.attackCooldown <= 0 && player.state !== 'npMeltout') {
      if (diff.id === 'seraph' && en.hp <= en.maxHp * 0.60 && en.goteiCooldown <= 0) {
        en.bossState = 'P2_GOTEISHINKAN';
        en.stateTimer = 0;
        en.castDone = false;
        SoundFX.playChargeUp(0.75);
        return;
      }
      const p2Order = ['P2_SIGIL', 'P2_BEAM', 'P2_BREATH'];
      en.bossState = p2Order[en.p2CycleIdx % p2Order.length];
      en.p2CycleIdx++;
      en.stateTimer = 0;
      en.castDone = false;
      if (en.bossState === 'P2_BREATH') {
        SoundFX.playChargeUp(0.85);
      }
    }
    return;
  }

  // =========================================================================
  // Phase 1 專屬寶具演出：快楽天・胎蔵曼荼羅（Stage 1.5 黑洞引力逃生 2.8s -> 判定 -> Stage 2~4 完整宇宙過場 3.8s）
  // =========================================================================
  if (en.bossState === 'ATK_NP_HEAVENS_HOLE') {
    const t = en.stateTimer;
    const pullDur = en.npPullDur || 2.8;
    // 全程維持莊嚴祈禱姿態（雙手合十微收胸前、微俯首閉眼微笑）
    lerpKiaraBonePose({
      waist:      { x: 0.04, y: 0, z: 0 },
      upperBody:  { x: 0.10, y: 0, z: 0 },
      upperBody2: { x: 0.06, y: 0, z: 0 },
      neck:       { x: 0.14, y: 0, z: 0 },
      head:       { x: 0.22, y: 0, z: 0 },
      shoulderL:  { x: 0.18, y: 0.26, z: 0.10 },
      armL:       { x: -0.22, y: -1.08, z: -0.22 },
      elbowL:     { y: -1.32 },
      wristL:     { x: 0.16, z: 0.42 },
      shoulderR:  { x: 0.18, y: -0.26, z: -0.10 },
      armR:       { x: -0.22, y: 1.08, z: 0.22 },
      elbowR:     { y: 1.32 },
      wristR:     { x: 0.16, z: -0.42 }
    }, dt * 8);
    lerpKiaraFaceMorph(0.06, 0.88, dt * 6);

    // 2.8 秒引力倒數結束瞬間：結算玩家是否成功逃出地面黑洞裂縫半徑，並無論成敗皆無縫啟動 Stage 2~4 完整宇宙過場！
    if (!en.npRiftResolved && t >= pullDur) {
      en.npRiftResolved = true;
      const rift = getKiaraGroundRiftState();
      rift.resolved = true;
      const dist2D = Math.hypot(player.pos.x - rift.pos.x, player.pos.z - rift.pos.z);
      const escaped = dist2D > rift.radius;
      if (typeof window.__onKiaraPhase1NPRiftResolve === 'function') {
        window.__onKiaraPhase1NPRiftResolve(en, escaped);
      }
      if (!escaped && onShake) onShake(0.55);
    }

    // Stage 3（過場 1.4s ~ 2.1s = 總時間 pullDur + 1.42s ~ 2.06s）：5 段純白手影穿刺結算（逃出則顯示 EVADE / IMMUNE 0 傷害）
    const pierceOffsets = [1.42, 1.58, 1.74, 1.90, 2.06];
    while (en.npHitStepsDone < pierceOffsets.length && t >= pullDur + pierceOffsets[en.npHitStepsDone]) {
      const hitIdx = en.npHitStepsDone++;
      const perHitDmg = Math.round((34 + (floorState.floor - 1) * 6) * dmgMult);
      SoundFX.playSlash(540 + hitIdx * 55, 0.15);
      if (onShake) onShake(0.46);
      if (typeof window.__onKiaraNpPierceHit === 'function') {
        window.__onKiaraNpPierceHit(hitIdx, perHitDmg);
      }
    }

    if (t >= pullDur + 3.82) {
      stopKiaraNpWhiteArms();
      stopKiaraGroundRift();
      if (typeof window.__onKiaraPhase1NPEnd === 'function') {
        window.__onKiaraPhase1NPEnd();
      }
      en.bossState = 'IDLE';
      en.stateTimer = 0;
      en.castDone = false;
      en.attackCooldown = 2.4 * diff.cdMult;
      if (en.npHpLocked) {
        en.npHpLocked = false;
        showBanner('寶具結界解除', '殺生院 70% 鎖血無敵狀態解除 // 開放繼續輸出！', 1800, false);
        updateBossHUD(en);
      }
      // 單血條模式下，若血量低於 50% 則順接第二階段巨型化
      if (!en.useBreakGauge && en.hp <= en.maxHp * 0.50 && en.hp > 0) {
        en.enterPhase2Giant(player.pos, onShake);
      }
    }
    return;
  }

  // =========================================================================
  // Phase 1 人型招式 1：推掌擊打（ATK_PALM_WAVE 精細腰/肩/肘/腕連動三段關鍵影格）
  // =========================================================================
  if (en.bossState === 'ATK_PALM_WAVE') {
    const t = en.stateTimer;
    if (t < 0.50) {
      // 0.0s ~ 0.5s 蓄力：腰部右轉蓄勁、右腿微後撤、雙肩收緊、雙肘折疊收至胸前聚氣
      const p = t / 0.50;
      en.palmGlowL.visible = true;
      en.palmGlowR.visible = true;
      en.palmGlowL.scale.setScalar(0.55 + p * 1.15);
      en.palmGlowR.scale.setScalar(0.55 + p * 1.15);
      lerpKiaraBonePose({
        waist:      { x: -0.08, y: -0.24, z: -0.04 },
        upperBody:  { x: -0.20, y: -0.22, z: -0.05 },
        upperBody2: { x: -0.12, y: -0.14 },
        neck:       { x: 0.06, y: 0.14 },
        head:       { x: 0.08, y: 0.20 },
        shoulderL:  { x: 0.10, y: 0.18, z: 0.14 },
        armL:       { x: -0.16, y: -0.96, z: -0.20 },
        elbowL:     { y: -1.24 },
        wristL:     { x: -0.12, z: 0.38 },
        shoulderR:  { x: 0.12, y: -0.26, z: -0.14 },
        armR:       { x: -0.16, y: 1.00, z: 0.20 },
        elbowR:     { y: 1.28 },
        wristR:     { x: -0.14, z: -0.38 },
        legL:       { x: -0.18 },
        kneeL:      { x: 0.24 },
        legR:       { x: 0.38 },
        kneeR:      { x: 0.44 }
      }, dt * 11);
    } else if (t < 1.40) {
      // 0.5s ~ 1.4s 推掌爆發：腰部與胸腔猛然前旋、左腿前跨、右肩送出、右臂筆直推出掌心朝外
      if (!en.castDone && t >= 0.56) {
        en.castDone = true;
        en.palmGlowL.visible = false;
        en.palmGlowR.visible = false;
        SoundFX.playSlash(420, 0.22);
        if (onShake) onShake(0.24);
        const waveDmg = Math.round((78 + (floorState.floor - 1) * 14) * dmgMult);
        spawnKiaraPalmWave(en.kiaraRoot.position, targetYaw, waveDmg, 1.08);
      }
      lerpKiaraBonePose({
        waist:      { x: 0.10, y: 0.26, z: 0.04 },
        upperBody:  { x: 0.24, y: 0.20, z: 0.05 },
        upperBody2: { x: 0.14, y: 0.12 },
        neck:       { x: -0.08, y: -0.14 },
        head:       { x: -0.12, y: -0.18 },
        shoulderL:  { x: -0.06, y: -0.24, z: 0.06 },
        armL:       { x: 0.05, y: -1.22, z: -0.46 },
        elbowL:     { y: -0.22 },
        wristL:     { x: -0.36, z: 0.62 },
        shoulderR:  { x: 0.08, y: 0.34, z: -0.05 },
        armR:       { x: 0.02, y: 1.48, z: 0.54 },
        elbowR:     { y: 0.05 },
        wristR:     { x: -0.48, z: -0.74 }, // 掌心筆直朝外推掌！
        legL:       { x: -0.40 },
        kneeL:      { x: 0.36 },
        legR:       { x: 0.24 },
        kneeR:      { x: 0.20 }
      }, dt * 13);
    } else {
      // 1.4s ~ 2.0s 收勢回正：平滑插值回到自然待機呼吸姿勢
      lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, false), dt * 6.5);
      if (t >= 2.0) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.castDone = false;
        en.attackCooldown = 1.65 * diff.cdMult;
      }
    }
    return;
  }

  // --- Phase 1 招式 2：能量球連射（ATK_ENERGY_ORBS：3~5 顆紫洋紅球依序發射，可被電子牆阻擋！） ---
  if (en.bossState === 'ATK_ENERGY_ORBS') {
    const chargeDur = 0.65 * diff.windupMult;
    const t = en.stateTimer;
    const count = en.orbTotal;

    if (t < chargeDur) {
      const p = t / chargeDur;
      lerpKiaraBonePose({
        upperBody: { x: -0.06 },
        head: { x: 0.05 },
        armL: { y: -0.38, z: -0.10 },
        elbowL: { y: -0.42 },
        armR: { y: 0.38, z: 0.10 },
        elbowR: { y: 0.42 }
      }, dt * 8);
      for (let i = 0; i < count; i++) {
        const slot = en.chargeOrbs[i];
        const frac = count > 1 ? (i / (count - 1)) - 0.5 : 0;
        const arcAng = frac * 1.9;
        slot.group.visible = true;
        slot.group.position.set(
          Math.sin(arcAng) * 1.45,
          2.52 + Math.cos(arcAng) * 0.55 + Math.sin(elapsedTime * 6 + i) * 0.08,
          0.45
        );
        slot.group.scale.setScalar(0.35 + p * 0.72);
        slot.ring.rotation.x += dt * 5.0;
        slot.ring.rotation.y += dt * 4.0;
      }
    } else if (en.orbLaunchedCount < count) {
      en.orbLaunchTimer -= dt;
      lerpKiaraBonePose({
        upperBody: { x: 0.08 },
        armL: { y: -0.85, z: -0.22 },
        elbowL: { y: -0.22 },
        armR: { y: 0.85, z: 0.22 },
        elbowR: { y: 0.22 }
      }, dt * 10);
      for (let i = en.orbLaunchedCount; i < count; i++) {
        en.chargeOrbs[i].ring.rotation.x += dt * 7.0;
      }
      if (en.orbLaunchTimer <= 0) {
        const idx = en.orbLaunchedCount++;
        en.orbLaunchTimer = 0.18;
        const slot = en.chargeOrbs[idx];
        slot.group.getWorldPosition(_krWorldPos);
        slot.group.visible = false;
        const orbDmg = Math.round((52 + (floorState.floor - 1) * 10) * dmgMult);
        _krAimPos.copy(player.pos);
        spawnDemonOrb(_krWorldPos, _krAimPos, orbDmg, {
          speed: 15.8,
          scale: 0.90,
          coreColor: 0xff85c0,
          ringColor: 0x9b2c8e
        });
        SoundFX.playSlash(720, 0.08);
      }
    } else {
      lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, false), dt * 7);
      if (en.orbLaunchTimer <= -0.25) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.attackCooldown = 1.95 * diff.cdMult;
      } else {
        en.orbLaunchTimer -= dt;
      }
    }
    return;
  }

  // --- Phase 1 招式 3：召喚魔神柱輔助（ATK_SUMMON_PILLAR：左右各召 1 根可破壞魔神柱） ---
  if (en.bossState === 'ATK_SUMMON_PILLAR') {
    const castDur = 0.85 * diff.windupMult;
    const t = en.stateTimer;
    if (t < castDur) {
      lerpKiaraBonePose({
        upperBody: { x: -0.10 },
        head: { x: -0.08 },
        armL: { y: -0.35, z: 0.35 },
        elbowL: { y: -0.45 },
        armR: { y: 0.35, z: -0.35 },
        elbowR: { y: 0.45 }
      }, dt * 7);
      en.haloGroup.rotation.z += dt * 4.5;
    } else {
      if (!en.castDone) {
        en.castDone = true;
        SoundFX.playChargeUp(0.75);
        if (onShake) onShake(0.32);

        const rightX = Math.cos(targetYaw);
        const rightZ = -Math.sin(targetYaw);
        const anchorPos = en.kiaraRoot.position;
        let spawned = 0;
        [-1, 1].forEach((side, sIdx) => {
          let px = anchorPos.x + rightX * side * 6.5;
          let pz = anchorPos.z + rightZ * side * 6.5;
          const gx = Math.floor((px + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
          const gz = Math.floor((pz + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
          if (!isCellWalkable(gx, gz)) {
            const safe = findClearSpotInPlatform(player.pos, 5, 11);
            px = safe.x;
            pz = safe.z;
          }
          spawnKiaraAuxPillar(en, px, pz, sIdx);
          spawned++;
        });
        if (spawned > 0) {
          showBanner('魔神柱召喚！', '優先擊破左右輔助魔神柱可對殺生院造成破防硬直！', 2200, false);
        }
      }
      lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, false), dt * 6);
      if (t >= castDur + 0.35) {
        en.bossState = 'IDLE';
        en.stateTimer = 0;
        en.castDone = false;
        en.pillarCooldown = 14.0 * diff.cdMult;
        en.attackCooldown = 2.0 * diff.cdMult;
      }
    }
    return;
  }

  // --- Phase 1 狀態：IDLE / MOVE 與自然浮空呼吸姿勢 ---
  lerpKiaraBonePose(getKiaraIdlePose(elapsedTime, false), dt * 6.5);
  if (dist > 11.5 && dist < 26 && player.state !== 'npMeltout') {
    en.bossState = 'MOVE';
    const spd = 3.4;
    const dir = _krToPlayer.clone().normalize();
    moveEntitySafely(en.kiaraRoot.position, dir.x * spd * dt, dir.z * spd * dt, 1.0);
    en.baseY = getGroundHeightAt(en.kiaraRoot.position.x, en.kiaraRoot.position.z);
  } else {
    en.bossState = 'IDLE';
  }

  if (en.attackCooldown <= 0 && player.state !== 'npMeltout' && dist < 26) {
    // 實戰自動觸發寶具「快楽天・胎蔵曼荼羅」：Phase 1 血量降至 70% 鎖血強制施放（SE.RA.PH 難度每 35 秒可再觸發）
    const canTriggerNp =
      (!en.npUsedOnce && en.hp <= en.np70ThresholdHp) ||
      (diff.id === 'seraph' && en.npUsedOnce && en.npCooldown <= 0);
    if (canTriggerNp) {
      if (!en.npUsedOnce) en.npHpLocked = true;
      startKiaraNpSequence(en, player.pos, onShake);
      updateBossHUD(en);
      return;
    }

    let alivePillars = 0;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].kind === 'kiaraPillar' && enemies[i].hp > 0 && enemies[i].dyingTimer <= 0) alivePillars++;
    }

    if (alivePillars === 0 && en.pillarCooldown <= 0 && Math.random() < 0.42) {
      en.bossState = 'ATK_SUMMON_PILLAR';
      en.stateTimer = 0;
      en.castDone = false;
      SoundFX.playChargeUp(0.8);
      if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('skill');
      return;
    }

    if (Math.random() < 0.50) {
      en.bossState = 'ATK_ENERGY_ORBS';
      en.stateTimer = 0;
      en.orbTotal = 3 + Math.floor(Math.random() * 3);
      en.orbLaunchedCount = 0;
      en.orbLaunchTimer = 0;
      SoundFX.playChargeUp(0.6);
      if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('atk');
      return;
    } else {
      en.bossState = 'ATK_PALM_WAVE';
      en.stateTimer = 0;
      en.castDone = false;
      SoundFX.playChargeUp(0.55);
      if (typeof window.playKiaraVoice === 'function') window.playKiaraVoice('atk');
      _krTmpPos.set(en.kiaraRoot.position.x, en.kiaraRoot.position.y + 1.5, en.kiaraRoot.position.z);
      spawnCrossGlint(_krTmpPos, 0xfde047, 3.8, 0.52);
      return;
    }
  }
}

function updateKiaraPillar(en, dt, elapsedTime, player, diff) {
  en.knockback.set(0, 0, 0);
  for (let i = 0; i < en.bands.length; i++) {
    en.bands[i].rotation.y += dt * (i % 2 === 0 ? 1.8 : -2.2);
  }
  if (en.baseRune) {
    en.baseRune.rotation.z += dt * 0.95;
  }
  if (en.eyeCrown) {
    en.eyeCrown.position.y = 5.38 + Math.sin(elapsedTime * 3.2) * 0.14;
    en.coreHaloA.rotation.z += dt * 2.8;
    en.coreHaloA.rotation.x += dt * 1.4;
    en.coreHaloB.rotation.y -= dt * 3.1;
    if (en.eyeSphere && player && player.pos) {
      const lookYaw = Math.atan2(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z);
      en.eyeSphere.rotation.y = lookYaw;
    }
  }
  if (en.hitFlash > 0) {
    en.hitFlash = Math.max(0, en.hitFlash - dt);
    en.shaftMat.emissive.setHex(0xffffff);
    en.shaftMat.emissiveIntensity = 0.95;
  } else {
    en.shaftMat.emissive.setHex(0x5c0f3c);
    en.shaftMat.emissiveIntensity = 0.36;
  }

  en.lightningTimer -= dt;
  if (en.lightningTimer <= 0 && player.state !== 'npMeltout') {
    en.lightningTimer = 4.0 * diff.cdMult;
    const strikeDmg = Math.round((54 + (floorState.floor - 1) * 10) * diff.dmgMult);
    spawnKiaraPillarLightning(player.pos, strikeDmg, 1.15 * diff.windupMult);
  }
}

// =========================================================================
// 5. 敵人、中級 Boss 與魔神柱 AI 更新迴圈
// =========================================================================
const _masterTargetProxy = { pos: new THREE.Vector3(), invulnTimer: 0, state: 'idle' };
const _masterHeadTarget = new THREE.Vector3();

export function updateEnemiesAndBoss(dt, elapsedTime, realPlayer, realOnPlayerHit, onShake, onPlayerStun, defenseCtx = null) {
  const realPlayerHeadTarget = realPlayer.pos.clone().add(new THREE.Vector3(0, 1.15, 0));
  const diff = getDifficultyConfig();
  const defenseActive = !!(defenseCtx && defenseCtx.active && defenseCtx.masterPos);
  if (defenseActive) {
    _masterTargetProxy.pos.copy(defenseCtx.masterPos);
    _masterHeadTarget.set(defenseCtx.masterPos.x, defenseCtx.masterPos.y + 1.12, defenseCtx.masterPos.z);
  }

  for (let idx = enemies.length - 1; idx >= 0; idx--) {
    const en = enemies[idx];
    if (en.aggroPlayerTimer > 0) {
      en.aggroPlayerTimer = Math.max(0, en.aggroPlayerTimer - dt);
    }
    const targetMaster = defenseActive && !(en.aggroPlayerTimer > 0);
    const player = targetMaster ? _masterTargetProxy : realPlayer;
    const onPlayerHit = targetMaster ? defenseCtx.onMasterHit : realOnPlayerHit;
    const playerHeadTarget = targetMaster ? _masterHeadTarget : realPlayerHeadTarget;

    // 一般小怪／中級 Boss 死亡 0.42 秒霧氣碎裂消散動畫
    if (!en.isBoss && en.dyingTimer > 0) {
      if (en.kind === 'sakuraBot') clearSakuraBotTelegraphs(en, false);
      en.dyingTimer -= dt;
      en.group.scale.multiplyScalar(Math.max(0.1, 1 - dt * 2.2));
      en.group.rotation.y += dt * 10;
      if (Math.random() < 0.42) {
        const mistCol = en.isMidBoss ? 0xffd54f : (en.kind === 'sakuraBot' ? 0xf4a6c5 : (en.kind === 'eater' ? 0xff7b00 : 0xc084fc));
        spawnDenseMistCloud(en.group.position, mistCol, 1, 0.9, en.isMidBoss ? 2.4 : 1.5, 0.55);
      }
      if (en.dyingTimer <= 0) {
        if (en.kind === 'sakuraBot') clearSakuraBotTelegraphs(en, true);
        spawnShockwave(en.group.position, en.isMidBoss ? 0xffd54f : 0xff4d94, en.isMidBoss ? 11.0 : 3.5, 0.5);
        scene.remove(en.group);
        enemies.splice(idx, 1);
        if (realPlayer.lockedTarget === en) realPlayer.lockedTarget = null;
        realPlayer.kills++;
        if (!en.isBoss) {
          realPlayer.mobKills = (realPlayer.mobKills || 0) + 1;
        }
        document.getElementById('kill-val').textContent = realPlayer.kills;
        if (typeof window.__onPlayerKillMilestone === 'function') {
          window.__onPlayerKillMilestone(realPlayer);
        }
        checkFloorEventsOnKill(en, realPlayer.pos, onShake);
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
          if (realPlayer.lockedTarget === en) realPlayer.lockedTarget = null;
          realPlayer.kills++;
          document.getElementById('kill-val').textContent = realPlayer.kills;
          if (typeof window.__onPlayerKillMilestone === 'function') {
            window.__onPlayerKillMilestone(realPlayer);
          }
          checkFloorEventsOnKill(en, realPlayer.pos, onShake);
        }
        continue;
      }

      if (en.emergeTimer > 0) {
        en.emergeTimer = Math.max(0, en.emergeTimer - dt);
        en.group.position.y = en.baseY - (en.emergeTimer / 1.05) * 8.5;
      } else {
        en.group.position.y = en.baseY;
      }

      if (pm.ornamentRing) {
        pm.ornamentRing.rotation.z += dt * (en.breakEnhanced ? 2.4 : 1.2);
        pm.ornamentRing.rotation.y += dt * (en.breakEnhanced ? 1.2 : 0.6);
      }
      if (pm.ornamentRing2) {
        pm.ornamentRing2.rotation.z -= dt * (en.breakEnhanced ? 2.8 : 1.5);
        pm.ornamentRing2.rotation.y -= dt * (en.breakEnhanced ? 1.4 : 0.8);
      }
      if (en.breakInvulnTimer > 0) {
        en.breakInvulnTimer = Math.max(0, en.breakInvulnTimer - dt);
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

      // 魔神柱 2.2 秒登場過場期間：暫停所有攻擊與冷卻判定，結束後自動恢復開戰
      if (en.cutsceneFreezeTimer > 0) {
        en.cutsceneFreezeTimer = Math.max(0, en.cutsceneFreezeTimer - dt);
        pm.pillarMesh.rotation.y += dt * 0.22;
        continue;
      }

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

      // =========================================================================
      // Floor 1 ~ Floor 6 魔神柱專屬招牌技／機制（複用共用物件池、零動態 PointLight）
      // =========================================================================
      const fv = en.floorVariant || Math.min(6, Math.max(1, floorState.floor));

      // Floor 5 〈重力震盪波〉：1.0s 向柱心微拉引力 -> 連續爆出 2 圈金色震盪波
      if (en.gravityPullTimer > 0) {
        en.gravityPullTimer -= dt;
        if (dist > 2.6 && dist < 17.5 && Math.abs(player.pos.y - en.baseY) < 2.8 && player.state !== 'npMeltout') {
          const pullSpd = 4.6 * dt;
          moveEntitySafely(player.pos, (-dx / dist) * pullSpd, (-dz / dist) * pullSpd, 0.45);
        }
        if (Math.random() < 0.35) {
          spawnSparks(en.group.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4.5, 1.2, (Math.random() - 0.5) * 4.5)), 2, 0xffd15c, 4.2, 2.6);
        }
        if (en.gravityPullTimer <= 0) {
          SoundFX.playHit(true);
          if (onShake) onShake(0.45);
          spawnPillarShockRing(en.group.position, {
            maxRadius: 16.0,
            speed: 8.8,
            color: 0xffd15c,
            coreColor: 0xfffbeb,
            damage: Math.round(86 * diff.dmgMult)
          });
          en.gravityWave2Timer = 0.72;
        }
      }
      if (en.gravityWave2Timer > 0) {
        en.gravityWave2Timer -= dt;
        if (en.gravityWave2Timer <= 0) {
          SoundFX.playHit(true);
          if (onShake) onShake(0.38);
          spawnPillarShockRing(en.group.position, {
            maxRadius: 16.5,
            speed: 9.8,
            color: 0xf59e0b,
            coreColor: 0xffffff,
            damage: Math.round(86 * diff.dmgMult)
          });
        }
      }
      // Floor 6 破血後：赤炎衝擊環第 2 連波
      if (en.f6SecondRingTimer > 0) {
        en.f6SecondRingTimer -= dt;
        if (en.f6SecondRingTimer <= 0) {
          SoundFX.playSlash(380, 0.25);
          spawnPillarShockRing(en.group.position, {
            maxRadius: 16.5,
            speed: 8.8,
            color: 0xff3b30,
            coreColor: 0xffd15c,
            damage: Math.round(92 * diff.dmgMult)
          });
        }
      }

      // Floor 4 〈眷屬召喚〉：血量降至 60% 以下時於場邊召喚 2 隻當層小怪協助作戰（限 1 次）
      if (fv === 4 && !en.summonedAdds && en.emergeTimer <= 0 && en.hp <= en.maxHp * 0.60) {
        en.summonedAdds = true;
        SoundFX.playChargeUp(0.95);
        if (onShake) onShake(0.36);
        spawnShockwave(en.group.position, 0xd94dff, 11.5, 0.62);
        const addKinds = ['sakuraWorm', 'eater'];
        for (let a = 0; a < addKinds.length; a++) {
          const spot = findClearSpotInPlatform(en.group.position, 5.2, 9.2);
          spawnEnemy(spot.x, spot.z, false, false, addKinds[a]);
          spawnShockwave(new THREE.Vector3(spot.x, getGroundHeightAt(spot.x, spot.z), spot.z), 0xd94dff, 5.2, 0.5);
          spawnSparks(new THREE.Vector3(spot.x, getGroundHeightAt(spot.x, spot.z) + 1.0, spot.z), 12, 0xd94dff, 6, 4);
        }
        showBanner('眷屬召喚', '魔神柱・喚影召喚了 2 隻深淵眷屬協助作戰！', 2400, true);
      }

      // 各樓層週期性招牌技能觸發
      if (en.emergeTimer <= 0 && dist < 24 && en.slamChargeTimer <= 0 && en.gravityPullTimer <= 0) {
        en.specialTimer -= dt;
        if (en.specialTimer <= 0) {
          if (fv === 1) {
            // Floor 1〈赤炎衝擊環〉：慢速地面紅光衝擊環，方便新手練習 Shift 閃避穿越
            en.specialTimer = 6.2 * diff.cdMult;
            SoundFX.playChargeUp(0.65);
            spawnPillarShockRing(en.group.position, {
              maxRadius: 15.5,
              speed: 6.4,
              color: 0xff3b30,
              coreColor: 0xffa94d,
              damage: Math.round(52 * diff.dmgMult)
            });
            showBanner('赤炎衝擊環', '觀察慢速擴散紅環，抓準時機按下 [Shift] 滑步無敵穿越！', 2000, false);
          } else if (fv === 2) {
            // Floor 2〈雷霆掃射〉：1 道水平旋轉 180° 青藍電光光束（含前置細線預警）
            en.specialTimer = 7.6 * diff.cdMult;
            const aimYaw = Math.atan2(dx, dz);
            const sweepDir = Math.random() < 0.5 ? 1 : -1;
            SoundFX.playChargeUp(0.95 * diff.windupMult);
            spawnPillarSweepLaser(en.group.position, {
              startAngle: aimYaw - sweepDir * (Math.PI * 0.28),
              sweepArc: Math.PI,
              dir: sweepDir,
              dual: false,
              warnDur: 1.05 * diff.windupMult,
              sweepDur: 2.75,
              length: 16.0,
              color: 0x4fd6ff,
              coreColor: 0xffffff,
              damage: Math.round(74 * diff.dmgMult)
            });
            showBanner('雷霆掃射', '青藍電弧即將水平橫掃 180°，跟隨轉向走位或以 [Shift] 穿越！', 2100, true);
          } else if (fv === 3) {
            // Floor 3〈蝕毒領域〉：在玩家腳下與周圍生成 2~3 處青綠色圓形毒沼（持續 5 秒，緩速＋持續傷害）
            en.specialTimer = 7.8 * diff.cdMult;
            const poolCount = diff.id === 'casual' ? 2 : 3;
            const poisonDps = Math.round(16 * diff.dmgMult);
            SoundFX.playSkillChime(320, 190);
            spawnPoisonPoolZone(player.pos, 3.1, 5.0, poisonDps);
            for (let pIdx = 1; pIdx < poolCount; pIdx++) {
              const ang = (pIdx * Math.PI * 0.85) + Math.random() * 0.9;
              const rad = 3.8 + Math.random() * 2.2;
              const px = player.pos.x + Math.cos(ang) * rad;
              const pz = player.pos.z + Math.sin(ang) * rad;
              const poolPos = isCellWalkable(
                Math.floor((px + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE),
                Math.floor((pz + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE)
              ) ? new THREE.Vector3(px, getGroundHeightAt(px, pz), pz) : findClearSpotInPlatform(player.pos, 3.2, 6.0);
              spawnPoisonPoolZone(poolPos, 3.0, 5.0, poisonDps);
            }
            showBanner('蝕毒領域', '地面湧現青綠劇毒沼澤（5 秒），遠離範圍避免緩速與持續扣血！', 2100, true);
          } else if (fv === 5) {
            // Floor 5〈重力震盪波〉：先施加 1.0s 向柱心微拉引力，緊接著連爆 2 圈金色震盪波
            en.specialTimer = 8.2 * diff.cdMult;
            en.gravityPullTimer = 1.0;
            SoundFX.playChargeUp(1.0);
            spawnShockwave(en.group.position, 0xffd15c, 13.0, 0.95);
            showBanner('重力震盪波', '魔神柱正施加向心引力，即將連續爆發 2 圈金色震盪波！', 2200, true);
          } else if (fv === 6) {
            if (en.breakEnhanced) {
              // Floor 6 破血強化階段：輪替釋放「雙向旋轉雷射掃射」與「赤炎衝擊環」
              en.specialTimer = 5.4 * diff.cdMult;
              en.f6AltToggle = (en.f6AltToggle + 1) % 2;
              if (en.f6AltToggle === 1) {
                const aimYaw = Math.atan2(dx, dz);
                const sweepDir = Math.random() < 0.5 ? 1 : -1;
                SoundFX.playChargeUp(0.9 * diff.windupMult);
                spawnPillarSweepLaser(en.group.position, {
                  startAngle: aimYaw - sweepDir * (Math.PI * 0.25),
                  sweepArc: Math.PI * 1.15,
                  dir: sweepDir,
                  dual: true,
                  warnDur: 0.95 * diff.windupMult,
                  sweepDur: 2.65,
                  length: 16.8,
                  color: 0xe0f7ff,
                  coreColor: 0xffd15c,
                  damage: Math.round(96 * diff.dmgMult)
                });
                showBanner('雙向旋轉雷射掃射', '終焉前哨展開雙向白金光束！跟隨旋轉或以 [Shift] 閃避！', 2200, true);
              } else {
                SoundFX.playChargeUp(0.65);
                spawnPillarShockRing(en.group.position, {
                  maxRadius: 16.5,
                  speed: 8.2,
                  color: 0xff3b30,
                  coreColor: 0xffd15c,
                  damage: Math.round(92 * diff.dmgMult)
                });
                en.f6SecondRingTimer = 0.68;
                showBanner('赤炎衝擊環・連震', '連續 2 道赤炎衝擊環擴散中，抓準節奏以 [Shift] 穿越！', 2000, true);
              }
            } else {
              // Floor 6 未破血前：釋放單道白金衝擊環
              en.specialTimer = 6.5 * diff.cdMult;
              SoundFX.playChargeUp(0.75);
              spawnPillarShockRing(en.group.position, {
                maxRadius: 15.8,
                speed: 7.6,
                color: 0xfde047,
                coreColor: 0xe0f7ff,
                damage: Math.round(78 * diff.dmgMult)
              });
            }
          } else {
            // Floor 4 週期性重力黑洞干擾
            en.specialTimer = 8.5 * diff.cdMult;
            if (diff.allowAdvancedMoves) {
              const midSpot = en.group.position.clone().lerp(player.pos, 0.55);
              spawnBlackHoleField(midSpot, 4.8, 12.0, 4.6);
              SoundFX.playChargeUp(0.8);
            }
          }
        }
      }

      const isHeavySlamPillar = fv === 5 || fv === 6;
      const slamRange = isHeavySlamPillar ? 8.6 : 7.4;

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
            onPlayerHit(Math.round(((isHeavySlamPillar ? 120 : 100) + (floorState.floor - 1) * 18) * diff.dmgMult), en.group.position);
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
          en.slamTimer = (isHeavySlamPillar ? 5.0 : 6.8) * diff.cdMult;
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
        const useSplitOrbs = diff.allowAdvancedMoves && (fv === 4 || fv === 6);
        en.orbTimer = (useSplitOrbs ? 3.8 : 3.6) * diff.cdMult;
        en.gazeFocusTimer = 0.85;
        const eyeStart = new THREE.Vector3();

        if (useSplitOrbs) {
          for (let k = 0; k < 2; k++) {
            const eye = pm.eyes[(k * 4 + Math.floor(elapsedTime)) % pm.eyes.length];
            eye.getWorldPosition(eyeStart);
            const spreadTarget = player.pos.clone().add(new THREE.Vector3((k === 0 ? -1.8 : 1.8), 0, (k === 0 ? 1.4 : -1.4)));
            spawnDemonOrb(eyeStart, spreadTarget, Math.round((62 + (floorState.floor - 1) * 12) * diff.dmgMult), {
              isSplitParent: true,
              speed: 10.5,
              ringColor: pm.arch.ringColor || 0xd94dff
            });
          }
        } else {
          for (let k = 0; k < 3; k++) {
            const eye = pm.eyes[(k * 3 + Math.floor(elapsedTime)) % pm.eyes.length];
            eye.getWorldPosition(eyeStart);
            const spreadTarget = player.pos.clone().add(new THREE.Vector3((k - 1) * 2.2, 0, (k - 1) * 1.8));
            spawnDemonOrb(eyeStart, spreadTarget, Math.round((52 + (floorState.floor - 1) * 10) * diff.dmgMult), {
              ringColor: pm.arch.ringColor || 0xff3b30
            });
          }
        }
        SoundFX.playSkillChime(280, 140);
      }

      if (en.beamChargeTimer > 0) {
        en.beamChargeTimer -= dt;
        const pulse = 0.8 + Math.sin(elapsedTime * 36) * 0.45;
        clearBossWarnings();

        const warnMat = new THREE.LineBasicMaterial({ color: pm.arch.ringColor || 0xff2a6d });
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
            spawnDemonEyeBeam(eye, en.chargedTargets[iIdx], Math.round((82 + (floorState.floor - 1) * 16) * diff.dmgMult), en.chargedSweeps[iIdx]);
          });
          en.chargedEyes = [];
          en.chargedTargets = [];
          en.chargedSweeps = [];
        }
      } else {
        en.beamTimer -= dt;
        if (en.beamTimer <= 0 && en.emergeTimer <= 0 && dist < 22) {
          const useCrossBeams = diff.allowAdvancedMoves && (fv === 5 || fv === 6);
          en.beamTimer = 6.2 * diff.cdMult;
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

    // --- B.5 菁英重裝單位：Sakura Bot（7 種動作狀態機） ---
    if (en.kind === 'sakuraBot') {
      updateSakuraBot(en, dt, elapsedTime, player, diff, onPlayerHit, onShake);
      continue;
    }

    // --- B.6 固定式戰術支援／控場單位：Sakura Hand（5 種動作狀態機） ---
    if (en.kind === 'sakuraHand') {
      updateSakuraHand(en, dt, elapsedTime, player, diff, onPlayerHit, onShake);
      continue;
    }

    // --- B.7 最終 BOSS：殺生院祈荒（魔性菩薩 / Beast III/R）與輔助魔神柱 ---
    if (en.kind === 'kiaraBoss') {
      updateKiaraBoss(en, dt, elapsedTime, player, diff, onPlayerHit, onShake);
      continue;
    }
    if (en.kind === 'kiaraPillar') {
      updateKiaraPillar(en, dt, elapsedTime, player, diff);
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