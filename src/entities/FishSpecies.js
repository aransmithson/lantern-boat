// Weight ranges are for individual catches in the game, not species limits.
export const FISH_SPECIES = [
  { name: 'Silver barb', localName: 'Cá mè vinh', grams: [140, 790], color: 0xc1d8db, fin: 0x7d9ca9, length: 0.36, depth: 0.095, fork: 0.055 },
  { name: 'Common carp', localName: 'Cá chép', grams: [620, 2870], color: 0xe7a74c, fin: 0xc15f38, length: 0.43, depth: 0.125, fork: 0.04, barbels: true },
  { name: 'Striped snakehead', localName: 'Cá lóc', grams: [330, 1820], color: 0x99a77b, fin: 0x515e42, length: 0.54, depth: 0.065, fork: 0.013, banded: true },
  { name: 'Climbing perch', localName: 'Cá rô đồng', grams: [65, 320], color: 0x96b19e, fin: 0x647e64, length: 0.32, depth: 0.11, fork: 0.02 },
  { name: 'Marble goby', localName: 'Cá bống tượng', grams: [230, 1210], color: 0x987149, fin: 0x5d4639, length: 0.43, depth: 0.077, fork: 0.009, banded: true },
  { name: 'Snakeskin gourami', localName: 'Cá sặc rằn', grams: [80, 310], color: 0xadb5a2, fin: 0x596e68, length: 0.35, depth: 0.105, fork: 0.018, banded: true },
  { name: 'Bronze featherback', localName: 'Cá thát lát', grams: [120, 640], color: 0xb4a68b, fin: 0x695d65, length: 0.51, depth: 0.09, fork: 0.005, longAnalFin: true },
  { name: 'Broadhead catfish', localName: 'Cá trê vàng', grams: [230, 1160], color: 0xa38258, fin: 0x625044, length: 0.49, depth: 0.067, fork: 0.007, barbels: true },
  { name: 'Grass carp', localName: 'Cá trắm cỏ', grams: [700, 3600], color: 0xadb99b, fin: 0x889470, length: 0.55, depth: 0.09, fork: 0.063 },
  { name: 'Striped catfish', localName: 'Cá tra', grams: [510, 2650], color: 0x9aa9c6, fin: 0x596579, length: 0.53, depth: 0.093, fork: 0.073, barbels: true },
  { name: 'Red-tailed tinfoil barb', localName: 'Cá he vàng', grams: [210, 900], color: 0xd2c8ab, fin: 0xbf4944, length: 0.38, depth: 0.127, fork: 0.074 },
  { name: 'Giant snakehead', localName: 'Cá lóc bông', grams: [760, 4350], color: 0x708489, fin: 0x3e434d, length: 0.61, depth: 0.084, fork: 0.008, banded: true }
];

export function weighFish(species, random = Math.random) {
  const [min, max] = species.grams;
  return Math.round(min + (max - min) * Math.pow(random(), 1.6));
}
