import * as THREE from 'three';
import { applyAtmosphericFog } from '../scene/AtmosphereFog.js';

function createFishGlowTexture(innerRgba, midRgba, outerRgba) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, innerRgba);
  g.addColorStop(0.4, midRgba);
  g.addColorStop(1.0, outerRgba);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a sleek sculpted koi/spirit-fish body oriented nose-first along -Z.
 */
function buildKoiBodyGeometry() {
  const points = [
    new THREE.Vector2(0.001, 0.00), // nose tip
    new THREE.Vector2(0.048, 0.07),
    new THREE.Vector2(0.082, 0.17), // widest chest
    new THREE.Vector2(0.078, 0.29),
    new THREE.Vector2(0.056, 0.42),
    new THREE.Vector2(0.028, 0.54),
    new THREE.Vector2(0.012, 0.60)  // tail peduncle
  ];
  const geo = new THREE.LatheGeometry(points, 12);
  // Rotate so nose points toward -Z and peduncle toward +Z
  geo.rotateX(Math.PI / 2);
  // Center body around mid-length and flatten slightly laterally like a real koi
  geo.translate(0, 0, -0.26);
  geo.scale(0.76, 1.05, 1.0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a flowing forked ribbon tail fin extending from origin toward +Z.
 */
function buildFlowingTailGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.11, 0.14, 0.27, 0.18);
  shape.quadraticCurveTo(0.20, 0.06, 0.14, 0.0);
  shape.quadraticCurveTo(0.20, -0.06, 0.27, -0.18);
  shape.quadraticCurveTo(0.11, -0.14, 0, 0);

  const geo = new THREE.ShapeGeometry(shape, 8);
  // Rotate from XY plane into YZ plane (vertical tail fin stretching along +Z)
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildDorsalFinGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.08, 0.11, 0.24, 0.07);
  shape.quadraticCurveTo(0.16, 0.02, 0.22, 0);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 6);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildPectoralFinGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.11, 0.03, 0.18, -0.05);
  shape.quadraticCurveTo(0.10, -0.09, 0.0, -0.04);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 6);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

const FISH_PALETTES = [
  {
    // Bioluminescent Golden-Amber Koi
    bodyColor: 0xffe09a,
    bodyEmissive: 0xff9b38,
    finColor: 0xffc06a,
    finEmissive: 0xff7624,
    glowInner: 'rgba(255, 232, 165, 0.72)',
    glowMid: 'rgba(255, 158, 64, 0.30)',
    glowOuter: 'rgba(220, 96, 20, 0)'
  },
  {
    // Luminous Blossom-Rose Spirit Koi
    bodyColor: 0xffbfd2,
    bodyEmissive: 0xff5a8a,
    finColor: 0xff90b4,
    finEmissive: 0xe83b72,
    glowInner: 'rgba(255, 208, 224, 0.72)',
    glowMid: 'rgba(255, 102, 148, 0.30)',
    glowOuter: 'rgba(195, 42, 92, 0)'
  },
  {
    // Spirit Jade-Cyan Moon Koi
    bodyColor: 0xb6fff6,
    bodyEmissive: 0x3be0d6,
    finColor: 0x86f5ec,
    finEmissive: 0x20bfb8,
    glowInner: 'rgba(195, 255, 248, 0.72)',
    glowMid: 'rgba(64, 218, 212, 0.28)',
    glowOuter: 'rgba(24, 145, 152, 0)'
  }
];

export class LuminousFishSystem {
  constructor(scene, count = 20) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.fishList = [];
    this.areaRadius = 38;
    this.nextJumpCooldown = 2.2;

    this._createSharedAssets();
    this._createSplashPool();
    this._spawnFish(count);
  }

  _createSharedAssets() {
    this.bodyGeo = buildKoiBodyGeometry();
    this.tailGeo = buildFlowingTailGeometry();
    this.dorsalGeo = buildDorsalFinGeometry();
    this.pecGeo = buildPectoralFinGeometry();

    this.variants = FISH_PALETTES.map((p) => {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: p.bodyColor,
        emissive: new THREE.Color(p.bodyEmissive),
        emissiveIntensity: 1.95,
        roughness: 0.3,
        metalness: 0.06
      });
      applyAtmosphericFog(bodyMat);

      // Opaque glowing fins ensure clean depth-sorting underneath the translucent water plane
      const finMat = new THREE.MeshStandardMaterial({
        color: p.finColor,
        emissive: new THREE.Color(p.finEmissive),
        emissiveIntensity: 1.65,
        roughness: 0.42,
        side: THREE.DoubleSide
      });
      applyAtmosphericFog(finMat);

      const glowTex = createFishGlowTexture(p.glowInner, p.glowMid, p.glowOuter);
      const glowMat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.55
      });

      return { bodyMat, finMat, glowMat };
    });
  }

  _createSplashPool() {
    const count = 64;
    this.drops = [];
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.drops.push({
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        life: 0
      });
      positions[i * 3 + 1] = -10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xd8f2f5,
      size: 0.13,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.splashPoints = new THREE.Points(geo, mat);
    this.splashPoints.frustumCulled = false;
    this.scene.add(this.splashPoints);
  }

  _spawnSplash(x, z, count = 12, energy = 1.0) {
    let spawned = 0;
    for (const d of this.drops) {
      if (d.life <= 0) {
        const a = Math.random() * Math.PI * 2;
        const spd = (0.5 + Math.random() * 1.4) * energy;
        d.pos.set(x, 0.06, z);
        d.vel.set(Math.cos(a) * spd, (1.5 + Math.random() * 1.9) * energy, Math.sin(a) * spd);
        d.life = 0.42 + Math.random() * 0.34;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  _createFishMesh(variantIndex, scale) {
    const v = this.variants[variantIndex];
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const body = new THREE.Mesh(this.bodyGeo, v.bodyMat);
    bodyGroup.add(body);

    const dorsal = new THREE.Mesh(this.dorsalGeo, v.finMat);
    dorsal.position.set(0, 0.068, -0.10);
    bodyGroup.add(dorsal);

    // Sweeping pectoral fins
    const leftFin = new THREE.Mesh(this.pecGeo, v.finMat);
    leftFin.position.set(-0.048, -0.015, -0.10);
    leftFin.rotation.y = Math.PI;
    leftFin.rotation.z = 0.25;
    const rightFin = new THREE.Mesh(this.pecGeo, v.finMat);
    rightFin.position.set(0.048, -0.015, -0.10);
    rightFin.rotation.z = -0.25;
    bodyGroup.add(leftFin, rightFin);

    // Articulated tail fin pivot for fluid swimming undulation
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 0.33);
    const tail = new THREE.Mesh(this.tailGeo, v.finMat);
    tailPivot.add(tail);
    bodyGroup.add(tailPivot);

    // Luminous water-surface glow aura following each fish
    const glow = new THREE.Sprite(v.glowMat.clone());
    glow.position.set(0, 0.03, 0);
    glow.scale.set(1.15, 1.15, 1);
    glow.renderOrder = 2;
    root.add(glow);

    root.scale.setScalar(scale);
    return { root, bodyGroup, tailPivot, leftFin, rightFin, glow };
  }

  _spawnFish(count) {
    for (let i = 0; i < count; i++) {
      const variantIndex = i % this.variants.length;
      const scale = 0.85 + Math.random() * 0.55;
      const parts = this._createFishMesh(variantIndex, scale);

      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const dist = 5 + Math.random() * 24;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const heading = Math.random() * Math.PI * 2;
      const swimDepth = -(0.32 + Math.random() * 0.46);

      parts.root.position.set(x, swimDepth, z);
      parts.root.rotation.y = heading;
      this.root.add(parts.root);

      this.fishList.push({
        ...parts,
        x,
        z,
        y: swimDepth,
        swimDepth,
        heading,
        turnRate: (Math.random() - 0.5) * 0.7,
        turnTimer: 1.5 + Math.random() * 3.5,
        speed: 1.05 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        scale,
        rippleTimer: Math.random() * 1.4,
        // Jumping state
        jumping: false,
        jumpT: 0,
        jumpDuration: 1.22,
        jumpHeight: 1.75,
        jumpSpeed: 3.1,
        wasAboveWater: false
      });
    }
  }

  _triggerFishJump(fish) {
    fish.jumping = true;
    fish.jumpT = 0;
    fish.jumpDuration = 1.08 + Math.random() * 0.36;
    fish.jumpHeight = 1.35 + Math.random() * 1.05;
    fish.jumpSpeed = 2.6 + Math.random() * 1.1;
    fish.wasAboveWater = false;
  }

  _emitSurfaceBreak(fish, time, boatPos, waterSystem, audioSystem, strength = 0.9) {
    this._spawnSplash(fish.x, fish.z, strength > 0.9 ? 13 : 10, strength);
    if (waterSystem) {
      waterSystem.addRipple(fish.x, fish.z, time, strength);
    }
    if (audioSystem && boatPos) {
      const dist = Math.hypot(fish.x - boatPos.x, fish.z - boatPos.z);
      if (dist < 32) {
        const proximity = Math.max(0.25, 1.0 - dist / 34);
        audioSystem.playFishJump(proximity * strength);
      }
    }
  }

  update(dt, time, boatPos, waterSystem, audioSystem) {
    // Periodically pick a nearby underwater fish to breach and leap gracefully out of the water!
    this.nextJumpCooldown -= dt;
    if (this.nextJumpCooldown <= 0 && boatPos) {
      this.nextJumpCooldown = 2.6 + Math.random() * 3.8;
      const candidates = this.fishList.filter((f) => {
        if (f.jumping) return false;
        const d = Math.hypot(f.x - boatPos.x, f.z - boatPos.z);
        return d > 4.2 && d < 27.0;
      });
      if (candidates.length > 0) {
        const chosen = candidates[Math.floor(Math.random() * candidates.length)];
        this._triggerFishJump(chosen);
      }
    }

    for (const f of this.fishList) {
      if (f.jumping) {
        // Parabolic breach arc starting from underwater swimDepth -> high into air -> diving back underwater!
        f.jumpT += dt / f.jumpDuration;
        const t = Math.min(1, f.jumpT);

        const fwdX = -Math.sin(f.heading);
        const fwdZ = -Math.cos(f.heading);
        f.x += fwdX * f.jumpSpeed * dt;
        f.z += fwdZ * f.jumpSpeed * dt;

        const totalAmp = f.jumpHeight - f.swimDepth;
        const y = f.swimDepth + 4.0 * totalAmp * t * (1.0 - t);
        const dy = 4.0 * totalAmp * (1.0 - 2.0 * t);
        const pitch = Math.atan2(dy, f.jumpSpeed * f.jumpDuration);

        // Trigger ripple + splash droplets + sound at exact moment the fish breaks OUT of & BACK INTO y = 0!
        const aboveWater = y > 0.0;
        if (aboveWater && !f.wasAboveWater) {
          this._emitSurfaceBreak(f, time, boatPos, waterSystem, audioSystem, 0.85);
        } else if (!aboveWater && f.wasAboveWater) {
          this._emitSurfaceBreak(f, time, boatPos, waterSystem, audioSystem, 0.98);
        }
        f.wasAboveWater = aboveWater;
        f.y = y;

        f.root.position.set(f.x, y, f.z);
        f.root.rotation.y = f.heading;
        f.bodyGroup.rotation.x = pitch;
        f.bodyGroup.rotation.z = Math.sin(t * Math.PI * 2) * 0.25;

        // Excited rapid tail flutter mid-air
        f.tailPivot.rotation.y = Math.sin(time * 24.0 + f.phase) * 0.55;
        f.leftFin.rotation.z = 0.45 + Math.sin(time * 18.0 + f.phase) * 0.15;
        f.rightFin.rotation.z = -0.45 - Math.sin(time * 18.0 + f.phase) * 0.15;
        f.glow.material.opacity = aboveWater ? 0.88 : 0.48;

        if (f.jumpT >= 1.0) {
          f.jumping = false;
          f.wasAboveWater = false;
          f.bodyGroup.rotation.set(0, 0, 0);
        }
      } else {
        // Serene meandering swim genuinely UNDERNEATH the translucent midnight water
        f.turnTimer -= dt;
        if (f.turnTimer <= 0) {
          f.turnTimer = 1.6 + Math.random() * 3.4;
          f.turnRate = (Math.random() - 0.5) * 0.9;
        }

        // Gently curve around the sampan hull (can glide gracefully close by underneath!)
        if (boatPos) {
          const dx = f.x - boatPos.x;
          const dz = f.z - boatPos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 2.6 && dist > 0.01) {
            const awayAngle = Math.atan2(-dx, -dz);
            let diff = awayAngle - f.heading;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            f.heading += diff * Math.min(1, dt * 2.2);
          } else if (dist > this.areaRadius) {
            const a = Math.random() * Math.PI * 2;
            const r = 12 + Math.random() * 20;
            f.x = boatPos.x + Math.cos(a) * r;
            f.z = boatPos.z + Math.sin(a) * r;
            f.heading = Math.random() * Math.PI * 2;
          }
        }

        f.heading += f.turnRate * dt;
        const fwdX = -Math.sin(f.heading);
        const fwdZ = -Math.cos(f.heading);
        f.x += fwdX * f.speed * dt;
        f.z += fwdZ * f.speed * dt;

        // Glide smoothly underneath the translucent water surface
        const depthY = f.swimDepth + Math.sin(time * 1.45 + f.phase) * 0.08;
        f.y = depthY;
        f.root.position.set(f.x, depthY, f.z);
        f.root.rotation.y = f.heading;

        // Fluid sinusoidal swimming tail & subtle body sway
        const wag = Math.sin(time * (6.2 + f.speed * 2.2) + f.phase);
        f.tailPivot.rotation.y = wag * 0.44;
        f.bodyGroup.rotation.y = -wag * 0.09;
        f.bodyGroup.rotation.x = Math.cos(time * 1.45 + f.phase) * 0.05;
        f.leftFin.rotation.z = 0.25 + wag * 0.08;
        f.rightFin.rotation.z = -0.25 - wag * 0.08;
        f.glow.material.opacity = 0.44 + 0.12 * Math.sin(time * 2.6 + f.phase);

        // Occasional delicate surface disturbance when a shallow fish glides right beneath the film
        f.rippleTimer -= dt;
        if (f.rippleTimer <= 0 && waterSystem && boatPos) {
          f.rippleTimer = 2.0 + Math.random() * 2.4;
          if (depthY > -0.45 && Math.hypot(f.x - boatPos.x, f.z - boatPos.z) < 20) {
            waterSystem.addRipple(f.x, f.z, time, 0.20);
          }
        }
      }
    }

    // Update glistening fish jump splash droplets
    const posAttr = this.splashPoints.geometry.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      if (d.life > 0) {
        d.life -= dt;
        d.vel.y -= 7.2 * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y < 0.02 || d.life <= 0) {
          d.life = 0;
          arr[i * 3 + 1] = -10;
        } else {
          arr[i * 3 + 0] = d.pos.x;
          arr[i * 3 + 1] = d.pos.y;
          arr[i * 3 + 2] = d.pos.z;
        }
      }
    }
    posAttr.needsUpdate = true;
  }
}
