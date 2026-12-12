import * as THREE from 'three';

const MAX_SKY_LANTERNS = 64;
const POOLED_SKY_LIGHTS = 3;

function createSkyLanternPaperTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Backlit rice-paper gradient: brightest pale-gold near flame (bottom-mid), warm amber-orange toward crown
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#c85216');
  grad.addColorStop(0.22, '#eb7c24');
  grad.addColorStop(0.50, '#ffae42');
  grad.addColorStop(0.76, '#ffe28a');
  grad.addColorStop(0.92, '#fff4c4');
  grad.addColorStop(1.0, '#ffd478');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle translucent rice-paper fibers
  ctx.fillStyle = 'rgba(255, 245, 215, 0.10)';
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    ctx.fillRect(x, y, 2 + Math.random() * 8, 1);
  }

  // Delicate 8 vertical paper-panel fold seams
  const panels = 8;
  const step = w / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * step;
    const g = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
    g.addColorStop(0, 'rgba(120, 38, 8, 0)');
    g.addColorStop(0.5, 'rgba(110, 32, 6, 0.34)');
    g.addColorStop(1, 'rgba(120, 38, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 3, 0, 6, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createSkyGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255, 240, 185, 0.92)');
  g.addColorStop(0.28, 'rgba(255, 174, 72, 0.46)');
  g.addColorStop(0.62, 'rgba(235, 102, 28, 0.16)');
  g.addColorStop(1.0, 'rgba(180, 50, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the classic traditional paper sky lantern (đèn trời) balloon silhouette:
 * open bamboo ring at bottom (y=0), softly swelling upper body, gently rounded closed top.
 */
function buildSkyLanternShellGeometry() {
  const points = [
    new THREE.Vector2(0.115, 0.00), // open mouth rim
    new THREE.Vector2(0.135, 0.09),
    new THREE.Vector2(0.165, 0.20),
    new THREE.Vector2(0.185, 0.33), // fullest upper belly
    new THREE.Vector2(0.175, 0.43),
    new THREE.Vector2(0.130, 0.50),
    new THREE.Vector2(0.060, 0.535),
    new THREE.Vector2(0.000, 0.545) // closed dome crown
  ];
  const geo = new THREE.LatheGeometry(points, 16);
  // Flip V so 0 is top crown and 1 is bright bottom mouth
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, 1.0 - uv.getY(i));
  }
  geo.computeVertexNormals();
  return geo;
}

export class FloatingLanternSystem {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.lanterns = [];
    this.totalReleased = 0;

    this._createSharedAssets();
    this._createLightPool();
  }

  /**
   * Pre-allocates a fixed pool of PointLights at startup so NUM_POINT_LIGHTS
   * never changes mid-game (preventing Three.js full-scene shader recompilation stutters!).
   */
  _createLightPool() {
    this.lightPool = [];
    for (let i = 0; i < POOLED_SKY_LIGHTS; i++) {
      const light = new THREE.PointLight(0xff9c40, 0, 12, 1.5);
      light.position.set(0, -50, 0);
      this.scene.add(light);
      this.lightPool.push({ light, owner: null });
    }
    this.nextLightSlot = 0;
  }

  _assignPooledLight(lantern) {
    const slot = this.lightPool[this.nextLightSlot];
    this.nextLightSlot = (this.nextLightSlot + 1) % this.lightPool.length;
    if (slot.owner) {
      slot.owner.lightSlot = null;
    }
    slot.owner = lantern;
    slot.light.intensity = 0;
    lantern.lightSlot = slot;
  }

  _releasePooledLight(lantern) {
    if (lantern.lightSlot) {
      lantern.lightSlot.light.intensity = 0;
      lantern.lightSlot.owner = null;
      lantern.lightSlot = null;
    }
  }

  _createSharedAssets() {
    this.shellGeo = buildSkyLanternShellGeometry();
    const paperTex = createSkyLanternPaperTexture();

    // Glowing translucent rice-paper material (no heavy distance fog crush so sky lanterns shine among stars!)
    this.shellMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      emissiveMap: paperTex,
      color: 0xffd58a,
      emissive: new THREE.Color(0xff9f38),
      emissiveIntensity: 2.25,
      roughness: 0.65,
      metalness: 0.0,
      side: THREE.DoubleSide,
      fog: false
    });

    this.rimGeo = new THREE.TorusGeometry(0.116, 0.007, 6, 16);
    this.rimGeo.rotateX(Math.PI / 2);
    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0x3b2414,
      roughness: 0.85,
      fog: false
    });

    this.wireGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.228, 4);
    this.wireGeo.rotateZ(Math.PI / 2);

    this.flameGeo = new THREE.ConeGeometry(0.022, 0.068, 7);
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0xfff3be,
      fog: false
    });

    this.haloMat = new THREE.SpriteMaterial({
      map: createSkyGlowTexture(),
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.88
    });
  }

  _createSkyLanternMesh() {
    const group = new THREE.Group();

    const shell = new THREE.Mesh(this.shellGeo, this.shellMat);
    group.add(shell);

    // Bottom bamboo hoop & crossed wire burner frame
    const rim = new THREE.Mesh(this.rimGeo, this.rimMat);
    const wire1 = new THREE.Mesh(this.wireGeo, this.rimMat);
    const wire2 = new THREE.Mesh(this.wireGeo, this.rimMat);
    wire2.rotation.y = Math.PI / 2;
    group.add(rim, wire1, wire2);

    // Warm inner flame floating right above the crossed wires
    const flame = new THREE.Mesh(this.flameGeo, this.flameMat);
    flame.position.y = 0.045;
    group.add(flame);

    // Dreamy glowing amber halo
    const halo = new THREE.Sprite(this.haloMat);
    halo.position.y = 0.25;
    halo.scale.set(1.65, 1.85, 1);
    group.add(halo);

    return { group, flame, halo };
  }

  updateShrineGuide(shrine, boat, time) {
    if (!shrine || Math.hypot(boat.x - shrine.x, boat.z - shrine.z) > 42) {
      if (this.shrineGuide) this.shrineGuide.visible = false;
      return;
    }
    if (!this.shrineGuide) {
      this.shrineGuide = this._createSkyLanternMesh().group;
      this.shrineGuide.name = 'First shrine guide';
      this.root.add(this.shrineGuide);
    }
    const progress = (time % 11) / 11;
    const fade = THREE.MathUtils.smoothstep(progress, 0, 0.13) *
      (1 - THREE.MathUtils.smoothstep(progress, 0.82, 1));
    this.shrineGuide.visible = fade > 0.015;
    this.shrineGuide.scale.setScalar(fade * 0.85);
    this.shrineGuide.position.set(
      THREE.MathUtils.lerp(2.4, shrine.x, progress) + 0.6 * Math.sin(progress * Math.PI * 2),
      1.8 + 0.55 * progress + Math.sin(time * 1.8) * 0.15,
      THREE.MathUtils.lerp(-8, shrine.z + 1, progress)
    );
    this.shrineGuide.rotation.y = time * 0.32;
  }

  releaseFromPosition(x, y, z, time, waterSystem, audioSystem) {
    const { group, flame, halo } = this._createSkyLanternMesh();
    group.position.set(x, y, z);
    group.scale.setScalar(0.25);
    this.root.add(group);

    const breezeAngle = Math.random() * Math.PI * 2;
    const driftSpeed = 0.22 + Math.random() * 0.28;

    const lantern = {
      group,
      flame,
      halo,
      lightSlot: null,
      vx: Math.cos(breezeAngle) * driftSpeed,
      vy: 0.95 + Math.random() * 0.4,
      vz: Math.sin(breezeAngle) * driftSpeed - 0.12,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.35
    };

    this._assignPooledLight(lantern);
    this.lanterns.push(lantern);
    this.totalReleased++;

    if (this.lanterns.length > MAX_SKY_LANTERNS) {
      const oldest = this.lanterns.shift();
      this._releasePooledLight(oldest);
      this.root.remove(oldest.group);
    }

    if (waterSystem) {
      waterSystem.addRipple(x, z, time, 0.45);
    }
    if (audioSystem) {
      audioSystem.playLanternRelease();
    }

    return this.totalReleased;
  }

  releaseFromBoat(boat, time, waterSystem, audioSystem) {
    // Launch smoothly upward right above the sampan's mid-forward deck as if released by hand!
    const fwd = boat.getForwardVector();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const side = (Math.random() - 0.5) * 0.6;

    const spawnX = boat.position.x + fwd.x * 0.75 + right.x * side;
    const spawnZ = boat.position.z + fwd.z * 0.75 + right.z * side;
    const spawnY = 1.48;

    const { group, flame, halo } = this._createSkyLanternMesh();
    group.position.set(spawnX, spawnY, spawnZ);
    group.scale.setScalar(0.25);

    this.root.add(group);

    // Gentle forward drift matching boat momentum + soft upward night breeze
    const breezeAngle = Math.random() * Math.PI * 2;
    const driftSpeed = 0.22 + Math.random() * 0.32;

    const lantern = {
      group,
      flame,
      halo,
      lightSlot: null,
      vx: boat.velocity.x * 0.28 + Math.cos(breezeAngle) * driftSpeed,
      vy: 0.95 + Math.random() * 0.45,
      vz: boat.velocity.z * 0.28 + Math.sin(breezeAngle) * driftSpeed - 0.18,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.35
    };

    // Assign a pre-allocated pooled PointLight (zero shader recompilation!)
    this._assignPooledLight(lantern);
    this.lanterns.push(lantern);
    this.totalReleased++;

    if (this.lanterns.length > MAX_SKY_LANTERNS) {
      const oldest = this.lanterns.shift();
      this._releasePooledLight(oldest);
      this.root.remove(oldest.group);
    }

    if (waterSystem) {
      // Subtle gentle boat shift ripple when releasing the lantern
      waterSystem.addRipple(spawnX, spawnZ, time, 0.32);
    }
    if (audioSystem) {
      audioSystem.playLanternRelease();
    }

    return this.totalReleased;
  }

  clear() {
    for (const l of this.lanterns) {
      this._releasePooledLight(l);
      this.root.remove(l.group);
    }
    this.lanterns = [];
    this.totalReleased = 0;
  }

  update(dt, time) {
    for (let i = this.lanterns.length - 1; i >= 0; i--) {
      const l = this.lanterns[i];
      l.age += dt;

      // Smooth warm-up inflation during the first 0.65s after release
      const inflateT = Math.min(1, l.age / 0.65);
      const easedScale = 1 - Math.pow(1 - inflateT, 3);
      l.group.scale.setScalar(0.28 + 0.72 * easedScale);

      // Gentle buoyant acceleration upward + soft swaying night air currents
      const riseFactor = Math.min(1, l.age / 1.2);
      const windX = Math.sin(time * 0.32 + l.phase) * 0.42;
      const windZ = Math.cos(time * 0.27 + l.phase * 1.3) * 0.38;

      l.group.position.x += (l.vx + windX) * dt;
      l.group.position.z += (l.vz + windZ) * dt;
      l.group.position.y += l.vy * (0.35 + 0.65 * riseFactor) * dt;

      // Gentle buoyant wobble & slow spin as it ascends toward the moon & stars
      l.group.rotation.y += l.spin * dt;
      l.group.rotation.z = Math.sin(time * 1.35 + l.phase) * 0.085;
      l.group.rotation.x = Math.cos(time * 1.15 + l.phase) * 0.075;

      // Warm flickering candle flame
      const flick = 0.90 + Math.sin(time * 9.8 + l.phase) * 0.09 + Math.cos(time * 16.5 + l.phase) * 0.06;
      l.flame.scale.set(1, flick, 1);

      // Keep glowing warmly as a distant ember high among the stars, then fade softly above 115m
      const altFade = l.group.position.y > 85 ? Math.max(0, 1 - (l.group.position.y - 85) / 35) : 1;
      const haloScale = (1.55 + Math.min(0.85, l.group.position.y * 0.014)) * flick * altFade;
      l.halo.scale.set(haloScale, haloScale * 1.1, 1);

      if (l.lightSlot) {
        // Light gently fades as the lantern rises high above the boat & trees
        const heightAtten = Math.max(0, 1 - Math.max(0, l.group.position.y - 4) / 22);
        l.lightSlot.light.position.set(
          l.group.position.x,
          l.group.position.y + 0.16,
          l.group.position.z
        );
        l.lightSlot.light.intensity = 2.6 * flick * easedScale * heightAtten;
      }

      if (l.group.position.y > 122) {
        this._releasePooledLight(l);
        this.root.remove(l.group);
        this.lanterns.splice(i, 1);
      }
    }
  }
}
