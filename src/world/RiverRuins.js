import * as THREE from 'three';
import { hash2DInt, mulberry32 } from '../utils/noise.js';
import { createRuinModel, RUIN_VARIANTS } from './RuinModel.js';

export const RUIN_CELL_SIZE = 56;
export const RUIN_VISIT_RADIUS = 12;
const RUIN_RADIUS = 4;

export function planRuin(cx, cz, seed, trees, shrines) {
  const siteSeed = hash2DInt(cx, cz, seed + 8297);
  const random = mulberry32(siteSeed);
  const openingReach = cx === -1 && cz === -1;
  if (random() > 0.58 && !openingReach) return null;
  const variant = Math.floor(random() * RUIN_VARIANTS.length);
  const yaw = random() * Math.PI * 2;
  for (let i = 0; i < 32; i++) {
    const x = cx * RUIN_CELL_SIZE + 10 + random() * 36;
    const z = cz * RUIN_CELL_SIZE + 10 + random() * 36;
    if (Math.hypot(x, z) < 33) continue;
    if (shrines.some((shrine) => Math.hypot(x - shrine.x, z - shrine.z) < 23)) continue;
    if (trees.some((tree) => Math.hypot(x - tree.x, z - tree.z)
      < Math.max(tree.radius + RUIN_RADIUS + 1, (tree.canopyRadius ?? 0) + 1))) continue;
    return { id: `ruin:${cx},${cz}`, x, z, yaw, seed: siteSeed, variant, radius: RUIN_RADIUS };
  }
  return null;
}

export class RiverRuins {
  constructor(scene, seed) {
    this.seed = seed;
    this.root = new THREE.Group();
    this.root.name = 'River ruins';
    this.cells = new Map();
    this.colliders = [];
    // One reusable light illuminates nearby masonry without recompiling scene shaders.
    this.lanternLight = new THREE.PointLight(0xffb25b, 0, 15, 1.7);
    scene.add(this.root, this.lanternLight);
  }

  reseed(seed) {
    this.seed = seed;
    for (const site of this.cells.values()) this.remove(site);
    this.cells.clear();
    this.colliders = [];
    this.center = null;
    this.lanternLight.intensity = 0;
  }

  remove(site) {
    if (!site) return;
    this.root.remove(site.model);
    site.model.getObjectByName('Ruin Masonry')?.geometry.dispose();
  }

  nearest(position, radius) {
    let nearest = null;
    let distance = radius;
    for (const site of this.colliders) {
      const next = Math.hypot(site.x - position.x, site.z - position.z);
      if (next > distance) continue;
      nearest = site;
      distance = next;
    }
    return nearest;
  }

  update(position, trees, shrines, time) {
    const cx = Math.floor(position.x / RUIN_CELL_SIZE);
    const cz = Math.floor(position.z / RUIN_CELL_SIZE);
    const center = `${cx},${cz}`;
    if (center !== this.center) {
      this.center = center;
      const needed = new Set();
      for (const [dx, dz] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const key = `${cx + dx},${cz + dz}`;
        needed.add(key);
        if (this.cells.has(key)) continue;
        const site = planRuin(cx + dx, cz + dz, this.seed, trees, shrines);
        if (site) {
          site.model = createRuinModel(site.variant, mulberry32(site.seed));
          site.model.name = RUIN_VARIANTS[site.variant];
          site.model.position.set(site.x, 0, site.z);
          site.model.rotation.y = site.yaw;
          site.lantern = site.model.getObjectByName('Ruin Lantern');
          this.root.add(site.model);
        }
        this.cells.set(key, site);
      }
      for (const [key, site] of this.cells) {
        if (needed.has(key)) continue;
        this.remove(site);
        this.cells.delete(key);
      }
      this.colliders = [...this.cells.values()].filter(Boolean);
    }

    const lit = this.nearest(position, 28);
    if (lit?.lantern) {
      lit.lantern.getWorldPosition(this.lanternLight.position);
      this.lanternLight.intensity = 3.8 + 0.16 * Math.sin(time * 6.2);
    } else {
      this.lanternLight.intensity = 0;
    }
  }
}
