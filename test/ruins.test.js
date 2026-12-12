import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { mulberry32 } from '../src/utils/noise.js';
import { createRuinModel, RUIN_VARIANTS } from '../src/world/RuinModel.js';
import { planRuin, RiverRuins } from '../src/world/RiverRuins.js';

test('ruin locations repeat for a seed, vary after reseeding, and leave room for shrines', () => {
  const initial = planRuin(-1, -1, 2026, [], []);
  assert.ok(initial);
  assert.deepEqual(planRuin(-1, -1, 2026, [], []), initial);
  assert.notDeepEqual(planRuin(-1, -1, 2027, [], []), initial);
  const moved = planRuin(-1, -1, 2026, [], [initial]);
  assert.ok(!moved || Math.hypot(moved.x - initial.x, moved.z - initial.z) >= 23);
  assert.equal(planRuin(-1, -1, 2026, [{ x: initial.x, z: initial.z, radius: 80 }], []), null);
});

test('each ruin variant has a glowing lantern and streams out of the scene', () => {
  for (const [index, name] of RUIN_VARIANTS.entries()) {
    const model = createRuinModel(index, mulberry32(8));
    const lantern = model.getObjectByName('Ruin Lantern');
    assert.equal(model.name, name);
    assert.ok(lantern);
    let glows = false;
    lantern.traverse(({ material }) => { glows ||= (material?.emissiveIntensity ?? 0) > 1; });
    assert.ok(glows, name);
  }
  const scene = new THREE.Scene();
  const ruins = new RiverRuins(scene, 2026);
  const position = new THREE.Vector3();
  ruins.update(position, [], [], 0);
  const ruin = ruins.colliders[0];
  assert.ok(ruin);
  position.set(ruin.x, 0, ruin.z);
  ruins.update(position, [], [], 1);
  assert.equal(ruins.nearest(position, 12).id, ruin.id);
  assert.ok(ruins.lanternLight.intensity > 0);
  ruins.reseed(2040);
  assert.equal(ruins.root.children.length, 0);
  assert.equal(ruins.lanternLight.intensity, 0);
});
