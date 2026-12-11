import * as THREE from 'three';
import { mulberry32 } from '../utils/noise.js';

function mergeGeometries(geometries) {
  let totalVerts = 0;
  let totalIndices = 0;
  let hasUv = true;
  let hasColor = true;

  for (const g of geometries) {
    const pos = g.attributes.position;
    if (!pos) continue;
    totalVerts += pos.count;
    if (g.index) {
      totalIndices += g.index.count;
    } else {
      totalIndices += pos.count;
    }
    if (!g.attributes.uv) hasUv = false;
    if (!g.attributes.color) hasColor = false;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geometries) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const col = g.attributes.color;
    const count = pos.count;

    positions.set(pos.array, vOffset * 3);
    if (norm) {
      normals.set(norm.array, vOffset * 3);
    }
    if (uvs && uv) {
      uvs.set(uv.array, vOffset * 2);
    }
    if (colors && col) {
      colors.set(col.array, vOffset * 3);
    }

    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i++) {
        indices[iOffset + i] = idx[i] + vOffset;
      }
      iOffset += idx.length;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }

    vOffset += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/**
 * Builds a tapered organic tube along a 3D CatmullRomCurve3 with vertex colors
 * darkening near the waterline and picking up a subtle rose bounce near the canopy.
 */
function buildTaperedStemGeometry(curve, tubularSegments, radialSegments, rBase, rTop, rand) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const vertCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  const wetColor = new THREE.Color(0x181c14);
  const barkLow = new THREE.Color(0x3a3425);
  const barkMid = new THREE.Color(0x5c4c36);
  const barkCanopyTint = new THREE.Color(0x633b3b);
  const tmpColor = new THREE.Color();

  let ptr = 0;
  let uvPtr = 0;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    // Flare slightly near water roots, slender in middle, gentle taper toward crown
    const rootFlare = Math.exp(-Math.max(0, P.y + 0.5) * 0.9) * 0.45;
    const radius = THREE.MathUtils.lerp(rBase, rTop, Math.pow(t, 0.85)) * (1 + rootFlare);

    // Height-based vertex color
    if (P.y < 0.75) {
      const k = THREE.MathUtils.clamp((P.y + 0.8) / 1.55, 0, 1);
      tmpColor.lerpColors(wetColor, barkLow, k);
    } else if (t < 0.75) {
      const k = THREE.MathUtils.clamp(t / 0.75, 0, 1);
      tmpColor.lerpColors(barkLow, barkMid, k);
    } else {
      const k = THREE.MathUtils.clamp((t - 0.75) / 0.25, 0, 1);
      tmpColor.lerpColors(barkMid, barkCanopyTint, k);
    }

    const barkJitter = 0.92 + rand() * 0.16;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      // Subtle bark flute unevenness
      const flute = 1.0 + 0.08 * Math.sin(v * 3.0 + t * 5.0);

      normal.x = cos * N.x + sin * B.x;
      normal.y = cos * N.y + sin * B.y;
      normal.z = cos * N.z + sin * B.z;
      normal.normalize();

      vertex.x = P.x + radius * flute * normal.x;
      vertex.y = P.y + radius * flute * normal.y;
      vertex.z = P.z + radius * flute * normal.z;

      positions[ptr] = vertex.x;
      positions[ptr + 1] = vertex.y;
      positions[ptr + 2] = vertex.z;

      normals[ptr] = normal.x;
      normals[ptr + 1] = normal.y;
      normals[ptr + 2] = normal.z;

      colors[ptr] = tmpColor.r * barkJitter;
      colors[ptr + 1] = tmpColor.g * barkJitter;
      colors[ptr + 2] = tmpColor.b * barkJitter;

      uvs[uvPtr] = j / radialSegments;
      uvs[uvPtr + 1] = t * 4.0;

      ptr += 3;
      uvPtr += 2;
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Creates a procedural feathery silk-tree / coral-blossom tuft texture
 * matching the wispy radiating pink fronds seen on the trees in the reference.
 */
export function createBlossomFrondTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.62;

  // Soft cloudy pink backing glow
  const baseGrad = ctx.createRadialGradient(cx, cy - 18, 12, cx, cy - 12, 108);
  baseGrad.addColorStop(0, 'rgba(235, 118, 144, 0.92)');
  baseGrad.addColorStop(0.55, 'rgba(204, 72, 105, 0.78)');
  baseGrad.addColorStop(0.85, 'rgba(164, 48, 82, 0.25)');
  baseGrad.addColorStop(1, 'rgba(140, 35, 65, 0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy - 14, 106, 0, Math.PI * 2);
  ctx.fill();

  // Radiating feathery coral/silk-blossom filaments
  const rand = mulberry32(4049);
  for (let i = 0; i < 165; i++) {
    const angle = -Math.PI * 1.08 + rand() * Math.PI * 1.16;
    const len = 48 + rand() * 76;
    const spread = (rand() - 0.5) * 28;
    const sx = cx + spread;
    const sy = cy + (rand() - 0.5) * 16;
    const ex = sx + Math.cos(angle) * len;
    const ey = sy + Math.sin(angle) * len * 0.92;
    const ctrlX = (sx + ex) * 0.5 + (rand() - 0.5) * 20;
    const ctrlY = (sy + ey) * 0.5 - rand() * 16;

    const grad = ctx.createLinearGradient(sx, sy, ex, ey);
    const bright = rand();
    grad.addColorStop(0, 'rgba(130, 30, 56, 0.85)');
    grad.addColorStop(0.45, bright > 0.4 ? 'rgba(224, 84, 118, 0.94)' : 'rgba(196, 56, 92, 0.9)');
    grad.addColorStop(1, bright > 0.55 ? 'rgba(255, 198, 212, 0.98)' : 'rgba(248, 152, 174, 0.95)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.6 + rand() * 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ctrlX, ctrlY, ex, ey);
    ctx.stroke();

    // Small blossom tip dot
    ctx.fillStyle = bright > 0.5 ? 'rgba(255, 215, 224, 0.95)' : 'rgba(246, 146, 170, 0.9)';
    ctx.beginPath();
    ctx.arc(ex, ey, 1.5 + rand() * 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Extra fluffy floret dots near crown
  for (let i = 0; i < 120; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.7) * 86;
    const x = cx + Math.cos(a) * r;
    const y = cy - 18 + Math.sin(a) * r * 0.72;
    const rad = 2.2 + rand() * 4.5;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(255, 184, 200, 0.75)' : 'rgba(218, 78, 112, 0.72)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createLilyPadTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  // Notched circle lily pad in mauve-crimson-bronze tones matching bottom-left of screenshot
  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  grad.addColorStop(0, '#5a2b34');
  grad.addColorStop(0.35, '#86424e');
  grad.addColorStop(0.82, '#9b5460');
  grad.addColorStop(0.96, '#713640');
  grad.addColorStop(1, 'rgba(90, 40, 48, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, 0.16, Math.PI * 2 - 0.16);
  ctx.closePath();
  ctx.fill();

  // Subtle radial veins
  ctx.strokeStyle = 'rgba(212, 134, 146, 0.24)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const a = 0.25 + (i / 15) * (Math.PI * 2 - 0.5);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(
      cx + Math.cos(a + 0.08) * r * 0.55,
      cy + Math.sin(a + 0.08) * r * 0.55,
      cx + Math.cos(a) * r * 0.92,
      cy + Math.sin(a) * r * 0.92
    );
    ctx.stroke();
  }

  // Slight rim highlight
  ctx.strokeStyle = 'rgba(232, 168, 178, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.96, 0.18, Math.PI * 2 - 0.18);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a single procedural strange blossoming tree archetype (geometry pair:
 * merged twisted multi-trunks + sculpted dome core + feathery coral-blossom fronds).
 */
export function buildBlossomTreeArchetype(seed, variant = 'grand') {
  const rand = mulberry32(seed);

  let height = 14.5;
  let canopyRadius = 8.4;
  let canopyThickness = 3.2;
  let stemCount = 10;
  let baseSpread = 1.25;

  if (variant === 'tall') {
    height = 17.5 + rand() * 3.5;
    canopyRadius = 7.4 + rand() * 1.8;
    canopyThickness = 2.9;
    stemCount = 9 + Math.floor(rand() * 4);
    baseSpread = 1.05;
  } else if (variant === 'wide') {
    height = 12.2 + rand() * 2.2;
    canopyRadius = 9.8 + rand() * 2.1;
    canopyThickness = 3.5;
    stemCount = 11 + Math.floor(rand() * 4);
    baseSpread = 1.45;
  } else if (variant === 'slender') {
    height = 11.0 + rand() * 2.5;
    canopyRadius = 5.4 + rand() * 1.5;
    canopyThickness = 2.4;
    stemCount = 6 + Math.floor(rand() * 3);
    baseSpread = 0.8;
  } else {
    height = 14.0 + rand() * 2.5;
    canopyRadius = 8.2 + rand() * 1.8;
    canopyThickness = 3.2;
    stemCount = 10 + Math.floor(rand() * 3);
    baseSpread = 1.25;
  }

  const trunkGeos = [];
  const branchTips = [];
  const twistDir = rand() > 0.5 ? 1 : -1;

  // Build intertwined sinuous mangrove-like stem bundle
  for (let s = 0; s < stemCount; s++) {
    const baseAngle = (s / stemCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const isInner = s < Math.max(2, Math.floor(stemCount * 0.28));
    const r0 = isInner ? rand() * baseSpread * 0.45 : baseSpread * (0.5 + rand() * 0.55);

    const x0 = Math.cos(baseAngle) * r0;
    const z0 = Math.sin(baseAngle) * r0;

    // Midpoint weaves tightly inward/around, creating that bundled silhouette
    const midAngle = baseAngle + twistDir * (0.28 + rand() * 0.55);
    const midR = isInner ? 0.25 + rand() * 0.45 : baseSpread * (0.42 + rand() * 0.55);
    const x1 = Math.cos(midAngle) * midR;
    const z1 = Math.sin(midAngle) * midR;

    // Upper-mid point begins graceful outward flare
    const flareAngle = baseAngle + twistDir * (0.12 + rand() * 0.35);
    const flareR = isInner
      ? canopyRadius * (0.15 + rand() * 0.22)
      : canopyRadius * (0.36 + rand() * 0.28);
    const x2 = Math.cos(flareAngle) * flareR;
    const z2 = Math.sin(flareAngle) * flareR;

    // Crown attachment point under umbrella canopy
    const tipR = isInner
      ? canopyRadius * (0.12 + rand() * 0.28)
      : canopyRadius * (0.58 + rand() * 0.34);
    const tipAngle = flareAngle + (rand() - 0.5) * 0.28;
    const tipY = height - canopyThickness * (0.38 + (tipR / canopyRadius) * 0.38) + (rand() - 0.5) * 0.6;
    const x3 = Math.cos(tipAngle) * tipR;
    const z3 = Math.sin(tipAngle) * tipR;

    const pts = [
      new THREE.Vector3(x0 * 1.15, -1.6, z0 * 1.15),
      new THREE.Vector3(x0, 0.3 + rand() * 0.4, z0),
      new THREE.Vector3(x1, height * (0.32 + rand() * 0.1), z1),
      new THREE.Vector3(x2, height * (0.68 + rand() * 0.08), z2),
      new THREE.Vector3(x3, tipY, z3)
    ];

    const curve = new THREE.CatmullRomCurve3(pts);
    const rBase = isInner ? 0.24 + rand() * 0.12 : 0.16 + rand() * 0.1;
    const rTop = 0.055 + rand() * 0.04;

    trunkGeos.push(buildTaperedStemGeometry(curve, 14, 6, rBase, rTop, rand));
    branchTips.push(new THREE.Vector3(x3, tipY, z3));

    // Add 1-2 delicate forked upper sub-branches supporting outer canopy fringes
    const subCount = isInner ? 1 : 2;
    for (let b = 0; b < subCount; b++) {
      const startT = 0.64 + rand() * 0.18;
      const startPt = curve.getPointAt(startT);
      const subAngle = tipAngle + (b === 0 ? 0.38 : -0.38) + (rand() - 0.5) * 0.3;
      const subR = canopyRadius * (0.66 + rand() * 0.3);
      const subY = height - canopyThickness * (0.35 + rand() * 0.35);
      const midPt = startPt
        .clone()
        .lerp(new THREE.Vector3(Math.cos(subAngle) * subR, subY, Math.sin(subAngle) * subR), 0.5);
      midPt.y += 0.4 + rand() * 0.5;

      const endPt = new THREE.Vector3(Math.cos(subAngle) * subR, subY, Math.sin(subAngle) * subR);
      const subCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
      trunkGeos.push(buildTaperedStemGeometry(subCurve, 7, 5, rTop * 1.15, 0.035, rand));
      branchTips.push(endPt);
    }
  }

  const trunkGeometry = mergeGeometries(trunkGeos);

  // Build sculpted undulating blossom canopy cushions (volumetric dome core)
  const coreGeos = [];
  const deepUnderColor = new THREE.Color(0x4c1426);
  const midRoseColor = new THREE.Color(0xc53c5f);
  const topCoralColor = new THREE.Color(0xf58ea5);
  const crownHighlight = new THREE.Color(0xffc3cf);

  function createBlossomCushion(cx, cy, cz, rx, ry, rz, detail = 2) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const phase = rand() * 10;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);

      // Flatten bottom into umbrella arch, puff crown slightly
      if (y < 0) {
        y *= 0.42;
      } else {
        y = Math.pow(y, 0.82);
      }

      // Organic cloud billows
      const billow =
        1.0 +
        0.16 * Math.sin(x * 3.4 + phase) * Math.cos(z * 3.1 - phase) +
        0.1 * Math.sin((x + z) * 6.2 + y * 4.0);

      const wx = cx + x * rx * billow;
      const wy = cy + y * ry * billow;
      const wz = cz + z * rz * billow;

      pos.setXYZ(i, wx, wy, wz);

      // Rich painterly vertical + directional sunlight color gradient
      const hNorm = THREE.MathUtils.clamp((y + 0.45) / 1.45, 0, 1);
      const sunFacing = THREE.MathUtils.clamp((-x * 0.55 - z * 0.55 + y * 0.8 + 0.4) * 0.65, 0, 1);

      if (hNorm < 0.42) {
        c.lerpColors(deepUnderColor, midRoseColor, hNorm / 0.42);
      } else {
        c.lerpColors(midRoseColor, topCoralColor, (hNorm - 0.42) / 0.58);
      }
      c.lerp(crownHighlight, sunFacing * hNorm * 0.48);

      cols[i * 3 + 0] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // Main central umbrella dome
  coreGeos.push(
    createBlossomCushion(0, height - canopyThickness * 0.12, 0, canopyRadius * 0.82, canopyThickness * 0.85, canopyRadius * 0.82, 2)
  );

  // Secondary billowing canopy lobes around the perimeter for an organic layered crown
  const lobeCount = 7 + Math.floor(rand() * 4);
  for (let l = 0; l < lobeCount; l++) {
    const a = (l / lobeCount) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const dist = canopyRadius * (0.48 + rand() * 0.3);
    const lx = Math.cos(a) * dist;
    const lz = Math.sin(a) * dist;
    const ly = height - canopyThickness * (0.28 + rand() * 0.25);
    const lr = canopyRadius * (0.34 + rand() * 0.16);
    const lh = canopyThickness * (0.48 + rand() * 0.24);
    coreGeos.push(createBlossomCushion(lx, ly, lz, lr, lh, lr * (0.85 + rand() * 0.3), 1));
  }

  const canopyCoreGeometry = mergeGeometries(coreGeos);

  // Build feathery radial coral-blossom frond cards distributed across the umbrella dome & tips
  const frondGeos = [];
  const frondTotal = Math.floor(95 + canopyRadius * 11);
  const upVec = new THREE.Vector3(0, 1, 0);
  const dummy = new THREE.Object3D();

  for (let f = 0; f < frondTotal; f++) {
    let fx, fy, fz;
    if (f < branchTips.length) {
      const tip = branchTips[f];
      fx = tip.x;
      fy = tip.y + 0.45;
      fz = tip.z;
    } else {
      const a = rand() * Math.PI * 2;
      const radial = Math.pow(rand(), 0.58) * canopyRadius * 1.04;
      const normR = radial / (canopyRadius * 1.04);
      fx = Math.cos(a) * radial;
      fz = Math.sin(a) * radial;
      // Dome profile: highest in center, curving softly downward toward umbrella rim
      const domeY = Math.cos(normR * Math.PI * 0.48) * canopyThickness * 0.92;
      fy = height - canopyThickness * 0.38 + domeY + (rand() - 0.5) * 0.9;
    }

    const cardW = 1.9 + rand() * 1.8;
    const cardH = 1.65 + rand() * 1.5;

    // Crossed twin quads for lush volume from every camera angle
    for (let k = 0; k < 2; k++) {
      const q = new THREE.PlaneGeometry(cardW, cardH);

      // Tilt card outward along umbrella normal
      const outDir = new THREE.Vector3(fx, (fy - (height - canopyThickness)) * 1.8 + 1.2, fz).normalize();
      dummy.position.set(fx, fy, fz);
      dummy.quaternion.setFromUnitVectors(upVec, outDir);
      dummy.rotateY(k * (Math.PI * 0.5) + rand() * Math.PI);
      dummy.rotateX((rand() - 0.5) * 0.55);
      dummy.updateMatrix();
      q.applyMatrix4(dummy.matrix);

      // Painterly color variation per tuft
      const hFactor = THREE.MathUtils.clamp((fy - (height - canopyThickness * 0.9)) / (canopyThickness * 1.45), 0, 1);
      const sunFactor = THREE.MathUtils.clamp((-fx * 0.08 - fz * 0.08 + 0.5), 0, 1);
      const col = new THREE.Color().lerpColors(
        new THREE.Color(0x8a2843),
        new THREE.Color(0xff9eb4),
        THREE.MathUtils.clamp(hFactor * 0.72 + sunFactor * 0.35 + (rand() - 0.5) * 0.14, 0, 1)
      );

      const pCount = q.attributes.position.count;
      const cArr = new Float32Array(pCount * 3);
      for (let vi = 0; vi < pCount; vi++) {
        // Slightly brighter top vertices of each frond card
        const tipBoost = vi < 2 ? 1.12 : 0.78;
        cArr[vi * 3 + 0] = Math.min(1, col.r * tipBoost);
        cArr[vi * 3 + 1] = Math.min(1, col.g * tipBoost);
        cArr[vi * 3 + 2] = Math.min(1, col.b * tipBoost);
      }
      q.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
      frondGeos.push(q);
    }
  }

  const frondGeometry = mergeGeometries(frondGeos);

  return {
    trunkGeometry,
    canopyCoreGeometry,
    frondGeometry,
    collisionRadius: baseSpread * 1.15,
    height,
    canopyRadius
  };
}
