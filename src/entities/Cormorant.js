import * as THREE from 'three';
import { createCormorantModel } from './CormorantModel.js';
import { HOP_LANDING, PERCH, SWIM_DOCK, buildFishingRig } from './FishingRig.js';
import { FISH_SPECIES, weighFish } from './FishSpecies.js';
import { createTreasureModel } from './TreasureModel.js';

export const CANOPY_FLIGHT_HEIGHT = 34;
const ORBIT_RADIUS = 5;
const WATERLINE = -0.19;
const STRETCH_SECONDS = 1.65;
const TRIP = [
  { phase: 'outbound', duration: 3.8 },
  { phase: 'circling', duration: 3 },
  { phase: 'diving', duration: 2.25 },
  { phase: 'underwater', duration: 0.9 },
  { phase: 'surfacing', duration: 0.72 },
  { phase: 'swimming' },
  { phase: 'hopping', duration: 0.58 },
  { phase: 'dropping', duration: 0.85 },
  { phase: 'reperching', duration: 0.72 },
  { phase: 'drying', duration: 4.4 }
];
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const REED_FISH = FISH_SPECIES.flatMap((fish, index) => fish.favorsReeds ? [index] : []);

export class Cormorant {
  constructor(scene, hull, weave) {
    this.scene = scene;
    this.hull = hull;
    this.root = new THREE.Group();
    this.root.name = 'Cormorant';
    this.model = createCormorantModel();
    this.root.add(this.model.body);
    this.catchPile = buildFishingRig(hull, weave);
    this.dockWorld = new THREE.Vector3();
    this.lastDock = new THREE.Vector3();
    this.detour = new THREE.Vector3();
    this.swimHeading = new THREE.Vector3();
    this.dropStart = new THREE.Vector3();
    this.hopStart = new THREE.Vector3();
    this.orbitStart = new THREE.Vector3();
    this.radial = new THREE.Vector3();
    this.hopRotation = new THREE.Quaternion();
    this.flightRotation = new THREE.Quaternion();
    this.flightAngles = new THREE.Euler(0, 0, 0, 'YXZ');
    this.start = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.previous = new THREE.Vector3();
    this.perchLook = new THREE.Vector3();
    this.sprayOrigin = new THREE.Vector3();
    this.droplets = new THREE.Group();
    const dropGeometry = new THREE.SphereGeometry(0.025, 6, 4);
    const dropMaterial = new THREE.MeshBasicMaterial({ color: 0xa6cbd9 });
    for (let i = 0; i < 14; i++) this.droplets.add(new THREE.Mesh(dropGeometry, dropMaterial));
    scene.add(this.droplets);
    this.reset();
  }

  get phase() {
    return TRIP[this.stage]?.phase ?? 'perched';
  }

  get busy() {
    return this.stage >= 0;
  }

  get hunting() {
    return this.busy && this.root.parent === this.scene && this.phase !== 'swimming';
  }

  reset() {
    this.stage = -1;
    this.stageTime = 0;
    this.perchTime = 0;
    this.alertness = 0;
    this.perchYaw = 0;
    this.nextStretch = 6 + Math.random() * 1.5;
    this.droplets.visible = false;
    this.catchIndex = -1;
    this.catchDeck = [];
    if (this.treasure) this.cargo.removeFromParent();
    this.cargo = null;
    this.treasure = null;
    this.catchPile.clear();
    this.basketSlot = 0;
    this.droppedFish = null;
    for (const fish of this.model.fish) fish.visible = false;
    this.land();
    this.pose(0, 0, 0);
  }

  land() {
    this.hull.add(this.root);
    this.root.position.copy(PERCH);
    this.root.rotation.set(0, 0, 0);
    this.root.visible = true;
  }

  launch(target, treasure, habitat = 'open') {
    if (this.busy) return false;
    if (this.cargo) this.cargo.visible = false;
    if (this.treasure) this.cargo.removeFromParent();
    this.treasure = treasure ?? null;
    this.cargo = treasure ? this.prepareTreasure(treasure) : this.prepareFish(habitat);
    this.target.copy(target);
    this.takeoffSpread = this.wingSpread;
    this.scene.attach(this.root);
    this.start.copy(this.root.position);
    this.direction.subVectors(target, this.start).setY(0).normalize();
    this.radial.set(-this.direction.z, 0, this.direction.x);
    this.orbitStart.copy(this.target).addScaledVector(this.radial, ORBIT_RADIUS).setY(CANOPY_FLIGHT_HEIGHT);
    this.stage = 0;
    this.stageTime = 0;
    this.wakeTime = 0;
    this.hasDetour = false;
    return true;
  }

  prepareTreasure(treasure) {
    const model = createTreasureModel(treasure);
    model.position.set(0, -0.09, -0.24);
    model.rotation.z = -0.3;
    model.visible = false;
    this.model.head.add(model);
    return model;
  }

  prepareFish(habitat) {
    if (!this.catchDeck.length) {
      this.catchDeck = this.model.fish.map((_, index) => index);
      for (let i = this.catchDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.catchDeck[i], this.catchDeck[j]] = [this.catchDeck[j], this.catchDeck[i]];
      }
    }
    // Reeds can add a locally favored catch without removing anything from the regular deck.
    const last = this.catchDeck.length - 1;
    if (last > 0 && this.catchDeck[last] === this.catchIndex) {
      [this.catchDeck[0], this.catchDeck[last]] = [this.catchDeck[last], this.catchDeck[0]];
    }
    const reedChoices = habitat === 'reeds' && Math.random() < 0.45
      ? REED_FISH.filter((index) => index !== this.catchIndex && (last > 0 || index !== this.catchDeck[0]))
      : [];
    this.catchIndex = reedChoices.length
      ? reedChoices[Math.floor(Math.random() * reedChoices.length)]
      : this.catchDeck.pop();
    const type = FISH_SPECIES[this.catchIndex];
    const grams = weighFish(type);
    const [min, max] = type.grams;
    const model = this.model.fish[this.catchIndex];
    model.userData.grams = grams;
    model.scale.setScalar(lerp(0.8, 1.09, (grams - min) / (max - min)));
    return model;
  }

  update(dt, time, water, onCatch, onSplash, obstacles = [], nearbySchool = null) {
    this.updateSpray(time);
    if (!this.busy) {
      this.updatePerch(dt, time, nearbySchool);
      return;
    }

    const { phase, duration } = TRIP[this.stage];
    this.stageTime += dt;
    let t = duration ? Math.min(1, this.stageTime / duration) : 0;
    const { position } = this.root;
    this.previous.copy(position);
    let spread = 1;
    let stretch = 1;
    let bank = 0;
    let glide = 0;
    switch (phase) {
      case 'outbound':
        position.copy(this.start).lerp(this.orbitStart, smoothstep(t, 0, 1));
        position.addScaledVector(this.direction, -ORBIT_RADIUS * Math.sin(Math.PI * t));
        spread = lerp(this.takeoffSpread, 1, smoothstep(t, 0, 0.23));
        break;
      case 'circling': {
        const angle = t * Math.PI * 2;
        position.copy(this.target)
          .addScaledVector(this.radial, ORBIT_RADIUS * Math.cos(angle))
          .addScaledVector(this.direction, ORBIT_RADIUS * Math.sin(angle));
        position.y = CANOPY_FLIGHT_HEIGHT + 0.6 * Math.sin(angle);
        bank = -0.32;
        glide = 0.88;
        break;
      }
      case 'diving':
        position.copy(this.orbitStart).lerp(this.target, smoothstep(t, 0, 0.3));
        position.addScaledVector(this.direction, 1.7 * Math.sin(Math.PI * Math.min(1, t / 0.3)));
        position.y = lerp(CANOPY_FLIGHT_HEIGHT, -0.55, Math.pow(Math.max(0, (t - 0.24) / 0.76), 1.6));
        spread = 1 - smoothstep(t, 0.04, 0.42);
        if (this.previous.y >= 0 && position.y < 0) this.splash(time, water, onSplash, 1.5);
        break;
      case 'underwater':
        position.copy(this.target).addScaledVector(this.direction, t * 0.62);
        position.y = -0.55 - 0.26 * Math.sin(Math.PI * t);
        spread = 0;
        break;
      case 'surfacing':
        position.copy(this.target).addScaledVector(this.direction, 0.62 + t * 0.45);
        position.y = lerp(-0.55, WATERLINE, t);
        stretch = 0.16;
        spread = 0;
        if (this.previous.y <= -0.34 && position.y > -0.34) {
          this.cargo.visible = true;
          this.splash(time, water, onSplash, 0.92);
        }
        break;
      case 'swimming': {
        this.hull.localToWorld(this.dockWorld.copy(SWIM_DOCK));
        this.dockWorld.y = WATERLINE;
        const dockSpeed = this.stageTime <= dt ? 0 : this.lastDock.distanceTo(this.dockWorld) / dt;
        this.lastDock.copy(this.dockWorld);
        const distance = position.distanceTo(this.dockWorld);
        const speed = Math.min(9, 2.15 + dockSpeed + distance * 0.22);
        const destination = this.swimDestination(position, distance, obstacles);
        const remaining = position.distanceTo(destination);
        position.lerp(destination, Math.min(1, speed * dt / Math.max(0.001, remaining)));
        position.y = WATERLINE + 0.025 * Math.sin(time * 9);
        spread = 0;
        stretch = 0.14;
        this.wakeTime += dt;
        if (this.wakeTime >= 0.38) {
          water.addRipple(position.x, position.z, time, 0.28);
          this.wakeTime = 0;
        }
        if (distance <= 0.14) t = 1;
        break;
      }
      case 'hopping':
        position.copy(this.hopStart).lerp(HOP_LANDING, smoothstep(t, 0, 1));
        position.y += 0.54 * Math.sin(Math.PI * t);
        spread = 0.58 * Math.sin(Math.PI * t);
        stretch = 0.2 * Math.sin(Math.PI * t);
        break;
      case 'dropping':
        spread = 0;
        stretch = 0;
        break;
      case 'reperching':
        position.copy(HOP_LANDING).lerp(PERCH, smoothstep(t, 0, 1));
        position.y += 0.34 * Math.sin(Math.PI * t);
        spread = 0.62 * Math.sin(Math.PI * t);
        stretch = 0;
        break;
      case 'drying':
        spread = smoothstep(t, 0, 0.16) * (1 - smoothstep(t, 0.76, 1));
        stretch = 0;
        glide = 1;
        break;
    }

    this.root.visible = position.y > -0.33;
    const dx = position.x - this.previous.x;
    const dy = position.y - this.previous.y;
    const dz = position.z - this.previous.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz)) * 0.75;
    if (this.root.parent === this.scene) {
      this.flightRotation.setFromEuler(this.flightAngles.set(pitch, yaw, bank));
      this.root.quaternion.slerp(this.flightRotation, 1 - Math.exp(-dt * 13));
    } else if (phase === 'hopping') {
      this.root.quaternion.copy(this.hopRotation).slerp(this.flightRotation.identity(), smoothstep(t, 0, 0.85));
    }
    this.pose(time, spread, stretch, glide);
    if (phase === 'drying') {
      const shake = Math.sin(t * 105) * 0.12 * (1 - smoothstep(t, 0.12, 0.28));
      const sway = Math.sin(time * 2) * 0.035;
      this.tiltPerchedWings(spread, -0.18 + shake + sway);
    }
    if (phase === 'swimming') {
      for (const [index, leg] of this.model.legs.entries()) {
        leg.rotation.x = 0.48 + Math.sin(time * 16 + index * Math.PI) * 0.57;
      }
    }
    if (phase === 'dropping') this.dropCatch(t, onCatch);

    if (t < 1) return;
    if (phase === 'swimming') {
      this.hull.attach(this.root);
      this.hopStart.copy(position);
      this.hopRotation.copy(this.root.quaternion);
    }
    this.stageTime = duration ? this.stageTime - duration : 0;
    this.stage++;
    if (this.stage === TRIP.length) {
      this.stage = -1;
      this.perchTime = 0;
      this.nextStretch = 6 + Math.random() * 1.5;
      this.land();
    }
  }

  updatePerch(dt, time, nearbySchool) {
    this.perchTime += dt;
    const stretchTime = this.perchTime - this.nextStretch;
    const spread = smoothstep(stretchTime, 0, 0.42) * (1 - smoothstep(stretchTime, 1.18, STRETCH_SECONDS));
    const flap = Math.sin((stretchTime - 0.45) * Math.PI * 5) * smoothstep(stretchTime, 0.36, 0.55);
    this.pose(time, spread, 0, 1);
    this.tiltPerchedWings(spread, 0.09 + flap * 0.25);
    let targetYaw = 0;
    if (nearbySchool) {
      this.hull.worldToLocal(this.perchLook.set(nearbySchool.x, 0, nearbySchool.z)).sub(PERCH);
      targetYaw = clamp(Math.atan2(-this.perchLook.x, -this.perchLook.z), -1.05, 1.05);
    }
    const ease = 1 - Math.exp(-dt * 4);
    this.perchYaw = lerp(this.perchYaw, targetYaw, ease);
    this.alertness = lerp(this.alertness, nearbySchool ? 1 : 0, ease);
    this.model.neck.rotation.y = lerp(this.model.neck.rotation.y, this.perchYaw, this.alertness);
    this.model.neck.rotation.x -= 0.27 * this.alertness;
    this.model.head.rotation.x += 0.18 * this.alertness;
    if (stretchTime >= STRETCH_SECONDS) {
      this.nextStretch += STRETCH_SECONDS + 12 + Math.random() * 8;
    }
  }

  tiltPerchedWings(spread, tilt) {
    const [left, right] = this.model.wings;
    left.rotation.z -= spread * tilt;
    right.rotation.z += spread * tilt;
  }

  swimDestination(position, distance, obstacles) {
    if (this.hasDetour && position.distanceTo(this.detour) > 0.22 && distance > 0.65) return this.detour;
    this.hasDetour = false;
    const heading = this.swimHeading.subVectors(this.dockWorld, position).setY(0).normalize();
    let nearest = Math.min(distance, 7);
    for (const { x, z, radius } of obstacles) {
      const dx = x - position.x;
      const dz = z - position.z;
      const ahead = dx * heading.x + dz * heading.z;
      const side = dx * heading.z - dz * heading.x;
      if (ahead <= 0 || ahead >= nearest || Math.abs(side) > radius + 0.25) continue;
      nearest = ahead;
      const offset = (radius + 0.9) * (side > 0 ? -1 : 1);
      this.detour.set(x + heading.z * offset, WATERLINE, z - heading.x * offset);
      this.hasDetour = true;
    }
    return this.hasDetour ? this.detour : this.dockWorld;
  }

  dropCatch(progress, onCatch) {
    const cargo = this.cargo;
    const bow = Math.sin(Math.PI * progress);
    this.model.neck.rotation.set(-bow * 0.83, 0, 0);
    this.model.head.rotation.x = -bow * 0.24;
    if (progress >= 0.32 && cargo.visible) {
      this.droppedFish = cargo.clone();
      this.catchPile.attach(this.droppedFish);
      this.dropStart.copy(this.droppedFish.position);
      cargo.visible = false;
    }
    if (!this.droppedFish) return;
    const fall = smoothstep(progress, 0.32, 0.72);
    const slot = this.basketSlot;
    this.droppedFish.position.set(
      this.dropStart.x * (1 - fall),
      lerp(this.dropStart.y, 0.1 + slot * 0.035, fall * fall),
      this.dropStart.z * (1 - fall)
    );
    this.droppedFish.rotation.set(Math.PI * fall / 2, slot * 0.86, -0.3 * (1 - fall));
    if (progress >= 0.72) {
      const catchEntry = this.treasure ? { treasureId: this.treasure.id }
        : { species: cargo.userData.species, grams: cargo.userData.grams };
      const keep = onCatch(catchEntry, this.droppedFish) !== false;
      if (keep) {
        if (this.catchPile.children.length > 4) this.catchPile.children[0].removeFromParent();
        this.basketSlot = (slot + 1) % 4;
      }
      this.droppedFish = null;
    }
  }

  pose(time, spread, stretch, glide = 0) {
    this.wingSpread = spread;
    const { body, neck, head, wings, legs } = this.model;
    body.position.y = (1 - stretch) * Math.sin(time * 3.1) * 0.014 - stretch * 0.18;
    neck.rotation.x = lerp(Math.sin(time * 2.3) * 0.06, -0.94, stretch);
    neck.rotation.y = (1 - stretch) * Math.sin(time * 1.6) * 0.24;
    head.rotation.x = lerp(Math.sin(time * 2.7) * 0.09, 0.72, stretch);
    const flap = Math.sin(time * 21) * (1 - glide);
    for (const [index, wing] of wings.entries()) {
      const side = index === 0 ? -1 : 1;
      wing.rotation.y = side * lerp(-1.42, 0.16, spread);
      wing.rotation.z = side * lerp(-0.16, flap * 0.75, spread);
    }
    for (const leg of legs) leg.rotation.x = stretch * 1.25;
    if (this.cargo) this.cargo.rotation.y = Math.sin(time * 13) * 0.15;
  }

  splash(time, water, onSplash, strength) {
    this.sprayAt = time;
    this.sprayOrigin.copy(this.root.position).setY(0.04);
    this.droplets.position.copy(this.sprayOrigin);
    this.droplets.visible = true;
    water.addRipple(this.sprayOrigin.x, this.sprayOrigin.z, time, strength);
    onSplash?.(strength);
    this.updateSpray(time);
  }

  updateSpray(time) {
    if (!this.droplets.visible) return;
    const age = time - this.sprayAt;
    this.droplets.visible = age < 0.65;
    for (const [i, drop] of this.droplets.children.entries()) {
      const angle = i * 2.4;
      const speed = 0.52 + (i % 5) * 0.17;
      const height = age * (1.9 + (i % 6) * 0.23) - 4.9 * age * age;
      drop.position.set(Math.cos(angle) * age * speed, height, Math.sin(angle) * age * speed);
      drop.visible = height >= 0;
      drop.scale.setScalar(Math.max(0, 1 - age * 1.1));
    }
  }
}
