import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { FishingLantern, BURN_SECONDS, FRESH_WATER_DISTANCE } from '../src/entities/FishingLantern.js';
import { Cormorant } from '../src/entities/Cormorant.js';
import { CameraController } from '../src/scene/CameraController.js';

test('a spent lantern cannot be relit without moving to fresh water', () => {
  const lantern = new FishingLantern();
  const origin = new THREE.Vector3();
  assert.equal(lantern.toggle(origin), true);
  lantern.update(5);
  assert.equal(lantern.toggle(origin), true);
  assert.equal(lantern.update(BURN_SECONDS), false);
  assert.equal(lantern.remaining, BURN_SECONDS - 5);
  lantern.toggle(origin);
  assert.equal(lantern.update(BURN_SECONDS - 5), true);
  assert.equal(lantern.toggle(origin), false);
  assert.equal(lantern.toggle(new THREE.Vector3(FRESH_WATER_DISTANCE, 0, 0)), true);
  assert.equal(lantern.remaining, BURN_SECONDS);
});

test('each trip dives, surfaces with a fish, and lands on the moving boat once', () => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const splashes = [];
  const catches = [];
  const water = { addRipple: (...args) => splashes.push(args) };
  const target = new THREE.Vector3(2, 0, -7);
  for (let trip = 0; trip < 5; trip++) {
    assert.equal(bird.launch(target), true);
    assert.equal(bird.launch(target), false);
    const stages = new Set();
    let submerged = false;
    let time = 0;
    for (let frame = 0; frame < 400 && bird.busy; frame++) {
      time += 0.025;
      hull.position.x += 0.01;
      hull.rotation.y += 0.001;
      bird.update(0.025, time, water, (species) => catches.push(species));
      stages.add(bird.phase);
      submerged ||= bird.root.position.y < -0.3 && !bird.root.visible;
    }
    assert.ok(stages.has('diving') && stages.has('surfacing') && stages.has('returning'));
    assert.ok(submerged);
    assert.equal(bird.root.parent, hull);
    assert.equal(catches.length, trip + 1);
  }
  assert.ok(new Set(catches.slice(0, 4)).size >= 3);
  assert.equal(splashes.length, 10);
  bird.launch(target);
  bird.reset();
  assert.equal(bird.busy, false);
  assert.equal(bird.root.parent, hull);
});

test('portrait fishing camera keeps the bird in view as the boat turns away', (t) => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const camera = new THREE.PerspectiveCamera(48, 0.46, 0.15, 360);
  t.mock.method(CameraController.prototype, '_bindEvents', () => {});
  const controller = new CameraController(camera);
  const boat = { position: hull.position, heading: 0 };
  const screen = new THREE.Vector3();
  const water = { addRipple() {} };
  const dt = 1 / 60;
  controller.update(dt, boat);
  bird.launch(new THREE.Vector3(2.4, 0, -8));
  for (let frame = 1; frame < 550 && bird.busy; frame++) {
    boat.heading += dt * 0.6;
    hull.rotation.y = boat.heading;
    hull.position.x -= Math.sin(boat.heading) * dt * 3;
    hull.position.z -= Math.cos(boat.heading) * dt * 3;
    bird.update(dt, frame * dt, water, () => {});
    if (bird.busy) controller.update(dt, boat, bird.root.position);
    camera.updateMatrixWorld();
    if (bird.root.visible && ['surfacing', 'returning'].includes(bird.phase)) {
      screen.copy(bird.root.position).project(camera);
      assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1, `Bird clipped while ${bird.phase}`);
    }
  }
});
