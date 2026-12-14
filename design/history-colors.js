// Generated from src/history-colors.ts. Run npm run compile after editing.

// src/history-colors.ts
var shades = {
  none: ["#9e9e9e", "#8f8f8f", "#808080", "#717171", "#626262"],
  joyful: ["#99ccff", "#66b2ff", "#3399ff", "#1a7fd6", "#0066cc"],
  sorrowful: ["#ff6666", "#ff3333", "#cc0000", "#990000", "#730000"],
  glorious: ["#66ff66", "#33e633", "#00cc00", "#00a300", "#007a00"],
  luminous: ["#ffe680", "#ffdb4d", "#ffcc00", "#e6b800", "#cc9a00"],
  chaplet: "#8B4513",
  peace: "#ffffff",
  peaceBorder: "#808080"
};
var byKind = [
  shades.none,
  shades.joyful,
  shades.luminous,
  shades.sorrowful,
  shades.glorious
];
function colorFor(kind, part) {
  if (kind === 6) return shades.peace;
  if (kind === 5) return shades.chaplet;
  const index = Math.min(5, Math.max(1, part)) - 1;
  return byKind[kind]?.[index] ?? "#666";
}
var other = ["#d9b3ff", "#c180ff", "#b266ff", "#8f4ee6", "#6e38c9"];
function entryColor(kind, part) {
  if (kind === 5 || kind === 6) return colorFor(kind, part);
  const palette = kind === 7 ? other : byKind[kind] ?? shades.none;
  if (part > 0) return palette[Math.min(part, 5) - 1];
  const rgb = palette[4].slice(1).replace(/../g, (channel) => Math.round(parseInt(channel, 16) * 0.55).toString(16).padStart(2, "0"));
  return `#${rgb}`;
}
var firmwareSets = ["None", "Joyful", "Luminous", "Sorrowful", "Glorious", "Chaplet", "Peace"];
function lastMysteryColor(set, index) {
  const kind = firmwareSets.indexOf(set);
  if (kind < 0) return null;
  if (kind === 5 || kind === 6) return entryColor(kind, 0);
  if (!Number.isInteger(index) || index < 1 || index > 5) return null;
  return entryColor(kind, index);
}
export {
  colorFor,
  entryColor,
  lastMysteryColor,
  shades
};
