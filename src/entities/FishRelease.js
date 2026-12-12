import * as THREE from 'three';

const PICK_UP = 0.55;
const TOSS = 1.08;
const SETTLE = 0.28;
const FLIGHT = 0.62;
const { smoothstep } = THREE.MathUtils;

export class FishRelease {
  constructor(scene) {
    this.scene = scene;
    this.gripTarget = new THREE.Vector3();
    this.pickupTarget = new THREE.Vector3();
    this.heldStart = new THREE.Vector3();
    this.start = new THREE.Vector3();
    this.end = new THREE.Vector3();
    this.launchRotation = new THREE.Quaternion();
    this.fish = null;
  }

  begin(fish, hull, time) {
    this.reset();
    hull.attach(fish);
    this.fish = fish;
    this.startedAt = time;
    this.airborne = false;
  }

  reset() {
    this.fish?.removeFromParent();
    this.fish = null;
  }

  reach(time) {
    if (!this.fish) return 0;
    const age = time - this.startedAt;
    return smoothstep(age, 0, PICK_UP) * (1 - smoothstep(age, PICK_UP, TOSS));
  }

  aimHand(normalTarget, character, time) {
    if (!this.fish) return 0;
    const age = time - this.startedAt;
    const release = 1 - smoothstep(age, TOSS, TOSS + SETTLE);
    if (age < PICK_UP) {
      character.worldToLocal(this.fish.getWorldPosition(this.pickupTarget));
      this.pickupTarget.x += 0.06;
      this.pickupTarget.y += 0.045;
    } else {
      const swing = smoothstep(age, PICK_UP, TOSS);
      this.gripTarget.set(0.68, 1.32, 0.26).lerp(this.pickupTarget, 1 - swing);
    }
    const blend = smoothstep(age, 0, PICK_UP) * release;
    normalTarget.lerp(age < PICK_UP ? this.pickupTarget : this.gripTarget, blend);
    return blend;
  }

  update(time, hand, heading, onSplash) {
    if (!this.fish) return;
    const age = time - this.startedAt;
    if (age < PICK_UP) return;
    if (!this.airborne && this.fish.parent !== hand) {
      hand.attach(this.fish);
      this.heldStart.copy(this.fish.position);
    }
    if (!this.airborne) {
      this.fish.position.set(0.025, 0.015, -0.045).lerp(this.heldStart, 1 - smoothstep(age, PICK_UP, TOSS));
    }
    if (age < TOSS) return;
    if (!this.airborne) {
      this.airborne = true;
      this.scene.attach(this.fish);
      this.start.copy(this.fish.position);
      this.launchRotation.copy(this.fish.quaternion);
      this.end.set(this.start.x + Math.cos(heading) * 1.7, 0.015, this.start.z - Math.sin(heading) * 1.7);
      this.flightStartedAt = time;
    }
    const t = Math.min(1, (time - this.flightStartedAt) / FLIGHT);
    this.fish.position.lerpVectors(this.start, this.end, t);
    this.fish.position.y += 0.56 * Math.sin(t * Math.PI);
    this.fish.quaternion.copy(this.launchRotation);
    this.fish.rotateZ(-t * 4);
    if (t === 1) {
      onSplash(this.end);
      this.reset();
    }
  }
}
