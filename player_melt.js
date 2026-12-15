// =========================================================================
// [MODULE: PLAYER_MODEL v27] 頭頂旋轉星星暈眩光環 + 英靈退去/靈基重構白光消散
// =========================================================================
import * as THREE from 'three';
import { createTaperedRibbonGeometry } from './world_vfx.js';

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

  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.016, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
  );
  ring1.rotation.x = Math.PI * 0.44;
  ring1.rotation.y = 0.14;

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.014, 6, 32),
    new THREE.MeshBasicMaterial({ color: 0x60a5fa })
  );
  ring2.rotation.x = Math.PI * 0.46;
  ring2.rotation.y = -0.14;
  group.add(ring1, ring2);

  const stars = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const starMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfbbf24 : 0xf97316 })
    );
    starMesh.scale.set(1.2, 1.2, 0.45);
    starMesh.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.06, Math.sin(ang) * 0.42);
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

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 1.15, 0);
  root.add(pelvis);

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
  const tips = {
    bladeTipL: leftLeg.bladeTip, bladeMidL: leftLeg.bladeMid,
    bladeTipR: rightLeg.bladeTip, bladeMidR: rightLeg.bladeMid,
    shieldAura,
    stunAura,
    kneeSpikeMatR: rightLeg.kneeSpikeMat,
    edgeGlowMat: mats.edgeGlow
  };

  function setAscension(stage) {
    if (stage === 3) {
      mats.coatOuter.map = coatTex3; mats.coatOuter.needsUpdate = true;
      mats.sleeveOuter.map = sleeveTex3; mats.sleeveOuter.needsUpdate = true;
      mats.strap.color.setHex(0xc4d8f0);
      mats.coatInner.color.setHex(0x88e0ff);
      mats.ribbon.color.setHex(0xedf4fc);
      mats.blade.color.setHex(0x6be4f5);
      outlineMat.color.setHex(0x234675);
      coatPanels.forEach(c => { c.baseTilt = 0.36; c.panel.scale.set(1.15, 1.04, 1.15); });
    } else {
      mats.coatOuter.map = coatTex1; mats.coatOuter.needsUpdate = true;
      mats.sleeveOuter.map = sleeveTex1; mats.sleeveOuter.needsUpdate = true;
      mats.strap.color.setHex(0x10131c);
      mats.coatInner.color.setHex(0x2264f0);
      mats.ribbon.color.setHex(0x2264f0);
      mats.blade.color.setHex(0x1b376b);
      outlineMat.color.setHex(0x120e24);
      coatPanels.forEach(c => { c.baseTilt = 0.26; c.panel.scale.set(1, 1, 1); });
    }
  }

  function setDissolveEffect(ratio) {
    const r = Math.max(0, Math.min(1, ratio));
    Object.values(mats).forEach(m => {
      if (!m) return;
      if (r > 0.01) {
        m.transparent = true;
        m.opacity = Math.max(0.05, 1 - r * 0.92);
        if (m.emissive) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = r * 1.6;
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
  }

  function updateHair(t, flareOut, liftBack, waveSpeed, waveAmp) {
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
      if (tips.edgeGlowMat) {
        if (pTime >= 1.28 && pTime < 1.55) {
          const chargeRatio = (pTime - 1.28) / 0.27;
          tips.edgeGlowMat.color.setHex(0x00f0ff);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(0x00bfff);
            tips.edgeGlowMat.emissiveIntensity = 1.6 + chargeRatio * 3.8;
          }
        } else if (pTime >= 1.55 && pTime < 1.88) {
          tips.edgeGlowMat.color.setHex(0x38bdf8);
          if (tips.edgeGlowMat.emissive) {
            tips.edgeGlowMat.emissive.setHex(0x00f0ff);
            tips.edgeGlowMat.emissiveIntensity = 4.8;
          }
        } else {
          tips.edgeGlowMat.color.setHex(0x80f4ff);
          if (tips.edgeGlowMat.emissive) tips.edgeGlowMat.emissiveIntensity = 0;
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
        pelvis.position.set(0, 1.12 + Math.sin(subP * Math.PI) * 0.45, 0);
        pelvis.rotation.set(0.28, subP * Math.PI * 16, -0.24);
        bones.legR.rotation.set(-1.46, 0, 0.48);
        bones.legL.rotation.set(0.55, 0, -0.18);
        bones.armL.rotation.set(0.25, 0, -1.32);
        bones.armR.rotation.set(0.25, 0, 1.32);
        updateHair(t, 0.92, 0.78, 18, 0.10);
        updateCoatFluidity(t, 0.68, Math.cos(pelvis.rotation.y), -Math.sin(pelvis.rotation.y), 18, 0.18);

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
        const subP = (progress - 0.87) / 0.13;
        const ext = Math.min(1, subP / 0.25);

        pelvis.position.set(0, 1.24 + Math.sin(ext * Math.PI * 0.5) * 0.10, 0);
        pelvis.rotation.set(-0.24 * ext, -0.22 * ext, -0.46 * ext);

        torso.rotation.set(-0.34 * ext, 0.28 * ext, -0.36 * ext);
        head.rotation.set(0.36 * ext, -0.18 * ext, 0.62 * ext);

        bones.legL.rotation.set(0.18 * ext, -0.12 * ext, -1.62 * ext);
        bones.kneeL.rotation.x = 0.0;

        bones.legR.rotation.set(-0.14 * ext, 0.10 * ext, 0.44 * ext);
        bones.kneeR.rotation.x = 0.04;

        bones.armR.rotation.set(-0.95 * ext, 0.35 * ext, 0.82 * ext);
        bones.forearmR.rotation.set(-1.35 * ext, 0, -0.45 * ext);
        bones.armL.rotation.set(0.45 * ext, -0.25 * ext, -1.05 * ext);
        bones.forearmL.rotation.set(-0.35 * ext, 0, 0.35 * ext);

        updateHair(t, 0.96, 0.85, 15, 0.09);
        updateCoatFluidity(t, 0.52 * ext, -0.82, -0.58, 13, 0.15);
      }
    }
  }

  return { root, bones, tips, updateAnimation, setAscension, setDissolveEffect };
}