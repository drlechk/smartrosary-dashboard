// Five shades for mysteries I–V, independent of the page color scheme.
type Pigment = `#${string}`;
type Decades = readonly [Pigment, Pigment, Pigment, Pigment, Pigment];

export const shades = {
  none: ['#9e9e9e', '#8f8f8f', '#808080', '#717171', '#626262'],
  joyful: ['#99ccff', '#66b2ff', '#3399ff', '#1a7fd6', '#0066cc'],
  sorrowful: ['#ff6666', '#ff3333', '#cc0000', '#990000', '#730000'],
  glorious: ['#66ff66', '#33e633', '#00cc00', '#00a300', '#007a00'],
  luminous: ['#ffe680', '#ffdb4d', '#ffcc00', '#e6b800', '#cc9a00'],
  chaplet: '#8B4513',
  peace: '#ffffff',
  peaceBorder: '#808080'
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
