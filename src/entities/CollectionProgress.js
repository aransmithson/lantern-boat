export const COMPLETION_SCRIPTS = {
  fish: {
    title: 'Every fish in the river',
    script: 'Every fish in our book now has a name and a story. Shut the cover gently. The river still has plenty to tell us.'
  },
  treasure: {
    title: 'The last river treasure',
    script: 'That’s the last of them. Funny how the river keeps no shelves, yet remembers where it put everything.'
  },
  all: {
    title: 'A journey complete',
    script: 'Our books are full, and the bird has earned a rest. Let’s set the pole down and drift home by lantern light.'
  }
};

const RUIN_TREASURE_BONUS = 0.16;

export function treasureOdds(catalog, collected, source = 'shrine') {
  const missing = catalog.filter(({ id }) => !collected.has(id));
  const chance = 0.14 + (catalog.length - missing.length) * 0.035 + (source === 'ruin' ? RUIN_TREASURE_BONUS : 0);
  const weight = missing.reduce((total, item) => total + item.weight, 0);
  return missing.map((item) => ({ item, chance: chance * item.weight / weight }));
}

export function rollTreasure(catalog, collected, random = Math.random, source = 'shrine') {
  let roll = random();
  for (const { item, chance } of treasureOdds(catalog, collected, source)) {
    roll -= chance;
    if (roll < 0) return item;
  }
  return null;
}

export function completedObjectives(fish, caughtSpecies, treasures, collected) {
  const allFish = fish.every(({ name }) => caughtSpecies.has(name));
  const allTreasure = treasures.every(({ id }) => collected.has(id));
  return [
    ...(allFish ? ['fish'] : []),
    ...(allTreasure ? ['treasure'] : []),
    ...(allFish && allTreasure ? ['all'] : [])
  ];
}
