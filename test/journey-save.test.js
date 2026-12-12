import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  captureJourney, JOURNEY_SAVE_KEY, readJourneySave, restoreFishingSchools, writeJourneySave,
} from '../src/entities/JourneySave.js';
import { FIRST_SHRINE_ID, SCHOOL_SECONDS, ShrineFishing } from '../src/entities/ShrineFishing.js';
import { SubmergedShrineSystem } from '../src/world/SubmergedShrines.js';

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test('a journey save restores progress and gives active schools only their remaining time', () => {
  const fishing = new ShrineFishing();
  const ruin = { id: 'ruin:1,3', x: 30, z: -30 };
  fishing.attract({ id: FIRST_SHRINE_ID, x: 8.2, z: -32.5 }, 5);
  fishing.recordLaunch(fishing.schools.get(FIRST_SHRINE_ID), { x: 16, z: -25 }, 5);
  fishing.visitRuin(ruin, 40);
  fishing.schools.get(ruin.id).lastDive = { x: 28, z: -34 };

  const storage = memoryStorage();
  storage.setItem('song-hoa-catches', '["Silver barb"]');
  storage.setItem('song-hoa-treasures', '["silver-mirror"]');
  const snapshot = captureJourney({
    seed: 0,
    boat: { position: { x: 22.5, z: -55 }, heading: -1.5, lanternOn: false },
    shrines: { litIds: new Set(['hero-shrine-0', 'shrine:1,-2']) },
    shrineFishing: fishing,
  }, 65);
  assert.equal(writeJourneySave(storage, snapshot), true);
  const saved = readJourneySave(storage);
  assert.equal(saved.seed, 0);
  assert.deepEqual(saved.boat, { x: 22.5, z: -55, heading: -1.5, lanternOn: false });
  assert.deepEqual(saved.litShrineIds, ['hero-shrine-0', 'shrine:1,-2']);
  assert.deepEqual(saved.visitedRuinsIds, ['ruin:1,3']);

  const resumed = new ShrineFishing();
  restoreFishingSchools(resumed, saved, 12);
  assert.equal(resumed.schools.size, 1);
  assert.deepEqual(resumed.nearby(ruin, 46.9), {
    source: 'ruin', habitat: 'open', x: 30, z: -30, until: 47, lastDive: { x: 28, z: -34 },
  });
  assert.equal(resumed.nearby(ruin, 47), null);
  assert.equal(resumed.visitRuin(ruin, 47), false);
  assert.equal(storage.getItem('song-hoa-catches'), '["Silver barb"]');
  assert.equal(storage.getItem('song-hoa-treasures'), '["silver-mirror"]');
});

test('the first shrine still offers an untimed hunt after reloading, until the first launch', () => {
  const shrine = { id: FIRST_SHRINE_ID, x: 8.2, z: -32.5 };
  const fishing = new ShrineFishing();
  fishing.attract(shrine, 5);
  const snapshot = captureJourney({
    seed: 2026,
    boat: { position: shrine, heading: 0, lanternOn: true },
    shrines: { litIds: new Set([shrine.id]) },
    shrineFishing: fishing,
  }, 180);
  assert.equal(snapshot.fishingSchools[0].remainingSeconds, null);
  const resumed = new ShrineFishing();
  restoreFishingSchools(resumed, JSON.parse(JSON.stringify(snapshot)), 12);
  const school = resumed.nearby(shrine, 120);
  assert.equal(school.habitat, 'reeds');
  assert.equal(school.until, null);
  resumed.recordLaunch(school, { x: 14, z: -28 }, 120);
  assert.equal(resumed.firstLaunchPending, false);
  assert.equal(resumed.nearby(shrine, 120 + SCHOOL_SECONDS), null);
});

test('invalid or unavailable storage cannot load or overwrite a saved journey', () => {
  const storage = memoryStorage();
  assert.equal(readJourneySave(storage), null);
  const saved = {
    version: 1,
    seed: 2026,
    boat: { x: 0, z: 0, heading: 0, lanternOn: true },
    litShrineIds: [],
    visitedRuinsIds: [],
    fishingSchools: [],
  };
  assert.equal(writeJourneySave(storage, saved), true);
  assert.equal(writeJourneySave(storage, { ...saved, seed: Infinity }), false);
  assert.deepEqual(readJourneySave(storage), saved);

  for (const corrupt of [
    '{', 'null', JSON.stringify({ ...saved, version: 2 }),
    JSON.stringify({ ...saved, seed: '2026' }),
    JSON.stringify({ ...saved, boat: { ...saved.boat, z: null } }),
    JSON.stringify({ ...saved, fishingSchools: [{ id: 'ruin:1,3' }] }),
  ]) {
    storage.setItem(JOURNEY_SAVE_KEY, corrupt);
    assert.equal(readJourneySave(storage), null);
  }

  const blockedStorage = {
    getItem() { throw new Error('Storage access denied'); },
    setItem() { throw new Error('Storage access denied'); },
  };
  assert.equal(readJourneySave(blockedStorage), null);
  assert.equal(writeJourneySave(blockedStorage, saved), false);
});

test('saved shrine light returns to the hero and to a distant shrine when it streams in', (t) => {
  const documentBefore = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement() {
      return { getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) };
    },
  } });
  t.after(() => {
    if (documentBefore) Object.defineProperty(globalThis, 'document', documentBefore);
    else delete globalThis.document;
  });

  const focus = { position: { x: 400, z: -400 } };
  const shrines = new SubmergedShrineSystem(new THREE.Scene());
  shrines.update(0, 0, focus, null, null, null, false);
  const distant = [...shrines.shrines.keys()].find((id) => id !== 'hero-shrine-0');
  assert.ok(distant);
  shrines.update(0, 0, { position: { x: 0, z: 0 } }, null, null, null, false);
  assert.equal(shrines.shrines.has(distant), false);

  shrines.restoreLit(['hero-shrine-0', distant]);
  assert.equal(shrines.getLitCount(), 2);
  assert.equal(shrines.shrines.get('hero-shrine-0').litHalo.material.opacity, 0.92);
  shrines.update(0, 0, focus, null, null, null, false);
  assert.equal(shrines.shrines.get(distant).litHalo.material.opacity, 0.92);
});
