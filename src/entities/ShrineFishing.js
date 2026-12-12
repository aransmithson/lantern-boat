export const SCHOOL_SECONDS = 60;
export const SCHOOL_RADIUS = 26;

export class ShrineFishing {
  schools = new Map();

  attract(shrine, time) {
    this.schools.set(shrine.id, { x: shrine.x, z: shrine.z, until: time + SCHOOL_SECONDS });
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
