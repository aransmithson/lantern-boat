import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Cormorant } from '../src/entities/Cormorant.js';
import { completedObjectives, rollTreasure, treasureOdds, COMPLETION_SCRIPTS } from '../src/entities/CollectionProgress.js';
import { FISH_SPECIES } from '../src/entities/FishSpecies.js';
import { createFishModel } from '../src/entities/FishModel.js';
import { TREASURES } from '../src/entities/Treasures.js';
import { createTreasureModel } from '../src/entities/TreasureModel.js';

test('every fish and treasure has dialogue and a renderable 3D model', () => {
  assert.ok(FISH_SPECIES.length > 12);
  assert.equal(TREASURES.length, 10);
  assert.equal(new Set(TREASURES.map(({ id }) => id)).size, 10);
  for (const [catalog, createModel] of [[FISH_SPECIES, createFishModel], [TREASURES, createTreasureModel]]) {
    for (const item of catalog) {
      assert.ok(item.script);
      const model = createModel(item);
      const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      assert.ok(model.visible && size.x > 0 && size.y > 0 && size.z > 0, item.name);
    }
  }
  assert.ok(TREASURES.every(({ lore, rarity, weight }) => lore && rarity && weight > 0));
});

test('remaining treasures become more likely and collected treasures cannot drop again', () => {
  const found = new Set();
  const startingOdds = treasureOdds(TREASURES, found);
  assert.ok(startingOdds[0].chance > startingOdds.at(-1).chance);
  assert.ok(rollTreasure(TREASURES, found, () => 0));
  assert.equal(rollTreasure(TREASURES, found, () => 0.9), null);
  for (const { id } of TREASURES) {
    const previous = new Map(treasureOdds(TREASURES, found).map(({ item, chance }) => [item.id, chance]));
    found.add(id);
    const next = treasureOdds(TREASURES, found);
    assert.ok(next.every(({ item, chance }) => !found.has(item.id) && chance > previous.get(item.id)));
  }
  assert.deepEqual(treasureOdds(TREASURES, found), []);
  assert.equal(rollTreasure(TREASURES, found, () => 0), null);
});

test('ruins raise the odds at every collection stage without removing fish outcomes', () => {
  const found = new Set();
  for (const { id } of TREASURES) {
    const shrines = treasureOdds(TREASURES, found);
    const ruins = treasureOdds(TREASURES, found, 'ruin');
    assert.ok(ruins.every((entry, index) => entry.chance > shrines[index].chance));
    assert.equal(rollTreasure(TREASURES, found, () => 0.9, 'ruin'), null);
    found.add(id);
  }
  assert.equal(rollTreasure(TREASURES, found, () => 0, 'ruin'), null);
});

test('a treasure hunt lands one treasure without creating a weighed fish', () => {
  const scene = new THREE.Scene();
  const hull = new THREE.Group();
  scene.add(hull);
  const bird = new Cormorant(scene, hull);
  const treasure = TREASURES[0];
  const rewards = [];
  bird.launch(new THREE.Vector3(1, 0, -7), treasure);
  for (let frame = 0; frame < 1500 && bird.busy; frame++) {
    bird.update(1 / 60, frame / 60, { addRipple() {} }, (entry, model) => {
      assert.ok(model.isGroup && model.visible);
      rewards.push(entry);
    });
  }
  assert.equal(bird.busy, false);
  assert.deepEqual(rewards, [{ treasureId: treasure.id }]);
  assert.ok(bird.model.fish.every((fish) => !fish.visible));
});

test('the three closing scripts unlock at their respective milestones', () => {
  const allFish = new Set(FISH_SPECIES.map(({ name }) => name));
  const allTreasure = new Set(TREASURES.map(({ id }) => id));
  const objectives = (fish, treasures) => completedObjectives(FISH_SPECIES, fish, TREASURES, treasures);
  assert.deepEqual(objectives(new Set(), new Set()), []);
  assert.deepEqual(objectives(allFish, new Set()), ['fish']);
  assert.deepEqual(objectives(new Set(), allTreasure), ['treasure']);
  assert.deepEqual(objectives(allFish, allTreasure), ['fish', 'treasure', 'all']);
  assert.equal(new Set(Object.values(COMPLETION_SCRIPTS).map(({ script }) => script)).size, 3);
});
