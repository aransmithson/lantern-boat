import * as THREE from 'three';
import {
  buildBlossomTreeArchetype,
  createBlossomFrondTexture,
  createLilyPadTexture
} from './TreeBuilder.js';
import { applyAtmosphericFog } from '../scene/AtmosphereFog.js';
import { fbm2D, hash2D, hash2DInt, mulberry32 } from '../utils/noise.js';

const CHUNK_SIZE = 44;
const ACTIVE_RADIUS = 4; // Circular radius of 4 chunks (~176m spawn edge, hidden deep inside fog)
const ACTIVE_RADIUS_SQ = ACTIVE_RADIUS * ACTIVE_RADIUS;

export class ProceduralWorld {
  constructor(scene, seed = 2026) {
    this.scene = scene;
    this.seed = seed;

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);

    this.chunks = new Map();
    this.colliders = []; // Active trees; radius is the trunk footprint.
    this.lilyMeshes = [];

    this._createSharedMaterials();
    this._buildArchetypes();
    this._placeHeroStartingVista();
    this.update(new THREE.Vector3(0, 0, 0), 0);
  }

  _createSharedMaterials() {
    this.trunkMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02
    });
    applyAtmosphericFog(this.trunkMaterial);

    // Restored original v1 canopy material contrast (lush coral-pink tops over deep crimson undersides)
    this.canopyCoreMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
      emissive: new THREE.Color(0x3a0f1c),
      emissiveIntensity: 0.32
    });
    applyAtmosphericFog(this.canopyCoreMaterial);

    const frondTex = createBlossomFrondTexture();
    this.frondMaterial = new THREE.MeshLambertMaterial({
      map: frondTex,
      vertexColors: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0x451324),
      emissiveIntensity: 0.28
    });

    // Subtle wind breathing on feathery blossom fronds + unified sky-matched aerial fog
    this.frondTimeUniform = { value: 0 };
    applyAtmosphericFog(this.frondMaterial, (shader) => {
      shader.uniforms.uWindTime = this.frondTimeUniform;
      shader.vertexShader =
        `uniform float uWindTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float sway = sin(uWindTime * 0.9 + position.x * 0.35 + position.z * 0.35 + position.y * 0.2) * 0.14;
          transformed.x += sway;
          transformed.z += sway * 0.65;
          `
        );
    });

    const lilyTex = createLilyPadTexture();
    this.lilyMaterial = new THREE.MeshStandardMaterial({
      map: lilyTex,
      transparent: true,
      alphaTest: 0.2,
      roughness: 0.62,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    applyAtmosphericFog(this.lilyMaterial);

    this.mossMaterial = new THREE.MeshStandardMaterial({
      color: 0x26311f,
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      opacity: 0.68
    });
    applyAtmosphericFog(this.mossMaterial);
  }

  _buildArchetypes() {
    const variants = ['grand', 'wide', 'tall', 'grand', 'slender', 'wide', 'tall'];
    this.archetypes = variants.map((variant, idx) =>
      buildBlossomTreeArchetype(this.seed + idx * 7919, variant)
    );

    this.lilyGeo = new THREE.CircleGeometry(1, 18);
    this.lilyGeo.rotateX(-Math.PI / 2);

    this.mossGeo = new THREE.IcosahedronGeometry(1.15, 1);
    this.mossGeo.scale(1.6, 0.22, 1.4);
  }

  _createTreeInstance(archIndex, x, z, scale, rotY) {
    const arch = this.archetypes[archIndex % this.archetypes.length];
    const treeGroup = new THREE.Group();
    treeGroup.position.set(x, 0, z);
    treeGroup.rotation.y = rotY;
    treeGroup.scale.setScalar(scale);

    const trunkMesh = new THREE.Mesh(arch.trunkGeometry, this.trunkMaterial);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;
    treeGroup.add(trunkMesh);

    const coreMesh = new THREE.Mesh(arch.canopyCoreGeometry, this.canopyCoreMaterial);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    treeGroup.add(coreMesh);

    const frondMesh = new THREE.Mesh(arch.frondGeometry, this.frondMaterial);
    treeGroup.add(frondMesh);

    return {
      group: treeGroup,
      collider: {
        x,
        z,
        radius: arch.collisionRadius * scale,
        canopyRadius: arch.canopyRadius * scale * 0.75
      }
    };
  }

  _createLilyCluster(parent, cx, cz, count, rand, spread = 2.8) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.pow(rand(), 0.7) * spread;
      const lx = cx + Math.cos(a) * d;
      const lz = cz + Math.sin(a) * d;
      const padRadius = 0.42 + rand() * 0.56;

      const pad = new THREE.Mesh(this.lilyGeo, this.lilyMaterial);
      pad.position.set(lx, 0.025 + rand() * 0.01, lz);
      pad.scale.setScalar(padRadius);
      pad.rotation.y = rand() * Math.PI * 2;
      pad.userData = {
        phase: rand() * Math.PI * 2,
        baseY: 0.028
      };
      parent.add(pad);
      this.lilyMeshes.push(pad);
    }
  }

  /**
   * Composes the iconic starting vista inspired by the reference screenshot:
   * - Clear open glassy channel in front of the boat at (0, 0)
   * - Towering wide blossom umbrella framing left-midground
   * - Close detailed coral-blossom tree framing right foreground
   * - Tall slender multi-trunked trees rising through center-distance mist
   * - Rosy-mauve floating lily pads in the lower-left foreground near the sampan
   */
  _placeHeroStartingVista() {
    this.heroGroup = new THREE.Group();
    this.heroColliders = [];
    const rand = mulberry32(this.seed + 999);

    const heroTrees = [
      // Iconic large left umbrella tree
      { arch: 1, x: -15.5, z: -16.5, scale: 1.18, rot: 0.5 },
      // Iconic close right foreground coral-blossom tree
      { arch: 0, x: 13.8, z: -9.5, scale: 1.05, rot: 2.1 },
      // Tall cathedral-like center-midground cluster
      { arch: 2, x: -1.8, z: -31.0, scale: 1.28, rot: 1.2 },
      // Soft misty midground left-center & right-center trees
      { arch: 4, x: -10.5, z: -39.0, scale: 1.08, rot: 3.4 },
      { arch: 6, x: 11.5, z: -34.5, scale: 1.22, rot: 4.1 },
      // Distant ghostly silhouettes deeper down the waterway
      { arch: 5, x: 3.2, z: -56.0, scale: 1.35, rot: 0.9 },
      { arch: 3, x: -24.0, z: -46.0, scale: 1.25, rot: 2.8 },
      { arch: 1, x: 25.5, z: -27.0, scale: 1.15, rot: 5.0 },
      // Gentle framing behind the spawn so orbiting camera stays lush
      { arch: 2, x: -18.5, z: 16.0, scale: 1.1, rot: 1.7 },
      { arch: 4, x: 19.0, z: 14.5, scale: 1.0, rot: 4.4 }
    ];

    for (const ht of heroTrees) {
      const { group, collider } = this._createTreeInstance(
        ht.arch,
        ht.x,
        ht.z,
        ht.scale,
        ht.rot + (rand() - 0.5) * 0.4
      );
      this.heroGroup.add(group);
      this.heroColliders.push(collider);

      // Subtle submerged moss clump near trunk roots
      const moss = new THREE.Mesh(this.mossGeo, this.mossMaterial);
      moss.position.set(ht.x + (rand() - 0.5) * 2.5, -0.14, ht.z + (rand() - 0.5) * 2.5);
      moss.scale.multiplyScalar(1.2 + rand() * 0.9);
      moss.rotation.y = rand() * Math.PI * 2;
      this.heroGroup.add(moss);
    }

    // Iconic foreground crimson-mauve lily pads at lower-left near the boat
    this._createLilyCluster(this.heroGroup, -3.6, 3.8, 5, rand, 1.9);
    this._createLilyCluster(this.heroGroup, -11.5, -11.0, 6, rand, 3.2);
    this._createLilyCluster(this.heroGroup, 9.8, -6.5, 5, rand, 2.8);

    this.rootGroup.add(this.heroGroup);
  }

  _isInHeroExclusionZone(x, z) {
    // Keep the starting vista clean and strictly composed
    if (x * x + z * z < 28 * 28) return true;
    // Also keep the opening forward lagoon corridor open
    if (Math.abs(x) < 12 && z < 8 && z > -46) return true;
    return false;
  }

  _isInWindingWaterway(x, z) {
    // Carve natural meandering canals using smooth 2D noise so the player can always explore freely
    const n1 = fbm2D(x * 0.014, z * 0.014, this.seed + 313, 3);
    const n2 = fbm2D(x * 0.018 + 19.4, z * 0.018 - 8.2, this.seed + 701, 2);
    // Ridged channel band around 0.5
    const band1 = Math.abs(n1 - 0.5);
    const band2 = Math.abs(n2 - 0.5);
    return band1 < 0.085 || band2 < 0.075;
  }

  _buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const chunkGroup = new THREE.Group();
    const chunkColliders = [];
    const chunkLilies = [];
    const rand = mulberry32(hash2DInt(cx, cz, this.seed + 4242));

    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    // Candidate tree spots on a jittered grid inside the chunk
    const cells = 3;
    const cellStep = CHUNK_SIZE / cells;

    for (let gx = 0; gx < cells; gx++) {
      for (let gz = 0; gz < cells; gz++) {
        // Density modulated by macro forest noise for groves & open misty clearings
        const px = baseX + (gx + 0.18 + rand() * 0.64) * cellStep;
        const pz = baseZ + (gz + 0.18 + rand() * 0.64) * cellStep;

        if (this._isInHeroExclusionZone(px, pz)) continue;
        if (this._isInWindingWaterway(px, pz)) continue;

        const groveNoise = fbm2D(px * 0.02, pz * 0.02, this.seed + 111, 2);
        if (rand() > 0.42 + groveNoise * 0.44) continue;

        const archIndex = Math.floor(rand() * this.archetypes.length);
        const scale = 0.78 + rand() * 0.62;
        const rotY = rand() * Math.PI * 2;

        const { group, collider } = this._createTreeInstance(archIndex, px, pz, scale, rotY);
        chunkGroup.add(group);
        chunkColliders.push(collider);

        // Occasional lily pads near tree roots
        if (rand() < 0.48) {
          const padCount = 2 + Math.floor(rand() * 4);
          const ox = px + (rand() - 0.5) * 7.0;
          const oz = pz + (rand() - 0.5) * 7.0;
          for (let p = 0; p < padCount; p++) {
            const a = rand() * Math.PI * 2;
            const d = rand() * 2.5;
            const pad = new THREE.Mesh(this.lilyGeo, this.lilyMaterial);
            pad.position.set(ox + Math.cos(a) * d, 0.025 + rand() * 0.01, oz + Math.sin(a) * d);
            pad.scale.setScalar(0.38 + rand() * 0.52);
            pad.rotation.y = rand() * Math.PI * 2;
            pad.userData = { phase: rand() * Math.PI * 2, baseY: 0.026 };
            chunkGroup.add(pad);
            chunkLilies.push(pad);
          }
        }

        // Occasional murky submerged moss shadow around base
        if (rand() < 0.4) {
          const moss = new THREE.Mesh(this.mossGeo, this.mossMaterial);
          moss.position.set(px + (rand() - 0.5) * 3.0, -0.15, pz + (rand() - 0.5) * 3.0);
          moss.scale.multiplyScalar(0.9 + rand() * 1.1);
          moss.rotation.y = rand() * Math.PI * 2;
          chunkGroup.add(moss);
        }
      }
    }

    // Extra floating lily clusters along open water edges
    if (hash2D(cx, cz, this.seed + 888) > 0.45) {
      const lx = baseX + rand() * CHUNK_SIZE;
      const lz = baseZ + rand() * CHUNK_SIZE;
      if (!this._isInHeroExclusionZone(lx, lz)) {
        const count = 3 + Math.floor(rand() * 4);
        for (let i = 0; i < count; i++) {
          const a = rand() * Math.PI * 2;
          const d = rand() * 2.4;
          const pad = new THREE.Mesh(this.lilyGeo, this.lilyMaterial);
          pad.position.set(lx + Math.cos(a) * d, 0.026, lz + Math.sin(a) * d);
          pad.scale.setScalar(0.42 + rand() * 0.5);
          pad.rotation.y = rand() * Math.PI * 2;
          pad.userData = { phase: rand() * Math.PI * 2, baseY: 0.026 };
          chunkGroup.add(pad);
          chunkLilies.push(pad);
        }
      }
    }

    this.rootGroup.add(chunkGroup);
    this.chunks.set(key, {
      group: chunkGroup,
      colliders: chunkColliders,
      lilies: chunkLilies
    });
  }

  _rebuildActiveColliders() {
    this.colliders = [...this.heroColliders];
    for (const ch of this.chunks.values()) {
      for (const col of ch.colliders) {
        this.colliders.push(col);
      }
    }
  }

  update(focusPos, time) {
    this.frondTimeUniform.value = time;

    const centerCX = Math.floor(focusPos.x / CHUNK_SIZE);
    const centerCZ = Math.floor(focusPos.z / CHUNK_SIZE);

    let changed = false;
    const needed = new Set();

    for (let dx = -ACTIVE_RADIUS; dx <= ACTIVE_RADIUS; dx++) {
      for (let dz = -ACTIVE_RADIUS; dz <= ACTIVE_RADIUS; dz++) {
        if (dx * dx + dz * dz > ACTIVE_RADIUS_SQ) continue;
        const cx = centerCX + dx;
        const cz = centerCZ + dz;
        const key = `${cx},${cz}`;
        needed.add(key);
        if (!this.chunks.has(key)) {
          this._buildChunk(cx, cz);
          changed = true;
        }
      }
    }

    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.rootGroup.remove(chunk.group);
        this.chunks.delete(key);
        changed = true;
      }
    }

    if (changed) {
      this._rebuildActiveColliders();
    }

    // Subtle floating motion for hero & active chunk lily pads
    for (const pad of this.lilyMeshes) {
      pad.position.y = pad.userData.baseY + Math.sin(time * 1.1 + pad.userData.phase) * 0.008;
    }
    for (const ch of this.chunks.values()) {
      for (const pad of ch.lilies) {
        pad.position.y = pad.userData.baseY + Math.sin(time * 1.1 + pad.userData.phase) * 0.008;
      }
    }
  }

  reseed(newSeed) {
    this.seed = newSeed;

    // Clear existing chunks and hero vista
    for (const chunk of this.chunks.values()) {
      this.rootGroup.remove(chunk.group);
    }
    this.chunks.clear();
    if (this.heroGroup) {
      this.rootGroup.remove(this.heroGroup);
    }
    this.lilyMeshes = [];

    // Dispose old archetype geometries
    for (const arch of this.archetypes) {
      arch.trunkGeometry.dispose();
      arch.canopyCoreGeometry.dispose();
      arch.frondGeometry.dispose();
    }

    this._buildArchetypes();
    this._placeHeroStartingVista();
    this.update(new THREE.Vector3(0, 0, 0), 0);
  }
}
