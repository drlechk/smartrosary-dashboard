// Five shades for mysteries I–V, independent of the page color scheme.
type Pigment = `#${string}`;
type Decades = readonly [Pigment, Pigment, Pigment, Pigment, Pigment];

export const plotShades = {
  none:      ['#c5ced8', '#adbaca', '#91a2b6', '#74899f', '#596e85'],
  joyful:    ['#b2d8fa', '#88bded', '#609fdb', '#417fbd', '#305f96'],
  sorrowful: ['#f5c2c2', '#ec9f9e', '#d8797d', '#bc5864', '#994251'],
  glorious:  ['#acdfcb', '#84c8ac', '#5aaf90', '#398e76', '#266d60'],
  luminous:  ['#f9e7ac', '#f4d683', '#eac05b', '#d6a13d', '#b57d2e'],
} as const;

export const shades = {
  ...plotShades,
  chaplet: '#ae8065',
  peace: '#ffffff',
  peaceBorder: '#99adc1'
} as const;

// Firmware prayer kind order. Chaplets have no decade index.
const byKind: readonly Decades[] = [
  shades.none, shades.joyful, shades.luminous, shades.sorrowful, shades.glorious
];

export function colorFor(kind: number, part: number): Pigment {
  if (kind === 6) return shades.peace;
  if (kind === 5) return shades.chaplet;
  const index = Math.min(5, Math.max(1, part)) - 1;
  return byKind[kind]?.[index] ?? '#666';
}

// Match the companion editor. The chart keeps its own firmware grouping.
const other: Decades = ['#d9b3ff','#c180ff','#b266ff','#8f4ee6','#6e38c9'];
export function entryColor(kind: number, part: number): Pigment {
  if (kind === 5 || kind === 6) return colorFor(kind, part);
  const palette = kind === 7 ? other : byKind[kind] ?? shades.none;
  if (part > 0) return palette[Math.min(part,5)-1]!;
  // A complete entry uses the last shade mixed with 45% black.
  const rgb = palette[4].slice(1).replace(/../g, channel =>
    Math.round(parseInt(channel,16) * .55).toString(16).padStart(2,'0'));
  return `#${rgb}`;
}

// Stats use English names. The translated label order differs from history.bin.
const firmwareSets = ['None', 'Joyful', 'Luminous', 'Sorrowful', 'Glorious', 'Chaplet', 'Peace'];

export function lastMysteryColor(set: string, index: number): Pigment | null {
  const kind = firmwareSets.indexOf(set);
  if (kind < 0) return null;
  if (kind === 5 || kind === 6) return entryColor(kind, 0);
  // Zero means no known part in statistics, unlike a complete history record.
  if (!Number.isInteger(index) || index < 1 || index > 5) return null;
  return entryColor(kind, index);
}
