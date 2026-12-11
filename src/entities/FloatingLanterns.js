import * as THREE from 'three';
import { applyAtmosphericFog } from '../scene/AtmosphereFog.js';

const MAX_FLOATING_LANTERNS = 48;
const MAX_ACTIVE_LIGHTS = 5;

function createLotusGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255, 236, 175, 0.92)');
  g.addColorStop(0.32, 'rgba(255, 166, 94, 0.45)');
  g.addColorStop(0.68, 'rgba(235, 102, 128, 0.16)');
  g.addColorStop(1.0, 'rgba(180, 52, 84, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a single cupped lotus petal geometry with curved silhouette.
 */
function buildCuppedPetalGeometry(width = 0.085, length = 0.145) {
  const geo = new THREE.PlaneGeometry(width, length, 3, 5);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = y / length; // 0 = base, 1 = pointed tip
    const nx = x / (width * 0.5); // -1 .. +1

    // Taper to a delicate lotus point at tip & narrow base
    const widthCurve = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const shapedX = x * (0.22 + widthCurve * 0.95);

    // Cup inward & curl slightly outward near tip
    const cupZ = (1 - nx * nx) * 0.018 * Math.sin(v * Math.PI) + Math.pow(v, 2.0) * 0.032;
    pos.setXYZ(i, shapedX, y, cupZ);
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
  }

  _createSharedAssets() {
    this.saucerGeo = new THREE.CylinderGeometry(0.19, 0.16, 0.022, 14);
    this.saucerMat = new THREE.MeshStandardMaterial({
      color: 0x3b2a1e,
      roughness: 0.9,
      metalness: 0.02
    });
    applyAtmosphericFog(this.saucerMat);

    this.outerPetalGeo = buildCuppedPetalGeometry(0.09, 0.165);
    this.innerPetalGeo = buildCuppedPetalGeometry(0.072, 0.13);

    this.outerPetalMat = new THREE.MeshStandardMaterial({
      color: 0xffa6bb,
      emissive: new THREE.Color(0xd94c6e),
      emissiveIntensity: 0.95,
      roughness: 0.65,
      side: THREE.DoubleSide
    });
    applyAtmosphericFog(this.outerPetalMat);

    this.innerPetalMat = new THREE.MeshStandardMaterial({
      color: 0xffd59c,
      emissive: new THREE.Color(0xff8e3a),
      emissiveIntensity: 1.5,
      roughness: 0.55,
      side: THREE.DoubleSide
    });
    applyAtmosphericFog(this.innerPetalMat);

    this.candleGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.038, 8);
    this.candleMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      roughness: 0.7
    });

    this.flameGeo = new THREE.ConeGeometry(0.015, 0.046, 7);
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0xffeaa8
    });

    this.haloMat = new THREE.SpriteMaterial({
      map: createLotusGlowTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85
    });
  }

  _createLotusMesh() {
    const group = new THREE.Group();

    // Floating wooden/leaf saucer base
    const saucer = new THREE.Mesh(this.saucerGeo, this.saucerMat);
    saucer.position.y = 0.01;
    group.add(saucer);

    // Outer ring of 8 glowing rose-pink lotus petals
    const outerCount = 8;
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      pivot.position.y = 0.02;
      const petal = new THREE.Mesh(this.outerPetalGeo, this.outerPetalMat);
      petal.rotation.x = 0.92; // gracefully open outward
      petal.position.z = 0.06;
      pivot.add(petal);
      group.add(pivot);
    }

    // Inner ring of 6 warm golden-peach cupped lotus petals
    const innerCount = 6;
    for (let i = 0; i < innerCount; i++) {
      const a = ((i + 0.5) / innerCount) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = a;
      pivot.position.y = 0.026;
      const petal = new THREE.Mesh(this.innerPetalGeo, this.innerPetalMat);
      petal.rotation.x = 0.52; // cupped softly around candle
      petal.position.z = 0.04;
      pivot.add(petal);
      group.add(pivot);
    }

    // Tiny candle & flickering flame at center
    const candle = new THREE.Mesh(this.candleGeo, this.candleMat);
    candle.position.y = 0.036;
    const flame = new THREE.Mesh(this.flameGeo, this.flameMat);
    flame.position.y = 0.072;
    group.add(candle, flame);

    // Soft glowing warm halo
    const halo = new THREE.Sprite(this.haloMat);
    halo.position.y = 0.09;
    halo.scale.set(0.88, 0.88, 1);
    group.add(halo);

    return { group, flame, halo };
  }

  releaseFromBoat(boat, time, waterSystem, audioSystem) {
    // Place the lotus lantern gently in the water right beside the sampan's mid-bow
    const fwd = boat.getForwardVector();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const side = this.totalReleased % 2 === 0 ? 1 : -1;

    const spawnX = boat.position.x + fwd.x * 1.15 + right.x * (0.95 * side);
    const spawnZ = boat.position.z + fwd.z * 1.15 + right.z * (0.95 * side);

    const { group, flame, halo } = this._createLotusMesh();
    group.position.set(spawnX, 0.015, spawnZ);
    group.scale.setScalar(0.05); // gently blooms open as it touches the water

    // Add a real warm PointLight on the most recent lanterns so they light up nearby ripples & lily pads
    const light = new THREE.PointLight(0xff9c4a, 1.35, 6.5, 1.8);
    light.position.set(0, 0.18, 0);
    group.add(light);

    this.root.add(group);

    // Gentle outward drift velocity away from the hull + subtle current
    const driftAngle = Math.random() * Math.PI * 2;
    const vx = right.x * side * 0.24 + Math.cos(driftAngle) * 0.08;
    const vz = right.z * side * 0.24 + Math.sin(driftAngle) * 0.08;

    this.lanterns.push({
      group,
      flame,
      halo,
      light,
      vx,
      vz,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.28
    });

    this.totalReleased++;

    // Keep active PointLights capped cleanly for smooth 60fps mobile & desktop performance
    if (this.lanterns.length > MAX_ACTIVE_LIGHTS) {
      const older = this.lanterns[this.lanterns.length - 1 - MAX_ACTIVE_LIGHTS];
      if (older && older.light) {
        older.group.remove(older.light);
        older.light = null;
      }
    }

    // Recycle oldest lantern if above cap
    if (this.lanterns.length > MAX_FLOATING_LANTERNS) {
      const oldest = this.lanterns.shift();
      this.root.remove(oldest.group);
    }

    if (waterSystem) {
      waterSystem.addRipple(spawnX, spawnZ, time, 0.65);
    }
    if (audioSystem) {
      audioSystem.playLanternRelease();
    }

    return this.totalReleased;
  }

  clear() {
    for (const l of this.lanterns) {
      this.root.remove(l.group);
    }
    this.lanterns = [];
    this.totalReleased = 0;
  }

  update(dt, time) {
    for (const l of this.lanterns) {
      l.age += dt;

      // Smooth gentle bloom-in animation during the first 0.55 seconds
      const scaleT = Math.min(1, l.age / 0.55);
      const easedScale = 1 - Math.pow(1 - scaleT, 3);
      l.group.scale.setScalar(0.15 + 0.85 * easedScale);

      // Gentle water current drift & slow water drag
      l.vx *= Math.exp(-dt * 0.42);
      l.vz *= Math.exp(-dt * 0.42);
      const currentX = Math.sin(time * 0.16 + l.phase) * 0.06;
      const currentZ = Math.cos(time * 0.13 + l.phase) * 0.06;

      l.group.position.x += (l.vx + currentX) * dt;
      l.group.position.z += (l.vz + currentZ) * dt;
      l.group.position.y = 0.015 + Math.sin(time * 1.65 + l.phase) * 0.012;

      l.group.rotation.y += l.spin * dt;
      l.group.rotation.z = Math.sin(time * 1.4 + l.phase) * 0.05;
      l.group.rotation.x = Math.cos(time * 1.2 + l.phase) * 0.04;

      // Subtle warm candle flame flicker
      const flick = 0.92 + Math.sin(time * 9.5 + l.phase) * 0.08 + Math.cos(time * 16.0 + l.phase) * 0.05;
      l.flame.scale.set(1, flick, 1);
      if (l.light) {
        l.light.intensity = 1.35 * flick * easedScale;
      }
    }
  }
}
