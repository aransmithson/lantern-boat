import * as THREE from 'three';
import { createCormorantModel } from './CormorantModel.js';

const PERCH = new THREE.Vector3(-0.15, 0.265, -1.12);
const TRIP = [
  { phase: 'outbound', duration: 2.2 },
  { phase: 'diving', duration: 0.67 },
  { phase: 'underwater', duration: 0.9 },
  { phase: 'surfacing', duration: 0.65 },
  { phase: 'returning', duration: 2.8 }
];
const { lerp, smoothstep } = THREE.MathUtils;

export class Cormorant {
  constructor(scene, hull) {
    this.scene = scene;
    this.hull = hull;
    this.root = new THREE.Group();
    this.root.name = 'Cormorant';
    this.model = createCormorantModel();
    this.root.add(this.model.body);
    this.perchWorld = new THREE.Vector3();
    this.perchRotation = new THREE.Quaternion();
    this.flightRotation = new THREE.Quaternion();
    this.flightAngles = new THREE.Euler(0, 0, 0, 'YXZ');
    this.start = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.previous = new THREE.Vector3();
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

  reset() {
    this.stage = -1;
    this.stageTime = 0;
    this.droplets.visible = false;
    this.catchIndex = -1;
    this.catchDeck = [];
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

  launch(target) {
    if (this.busy) return false;
    if (this.catchIndex >= 0) this.model.fish[this.catchIndex].visible = false;
    if (!this.catchDeck.length) {
      this.catchDeck = this.model.fish.map((_, index) => index);
      for (let i = this.catchDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.catchDeck[i], this.catchDeck[j]] = [this.catchDeck[j], this.catchDeck[i]];
      }
      if (this.catchDeck.at(-1) === this.catchIndex) this.catchDeck.reverse();
    }
    this.catchIndex = this.catchDeck.pop();
    this.target.copy(target);
    this.scene.attach(this.root);
    this.start.copy(this.root.position);
    this.direction.subVectors(target, this.start).setY(0).normalize();
    this.stage = 0;
    this.stageTime = 0;
    return true;
  }

  update(dt, time, water, onCatch, onSplash) {
    this.updateSpray(time);
    if (!this.busy) {
      this.pose(time, 0, 0);
      return;
    }

    const { phase, duration } = TRIP[this.stage];
    this.stageTime += dt;
    const t = Math.min(1, this.stageTime / duration);
    const { position } = this.root;
    this.previous.copy(position);
    let spread = 1;
    let stretch = 1;
    switch (phase) {
      case 'outbound':
        position.copy(this.start).lerp(this.target, t * 0.83);
        position.y = lerp(this.start.y, 1.25, t) + 2.4 * Math.sin(Math.PI * t);
        spread = smoothstep(t, 0, 0.23);
        break;
      case 'diving':
        position.copy(this.start).lerp(this.target, lerp(0.83, 1, t));
        position.y = lerp(1.25, -0.44, t * t);
        spread = 1 - smoothstep(t, 0, 0.6);
        if (this.previous.y >= 0 && position.y < 0) this.splash(time, water, onSplash, 1.2);
        break;
      case 'underwater':
        position.copy(this.target).addScaledVector(this.direction, t * 0.62);
        position.y = -0.44;
        spread = 0;
        break;
      case 'surfacing':
        position.copy(this.target).addScaledVector(this.direction, 0.62 + t * 0.55);
        position.y = lerp(-0.44, 1.27, t);
        spread = smoothstep(t, 0.2, 0.85);
        if (this.previous.y < 0 && position.y >= 0) {
          this.model.fish[this.catchIndex].visible = true;
          this.splash(time, water, onSplash, 0.92);
        }
        break;
      case 'returning': {
        this.hull.localToWorld(this.perchWorld.copy(PERCH));
        const progress = smoothstep(t, 0, 1);
        const arc = Math.sin(Math.PI * t);
        position.copy(this.target).addScaledVector(this.direction, 1.17).lerp(this.perchWorld, progress);
        position.x -= this.direction.z * arc * 2.3;
        position.z += this.direction.x * arc * 2.3;
        position.y = lerp(1.27, this.perchWorld.y, progress) + arc * 1.75;
        spread = 1 - smoothstep(t, 0.72, 1);
        stretch = 1 - smoothstep(t, 0.62, 1);
        break;
      }
    }

    this.root.visible = position.y > -0.33;
    const dx = position.x - this.previous.x;
    const dy = position.y - this.previous.y;
    const dz = position.z - this.previous.z;
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz)) * 0.75;
    this.flightRotation.setFromEuler(this.flightAngles.set(pitch, yaw, 0));
    this.root.quaternion.slerp(this.flightRotation, 1 - Math.exp(-dt * 13));
    if (phase === 'returning') {
      this.hull.getWorldQuaternion(this.perchRotation);
      this.root.quaternion.slerp(this.perchRotation, smoothstep(t, 0.72, 1));
    }
    this.pose(time, spread, stretch);

    if (t < 1) return;
    this.stageTime -= duration;
    this.stage++;
    if (this.stage === TRIP.length) {
      this.stage = -1;
      this.land();
      onCatch(this.model.fish[this.catchIndex].userData.species);
    }
  }

  pose(time, spread, stretch) {
    const { body, neck, head, wings, fish } = this.model;
    body.position.y = (1 - stretch) * Math.sin(time * 3.1) * 0.014 - stretch * 0.18;
    neck.rotation.x = lerp(Math.sin(time * 2.3) * 0.06, -0.94, stretch);
    neck.rotation.y = (1 - stretch) * Math.sin(time * 1.6) * 0.24;
    head.rotation.x = lerp(Math.sin(time * 2.7) * 0.09, 0.72, stretch);
    const flap = Math.sin(time * 21);
    for (const [index, wing] of wings.entries()) {
      const side = index === 0 ? -1 : 1;
      wing.rotation.y = side * lerp(-1.42, 0.16, spread);
      wing.rotation.z = side * lerp(-0.16, flap * 0.75, spread);
    }
    if (this.catchIndex >= 0) fish[this.catchIndex].rotation.y = Math.sin(time * 13) * 0.15;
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
