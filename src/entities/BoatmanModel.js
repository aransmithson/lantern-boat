import * as THREE from 'three';

function createRobeClothTexture(baseHex = '#bf2c15', foldHex = '#6e1308', highlightHex = '#dc4c24') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Painterly vertical cloth drapery shading bands
  for (let x = 0; x < size; x++) {
    const wave =
      Math.sin((x / size) * Math.PI * 12) * 0.5 +
      Math.sin((x / size) * Math.PI * 26 + 1.2) * 0.28 +
      Math.cos((x / size) * Math.PI * 6 - 0.5) * 0.22;
    if (wave > 0) {
      ctx.fillStyle = highlightHex;
      ctx.globalAlpha = wave * 0.22;
    } else {
      ctx.fillStyle = foldHex;
      ctx.globalAlpha = -wave * 0.36;
    }
    ctx.fillRect(x, 0, 1, size);
  }

  // Fine woven linen cross-hatch grain
  ctx.globalAlpha = 0.08;
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? '#2b0603' : '#ff8c61';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? '#2b0603' : '#ff9970';
    ctx.fillRect(x, 0, 1, size);
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createNonLaTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#c9b078';
  ctx.fillRect(0, 0, size, size);

  // Palm-leaf radial strip lines (along U)
  for (let x = 0; x < size; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(92, 68, 34, 0.26)' : 'rgba(242, 224, 176, 0.22)';
    ctx.fillRect(x, 0, 2, size);
  }

  // Concentric bamboo hoop rings (along V)
  for (let y = 18; y < size; y += 28) {
    ctx.fillStyle = 'rgba(104, 76, 38, 0.42)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(245, 228, 180, 0.28)';
    ctx.fillRect(0, y + 3, size, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Builds a pleated flowing lower robe skirt with organic cloth folds
 * and vertex-color ambient occlusion in the fold troughs.
 */
function buildPleatedSkirtGeometry() {
  const radialSegs = 32;
  const heightSegs = 12;
  const height = 0.78;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = waist (top), 1 = hem (bottom)
    const y = -v * height;

    // Natural hip curve flaring softly toward the ankles
    const baseRx = THREE.MathUtils.lerp(0.185, 0.34, Math.pow(v, 0.82)) + Math.sin(v * Math.PI) * 0.025;
    const baseRz = THREE.MathUtils.lerp(0.145, 0.30, Math.pow(v, 0.85)) + Math.sin(v * Math.PI) * 0.02;

    // Folds deepen gradually toward the bottom hem
    const pleatAmp = 0.008 + Math.pow(v, 1.25) * 0.036;

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;

      const pleat =
        Math.sin(theta * 9 + v * 0.7) * 0.55 +
        Math.sin(theta * 5 - v * 0.4 + 1.1) * 0.3 +
        Math.cos(theta * 14 + 0.5) * 0.15;

      // Slight stride bulge near left-front & right-back feet
      const strideOffsetZ = v > 0.35 ? Math.sin(theta) * 0.025 * (v - 0.35) : 0;

      const rx = baseRx + pleat * pleatAmp;
      const rz = baseRz + pleat * pleatAmp;
      const x = Math.cos(theta) * rx;
      const z = Math.sin(theta) * rz + strideOffsetZ;

      positions.push(x, y, z);
      uvs.push(u * 2.0, v * 1.4);

      // Subtle dark shading inside cloth creases + slight damp darkening near hem
      const shade = 0.78 + pleat * 0.16 - v * 0.14;
      colors.push(shade, shade * 0.96, shade * 0.94);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * (radialSegs + 1) + ix;
      const b = (iy + 1) * (radialSegs + 1) + ix;
      const c = (iy + 1) * (radialSegs + 1) + (ix + 1);
      const d = iy * (radialSegs + 1) + (ix + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an anatomically contoured human torso (defined waist, chest, lats, trapezius).
 */
function buildSculptedTorsoGeometry() {
  const radialSegs = 24;
  const heightSegs = 12;
  const height = 0.58;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = waist, 1 = neck base
    const y = v * height;

    // Anatomical width (X) and depth (Z) profile from waist -> ribcage -> broad shoulders -> trapezius
    let rx, rz, zShift = 0;
    if (v < 0.78) {
      const t = v / 0.78;
      rx = THREE.MathUtils.lerp(0.165, 0.245, Math.pow(t, 0.75));
      rz = THREE.MathUtils.lerp(0.125, 0.155, Math.sin(t * Math.PI * 0.75));
      zShift = -Math.sin(t * Math.PI) * 0.015; // subtle proud chest / natural spine curve
    } else {
      const t = (v - 0.78) / 0.22;
      rx = THREE.MathUtils.lerp(0.245, 0.072, Math.pow(t, 1.15));
      rz = THREE.MathUtils.lerp(0.145, 0.068, Math.pow(t, 1.15));
    }

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle chest/back flattening and shoulder rounding
      const chestShape = sinT < 0 ? 1.0 + 0.06 * Math.pow(-sinT, 2) * Math.sin(v * Math.PI) : 1.0;
      const backSpine = sinT > 0.6 ? 1.0 - 0.05 * (sinT - 0.6) : 1.0;

      const x = cosT * rx;
      const z = sinT * rz * chestShape * backSpine + zShift;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * (radialSegs + 1) + ix;
      const b = (iy + 1) * (radialSegs + 1) + ix;
      const c = (iy + 1) * (radialSegs + 1) + (ix + 1);
      const d = iy * (radialSegs + 1) + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the iconic asymmetric diagonal crimson monk robe (kasaya)
 * draped over the left shoulder, sweeping diagonally across chest & back,
 * leaving the right shoulder subtly exposed like the reference screenshot.
 */
function buildKasayaDrapeGeometry() {
  const radialSegs = 28;
  const heightSegs = 12;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs; // 0 = waist, 1 = upper drape edge

    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta); // -1 = left shoulder, +1 = right shoulder
      const sinT = Math.sin(theta);

      // Asymmetric diagonal top neckline: high over left shoulder (cosT < 0), dipping under right arm (cosT > 0)
      const topY = THREE.MathUtils.lerp(0.31, 0.565, THREE.MathUtils.clamp((1 - cosT) * 0.52, 0, 1));
      const y = THREE.MathUtils.lerp(0.01, topY, v);
      const normY = y / 0.58;

      let rx, rz;
      if (normY < 0.8) {
        const t = normY / 0.8;
        rx = THREE.MathUtils.lerp(0.18, 0.265, Math.pow(t, 0.72));
        rz = THREE.MathUtils.lerp(0.14, 0.175, Math.sin(t * Math.PI * 0.75));
      } else {
        const t = (normY - 0.8) / 0.2;
        rx = THREE.MathUtils.lerp(0.265, 0.12, Math.pow(t, 1.1));
        rz = THREE.MathUtils.lerp(0.165, 0.11, Math.pow(t, 1.1));
      }

      // Diagonal cloth drapery folds sweeping from left shoulder to right hip
      const foldPhase = theta * 3.5 + normY * 9.5;
      const fold = Math.sin(foldPhase) * 0.014 + Math.sin(foldPhase * 2.1) * 0.006;

      // Thicker rolled collar lip along the diagonal upper edge
      const collarLip = v > 0.85 ? Math.sin(((v - 0.85) / 0.15) * Math.PI) * 0.022 : 0;

      const x = cosT * (rx + fold + collarLip);
      const z = sinT * (rz + fold + collarLip);

      positions.push(x, y, z);
      uvs.push(u * 1.5, v);

      const shade = 0.86 + fold * 8.0 + collarLip * 4.0;
      colors.push(shade, shade * 0.95, shade * 0.93);
    }
  }

  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * (radialSegs + 1) + ix;
      const b = (iy + 1) * (radialSegs + 1) + ix;
      const c = (iy + 1) * (radialSegs + 1) + (ix + 1);
      const d = iy * (radialSegs + 1) + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flowing curved back mantle / shoulder cape panel that hangs gracefully
 * from the left shoulder down across the back (key silhouette detail from the 3/4 rear camera!).
 */
function buildBackDrapeGeometry() {
  const segW = 10;
  const segH = 12;
  const width = 0.44;
  const length = 0.72;

  const geo = new THREE.PlaneGeometry(width, length, segW, segH);
  // Shift pivot to top shoulder edge
  geo.translate(0, -length * 0.5, 0);

  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // 0 at top -> -length at bottom
    const v = -y / length; // 0 .. 1
    const nx = x / (width * 0.5); // -1 .. +1

    // Flare slightly wider toward bottom and curve gently around the back
    const flare = 1.0 + v * 0.28;
    const pleatZ = Math.sin(nx * Math.PI * 3.5 + v * 1.2) * (0.012 + v * 0.022);
    const wrapZ = (1 - nx * nx) * 0.075 + v * 0.08 + pleatZ;

    pos.setXYZ(i, x * flare, y, wrapZ);

    const shade = 0.82 + pleatZ * 6.0 - v * 0.12;
    cols[i * 3 + 0] = shade;
    cols[i * 3 + 1] = shade * 0.94;
    cols[i * 3 + 2] = shade * 0.92;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted anatomical human head (cranium, tapered jaw, chin, cheekbones,
 * subtle brow ridge & nose bridge, ears, and shaved-monk crown shading).
 */
function buildSculptedHeadGroup(skinMat, browMat) {
  const headGroup = new THREE.Group();

  // Smoothly tapered neck with trapezius flair at base
  const neckGeo = new THREE.CylinderGeometry(0.052, 0.072, 0.13, 12);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.025, 0.005);
  neck.castShadow = true;
  headGroup.add(neck);

  // Deformed high-res cranium + jawline
  const skullGeo = new THREE.SphereGeometry(0.118, 22, 18);
  const pos = skullGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i); // -Z is forward (facing bow!)

    // Elongate vertically slightly and narrow temples
    x *= 0.88;
    y *= 1.12;
    z *= 0.98;

    // Taper lower jaw & sculpt chin (-Z forward)
    if (y < 0) {
      const jawT = Math.min(1, -y / 0.13);
      x *= 1.0 - jawT * 0.34;
      if (z < 0) {
        // Gentle chin projection forward
        z -= Math.pow(jawT, 1.4) * 0.016 * Math.max(0, 1 - Math.abs(x) * 9);
      } else {
        // Tuck underside of skull cleanly into neck
        z *= 1.0 - jawT * 0.32;
      }
    }

    // Subtle cheekbones & brow ridge on front face (z < 0)
    if (z < -0.04) {
      const browBand = Math.exp(-Math.pow((y - 0.028) * 32, 2));
      const cheekBand = Math.exp(-Math.pow((y + 0.018) * 28, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.052) * 26, 2));
      const eyeSocket = Math.exp(-Math.pow((y - 0.008) * 42, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.036) * 36, 2));
      z -= browBand * 0.008 + cheekBand * 0.009 - eyeSocket * 0.009;
    }

    pos.setXYZ(i, x, y, z);

    // Subtle monastic shaved-scalp stubble tone across upper-back crown
    const isScalp = y > 0.035 && (z > -0.055 || y > 0.072);
    const shade = isScalp ? 0.82 : 1.0;
    cols[i * 3 + 0] = shade;
    cols[i * 3 + 1] = shade * (isScalp ? 0.96 : 1.0);
    cols[i * 3 + 2] = shade * (isScalp ? 0.96 : 1.0);
  }

  skullGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  skullGeo.computeVertexNormals();

  const headMat = skinMat.clone();
  headMat.vertexColors = true;
  const skull = new THREE.Mesh(skullGeo, headMat);
  skull.position.set(0, 0.165, -0.005);
  skull.castShadow = true;
  headGroup.add(skull);

  // Sculpted nose bridge
  const noseGeo = new THREE.ConeGeometry(0.016, 0.045, 7);
  noseGeo.rotateX(-Math.PI * 0.42);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.position.set(0, 0.152, -0.112);
  headGroup.add(nose);

  // Subtle serene brow lines & quiet meditative eyelids
  for (const s of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.006, 0.008), browMat);
    brow.position.set(s * 0.036, 0.188, -0.102);
    brow.rotation.z = -s * 0.08;
    brow.rotation.y = -s * 0.24;
    headGroup.add(brow);

    const eyelid = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.004, 0.006), browMat);
    eyelid.position.set(s * 0.035, 0.17, -0.102);
    eyelid.rotation.y = -s * 0.24;
    headGroup.add(eyelid);

    // Sculpted ears
    const earGeo = new THREE.SphereGeometry(0.024, 8, 8);
    earGeo.scale(0.45, 1.15, 0.72);
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(s * 0.102, 0.162, 0.008);
    ear.rotation.y = s * 0.2;
    headGroup.add(ear);
  }

  return headGroup;
}

/**
 * Builds a traditional Vietnamese conical hat (Nón Lá) with woven bamboo ribs,
 * rim hoop, and crimson silk chin cord.
 */
export function createDetailedNonLaHat(withStrap = false) {
  const hatGroup = new THREE.Group();
  const tex = createNonLaTexture();

  const coneGeo = new THREE.ConeGeometry(0.355, 0.23, 28, 3, true);
  const coneMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xd8c28c,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.y = 0.115;
  cone.castShadow = true;
  hatGroup.add(cone);

  // Woven dark bamboo edge rim
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.354, 0.011, 6, 28),
    new THREE.MeshStandardMaterial({ color: 0x6c512c, roughness: 0.9 })
  );
  rim.rotation.x = Math.PI / 2;
  hatGroup.add(rim);

  // Pointed bamboo tip cap
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.028, 0.032, 10),
    new THREE.MeshStandardMaterial({ color: 0x7b5c32, roughness: 0.85 })
  );
  tip.position.y = 0.232;
  hatGroup.add(tip);

  // Crimson silk chin strap when worn
  if (withStrap) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.11, 0.04, -0.01),
      new THREE.Vector3(-0.08, -0.09, -0.06),
      new THREE.Vector3(0.0, -0.155, -0.085),
      new THREE.Vector3(0.08, -0.09, -0.06),
      new THREE.Vector3(0.11, 0.04, -0.01)
    ]);
    const strap = new THREE.Mesh(
      new THREE.TubeGeometry(strapCurve, 16, 0.005, 5, false),
      new THREE.MeshStandardMaterial({ color: 0xaa2414, roughness: 0.75 })
    );
    hatGroup.add(strap);
  }

  return hatGroup;
}

/**
 * Builds an articulated gripping hand (palm + wrapped fingers + thumb)
 * centered so its grip cavity wraps cleanly around the bamboo pole along +Y.
 */
function buildGrippingHand(skinMat, isLeft) {
  const handGroup = new THREE.Group();
  const s = isLeft ? -1 : 1;

  // Palm pad resting against one side of the pole
  const palmGeo = new THREE.BoxGeometry(0.062, 0.072, 0.03);
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(s * 0.022, 0, 0.022);
  palm.castShadow = true;
  handGroup.add(palm);

  // Curled fingers wrapping cleanly around the bamboo shaft
  for (let f = 0; f < 4; f++) {
    const fy = -0.026 + f * 0.0175;
    const fingerCurve = new THREE.TorusGeometry(0.036, 0.0095, 6, 10, Math.PI * 1.15);
    const finger = new THREE.Mesh(fingerCurve, skinMat);
    finger.rotation.x = Math.PI / 2;
    finger.rotation.z = isLeft ? -0.35 : Math.PI - 0.8;
    finger.position.set(0, fy, 0);
    handGroup.add(finger);
  }

  // Opposing thumb bracing along upper side of the pole
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.036, 4, 6), skinMat);
  thumb.position.set(-s * 0.024, 0.03, -0.016);
  thumb.rotation.z = s * 0.55;
  thumb.rotation.x = 0.45;
  handGroup.add(thumb);

  return handGroup;
}

/**
 * Builds a sculpted tapered arm assembly with smooth shoulder cap,
 * optional draped wide crimson sleeve, elbow joint, tapered forearm, and gripping hand.
 */
function buildArticulatedArm(upperLen, forearmLen, isLeft, skinMat, robeMat) {
  const shoulderCap = new THREE.Mesh(
    new THREE.SphereGeometry(isLeft ? 0.078 : 0.066, 12, 10),
    isLeft ? robeMat : skinMat
  );
  shoulderCap.castShadow = true;

  // Upper arm: wide draped crimson sleeve on left arm, sculpted bronze bicep on right arm
  let upper;
  if (isLeft) {
    const sleeveGroup = new THREE.Group();
    // Tapered loose cloth sleeve flaring slightly at the cuff
    const sleeveGeo = new THREE.CylinderGeometry(0.072, 0.088, upperLen * 0.92, 12, 1, false);
    const sleeve = new THREE.Mesh(sleeveGeo, robeMat);
    sleeve.position.y = upperLen * 0.03;
    sleeve.castShadow = true;
    // Inner arm showing through cuff
    const innerArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.042, upperLen, 10),
      skinMat
    );
    sleeveGroup.add(sleeve, innerArm);
    upper = sleeveGroup;
  } else {
    // Anatomically tapered bare bicep/tricep
    const upperGeo = new THREE.CylinderGeometry(0.044, 0.058, upperLen, 12);
    upper = new THREE.Mesh(upperGeo, skinMat);
    upper.castShadow = true;
  }

  // Smooth elbow joint cap
  const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), skinMat);
  elbowCap.castShadow = true;

  // Tapered anatomical forearm (wider near elbow, slender toward wrist)
  // Note: orientLimbSegment maps +Y from elbow -> hand, so bottom (-Y) is elbow, top (+Y) is wrist!
  const lowerGeo = new THREE.CylinderGeometry(0.031, 0.045, forearmLen, 12);
  const lower = new THREE.Mesh(lowerGeo, skinMat);
  lower.castShadow = true;

  // Wrist joint
  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.031, 8, 8), skinMat);

  // Sculpted gripping hand
  const hand = buildGrippingHand(skinMat, isLeft);

  return { shoulderCap, upper, elbowCap, lower, wrist, hand };
}

/**
 * Builds sandaled bare feet grounded on the sampan floorboards.
 */
function buildSandaledFoot(skinMat, sandalMat) {
  const group = new THREE.Group();

  // Woven straw/wooden sandal sole
  const soleGeo = new THREE.BoxGeometry(0.092, 0.018, 0.215);
  const sole = new THREE.Mesh(soleGeo, sandalMat);
  sole.position.set(0, 0.009, 0);
  sole.castShadow = true;
  group.add(sole);

  // Sculpted foot arch
  const footGeo = new THREE.CapsuleGeometry(0.036, 0.11, 6, 10);
  footGeo.rotateX(Math.PI / 2);
  const foot = new THREE.Mesh(footGeo, skinMat);
  foot.scale.set(1.05, 0.72, 1.0);
  foot.position.set(0, 0.036, -0.01);
  group.add(foot);

  // Ankle emerging slightly under robe hem
  const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.12, 10), skinMat);
  ankle.position.set(0, 0.09, 0.045);
  group.add(ankle);

  // Simple cloth sandal strap
  const strap = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.007, 5, 10, Math.PI),
    sandalMat
  );
  strap.position.set(0, 0.025, -0.02);
  group.add(strap);

  return group;
}

/**
 * Constructs the complete sculpted Vietnamese boatman rig and attaches it to characterRoot.
 * Returns handles to all articulated bone groups & dynamic cloth panels for animation.
 */
export function createSculptedBoatman(characterRoot, upperArmLen, forearmLen) {
  const robeTex = createRobeClothTexture('#c22d15', '#681106', '#e05126');
  const deepRobeTex = createRobeClothTexture('#8f1c0c', '#4a0b04', '#b52b16');

  const robePrimaryMat = new THREE.MeshStandardMaterial({
    map: robeTex,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.02,
    emissive: new THREE.Color(0x360803),
    emissiveIntensity: 0.34,
    side: THREE.DoubleSide
  });

  const robeFlatMat = new THREE.MeshStandardMaterial({
    map: robeTex,
    roughness: 0.84,
    metalness: 0.02,
    emissive: new THREE.Color(0x360803),
    emissiveIntensity: 0.34,
    side: THREE.DoubleSide
  });

  const robeDeepMat = new THREE.MeshStandardMaterial({
    map: deepRobeTex,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    emissive: new THREE.Color(0x240502),
    emissiveIntensity: 0.25,
    side: THREE.DoubleSide
  });

  const sashMat = new THREE.MeshStandardMaterial({
    color: 0x7b1709,
    roughness: 0.86,
    metalness: 0.02,
    emissive: new THREE.Color(0x220502),
    emissiveIntensity: 0.25
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x8a563b,
    roughness: 0.68,
    metalness: 0.04
  });

  const browMat = new THREE.MeshStandardMaterial({
    color: 0x2b1911,
    roughness: 0.9
  });

  const sandalMat = new THREE.MeshStandardMaterial({
    color: 0x785c3a,
    roughness: 0.92
  });

  const beadMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f12,
    roughness: 0.38,
    metalness: 0.14
  });

  // Grounded sandaled feet in a balanced traditional punt stance
  const leftFoot = buildSandaledFoot(skinMat, sandalMat);
  leftFoot.position.set(-0.145, 0.0, -0.08);
  leftFoot.rotation.y = 0.18;
  const rightFoot = buildSandaledFoot(skinMat, sandalMat);
  rightFoot.position.set(0.145, 0.0, 0.12);
  rightFoot.rotation.y = -0.24;
  characterRoot.add(leftFoot, rightFoot);

  // Pelvis & sculpted pleated lower robe
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.74, 0);
  characterRoot.add(pelvisGroup);

  const lowerRobeMesh = new THREE.Mesh(buildPleatedSkirtGeometry(), robeDeepMat);
  lowerRobeMesh.position.y = 0.04;
  lowerRobeMesh.castShadow = true;
  lowerRobeMesh.receiveShadow = true;
  pelvisGroup.add(lowerRobeMesh);

  // Upper Torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.02, 0);
  pelvisGroup.add(torsoGroup);

  // Anatomical chest/shoulders base (skin visible gracefully on right shoulder)
  const bodyCore = new THREE.Mesh(buildSculptedTorsoGeometry(), skinMat);
  bodyCore.castShadow = true;
  bodyCore.receiveShadow = true;
  torsoGroup.add(bodyCore);

  // Layered asymmetric crimson monk kasaya drape over torso & left shoulder
  const kasayaMesh = new THREE.Mesh(buildKasayaDrapeGeometry(), robePrimaryMat);
  kasayaMesh.castShadow = true;
  kasayaMesh.receiveShadow = true;
  torsoGroup.add(kasayaMesh);

  // Draped folded shoulder cloth roll over the left collarbone/shoulder
  const shoulderRoll = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.036, 8, 18, Math.PI * 1.15),
    robeFlatMat
  );
  shoulderRoll.position.set(-0.13, 0.49, 0.0);
  shoulderRoll.rotation.y = Math.PI * 0.5;
  shoulderRoll.rotation.z = -0.25;
  shoulderRoll.castShadow = true;
  torsoGroup.add(shoulderRoll);

  // Flowing rear shoulder cape / back drape (sways dynamically with movement & wind!)
  const backDrapeGroup = new THREE.Group();
  backDrapeGroup.position.set(-0.04, 0.52, 0.13);
  torsoGroup.add(backDrapeGroup);

  const backDrapeMesh = new THREE.Mesh(buildBackDrapeGeometry(), robePrimaryMat);
  backDrapeMesh.castShadow = true;
  backDrapeGroup.add(backDrapeMesh);

  // Layered wrapped waist sash + hip knot + two swaying sash tails
  const sashBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.188, 0.195, 0.095, 22),
    sashMat
  );
  sashBand.scale.set(1.03, 1.0, 0.82);
  sashBand.position.y = 0.05;
  torsoGroup.add(sashBand);

  const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), sashMat);
  sashKnot.scale.set(1.1, 0.85, 0.85);
  sashKnot.position.set(-0.17, 0.045, -0.05);
  torsoGroup.add(sashKnot);

  const sashTailGroup = new THREE.Group();
  sashTailGroup.position.set(-0.175, 0.03, -0.05);
  torsoGroup.add(sashTailGroup);

  const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 0.012), sashMat);
  tail1.position.set(-0.015, -0.18, 0.0);
  tail1.rotation.z = -0.08;
  const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.28, 0.012), sashMat);
  tail2.position.set(0.02, -0.14, 0.016);
  tail2.rotation.z = 0.11;
  sashTailGroup.add(tail1, tail2);

  // Wooden prayer beads (tràng hạt) draped around neck & upper chest
  const beadCount = 24;
  const beadGeo = new THREE.SphereGeometry(0.011, 7, 6);
  for (let i = 0; i < beadCount; i++) {
    const t = (i / beadCount) * Math.PI * 2;
    const bx = Math.sin(t) * 0.105;
    const bz = -Math.cos(t) * 0.125 - 0.025;
    const by = 0.54 - Math.pow(Math.max(0, Math.cos(t)), 1.2) * 0.17;
    const bead = new THREE.Mesh(beadGeo, beadMat);
    bead.position.set(bx, by, bz);
    torsoGroup.add(bead);
  }

  // Sculpted Head & Neck
  const headGroup = buildSculptedHeadGroup(skinMat, browMat);
  headGroup.position.set(0, 0.56, 0);
  torsoGroup.add(headGroup);

  // Traditional Vietnamese Nón Lá conical hat (permanently worn)
  const wornHat = createDetailedNonLaHat(true);
  wornHat.position.set(0, 0.235, -0.005);
  wornHat.visible = true;
  headGroup.add(wornHat);

  // Shoulder anchor sockets attached to torsoGroup
  const leftShoulderAnchor = new THREE.Object3D();
  leftShoulderAnchor.position.set(-0.235, 0.465, 0.0);
  torsoGroup.add(leftShoulderAnchor);

  const rightShoulderAnchor = new THREE.Object3D();
  rightShoulderAnchor.position.set(0.23, 0.465, 0.0);
  torsoGroup.add(rightShoulderAnchor);

  // Articulated sculpted arms with shoulder caps, elbow joints, sleeve, and gripping hands
  const leftArm = buildArticulatedArm(upperArmLen, forearmLen, true, skinMat, robeFlatMat);
  const rightArm = buildArticulatedArm(upperArmLen, forearmLen, false, skinMat, robeFlatMat);

  for (const arm of [leftArm, rightArm]) {
    characterRoot.add(arm.shoulderCap, arm.upper, arm.elbowCap, arm.lower, arm.wrist, arm.hand);
  }

  return {
    pelvisGroup,
    torsoGroup,
    headGroup,
    lowerRobeMesh,
    backDrapeGroup,
    sashTailGroup,
    wornHat,
    leftShoulderAnchor,
    rightShoulderAnchor,
    leftArm,
    rightArm
  };
}
