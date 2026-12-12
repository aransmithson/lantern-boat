// Weight ranges are for individual catches in the game, not species limits.
// The original English names are saved in catch logs; keep them stable.
export const FISH_SPECIES = [
  {
    name: 'Silver barb', localName: 'Cá mè vinh', grams: [140, 790],
    color: 0xbcdce3, fin: 0x779ca7, length: 0.36, depth: 0.095, fork: 0.055,
    profile: 'barb', pattern: 'scales',
    script: 'A silver barb. A whole school can turn at once and flash like a sheet of tin.'
  },
  {
    name: 'Common carp', localName: 'Cá chép', grams: [620, 2870],
    color: 0xcd974e, fin: 0xb96540, length: 0.43, depth: 0.125, fork: 0.04,
    profile: 'carp', pattern: 'scales', whiskers: 'short',
    script: 'See the little whiskers on that carp? It feels its way along the bottom with them.'
  },
  {
    name: 'Striped snakehead', localName: 'Cá lóc', grams: [330, 1820],
    color: 0xa3a777, fin: 0x586248, length: 0.54, depth: 0.065, fork: 0.013,
    profile: 'snakehead', pattern: 'slanted',
    script: 'A striped snakehead. I watch for its nose in the shallows; it comes up for a breath.'
  },
  {
    name: 'Climbing perch', localName: 'Cá rô đồng', grams: [65, 320], favorsReeds: true,
    color: 0x96ae80, fin: 0x526445, length: 0.32, depth: 0.11, fork: 0.02,
    profile: 'perch', pattern: 'blotches',
    script: 'Little climbing perch. It can wriggle over damp ground when its pool dries out.'
  },
  {
    name: 'Marble goby', localName: 'Cá bống tượng', grams: [230, 1210],
    color: 0xa17a56, fin: 0x564434, length: 0.43, depth: 0.077, fork: 0.009,
    profile: 'goby', pattern: 'marble',
    script: 'A marble goby. Against the riverbed it looks like an old stone, right up until it moves.'
  },
  {
    name: 'Snakeskin gourami', localName: 'Cá sặc rằn', grams: [80, 310], favorsReeds: true,
    color: 0xa8ae86, fin: 0x5d7668, length: 0.35, depth: 0.105, fork: 0.018,
    profile: 'gourami', pattern: 'snakeskin',
    script: 'Snakeskin gourami. Look for the dark stripe down its side and those two long feelers.'
  },
  {
    name: 'Bronze featherback', localName: 'Cá thát lát', grams: [120, 640],
    color: 0xb8a086, fin: 0x776268, length: 0.51, depth: 0.09, fork: 0.005,
    profile: 'featherback',
    script: 'A bronze featherback. That ribbon of a fin lets it swim backward without turning.'
  },
  {
    name: 'Broadhead catfish', localName: 'Cá trê vàng', grams: [230, 1160],
    color: 0xa98259, fin: 0x695044, length: 0.49, depth: 0.067, fork: 0.007,
    profile: 'walkingCatfish', pattern: 'blotches', whiskers: 'long',
    script: 'A broadhead catfish. See how flat the head is? It works close to the mud.'
  },
  {
    name: 'Grass carp', localName: 'Cá trắm cỏ', grams: [700, 3600],
    color: 0xa3ae8f, fin: 0x71826a, length: 0.55, depth: 0.09, fork: 0.063,
    profile: 'riverCarp', pattern: 'scales',
    script: 'A grass carp. When the reeds have been grazed down, I know where it’s been feeding.'
  },
  {
    name: 'Striped catfish', localName: 'Cá tra', grams: [510, 2650],
    color: 0x95adc5, fin: 0x57657e, length: 0.53, depth: 0.093, fork: 0.073,
    profile: 'sharkCatfish', pattern: 'stripe', whiskers: 'medium',
    script: 'Cá tra. A young one has long dark lines along its sides, and that high fin cuts the water.'
  },
  {
    name: 'Red-tailed tinfoil barb', localName: 'Cá he vàng', grams: [210, 900],
    color: 0xd4cbb4, fin: 0xbd4a3e, length: 0.38, depth: 0.127, fork: 0.074,
    profile: 'barb', pattern: 'scales',
    script: 'Red-tailed tinfoil barb. First a silver flash, then a flick of red, and it’s gone.'
  },
  {
    name: 'Giant snakehead', localName: 'Cá lóc bông', grams: [760, 4350],
    color: 0x81949a, fin: 0x404a57, length: 0.61, depth: 0.084, fork: 0.008,
    profile: 'snakehead', pattern: 'marble',
    script: 'A giant snakehead. When the little fish scatter at the edge of the reeds, I look for one of these.'
  },

  // Native species sampled in Vietnamese Mekong tributaries (VNUHCM, 2022):
  // https://arns.vnuhcmjournal.com.vn/index.php/arns/article/view/1121
  {
    name: 'Siamese mud carp', localName: 'Cá linh ống', scientificName: 'Henicorhynchus siamensis', grams: [30, 220],
    color: 0xc1d4bf, fin: 0x87927a, length: 0.31, depth: 0.055, fork: 0.044,
    profile: 'riverCarp', pattern: 'scales',
    script: 'Cá linh ống. When the floodwater falls, schools of these head back into the river.'
  },
  {
    name: 'Hampala barb', localName: 'Cá ngựa nam', scientificName: 'Hampala macrolepidota', grams: [210, 1140],
    color: 0xb7bfa1, fin: 0xae593d, length: 0.49, depth: 0.075, fork: 0.072,
    profile: 'riverCarp', pattern: 'saddle',
    script: 'That dark mark below the fin gives away a Hampala barb. I’ve seen them chase fry through fast water.'
  },
  {
    name: 'Moonlight gourami', localName: 'Cá sặc điệp', scientificName: 'Trichopodus microlepis', grams: [20, 75], favorsReeds: true,
    color: 0xc1dfce, fin: 0x82a7a3, length: 0.31, depth: 0.093, fork: 0.036,
    profile: 'gourami',
    script: 'Moonlight gourami. It holds so still among the weeds you could mistake it for a reflection.'
  },
  {
    name: 'Asian redtail catfish', localName: 'Cá lăng đuôi đỏ', scientificName: 'Hemibagrus wyckioides', grams: [350, 2540],
    color: 0x8d9682, fin: 0x646d65, tailColor: 0xc85241, length: 0.54, depth: 0.079, fork: 0.046,
    profile: 'redtailCatfish', whiskers: 'long',
    script: 'A redtail catfish. Those whiskers are handy in deep water where the light doesn’t reach.'
  },
  {
    name: 'Tire-track spiny eel', localName: 'Cá chạch bông lớn', scientificName: 'Mastacembelus favus', grams: [125, 890],
    color: 0xc3a36d, fin: 0x8b6542, length: 0.59, depth: 0.038, fork: 0.002,
    profile: 'eel', pattern: 'tracks',
    script: 'Look at that zigzag down its back. The spiny eel likes to disappear into the sand.'
  },
  {
    name: 'Banded leaffish', localName: 'Cá rô biển', scientificName: 'Pristolepis fasciata', grams: [70, 380], favorsReeds: true,
    color: 0xbba45f, fin: 0x807044, length: 0.32, depth: 0.108, fork: 0.005,
    profile: 'perch', pattern: 'bars',
    script: 'A banded leaffish. That flat body and those bars help it pass for a leaf in the reeds.'
  },
  {
    name: 'Basa', localName: 'Cá basa', scientificName: 'Pangasius bocourti', grams: [520, 2810],
    color: 0xbac5c8, fin: 0x6b7d85, length: 0.49, depth: 0.108, fork: 0.063,
    profile: 'basa', whiskers: 'medium',
    script: 'Cá basa. See the round belly and blunt nose? I check those before I call it cá tra.'
  },
  {
    name: 'Indochinese needlefish', localName: 'Cá nhái', scientificName: 'Xenentodon canciloides', grams: [25, 120],
    color: 0x8eaea3, fin: 0x65887e, length: 0.51, depth: 0.036, fork: 0.025,
    profile: 'needlefish', pattern: 'stripe',
    script: 'A needlefish. It hangs just under the surface until something small swims past that long jaw.'
  }
];

export function weighFish(species, random = Math.random) {
  const [min, max] = species.grams;
  return Math.round(min + (max - min) * Math.pow(random(), 1.6));
}
