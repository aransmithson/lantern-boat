import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ShrineFishing, SCHOOL_RADIUS, SCHOOL_SECONDS, pickDiveSpot } from '../src/entities/ShrineFishing.js';
import { FISH_SPECIES, weighFish } from '../src/entities/FishSpecies.js';
import { formatWeight, personalBests, readFishLog } from '../src/entities/FishLog.js';
import { FishRelease } from '../src/entities/FishRelease.js';
import { CANOPY_FLIGHT_HEIGHT, Cormorant } from '../src/entities/Cormorant.js';
import { PERCH } from '../src/entities/FishingRig.js';
import { CameraController } from '../src/scene/CameraController.js';

test('only an awakened shrine attracts fish nearby and schools disperse', () => {
  const fishing = new ShrineFishing();
  const origin = new THREE.Vector3();
  assert.equal(fishing.nearby(origin, 0), null);
  fishing.attract({ id: 'first', x: 0, z: 0 }, 3);
  assert.ok(fishing.nearby(origin, 3));
  assert.equal(fishing.nearby(new THREE.Vector3(SCHOOL_RADIUS + 1, 0, 0), 3), null);
  assert.equal(fishing.nearby(origin, 3 + SCHOOL_SECONDS), null);
  fishing.attract({ id: 'second', x: 20, z: 0 }, 70);
  assert.ok(fishing.nearby(origin, 70));
});

test('a ruin attracts one fishing school per journey without lighting a shrine', () => {
  const fishing = new ShrineFishing();
  const ruin = { id: 'ruin:1,3', x: 0, z: 5 };
  assert.equal(fishing.visitRuin(ruin, 3), true);
  assert.equal(fishing.nearby(new THREE.Vector3(), 3).source, 'ruin');
  assert.equal(fishing.nearby(new THREE.Vector3(), 3 + SCHOOL_SECONDS), null);
  assert.equal(fishing.visitRuin(ruin, 80), false);
  fishing.reset();
  assert.equal(fishing.visitRuin(ruin, 81), true);
});

test('dive targets vary without landing under trees or repeating the previous spot', () => {
  const school = { x: 0, z: 0, lastDive: { x: 10, z: 0 } };
  const boat = { x: 0, z: 0 };
  const trees = [{ x: -10, z: 0, radius: 1, canopyRadius: 4 }];
  // Repeat the last spot, try a tree canopy, then pick clear water.
  const values = [0, 0.5, 0.5, 0.5, 0.25, 0.5];
  const spot = pickDiveSpot(school, boat, trees, () => values.shift());
  assert.ok(Math.abs(spot.x) < 1e-8 && spot.z === 10);
  assert.equal(pickDiveSpot(school, boat, trees, () => 0.5), null);
});

test('the fish log keeps older catches and computes independent weight records', () => {
  const catches = readFishLog([
    'Golden carp',
    'Silver barb',
    { species: 'Common carp', grams: 1600 },
    { species: 'Common carp', grams: 1907 },
    { species: 'Common carp', grams: 1830 },
    { species: 'Silver barb', grams: 490 },
    { species: 'Climbing perch', grams: -1 }
  ]);
  assert.deepEqual(catches[0], { species: 'Common carp', grams: null });
  assert.equal(catches.length, 7);
  const records = personalBests(readFishLog(JSON.parse(JSON.stringify(catches))));
  assert.deepEqual([...records], [['Common carp', 1907], ['Silver barb', 490]]);
  assert.equal(formatWeight(records.get('Common carp')), '1.907 kg');
  assert.equal(formatWeight(records.get('Silver barb')), '490 g');
  assert.deepEqual(readFishLog([{ species: 'Silver barb', grams: 490, released: true }]),
    [{ species: 'Silver barb', grams: 490, released: true }]);
  for (const fish of FISH_SPECIES) {
    assert.equal(weighFish(fish, () => 0), fish.grams[0]);
    assert.equal(weighFish(fish, () => 1), fish.grams[1]);
  }
});

test('a returned fish leaves the basket, passes through the hand, and splashes down once', () => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  const basket = new THREE.Group();
  const hand = new THREE.Group();
  const fish = new THREE.Group();
  scene.add(hull);
  hull.add(basket, hand);
  basket.add(fish);
  hand.position.set(0.6, 1.2, 0.4);
  const release = new FishRelease(scene);
  const splashes = [];
  const splash = (point) => splashes.push(point.clone());
  release.begin(fish, hull, 0);
  assert.equal(basket.children.length, 0);
  release.update(0.6, hand, 0, splash);
  assert.equal(fish.parent, hand);
  release.update(1.1, hand, 0, splash);
  assert.equal(fish.parent, scene);
  release.update(1.4, hand, 0, splash);
  assert.ok(fish.position.x > 0.6 && fish.position.y > 0);
  release.update(1.8, hand, 0, splash);
  release.update(2, hand, 0, splash);
  assert.equal(fish.parent, null);
  assert.equal(splashes.length, 1);
  assert.ok(splashes[0].x > 2 && splashes[0].y < 0.02);
});

test('a perched cormorant takes notice of a school and reed catches remain optional', (t) => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const school = { x: 9, z: -14 };
  const water = { addRipple() {} };
  bird.update(1, 0, water, () => {}, undefined, [], school);
  assert.ok(bird.model.neck.rotation.y < -0.2, 'looks toward the school');
  assert.ok(bird.model.neck.rotation.x < -0.15, 'leans forward');
  bird.update(1, 0, water, () => {});
  assert.ok(Math.abs(bird.model.neck.rotation.y) < 0.1, 'returns to its resting pose');
  assert.deepEqual(bird.root.position, PERCH);

  const target = new THREE.Vector3(2, 0, -7);
  const nonReed = FISH_SPECIES.findIndex((fish) => !fish.favorsReeds);
  let random = 0;
  t.mock.method(Math, 'random', () => random);
  bird.catchDeck = [nonReed, 1];
  bird.launch(target, null, 'reeds');
  assert.ok(FISH_SPECIES[bird.catchIndex].favorsReeds);
  bird.reset();
  random = 0.99;
  bird.catchDeck = [nonReed];
  bird.launch(target, null, 'reeds');
  assert.equal(bird.catchIndex, nonReed);
});

test('every launch searches for three seconds before entering the dive', (t) => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const target = new THREE.Vector3(2, 0, -7);
  const water = { addRipple() {} };
  const dt = 0.02;
  let roll = 0.1;
  t.mock.method(Math, 'random', () => roll);

  for (const value of [0, 1 - Number.EPSILON]) {
    roll = value;
    bird.reset();
    bird.launch(target);
    let searching = 0;
    for (let frame = 0; frame < 1000 && bird.phase !== 'diving'; frame++) {
      if (bird.phase === 'circling') searching += dt;
      bird.update(dt, frame * dt, water, () => {});
    }
    assert.equal(bird.phase, 'diving');
    assert.ok(bird.root.position.distanceTo(bird.orbitStart) < 0.001, 'finish the pass at the dive entry');
    assert.ok(Math.abs(searching - 3) <= dt, `Search took ${searching}s`);
  }
});

test('each trip circles, dives, swims back, and drops one fish before reperching', () => {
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
    let driedWings = false;
    let highest = 0;
    let time = 0;
    for (let frame = 0; frame < 1400 && bird.busy; frame++) {
      time += 0.025;
      hull.position.x += 0.01;
      hull.rotation.y += 0.001;
      bird.update(0.025, time, water, ({ species, grams }) => {
        assert.equal(bird.phase, 'dropping');
        assert.equal(bird.catchPile.children.at(-1).userData.species, species);
        assert.equal(bird.catchPile.children.at(-1).userData.grams, grams);
        const { grams: [min, max] } = FISH_SPECIES.find((fish) => fish.name === species);
        assert.ok(Number.isInteger(grams) && grams >= min && grams <= max);
        catches.push(species);
      });
      stages.add(bird.phase);
      if (bird.phase === 'drying' && Math.abs(bird.model.wings[0].rotation.y) < 0.2) {
        assert.equal(bird.root.parent, hull);
        assert.deepEqual(bird.root.position, PERCH);
        driedWings = true;
      }
      highest = Math.max(highest, bird.root.position.y);
      if (bird.phase === 'swimming' && bird.root.visible) {
        assert.ok(bird.root.position.y <= 0);
        assert.match(bird.model.fish.find((fish) => fish.visible)?.userData.species ?? '', /\w+/);
      }
      submerged ||= bird.root.position.y < -0.3 && !bird.root.visible;
    }
    assert.ok(stages.has('diving') && stages.has('surfacing') && stages.has('swimming') && stages.has('circling') && stages.has('dropping') && stages.has('reperching'));
    assert.ok(submerged);
    assert.ok(driedWings, 'bird spreads its wings on the perch after the dive');
    assert.ok(highest >= CANOPY_FLIGHT_HEIGHT);
    assert.equal(bird.root.parent, hull);
    assert.deepEqual(bird.root.position, PERCH);
    assert.equal(catches.length, trip + 1);
  }
  assert.ok(new Set(catches.slice(0, 4)).size >= 3);
  assert.ok(splashes.length >= 10);
  bird.launch(target);
  bird.reset();
  assert.equal(bird.busy, false);
  assert.equal(bird.root.parent, hull);
  assert.equal(bird.catchPile.children.length, 0);
});

test('the resting cormorant stretches and flaps without leaving its perch', () => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const [wing] = bird.model.wings;
  const angles = [];
  for (let frame = 1; frame <= 600; frame++) {
    bird.update(1 / 60, frame / 60, { addRipple() {} }, () => {});
    if (Math.abs(wing.rotation.y) < 0.45) angles.push(wing.rotation.z);
  }
  assert.ok(angles.length > 0 && Math.max(...angles) - Math.min(...angles) > 0.2);
  assert.equal(bird.busy, false);
  assert.deepEqual(bird.root.position, PERCH);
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
  const view = new THREE.Vector3();
  const previousView = new THREE.Vector3();
  const water = { addRipple() {} };
  const dt = 1 / 60;
  controller.update(dt, boat);
  camera.getWorldDirection(previousView);
  bird.launch(new THREE.Vector3(2.4, 0, -8));
  let sawOverhead = false;
  let returnedToFollow = false;
  for (let frame = 1; frame < 2000 && bird.busy; frame++) {
    boat.heading += dt * 0.6;
    hull.rotation.y = boat.heading;
    hull.position.x -= Math.sin(boat.heading) * dt * 3;
    hull.position.z -= Math.cos(boat.heading) * dt * 3;
    bird.update(dt, frame * dt, water, () => {});
    const focus = bird.busy ? bird.root.getWorldPosition(screen) : null;
    controller.update(dt, boat, focus, bird.hunting);
    camera.updateMatrixWorld();
    camera.getWorldDirection(view);
    assert.ok(view.angleTo(previousView) < 0.14, 'camera should not snap between views');
    previousView.copy(view);
    if (bird.phase === 'circling' || bird.phase === 'underwater') {
      assert.ok(view.y < -0.92, `Expected an overhead view while ${bird.phase}`);
      sawOverhead = true;
    }
    if (bird.phase === 'drying' && view.y > -0.45) returnedToFollow = true;
    if (bird.root.visible && ['circling', 'diving', 'surfacing', 'swimming'].includes(bird.phase)) {
      screen.copy(bird.root.position).project(camera);
      assert.ok(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1, `Bird clipped while ${bird.phase}`);
    }
  }
  assert.ok(sawOverhead && returnedToFollow);
});

test('the swimming cormorant goes around a shrine blocking the way back', () => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const shrine = { x: 0.93, z: -3, radius: 2.05 };
  let delivered = false;
  bird.launch(new THREE.Vector3(0.93, 0, -8));
  for (let frame = 1; frame < 1200 && bird.busy; frame++) {
    bird.update(1 / 60, frame / 60, { addRipple() {} }, () => { delivered = true; }, undefined, [shrine]);
    if (bird.phase === 'swimming') {
      assert.ok(Math.hypot(bird.root.position.x - shrine.x, bird.root.position.z - shrine.z) > shrine.radius);
    }
  }
  assert.ok(delivered);
});
