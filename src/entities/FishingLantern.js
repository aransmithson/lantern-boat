export const BURN_SECONDS = 32;
export const FRESH_WATER_DISTANCE = 20;

export class FishingLantern {
  constructor() {
    this.reset();
  }

  reset() {
    this.lit = false;
    this.remaining = BURN_SECONDS;
    this.spot = null;
  }

  distanceToFreshWater(position) {
    if (this.remaining > 0) return 0;
    return Math.max(0, FRESH_WATER_DISTANCE - Math.hypot(position.x - this.spot.x, position.z - this.spot.z));
  }

  toggle(position) {
    if (this.lit) {
      this.lit = false;
      return true;
    }
    if (this.distanceToFreshWater(position) > 0) return false;
    if (this.remaining === 0) this.reset();
    this.spot ??= position.clone();
    this.lit = true;
    return true;
  }

  update(dt) {
    if (!this.lit) return false;
    this.remaining = Math.max(0, this.remaining - dt);
    this.lit = this.remaining > 0;
    return !this.lit;
  }
}
