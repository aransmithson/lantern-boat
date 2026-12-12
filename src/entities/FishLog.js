export function readFishLog(saved) {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    if (typeof entry === 'string' && entry) {
      return [{ species: entry === 'Golden carp' ? 'Common carp' : entry, grams: null }];
    }
    if (typeof entry?.species !== 'string' || !entry.species) return [];
    return [{ species: entry.species, grams: Number.isSafeInteger(entry.grams) && entry.grams > 0 ? entry.grams : null }];
  });
}

export function personalBests(catches) {
  const bests = new Map();
  for (const { species, grams } of catches) {
    if (grams !== null && grams > (bests.get(species) ?? 0)) bests.set(species, grams);
  }
  return bests;
}

export function formatWeight(grams) {
  if (grams === null) return 'Not weighed';
  return grams < 1000 ? `${grams} g` : `${(grams / 1000).toFixed(3)} kg`;
}
