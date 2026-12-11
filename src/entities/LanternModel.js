import * as THREE from 'three';

function createHoiAnSilkTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich backlit silk vertical gradient: vermilion caps -> saffron orange -> radiant warm golden core
  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0.0, '#8d190a');
  vGrad.addColorStop(0.14, '#d94518');
  vGrad.addColorStop(0.36, '#ff9c38');
  vGrad.addColorStop(0.52, '#ffe085');
  vGrad.addColorStop(0.68, '#ff9833');
  vGrad.addColorStop(0.86, '#d13d14');
  vGrad.addColorStop(1.0, '#7c1408');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal silk weave sheen
  ctx.fillStyle = 'rgba(255, 244, 210, 0.08)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }

  // Delicate dark-crimson rib shadow bands (12 panels around circumference)
  const panels = 12;
  const step = w / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * step;
    const g = ctx.createLinearGradient(x - 5, 0, x + 5, 0);
    g.addColorStop(0, 'rgba(90, 18, 6, 0)');
    g.addColorStop(0.5, 'rgba(72, 12, 4, 0.45)');
    g.addColorStop(1, 'rgba(90, 18, 6, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 5, 0, 10, h);
  }

  // Subtle painted ink blossom branch & lotus motifs glowing on the silk panels
  ctx.strokeStyle = 'rgba(115, 24, 12, 0.34)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  for (let b = 0; b < 3; b++) {
    const bx = 24 + b * 86;
    ctx.beginPath();
    ctx.moveTo(bx, 188);
    ctx.quadraticCurveTo(bx + 22, 145, bx + 44, 118);
    ctx.quadraticCurveTo(bx + 54, 102, bx + 64, 86);
    ctx.stroke();

    // Small silhouetted blossom florets along the painted twig
    const florets = [
      [bx + 20, 148, 5],
      [bx + 36, 126, 6],
      [bx + 50, 112, 5.5],
      [bx + 60, 92, 4.5],
      [bx + 28, 134, 4]
    ];
    ctx.fillStyle = 'rgba(138, 22, 18, 0.36)';
    for (const [fx, fy, fr] of florets) {
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * fr * 0.6, fy + Math.sin(a) * fr * 0.6, fr * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fine gold brocade trim lines near top and bottom collars
  ctx.fillStyle = 'rgba(255, 214, 112, 0.65)';
  ctx.fillRect(0, 14, w, 3);
  ctx.fillRect(0, h - 17, w, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createHaloSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255, 232, 165, 0.85)');
  g.addColorStop(0.28, 'rgba(255, 160, 62, 0.42)');
  g.addColorStop(0.62, 'rgba(235, 88, 24, 0.14)');
  g.addColorStop(1.0, 'rgba(180, 42, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the classic scalloped elongated Hội An lotus-teardrop silk body
 * with 12 gently puffed vertical panels between the bamboo ribs.
 */
function buildScallopedLanternBodyGeometry(height = 0.42, maxRadius = 0.175, panels = 12) {
  const uSegs = panels * 4; // 48 around so each scalloped lobe puffs smoothly
  const vSegs = 18;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs; // 0 = top cap, 1 = bottom cap
    const y = (0.5 - v) * height;

    // Classic graceful Hội An teardrop-onion profile (fuller slightly above center, tapering gracefully below)
    const sinV = Math.sin(v * Math.PI);
    const fullness = Math.pow(sinV, 0.72) * (1.0 + 0.12 * Math.sin(v * Math.PI * 2));
    const baseR = 0.052 + (maxRadius - 0.052) * fullness;

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = iu / uSegs;
      const theta = u * Math.PI * 2;

      // Subtle outward silk puff between each of the 12 bamboo ribs
      const ribWave = Math.abs(Math.sin(theta * (panels * 0.5)));
      const puff = 1.0 + ribWave * 0.055 * sinV;

      const r = baseR * puff;
      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = (iv + 1) * (uSegs + 1) + iu;
      const c = (iv + 1) * (uSegs + 1) + (iu + 1);
      const d = iv * (uSegs + 1) + (iu + 1);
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
 * Builds the arched bamboo bow pole, rope lashing, ornate Vietnamese Hội An silk lantern,
 * swaying tassel, glow halo, and warm flickering point light.
 */
export function createHoiAnLantern(hullTiltGroup, bambooMat) {
  const lacquerMat = new THREE.MeshStandardMaterial({
    color: 0x24120c,
    roughness: 0.45,
    metalness: 0.15
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.35,
    metalness: 0.72
  });

  const cordMat = new THREE.MeshStandardMaterial({
    color: 0xb62314,
    roughness: 0.78,
    emissive: new THREE.Color(0x2a0502),
    emissiveIntensity: 0.2
  });

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0x6f5838,
    roughness: 0.95
  });

  // 1. Gracefully arched tapered bamboo bow bracket mounted to the upturned prow
  const bracketCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.56, -2.18),
    new THREE.Vector3(0, 1.02, -2.48),
    new THREE.Vector3(0, 1.54, -2.76),
    new THREE.Vector3(0, 1.72, -3.08),
    new THREE.Vector3(0, 1.60, -3.32)
  ]);

  const bracket = new THREE.Mesh(
    new THREE.TubeGeometry(bracketCurve, 22, 0.022, 8, false),
    bambooMat
  );
  bracket.castShadow = true;
  hullTiltGroup.add(bracket);

  // Bamboo nodal rings along the curved pole
  for (const t of [0.22, 0.48, 0.74]) {
    const pt = bracketCurve.getPointAt(t);
    const tan = bracketCurve.getTangentAt(t);
    const node = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 5, 8), lacquerMat);
    node.position.copy(pt);
    node.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
    hullTiltGroup.add(node);
  }

  // Hemp rope lashing collar securing bracket to the prow
  for (let r = 0; r < 3; r++) {
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 12), ropeMat);
    lash.position.set(0, 0.64 + r * 0.03, -2.24 - r * 0.015);
    lash.rotation.x = Math.PI * 0.35;
    hullTiltGroup.add(lash);
  }

  // Small brass hanging hook at the tip of the bamboo arch
  const hookTip = new THREE.Vector3(0, 1.60, -3.32);
  const brassRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0055, 6, 14), brassMat);
  brassRing.position.set(hookTip.x, hookTip.y - 0.022, hookTip.z);
  hullTiltGroup.add(brassRing);

  // 2. Swinging lantern pivot assembly
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(hookTip.x, hookTip.y - 0.03, hookTip.z);
  hullTiltGroup.add(lanternPivot);

  // Braided crimson suspension cord + decorative upper knot bead
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 6), cordMat);
  cord.position.y = -0.11;
  lanternPivot.add(cord);

  const upperBead = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), brassMat);
  upperBead.position.y = -0.19;
  lanternPivot.add(upperBead);

  // Top ornate tiered dark-lacquer & gold cap
  const topCapY = -0.24;
  const topCapOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.036, 16), lacquerMat);
  topCapOuter.position.y = topCapY;
  const topGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.0065, 6, 20), brassMat);
  topGoldTrim.rotation.x = Math.PI / 2;
  topGoldTrim.position.y = topCapY - 0.015;
  const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.056, 0.026, 12), brassMat);
  topCrown.position.y = topCapY + 0.028;
  lanternPivot.add(topCapOuter, topGoldTrim, topCrown);

  // 3. Sculpted scalloped backlit silk lantern body
  const bodyCenterY = -0.46;
  const bodyHeight = 0.42;
  const bodyRadius = 0.175;
  const silkTex = createHoiAnSilkTexture();

  const lanternBodyMat = new THREE.MeshStandardMaterial({
    map: silkTex,
    emissiveMap: silkTex,
    color: 0xffd699,
    emissive: new THREE.Color(0xff9a38),
    emissiveIntensity: 2.35,
    roughness: 0.45,
    metalness: 0.02
  });

  const lanternBody = new THREE.Mesh(
    buildScallopedLanternBodyGeometry(bodyHeight, bodyRadius, 12),
    lanternBodyMat
  );
  lanternBody.position.y = bodyCenterY;
  lanternPivot.add(lanternBody);

  // 12 fine curved exterior dark-bamboo structural ribs hugging the silk panels
  const ribPanels = 12;
  for (let i = 0; i < ribPanels; i++) {
    const angle = (i / ribPanels) * Math.PI * 2;
    const ribPts = [];
    for (let s = 0; s <= 10; s++) {
      const v = s / 10;
      const y = bodyCenterY + (0.5 - v) * bodyHeight;
      const sinV = Math.sin(v * Math.PI);
      const fullness = Math.pow(sinV, 0.72) * (1.0 + 0.12 * Math.sin(v * Math.PI * 2));
      const r = 0.054 + (bodyRadius - 0.052) * fullness + 0.002;
      ribPts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    const ribCurve = new THREE.CatmullRomCurve3(ribPts);
    const ribMesh = new THREE.Mesh(
      new THREE.TubeGeometry(ribCurve, 12, 0.0038, 4, false),
      lacquerMat
    );
    lanternPivot.add(ribMesh);
  }

  // Bottom ornate tiered dark-lacquer & gold cap
  const botCapY = bodyCenterY - bodyHeight * 0.5 - 0.015;
  const botCapOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.064, 0.036, 16), lacquerMat);
  botCapOuter.position.y = botCapY;
  const botGoldTrim = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.0065, 6, 20), brassMat);
  botGoldTrim.rotation.x = Math.PI / 2;
  botGoldTrim.position.y = botCapY + 0.014;
  lanternPivot.add(botCapOuter, botGoldTrim);

  // 4. Secondary swaying silk tassel assembly (gold bead + layered crimson silk strands)
  const tasselPivot = new THREE.Group();
  tasselPivot.position.y = botCapY - 0.022;
  lanternPivot.add(tasselPivot);

  const tasselStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6), cordMat);
  tasselStem.position.y = -0.025;
  const goldBead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), brassMat);
  goldBead.position.y = -0.062;
  const tasselBell = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.042, 12), brassMat);
  tasselBell.position.y = -0.095;
  const tasselSkirt = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 12, 1, true), cordMat);
  tasselSkirt.position.y = -0.21;
  const tasselCore = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.008, 0.21, 8), cordMat);
  tasselCore.position.y = -0.21;
  tasselPivot.add(tasselStem, goldBead, tasselBell, tasselSkirt, tasselCore);

  // 5. Soft multi-layered warm amber glow halo sprite + flickering warm PointLight
  const haloTex = createHaloSpriteTexture();
  const lanternHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  lanternHalo.position.y = bodyCenterY;
  lanternHalo.scale.set(1.75, 1.95, 1);
  lanternPivot.add(lanternHalo);

  const lanternLight = new THREE.PointLight(0xff9840, 4.6, 19, 1.5);
  lanternLight.position.set(0, bodyCenterY, 0);
  lanternPivot.add(lanternLight);

  return {
    lanternPivot,
    tasselPivot,
    lanternBody,
    lanternBodyMat,
    lanternHalo,
    lanternLight
  };
}
