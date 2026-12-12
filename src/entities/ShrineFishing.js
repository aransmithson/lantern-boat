export const SCHOOL_SECONDS = 60;
export const SCHOOL_RADIUS = 26;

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
    this.schools.set(site.id, { x: site.x, z: site.z, source, until: time + SCHOOL_SECONDS });
  }

  reset() {
    this.schools.clear();
    this.visitedRuins.clear();
  }

  nearby(position, time) {
    let nearest = null;
    let bestDistance = SCHOOL_RADIUS;
    for (const [id, school] of this.schools) {
      if (school.until <= time) {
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
}
