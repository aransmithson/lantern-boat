import { hash2D } from '../utils/noise.js';

export const SCHOOL_SECONDS = 60;
export const SCHOOL_RADIUS = 26;
export const FIRST_SHRINE_ID = 'hero-shrine-0';

export function fishingHabitat(site, source) {
  return source === 'shrine' && (site.id === FIRST_SHRINE_ID || hash2D(Math.floor(site.x), Math.floor(site.z), 1949) < 0.45)
    ? 'reeds' : 'open';
}

export function pickDiveSpot(school, boat, obstacles, random = Math.random) {
  let fallback = null;
  let bestSeparation = 0.75;
  for (let i = 0; i < 72; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 5 + random() * 10;
    const x = school.x + Math.cos(angle) * radius;
    const z = school.z + Math.sin(angle) * radius;
    const fromBoat = Math.hypot(x - boat.x, z - boat.z);
    if (fromBoat < 4.5 || fromBoat > 28) continue;
    if (obstacles.some((obstacle) => Math.hypot(obstacle.x - x, obstacle.z - z) < (obstacle.canopyRadius ?? obstacle.radius) + 0.75)) continue;

    if (!school.lastDive) return { x, z };
    const separation = Math.hypot(x - school.lastDive.x, z - school.lastDive.z);
    if (separation >= 3.5) return { x, z };
    if (separation > bestSeparation) {
      bestSeparation = separation;
      fallback = { x, z };
    }
  }
  return fallback;
}

export class ShrineFishing {
  schools = new Map();
  visitedRuins = new Set();
  firstLaunchPending = true;
  rippleSchool = null;
  nextRippleAt = 0;

  attract(shrine, time) {
    this.startSchool(shrine, 'shrine', time);
  }

  visitRuin(ruin, time) {
    if (this.visitedRuins.has(ruin.id)) return false;
    this.visitedRuins.add(ruin.id);
    this.startSchool(ruin, 'ruin', time);
    return true;
  }

  startSchool(site, source, time) {
    const holdOpen = source === 'shrine' && site.id === FIRST_SHRINE_ID && this.firstLaunchPending;
    this.schools.set(site.id, { x: site.x, z: site.z, source, habitat: fishingHabitat(site, source), until: holdOpen ? null : time + SCHOOL_SECONDS });
  }

  recordLaunch(school, spot, time) {
    school.lastDive = spot;
    this.firstLaunchPending = false;
    const intro = this.schools.get(FIRST_SHRINE_ID);
    if (intro?.until === null) intro.until = time + SCHOOL_SECONDS;
  }

  reset() {
    this.schools.clear();
    this.visitedRuins.clear();
    this.rippleSchool = null;
  }

  nearby(position, time) {
    let nearest = null;
    let bestDistance = SCHOOL_RADIUS;
    for (const [id, school] of this.schools) {
      if (school.until !== null && school.until <= time) {
        this.schools.delete(id);
        continue;
      }
      const distance = Math.hypot(position.x - school.x, position.z - school.z);
      if (distance <= bestDistance) {
        bestDistance = distance;
        nearest = school;
      }
    }
    return nearest;
  }

  showRipples(school, boat, time, water) {
    if (this.rippleSchool !== school) {
      this.rippleSchool = school;
      this.nextRippleAt = time;
    }
    if (!school || time < this.nextRippleAt) return;
    this.nextRippleAt = time + 2.1;
    const angle = Math.atan2(boat.z - school.z, boat.x - school.x) + 0.48 * Math.sin(time * 1.3);
    const x = school.x + 4.5 * Math.cos(angle);
    const z = school.z + 4.5 * Math.sin(angle);
    water.addRipple(x, z, time, 0.52);
    water.addRipple(x - 0.8 * Math.sin(angle), z + 0.8 * Math.cos(angle), time - 0.18, 0.29);
  }
}
