export const BIOME_SCATTER_LIMITS = Object.freeze({
  minRadius: 6,
  maxRadius: 48,
  minDensity: 0.5,
  maxDensity: 1.5,
  densityStep: 0.1,
  maxObjects: 48,
  minObjects: 2
});

export const BIOME_SCATTER_PRESETS = Object.freeze({
  meadow: Object.freeze({
    label: 'Meadow',
    counts: Object.freeze({ trees: 2, grass: 14, flowers: 12, rocks: 4 }),
    treeKinds: Object.freeze(['pine', 'oak', 'cluster']),
    flowerKinds: Object.freeze(['daisy', 'tulip', 'poppy']),
    rockKinds: Object.freeze(['pebble', 'slab', 'boulder'])
  }),
  'forest-edge': Object.freeze({
    label: 'Forest Edge',
    counts: Object.freeze({ trees: 6, grass: 12, flowers: 8, rocks: 4 }),
    treeKinds: Object.freeze(['pine', 'pine', 'oak', 'cluster']),
    flowerKinds: Object.freeze(['daisy', 'poppy', 'tulip']),
    rockKinds: Object.freeze(['pebble', 'slab', 'boulder'])
  }),
  'rocky-field': Object.freeze({
    label: 'Rocky Field',
    counts: Object.freeze({ trees: 1, grass: 8, flowers: 4, rocks: 16 }),
    treeKinds: Object.freeze(['pine', 'cluster']),
    flowerKinds: Object.freeze(['poppy', 'daisy']),
    rockKinds: Object.freeze(['boulder', 'slab', 'pebble'])
  }),
  alpine: Object.freeze({
    label: 'Alpine',
    counts: Object.freeze({ trees: 4, grass: 8, flowers: 8, rocks: 10 }),
    treeKinds: Object.freeze(['pine', 'pine', 'cluster']),
    flowerKinds: Object.freeze(['poppy', 'daisy', 'tulip']),
    rockKinds: Object.freeze(['slab', 'boulder', 'pebble'])
  })
});

export const BIOME_SCATTER_DEFAULTS = Object.freeze({
  biome: 'meadow',
  density: 1,
  radius: 18,
  seed: 1
});

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeBiomeScatterOptions(options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const biomeKey = String(source.biome || '').trim().toLowerCase();
  const biome = Object.prototype.hasOwnProperty.call(BIOME_SCATTER_PRESETS, biomeKey)
    ? biomeKey : BIOME_SCATTER_DEFAULTS.biome;
  const densityValue = Number(source.density);
  const rawDensity = Number.isFinite(densityValue) ? densityValue : BIOME_SCATTER_DEFAULTS.density;
  const steppedDensity = BIOME_SCATTER_LIMITS.minDensity
    + Math.round((Math.min(BIOME_SCATTER_LIMITS.maxDensity, Math.max(BIOME_SCATTER_LIMITS.minDensity, rawDensity))
      - BIOME_SCATTER_LIMITS.minDensity) / BIOME_SCATTER_LIMITS.densityStep) * BIOME_SCATTER_LIMITS.densityStep;
  const radiusValue = Number(source.radius);
  const seedValue = Number(source.seed);
  const preset = BIOME_SCATTER_PRESETS[biome];
  const counts = Object.fromEntries(Object.entries(preset.counts).map(([key, count]) => [key, Math.max(1, Math.round(count * steppedDensity))]));
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (total > BIOME_SCATTER_LIMITS.maxObjects) {
    const scale = BIOME_SCATTER_LIMITS.maxObjects / total;
    for (const key of Object.keys(counts)) counts[key] = Math.max(1, Math.floor(counts[key] * scale));
    while (Object.values(counts).reduce((sum, count) => sum + count, 0) > BIOME_SCATTER_LIMITS.maxObjects) {
      const largest = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      if (counts[largest] <= 1) break;
      counts[largest]--;
    }
  }
  return {
    biome,
    density: Math.round(steppedDensity * 10) / 10,
    radius: Number.isFinite(radiusValue)
      ? Math.min(BIOME_SCATTER_LIMITS.maxRadius, Math.max(BIOME_SCATTER_LIMITS.minRadius, radiusValue))
      : BIOME_SCATTER_DEFAULTS.radius,
    seed: Number.isFinite(seedValue) ? (Math.trunc(seedValue) >>> 0) : BIOME_SCATTER_DEFAULTS.seed,
    counts
  };
}

/** Create one deterministic shared layout for a complete multi-species biome. */
export function generateBiomeScatterLayout(options = {}) {
  const settings = normalizeBiomeScatterOptions(options);
  const preset = BIOME_SCATTER_PRESETS[settings.biome];
  const random = createRandom(settings.seed);
  const entries = [];

  for (let index = 0; index < settings.counts.trees; index++) {
    entries.push({ type: 'tree', kind: preset.treeKinds[Math.floor(random() * preset.treeKinds.length)] });
  }
  for (let index = 0; index < settings.counts.grass; index++) entries.push({ type: 'grass', kind: null });
  for (let index = 0; index < settings.counts.flowers; index++) {
    entries.push({ type: 'flower', kind: preset.flowerKinds[Math.floor(random() * preset.flowerKinds.length)] });
  }
  for (let index = 0; index < settings.counts.rocks; index++) {
    entries.push({ type: 'rock', kind: preset.rockKinds[Math.floor(random() * preset.rockKinds.length)] });
  }

  // Interleave species across one radial distribution instead of stacking four
  // independent scatter circles on top of one another. Weighted fair scheduling
  // preserves the requested per-species totals without letting a dominant type
  // (for example, rocks in Rocky Field) form one visually monotonous run.
  const species = ['tree', 'grass', 'flower', 'rock'];
  const buckets = Object.fromEntries(species.map(type => [type, entries.filter(entry => entry.type === type)]));
  const scheduled = Object.fromEntries(species.map(type => [type, 0]));
  const total = entries.length;
  const interleaved = [];
  while (interleaved.length < total) {
    const step = interleaved.length + 1;
    let bestScore = -Infinity;
    let bestTypes = [];
    for (const type of species) {
      const target = buckets[type].length;
      if (scheduled[type] >= target) continue;
      const score = target * step / total - scheduled[type];
      if (score > bestScore + 1e-10) {
        bestScore = score;
        bestTypes = [type];
      } else if (Math.abs(score - bestScore) <= 1e-10) {
        bestTypes.push(type);
      }
    }
    const type = bestTypes[Math.floor(random() * bestTypes.length)];
    interleaved.push(buckets[type][scheduled[type]++]);
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return interleaved.map((entry, index) => {
    const distance = settings.radius * Math.sqrt((index + 0.5) / entries.length) * (0.91 + random() * 0.09);
    const angle = index * goldenAngle + (random() - 0.5) * 0.3;
    const scaleRanges = {
      tree: [0.82, 1.18],
      grass: [0.72, 1.28],
      flower: [0.8, 1.2],
      rock: [0.62, 1.34]
    };
    const [minScale, maxScale] = scaleRanges[entry.type];
    return {
      index,
      type: entry.type,
      kind: entry.kind,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      rotation: random() * Math.PI * 2,
      scale: minScale + random() * (maxScale - minScale),
      seed: Math.floor(random() * 0xffffffff) >>> 0
    };
  });
}
