import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FISH_SPECIES } from '../src/entities/FishSpecies.js';
import { TREASURES } from '../src/entities/Treasures.js';
import { COMPLETION_SCRIPTS } from '../src/entities/CollectionProgress.js';

test('every collection reward has a unique packaged narration clip', () => {
  const manifest = JSON.parse(readFileSync(new URL('../src/audio/NarrationClips.json', import.meta.url), 'utf8'));
  const expected = [
    ...FISH_SPECIES.map(({ name }) => `fish:${name}`),
    ...TREASURES.map(({ id }) => `treasure:${id}`),
    ...Object.keys(COMPLETION_SCRIPTS).map((goal) => `ending:${goal}`)
  ];
  assert.deepEqual(Object.keys(manifest).sort(), expected.sort());
  assert.equal(new Set(Object.values(manifest).map(({ file }) => file)).size, 33);
  for (const { file, seconds } of Object.values(manifest)) {
    assert.ok(seconds > 0);
    assert.ok(readFileSync(new URL(`../public/audio/narration/${file}`, import.meta.url)).length > 1000);
  }
});
