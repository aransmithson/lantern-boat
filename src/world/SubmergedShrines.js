import * as THREE from 'three';
import { applyAtmosphericFog } from '../scene/AtmosphereFog.js';
import { hash2D, hash2DInt, mulberry32 } from '../utils/noise.js';
import { FIRST_SHRINE_ID, fishingHabitat } from '../entities/ShrineFishing.js';
import { addReedShallows, createReedAssets } from './ReedShallows.js';

const SHRINE_CHUNK_SIZE = 72;
const ACTIVE_SHRINE_RADIUS = 2;

function createGlowTexture(innerHex, midHex, outerHex) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.35, midHex);
  g.addColorStop(1.0, outerHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an ornate half-submerged Vietnamese water shrine (Miếu Nước)
 * with stepped mossy stone base, curved upturned pagoda roof, and hanging lantern.
 */
function buildShrineStructure(materials) {
  const group = new THREE.Group();

  // Submerged mossy octagonal stone plinth stepping out of the water
  const plinthBot = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 1.2, 8), materials.mossStone);
  plinthBot.position.y = -0.32;
  const plinthMid = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.44, 0.42, 8), materials.stone);
  plinthMid.position.y = 0.42;
  const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.24, 8), materials.stone);
  plinthTop.position.y = 0.72;
  plinthMid.castShadow = true;
  plinthMid.receiveShadow = true;
  group.add(plinthBot, plinthMid, plinthTop);

  // Small carved stone incense altar pedestal in center
  const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.45, 8), materials.stone);
  altar.position.y = 1.04;
  group.add(altar);

  // 4 slender weathered timber shrine pillars
  const pillarOffsets = [
    [-0.64, -0.64],
    [0.64, -0.64],
    [0.64, 0.64],
    [-0.64, 0.64]
  ];
  const pillarGeo = new THREE.CylinderGeometry(0.075, 0.09, 2.05, 8);
  for (const [px, pz] of pillarOffsets) {
    const pillar = new THREE.Mesh(pillarGeo, materials.timber);
    pillar.position.set(px, 1.82, pz);
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Timber eaves beams
  const beamBox = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 1.55), materials.timber);
  beamBox.position.y = 2.84;
  group.add(beamBox);

  // Curved Vietnamese upturned double-tier pagoda roof
  const makeCurvedRoof = (baseRadius, height, yPos) => {
    const roofGeo = new THREE.ConeGeometry(baseRadius, height, 4, 5);
    roofGeo.rotateY(Math.PI / 4);
    const pos = roofGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      // t = 0 at eaves, 1 at peak
      const t = THREE.MathUtils.clamp((y + height * 0.5) / height, 0, 1);
      // Graceful concave pagoda sweep & upturned eaves corners
      const flare = 1.0 + Math.pow(1 - t, 2.2) * 0.28;
      const cornerDist = Math.hypot(x, z) / baseRadius;
      const cornerLift = Math.pow(Math.max(0, cornerDist - 0.55), 1.8) * 0.48 * (1 - t);
      pos.setXYZ(i, x * flare, y + cornerLift, z * flare);
    }
    roofGeo.computeVertexNormals();
    const mesh = new THREE.Mesh(roofGeo, materials.roof);
    mesh.position.y = yPos;
    mesh.castShadow = true;
    return mesh;
  };

  const lowerRoof = makeCurvedRoof(1.75, 0.85, 3.22);
  const upperRoof = makeCurvedRoof(1.12, 0.72, 3.92);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.46, 8), materials.gold);
  finial.position.y = 4.46;
  const finialOrb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), materials.gold);
  finialOrb.position.y = 4.24;
  group.add(lowerRoof, upperRoof, finial, finialOrb);

  // Central hanging shrine lantern (transforms from unlit misty slate to radiant warm gold!)
  const lanternCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6), materials.timber);
  lanternCord.position.y = 2.52;
  group.add(lanternCord);

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0x6f8699,
    emissive: new THREE.Color(0x4b7496),
    emissiveIntensity: 0.55,
    roughness: 0.48
  });
  applyAtmosphericFog(lanternMat);

  const lanternBody = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), lanternMat);
  lanternBody.scale.set(0.92, 1.25, 0.92);
  lanternBody.position.y = 2.02;
  group.add(lanternBody);

  const capGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.06, 12);
  const topCap = new THREE.Mesh(capGeo, materials.timber);
  topCap.position.y = 2.32;
  const botCap = new THREE.Mesh(capGeo, materials.timber);
  botCap.position.y = 1.72;
  group.add(topCap, botCap);

  // Soft beacon halo (cool silver-blue when unlit, rich warm golden bloom when lit!)
  const unlitHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: materials.coolHaloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.52
    })
  );
  unlitHalo.position.y = 2.05;
  unlitHalo.scale.set(2.4, 2.4, 1);
  group.add(unlitHalo);

  const litHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: materials.warmHaloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.0
    })
  );
  litHalo.position.y = 2.05;
  litHalo.scale.set(4.2, 4.2, 1);
  group.add(litHalo);

  return {
    group,
    lanternMat,
    unlitHalo,
    litHalo
  };
}

export class SubmergedShrineSystem {
  constructor(scene, seed = 2026, lilies = null) {
    this.scene = scene;
    this.seed = seed;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.shrines = new Map();
    this.litIds = new Set();
    this.flyingEmbers = [];
    this.sparkBursts = [];
    this.colliders = [];
    this.lilies = lilies;
    this.reeds = createReedAssets();

    this._createSharedMaterials();
    this._createShrineLightPool();
    this._createSparkParticlePool();
    this._placeHeroShrine();
    this.update(0, 0, null, null, null, null);
  }

  /**
   * Fixed pool of 4 shrine PointLights pre-added to the scene at startup so
   * lighting a shrine never changes NUM_POINT_LIGHTS or triggers shader recompiles.
   */
  _createShrineLightPool() {
    this.lightPool = [];
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xff9c42, 0, 22, 1.45);
      light.position.set(0, -50, 0);
      this.scene.add(light);
      this.lightPool.push({ light, owner: null });
    }
    this.nextLightSlot = 0;
  }

  _createSharedMaterials() {
    const stone = new THREE.MeshStandardMaterial({
      color: 0x525a5d,
      roughness: 0.94,
      metalness: 0.04
    });
    const mossStone = new THREE.MeshStandardMaterial({
      color: 0x2f3f33,
      roughness: 0.96,
      metalness: 0.02
    });
    const timber = new THREE.MeshStandardMaterial({
      color: 0x3b261b,
      roughness: 0.88,
      metalness: 0.04
    });
    const roof = new THREE.MeshStandardMaterial({
      color: 0x342930,
      roughness: 0.8,
      metalness: 0.08
    });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xd4a44a,
      roughness: 0.42,
      metalness: 0.65
    });

    for (const m of [stone, mossStone, timber, roof, gold]) {
      applyAtmosphericFog(m);
    }

    this.materials = {
      stone,
      mossStone,
      timber,
      roof,
      gold,
      coolHaloTex: createGlowTexture(
        'rgba(185, 224, 255, 0.85)',
        'rgba(105, 165, 220, 0.32)',
        'rgba(50, 95, 150, 0)'
      ),
      warmHaloTex: createGlowTexture(
        'rgba(255, 238, 175, 0.92)',
        'rgba(255, 152, 58, 0.44)',
        'rgba(220, 72, 20, 0)'
      )
    };
  }

  _createSparkParticlePool() {
    const count = 90;
    this.sparks = [];
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.sparks.push({
        pos: new THREE.Vector3(0, -20, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.5
      });
      positions[i * 3 + 1] = -20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.materials.warmHaloTex,
      size: 0.42,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.sparkPoints = new THREE.Points(geo, mat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);
  }

  _spawnAwakenBurst(worldPos) {
    let spawned = 0;
    for (const s of this.sparks) {
      if (s.life <= 0) {
        const a = Math.random() * Math.PI * 2;
        const speed = 0.6 + Math.random() * 1.9;
        s.pos.set(worldPos.x, 2.05, worldPos.z);
        s.vel.set(Math.cos(a) * speed, 1.2 + Math.random() * 2.4, Math.sin(a) * speed);
        s.life = 1.4 + Math.random() * 1.2;
        s.maxLife = s.life;
        spawned++;
        if (spawned >= 28) break;
      }
    }
  }

  _placeHeroShrine() {
    // First inviting river shrine visible softly ahead down the opening misty channel
    this._addShrine(FIRST_SHRINE_ID, 8.2, -32.5, 0.45);
  }

  _addShrine(id, x, z, rotY) {
    if (this.shrines.has(id)) return;
    const built = buildShrineStructure(this.materials);
    built.group.position.set(x, 0, z);
    built.group.rotation.y = rotY;
    this.root.add(built.group);

    const alreadyLit = this.litIds.has(id);
    const habitat = fishingHabitat({ id, x, z }, 'shrine');
    const shrine = {
      id,
      x,
      z,
      group: built.group,
      habitat,
      pads: habitat === 'reeds' ? addReedShallows(built.group, this.reeds, this.lilies) : null,
      lanternMat: built.lanternMat,
      unlitHalo: built.unlitHalo,
      litHalo: built.litHalo,
      lit: alreadyLit,
      lighting: false,
      litProgress: alreadyLit ? 1 : 0,
      lightSlot: null,
      phase: Math.random() * Math.PI * 2
    };

    if (alreadyLit) {
      this._applyLitVisuals(shrine, 1);
      this._attachShrineLight(shrine);
    }

    this.shrines.set(id, shrine);
    this._rebuildColliders();
  }

  _attachShrineLight(shrine) {
    if (shrine.lightSlot) return;
    const slot = this.lightPool[this.nextLightSlot];
    this.nextLightSlot = (this.nextLightSlot + 1) % this.lightPool.length;
    if (slot.owner && slot.owner !== shrine) {
      slot.owner.lightSlot = null;
    }
    slot.owner = shrine;
    slot.light.position.set(shrine.x, 2.05, shrine.z);
    slot.light.intensity = 0;
    shrine.lightSlot = slot;
  }

  _releaseShrineLight(shrine) {
    if (shrine.lightSlot) {
      shrine.lightSlot.light.intensity = 0;
      shrine.lightSlot.owner = null;
      shrine.lightSlot = null;
    }
  }

  _applyLitVisuals(shrine, t) {
    shrine.lanternMat.color.lerpColors(new THREE.Color(0x6f8699), new THREE.Color(0xffe0a3), t);
    shrine.lanternMat.emissive.lerpColors(new THREE.Color(0x4b7496), new THREE.Color(0xff9436), t);
    shrine.lanternMat.emissiveIntensity = THREE.MathUtils.lerp(0.55, 2.6, t);
    shrine.unlitHalo.material.opacity = (1 - t) * 0.52;
    shrine.litHalo.material.opacity = t * 0.92;
  }

  _rebuildColliders() {
    this.colliders = [];
    for (const s of this.shrines.values()) {
      this.colliders.push({ x: s.x, z: s.z, radius: 2.05 });
    }
  }

  _streamAround(focusPos) {
    const cx0 = Math.floor(focusPos.x / SHRINE_CHUNK_SIZE);
    const cz0 = Math.floor(focusPos.z / SHRINE_CHUNK_SIZE);
    const needed = new Set([FIRST_SHRINE_ID]);

    for (let dx = -ACTIVE_SHRINE_RADIUS; dx <= ACTIVE_SHRINE_RADIUS; dx++) {
      for (let dz = -ACTIVE_SHRINE_RADIUS; dz <= ACTIVE_SHRINE_RADIUS; dz++) {
        const cx = cx0 + dx;
        const cz = cz0 + dz;
        const id = `shrine:${cx},${cz}`;
        // ~65% of macro-chunks hold a serene river shrine
        if (hash2D(cx, cz, this.seed + 5511) > 0.65) continue;

        const rand = mulberry32(hash2DInt(cx, cz, this.seed + 7717));
        const sx = (cx + 0.2 + rand() * 0.6) * SHRINE_CHUNK_SIZE;
        const sz = (cz + 0.2 + rand() * 0.6) * SHRINE_CHUNK_SIZE;

        // Avoid overlapping hero shrine or spawn
        if (sx * sx + sz * sz < 42 * 42) continue;
        if (Math.hypot(sx - 8.2, sz + 32.5) < 24) continue;

        needed.add(id);
        this._addShrine(id, sx, sz, rand() * Math.PI * 2);
      }
    }

    let removed = false;
    for (const [id, shrine] of this.shrines.entries()) {
      if (!needed.has(id)) {
        this._releaseShrineLight(shrine);
        shrine.pads?.dispose();
        this.root.remove(shrine.group);
        this.shrines.delete(id);
        removed = true;
      }
    }
    if (removed) this._rebuildColliders();
  }

  getLitCount() {
    return this.litIds.size;
  }

  restoreLit(ids) {
    for (const id of ids) {
      this.litIds.add(id);
      const shrine = this.shrines.get(id);
      if (!shrine || shrine.lit) continue;
      shrine.lit = true;
      shrine.litProgress = 1;
      this._applyLitVisuals(shrine, 1);
      this._attachShrineLight(shrine);
    }
  }

  reseed(newSeed) {
    this.seed = newSeed;
    for (const s of this.shrines.values()) {
      this._releaseShrineLight(s);
      s.pads?.dispose();
      this.root.remove(s.group);
    }
    this.shrines.clear();
    this.litIds.clear();
    for (const e of this.flyingEmbers) {
      this.scene.remove(e.sprite);
    }
    this.flyingEmbers = [];
    this._placeHeroShrine();
  }

  update(dt, time, boat, waterSystem, audioSystem, onShrineLit, allowLighting = true) {
    if (boat) {
      this._streamAround(boat.position);
    }

    // Check proximity to unlit shrines & animate beacon glow
    for (const shrine of this.shrines.values()) {
      if (!shrine.lit && !shrine.lighting) {
        const pulse = 0.42 + 0.22 * Math.sin(time * 2.1 + shrine.phase);
        shrine.unlitHalo.material.opacity = pulse;
        const sc = 2.15 + 0.35 * Math.sin(time * 2.1 + shrine.phase);
        shrine.unlitHalo.scale.set(sc, sc, 1);

        if (boat && allowLighting) {
          const dist = Math.hypot(boat.position.x - shrine.x, boat.position.z - shrine.z);
          if (dist < 8.2) {
            // Launch a golden ember from the boat's Hội An lantern to awaken the shrine!
            shrine.lighting = true;
            const startPos = boat.getLanternWorldPosition().clone();
            const emberSprite = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: this.materials.warmHaloTex,
                transparent: true,
                depthWrite: false,
                blending: THREE.AdditiveBlending
              })
            );
            emberSprite.scale.set(0.95, 0.95, 1);
            emberSprite.position.copy(startPos);
            this.scene.add(emberSprite);

            this.flyingEmbers.push({
              shrine,
              sprite: emberSprite,
              start: startPos,
              end: new THREE.Vector3(shrine.x, 2.05, shrine.z),
              t: 0
            });
          }
        }
      } else if (shrine.lit) {
        if (shrine.litProgress < 1) {
          shrine.litProgress = Math.min(1, shrine.litProgress + dt * 1.4);
          this._applyLitVisuals(shrine, shrine.litProgress);
        }
        const flick = 1.0 + Math.sin(time * 6.4 + shrine.phase) * 0.05;
        shrine.litHalo.scale.set(4.1 * flick, 4.1 * flick, 1);
        if (shrine.lightSlot) {
          shrine.lightSlot.light.intensity = 4.6 * shrine.litProgress * flick;
        }
      }
    }

    // Animate golden embers arcing gracefully from boat lantern into shrines
    for (let i = this.flyingEmbers.length - 1; i >= 0; i--) {
      const e = this.flyingEmbers[i];
      e.t += dt * 1.05;
      const p = Math.min(1, e.t);
      const ease = p * p * (3 - 2 * p);
      e.sprite.position.lerpVectors(e.start, e.end, ease);
      e.sprite.position.y += Math.sin(p * Math.PI) * 1.65;

      if (p >= 1) {
        this.scene.remove(e.sprite);
        this.flyingEmbers.splice(i, 1);

        e.shrine.lit = true;
        e.shrine.lighting = false;
        this.litIds.add(e.shrine.id);
        this._attachShrineLight(e.shrine);
        this._spawnAwakenBurst(e.end);

        if (waterSystem) waterSystem.addRipple(e.shrine.x, e.shrine.z, time, 1.15);
        if (audioSystem) audioSystem.playShrineLit();
        if (onShrineLit) onShrineLit(this.litIds.size, e.shrine);
      }
    }

    // Update golden awaken spark particles
    const posAttr = this.sparkPoints.geometry.attributes.position;
    const arr = posAttr.array;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (s.life > 0) {
        s.life -= dt;
        s.vel.y -= 0.75 * dt;
        s.vel.multiplyScalar(Math.exp(-dt * 0.9));
        s.pos.addScaledVector(s.vel, dt);
        if (s.life <= 0) {
          arr[i * 3 + 1] = -20;
        } else {
          arr[i * 3 + 0] = s.pos.x;
          arr[i * 3 + 1] = s.pos.y;
          arr[i * 3 + 2] = s.pos.z;
        }
      }
    }
    posAttr.needsUpdate = true;
  }
}
