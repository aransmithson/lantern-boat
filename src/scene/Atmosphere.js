import * as THREE from 'three';
import {
  ATMOSPHERE_UNIFORMS,
  FOG_COLOR,
  FOG_DENSITY,
  MOON_DIRECTION,
  SKY_COLOR_GLSL,
  SUN_DIRECTION
} from './AtmosphereFog.js';

export { FOG_COLOR, FOG_DENSITY, MOON_DIRECTION, SUN_DIRECTION };

function createSoftCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const puffs = [
    { x: 0.5, y: 0.5, r: 0.45, a: 0.28 },
    { x: 0.34, y: 0.54, r: 0.32, a: 0.2 },
    { x: 0.67, y: 0.48, r: 0.34, a: 0.2 },
    { x: 0.48, y: 0.4, r: 0.28, a: 0.16 },
    { x: 0.54, y: 0.62, r: 0.3, a: 0.14 }
  ];

  for (const p of puffs) {
    const gx = p.x * size;
    const gy = p.y * size;
    const gr = p.r * size;
    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    grad.addColorStop(0, `rgba(92, 134, 162, ${p.a})`);
    grad.addColorStop(0.55, `rgba(54, 86, 110, ${p.a * 0.45})`);
    grad.addColorStop(1, 'rgba(24, 42, 58, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.34;

  // Soft outer lunar halo glow
  const halo = ctx.createRadialGradient(cx, cy, r * 0.75, cx, cy, size * 0.5);
  halo.addColorStop(0, 'rgba(225, 240, 255, 0.55)');
  halo.addColorStop(0.4, 'rgba(155, 198, 238, 0.2)');
  halo.addColorStop(1, 'rgba(90, 140, 190, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Luminous full moon disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const discGrad = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.1, cx, cy, r);
  discGrad.addColorStop(0, '#fffef7');
  discGrad.addColorStop(0.65, '#e8f1fb');
  discGrad.addColorStop(1, '#bfd4ea');
  ctx.fillStyle = discGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Painterly lunar maria (soft dark seas on the moon face)
  const maria = [
    { x: -0.25, y: -0.18, rx: 0.34, ry: 0.28, a: 0.14 },
    { x: 0.22, y: -0.22, rx: 0.28, ry: 0.24, a: 0.12 },
    { x: -0.12, y: 0.18, rx: 0.32, ry: 0.22, a: 0.11 },
    { x: 0.28, y: 0.12, rx: 0.22, ry: 0.26, a: 0.13 },
    { x: -0.35, y: 0.26, rx: 0.18, ry: 0.16, a: 0.09 },
    { x: 0.04, y: -0.36, rx: 0.2, ry: 0.14, a: 0.1 }
  ];
  for (const m of maria) {
    const mx = cx + m.x * r;
    const my = cy + m.y * r;
    const mr = Math.max(m.rx, m.ry) * r;
    const g = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    g.addColorStop(0, `rgba(116, 138, 162, ${m.a})`);
    g.addColorStop(1, 'rgba(116, 138, 162, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(mx, my, m.rx * r, m.ry * r, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPetalTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(1.0, 0.65);

  const grad = ctx.createRadialGradient(-4, -2, 2, 0, 0, 26);
  grad.addColorStop(0, '#ffd4e2');
  grad.addColorStop(0.55, '#d96285');
  grad.addColorStop(1, 'rgba(140, 38, 72, 0)');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.bezierCurveTo(-12, -20, 14, -22, 24, 0);
  ctx.bezierCurveTo(14, 22, -12, 20, -22, 0);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Atmosphere {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.scene.fog = null;
    this.scene.background = FOG_COLOR.clone();

    this._createSkyDome();
    this._createMoonAndStars();
    this._createLights();
    this._createMistLayers();
    this._createPetals();
    this._createFireflies();
  }

  _createSkyDome() {
    const skyGeo = new THREE.SphereGeometry(280, 36, 26);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: ATMOSPHERE_UNIFORMS,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = wp.xyz - cameraPosition;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        ${SKY_COLOR_GLSL}
        varying vec3 vWorldDir;

        void main() {
          vec3 col = computeNightSkyColor(vWorldDir);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });

    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.renderOrder = -12;
    this.group.add(this.skyDome);
  }

  _createMoonAndStars() {
    this.celestialGroup = new THREE.Group();
    this.group.add(this.celestialGroup);

    // Full luminous moon sprite placed high in the sky dome
    const moonMat = new THREE.SpriteMaterial({
      map: createMoonTexture(),
      color: 0xf4f8ff,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.NormalBlending
    });
    this.moonSprite = new THREE.Sprite(moonMat);
    this.moonSprite.position.copy(MOON_DIRECTION).multiplyScalar(230);
    this.moonSprite.scale.set(34, 34, 1);
    this.moonSprite.renderOrder = -8;
    this.celestialGroup.add(this.moonSprite);

    // Subtle soft secondary moon bloom halo
    const bloomMat = new THREE.SpriteMaterial({
      map: createSoftCloudTexture(),
      color: 0x9ec5e8,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending
    });
    this.moonHalo = new THREE.Sprite(bloomMat);
    this.moonHalo.position.copy(MOON_DIRECTION).multiplyScalar(235);
    this.moonHalo.scale.set(92, 92, 1);
    this.moonHalo.renderOrder = -9;
    this.celestialGroup.add(this.moonHalo);

    // Twinkling starfield across the upper night sky hemisphere
    const starCount = 1500;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const speeds = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);

    const palette = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xd2e7ff),
      new THREE.Color(0xffe8d6),
      new THREE.Color(0xc4d8ff),
      new THREE.Color(0xffd7e8)
    ];

    let placed = 0;
    while (placed < starCount) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      // Concentrate evenly across the sky dome above horizon
      const sinPhi = 0.05 + Math.pow(v, 0.85) * 0.94;
      const cosPhi = Math.sqrt(Math.max(0, 1 - sinPhi * sinPhi));

      const dx = cosPhi * Math.cos(theta);
      const dy = sinPhi;
      const dz = cosPhi * Math.sin(theta);

      // Avoid placing bright stars directly on top of the lunar disc
      const moonDot = dx * MOON_DIRECTION.x + dy * MOON_DIRECTION.y + dz * MOON_DIRECTION.z;
      if (moonDot > 0.992) continue;

      const dist = 248;
      positions[placed * 3 + 0] = dx * dist;
      positions[placed * 3 + 1] = dy * dist;
      positions[placed * 3 + 2] = dz * dist;

      // Mix of delicate pinpoint stars and occasional brighter hero stars
      const isBright = Math.random() < 0.14;
      sizes[placed] = isBright ? 3.4 + Math.random() * 2.8 : 1.3 + Math.random() * 1.9;
      phases[placed] = Math.random() * Math.PI * 2;
      speeds[placed] = 1.2 + Math.random() * 3.4;

      const c = palette[Math.floor(Math.random() * palette.length)];
      colors[placed * 3 + 0] = c.r;
      colors[placed * 3 + 1] = c.g;
      colors[placed * 3 + 2] = c.b;
      placed++;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.starMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute vec3 color;

        uniform float uTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec3 dir = normalize(position);
          // Fade stars gently into the deeper horizon mist bank
          float horizonFade = smoothstep(0.15, 0.34, dir.y);

          // Multi-harmonic organic twinkling
          float tw1 = sin(uTime * aSpeed + aPhase);
          float tw2 = sin(uTime * (aSpeed * 1.73) + aPhase * 2.1);
          float twinkle = 0.42 + 0.58 * clamp(0.5 + 0.35 * tw1 + 0.25 * tw2, 0.0, 1.0);

          vColor = color;
          vAlpha = horizonFade * twinkle;

          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (0.85 + 0.35 * twinkle);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          // Crisp sparkling core + delicate soft star cross-glow
          float core = exp(-d * d * 28.0);
          float halo = exp(-d * 5.2) * 0.45;
          float rays = (exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 6.0) +
                        exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 6.0)) * 0.22;

          float intensity = (core + halo + rays) * vAlpha;
          gl_FragColor = vec4(vColor * intensity * 1.4, intensity);
        }
      `
    });

    this.starField = new THREE.Points(starGeo, this.starMaterial);
    this.starField.frustumCulled = false;
    this.starField.renderOrder = -10;
    this.celestialGroup.add(this.starField);
  }

  _createLights() {
    // Cool moonlit night sky & dark midnight water hemisphere ambient
    this.hemiLight = new THREE.HemisphereLight(0x789cc0, 0x12262c, 1.15);
    this.scene.add(this.hemiLight);

    // Crisp silvery-moonlight directional light illuminating blossom crowns & gnarled stems
    this.sunLight = new THREE.DirectionalLight(0xd8e8ff, 1.65);
    this.sunLight.position.copy(MOON_DIRECTION).multiplyScalar(64);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 155;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Rich coral-rose canopy bounce fill matching the original vibrant blossom look
    this.rimLight = new THREE.DirectionalLight(0xd97d94, 0.78);
    this.rimLight.position.set(35, 18, 40);
    this.scene.add(this.rimLight);
  }

  _createMistLayers() {
    const tex = createSoftCloudTexture();
    const mistCount = 34;
    this.mistGroup = new THREE.Group();
    this.mistSprites = [];

    for (let i = 0; i < mistCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: i % 3 === 0 ? 0x5c829e : 0x3a5870,
        transparent: true,
        opacity: 0.14 + (i % 5) * 0.022,
        depthWrite: false,
        fog: false
      });
      const sprite = new THREE.Sprite(mat);
      const angle = (i / mistCount) * Math.PI * 2 + i * 0.7;
      const dist = 14 + (i % 7) * 8.0;
      const sx = 28 + (i % 4) * 12;
      const sy = 8.0 + (i % 3) * 3.8;
      sprite.scale.set(sx, sy, 1);
      sprite.userData = {
        ox: Math.cos(angle) * dist,
        oz: Math.sin(angle) * dist,
        oy: 1.6 + (i % 5) * 1.1,
        speed: 0.22 + (i % 4) * 0.1,
        phase: i * 1.37
      };
      sprite.position.set(sprite.userData.ox, sprite.userData.oy, sprite.userData.oz);
      this.mistGroup.add(sprite);
      this.mistSprites.push(sprite);
    }

    this.scene.add(this.mistGroup);
  }

  _createPetals() {
    const count = 360;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count * 3);
    const area = 96;

    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = (Math.random() - 0.5) * area;
      positions[i * 3 + 1] = 0.25 + Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * area;

      phases[i * 3 + 0] = Math.random() * Math.PI * 2;
      phases[i * 3 + 1] = 0.36 + Math.random() * 0.62;
      phases[i * 3 + 2] = 0.45 + Math.random() * 0.85;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      map: createPetalTexture(),
      size: 0.26,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      color: 0xe69ab4
    });

    this.petals = new THREE.Points(geo, mat);
    this.petals.frustumCulled = false;
    this.petalArea = area;
    this.petalPhases = phases;
    this.scene.add(this.petals);
  }

  _createFireflies() {
    const count = 95;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    this.fireflySeeds = [];
    this.fireflyArea = 76;

    for (let i = 0; i < count; i++) {
      const ox = (Math.random() - 0.5) * this.fireflyArea;
      const oy = 0.45 + Math.random() * 5.2;
      const oz = (Math.random() - 0.5) * this.fireflyArea;
      positions[i * 3 + 0] = ox;
      positions[i * 3 + 1] = oy;
      positions[i * 3 + 2] = oz;
      phases[i] = Math.random() * Math.PI * 2;
      sizes[i] = 6.0 + Math.random() * 7.5;
      this.fireflySeeds.push({
        ox,
        oy,
        oz,
        phase: phases[i],
        driftSpeed: 0.35 + Math.random() * 0.65
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.fireflyMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vPulse;

        void main() {
          float p = 0.5 + 0.5 * sin(uTime * 1.9 + aPhase);
          vPulse = pow(p, 2.2);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float distScale = clamp(18.0 / max(-mvPos.z, 1.0), 0.3, 2.4);
          gl_PointSize = aSize * uPixelRatio * distScale * (0.5 + 0.7 * vPulse);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vPulse;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = exp(-d * d * 18.0);
          vec3 warmGold = mix(vec3(1.0, 0.66, 0.22), vec3(1.0, 0.94, 0.62), glow);
          gl_FragColor = vec4(warmGold * glow * vPulse * 1.3, glow * vPulse);
        }
      `
    });

    this.fireflies = new THREE.Points(geo, this.fireflyMaterial);
    this.fireflies.frustumCulled = false;
    this.scene.add(this.fireflies);
  }

  update(time, dt, focusPos) {
    // Keep sky dome, moon, stars, and shadow frustum centered around the boat
    this.skyDome.position.set(focusPos.x, 0, focusPos.z);
    this.celestialGroup.position.set(focusPos.x, 0, focusPos.z);
    this.starMaterial.uniforms.uTime.value = time;
    this.fireflyMaterial.uniforms.uTime.value = time;

    this.sunLight.position
      .copy(MOON_DIRECTION)
      .multiplyScalar(64)
      .add(new THREE.Vector3(focusPos.x, 0, focusPos.z));
    this.sunLight.target.position.set(focusPos.x, 0, focusPos.z);
    this.sunLight.target.updateMatrixWorld();

    // Drift low nocturnal mist gently around the boat
    const halfSpan = 64;
    for (const s of this.mistSprites) {
      const d = s.userData;
      const wx = d.ox + time * d.speed;
      const wz = d.oz + Math.sin(time * 0.12 + d.phase) * 3.0;

      const rx =
        ((((wx - focusPos.x + halfSpan) % (halfSpan * 2)) + halfSpan * 2) % (halfSpan * 2)) -
        halfSpan;
      const rz =
        ((((wz - focusPos.z + halfSpan) % (halfSpan * 2)) + halfSpan * 2) % (halfSpan * 2)) -
        halfSpan;

      s.position.set(
        focusPos.x + rx,
        d.oy + Math.sin(time * 0.28 + d.phase) * 0.35,
        focusPos.z + rz
      );
    }

    // Animate falling blossom petals wrapped around the boat
    const posAttr = this.petals.geometry.attributes.position;
    const arr = posAttr.array;
    const half = this.petalArea * 0.5;
    const count = arr.length / 3;

    for (let i = 0; i < count; i++) {
      const ph = this.petalPhases[i * 3 + 0];
      const fall = this.petalPhases[i * 3 + 1];
      const sway = this.petalPhases[i * 3 + 2];

      let x = arr[i * 3 + 0] + (Math.sin(time * sway + ph) * 0.42 + 0.14) * dt;
      let y = arr[i * 3 + 1] - fall * 0.6 * dt;
      let z = arr[i * 3 + 2] + Math.cos(time * sway * 0.8 + ph) * 0.32 * dt;

      if (y < 0.08) {
        y = 18 + ((ph * 3.1) % 8);
        x = focusPos.x + (Math.random() - 0.5) * this.petalArea;
        z = focusPos.z + (Math.random() - 0.5) * this.petalArea;
      }

      if (x - focusPos.x > half) x -= this.petalArea;
      if (x - focusPos.x < -half) x += this.petalArea;
      if (z - focusPos.z > half) z -= this.petalArea;
      if (z - focusPos.z < -half) z += this.petalArea;

      arr[i * 3 + 0] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    }
    posAttr.needsUpdate = true;

    // Animate drifting golden fireflies wrapped around the boat
    const ffAttr = this.fireflies.geometry.attributes.position;
    const ffArr = ffAttr.array;
    const ffHalf = this.fireflyArea * 0.5;
    for (let i = 0; i < this.fireflySeeds.length; i++) {
      const s = this.fireflySeeds[i];
      const wx = s.ox + Math.sin(time * s.driftSpeed + s.phase) * 2.2;
      const wz = s.oz + Math.cos(time * s.driftSpeed * 0.82 + s.phase) * 2.2;
      const rx =
        ((((wx - focusPos.x + ffHalf) % this.fireflyArea) + this.fireflyArea) % this.fireflyArea) -
        ffHalf;
      const rz =
        ((((wz - focusPos.z + ffHalf) % this.fireflyArea) + this.fireflyArea) % this.fireflyArea) -
        ffHalf;
      ffArr[i * 3 + 0] = focusPos.x + rx;
      ffArr[i * 3 + 1] = s.oy + Math.sin(time * 0.9 + s.phase * 1.7) * 0.55;
      ffArr[i * 3 + 2] = focusPos.z + rz;
    }
    ffAttr.needsUpdate = true;
  }
}
