// Display order matches the localized legends. History records use firmware order.
export const plotShades = {
  none:      ['#c5ced8', '#adbaca', '#91a2b6', '#74899f', '#596e85'],
  joyful:    ['#b2d8fa', '#88bded', '#609fdb', '#417fbd', '#305f96'],
  sorrowful: ['#f5c2c2', '#ec9f9e', '#d8797d', '#bc5864', '#994251'],
  glorious:  ['#acdfcb', '#84c8ac', '#5aaf90', '#398e76', '#266d60'],
  luminous:  ['#f9e7ac', '#f4d683', '#eac05b', '#d6a13d', '#b57d2e'],
};
export const partSets = Object.keys(plotShades);
export const legendColors = [...partSets.map(name => plotShades[name][2]), '#ae8065', '#ffffff'];
export const legendIndex = [0, 1, 4, 2, 3, 5, 6];
export const peaceOutline = '#99adc1';
export const stripeColor = 'rgba(32, 54, 80, .46)';

export function plotColor(kind, part) {
  const index = legendIndex[kind];
  return kind >= 5 ? legendColors[index] : plotShades[partSets[index]][part - 1];
}

export function plotTheme(mode = document.documentElement.dataset.srTheme) {
  return mode === 'dark'
    ? { text: '#c1d3e9', guide: 'rgba(168, 201, 239, .13)', surface: '#0e223c' }
    : { text: '#485f79', guide: 'rgba(55, 96, 142, .12)', surface: '#ffffff' };
}

export function barScales(showLabels = true) {
  const theme = plotTheme();
  return {
    x: {
      stacked: true, display: showLabels, border: { display: false }, grid: { display: false },
      ticks: { color: theme.text, font: { size: 11 }, maxRotation: 45 },
    },
    y: {
      stacked: true, beginAtZero: true, border: { display: false },
      grid: { color: theme.guide, drawTicks: false },
      ticks: { color: theme.text, precision: 0, maxTicksLimit: 6, padding: 8, font: { size: 11 } },
    },
  };
}

export function themeBars(chart, mode) {
  if (!chart) return;
  const theme = plotTheme(mode);
  const { x, y } = chart.options.scales;
  x.ticks.color = y.ticks.color = theme.text;
  y.grid.color = theme.guide;
  chart.update('none');
}

export function legendItem(color, label, hatched = false) {
  const item = document.createElement('span');
  item.className = 'legend-item';
  const swatch = document.createElement('span');
  swatch.className = hatched ? 'legend-color hatched' : 'legend-color';
  swatch.style.backgroundColor = color;
  if (hatched) swatch.style.setProperty('--stripe', stripeColor);
  item.append(swatch, label);
  return item;
}

export function prayerLegend(row, labels) {
  row.replaceChildren(...legendColors.map((color, i) => legendItem(color, labels[i])));
}
