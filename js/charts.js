import { $, safeNum } from './utils.js';
import { barScales, themeBars, legendColors, partSets, plotShades, prayerLegend, peaceOutline } from './chart-style.js';

let barWindow, donutSets, partsChart;

// Chart.js scales its spacing with each slice's angle. Offset both radial
// edges by the same pixel distance instead, including during animation.
export function ringSlice(path, inner, outer, start, end, single) {
  if (single) {
    path.arc(0, 0, outer, 0, 2 * Math.PI);
    path.closePath();
    path.moveTo(inner, 0);
    path.arc(0, 0, inner, 0, 2 * Math.PI, true);
    path.closePath();
    return;
  }
  // Limit the inset and corner radius so very small values stay visible.
  const halfGap = Math.min(1, inner * Math.sin(Math.min(Math.PI, end - start) / 4));
  const edge = (r, side) => side === 1 ? start + Math.asin(halfGap / r) : end - Math.asin(halfGap / r);
  const corner = Math.min(3, (outer - inner) / 2, inner * (edge(inner, -1) - edge(inner, 1)) * 0.45);
  const point = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  for (const [radius, side] of [[outer, 1], [inner, -1]]) {
    const a = edge(radius, side);
    const b = edge(radius, -side);
    const inset = radius - side * corner;
    path.lineTo(...point(inset, edge(inset, side)));
    path.quadraticCurveTo(...point(radius, a), ...point(radius, a + side * corner / radius));
    path.arc(0, 0, radius, a + side * corner / radius, b - side * corner / radius, side < 0);
    path.quadraticCurveTo(...point(radius, b), ...point(inset, edge(inset, -side)));
  }
  path.closePath();
}

const mysteryRing = {
  id: 'mysteryRing',
  beforeDatasetDraw({ ctx }, { meta }) {
    for (const [index, arc] of meta.data.entries()) {
      const { x, y, innerRadius, outerRadius, startAngle, endAngle } = arc;
      if (!(innerRadius > 0 && outerRadius > innerRadius && endAngle > startAngle)) continue;
      const path = new Path2D();
      ringSlice(path, innerRadius, outerRadius, startAngle, endAngle, endAngle - startAngle >= 2 * Math.PI - 1e-8);
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = arc.options.backgroundColor;
      ctx.fill(path);
      if (index === 6) {
        // Clip the same stroke against its fill on all four edges.
        ctx.clip(path);
        ctx.strokeStyle = peaceOutline;
        ctx.lineWidth = 2;
        ctx.stroke(path);
      }
      ctx.restore();
    }
    return false; // Keep Chart.js layout, animation, hover state and tooltips.
  }
};

export function initCharts() {
  const ctxBarEl   = $('barWindow');
  const ctxDonutEl = $('donutSets');
  const ctxPartsEl = $('partsChart');

  const ctxBar   = ctxBarEl ? ctxBarEl.getContext('2d') : null;
  const ctxDonut = ctxDonutEl ? ctxDonutEl.getContext('2d') : null;
  const ctxParts = ctxPartsEl ? ctxPartsEl.getContext('2d') : null;

  if (!ctxDonut || !ctxParts) {
    console.warn('initCharts: required canvases missing, aborting');
    return;
  }

  if (ctxBar) {
    barWindow = new Chart(ctxBar, {
      type: 'bar',
      data: {
        labels: ['Bead','Decade','Rosary','Chaplet','Chaplet of Peace'],
        datasets: [{ label:'Avg (s)', data:[0,0,0,0,0], backgroundColor: [1,1,1,5,6].map(i => legendColors[i]) }]
      },
      options: {
        responsive:true, maintainAspectRatio:false,
        scales: barScales(),
        plugins:{ legend:{ display:false } }
      }
    });
  } else {
    barWindow = null;
  }

  donutSets = new Chart(ctxDonut, {
    type: 'doughnut',
    plugins: [mysteryRing],
    data: {
      labels: ['None','Joyful','Sorrowful','Glorious','Luminous','Chaplet','Chaplet of Peace'],
      datasets: [{
        data: [0,0,0,0,0,0,0],
        backgroundColor: legendColors.slice(),
        borderWidth: 0,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '60%',
      plugins: { legend: { display: false } },
    }
  });

  partsChart = new Chart(ctxParts, {
    type: 'bar',
    data: {
      labels: partSets.slice(),
      datasets: ['I', 'II', 'III', 'IV', 'V'].map((label, part) => ({
        label,
        data: partSets.map(() => 0),
        backgroundColor: partSets.map(name => plotShades[name][part]),
        maxBarThickness: 54,
        borderRadius: 5,
      })),
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: barScales(false),
    },
  });
  applyChartTheme();
}

export function applyChartTheme(mode) {
  themeBars(barWindow, mode);
  themeBars(partsChart, mode);
}

export function setChartLabels(L) {
  if (barWindow?.data) {
    barWindow.data.labels = [L.chartBead, L.chartDecade, L.chartRosary, L.chartChaplet, L.chartPeace];
    barWindow.update();
  }
  if (donutSets?.data) {
    donutSets.data.labels = L.sets.slice();
    donutSets.update();
  }
  if (partsChart?.data) {
    // Only the five mystery sets have parts I–V. Retain their names in tooltips.
    partsChart.data.labels = L.sets.slice(0, partSets.length);
    prayerLegend($('partsLegend'), L.history.legendSets);
    partsChart.update();
  }
}

export function updateAverages({ avgBeadMs=0, avgDecadeMs=0, avgRosaryMs=0, avgChapletMs=0, avgPeaceRosaryMs=0 }) {
  if (!barWindow) return;
  barWindow.data.datasets[0].data = [
    safeNum(avgBeadMs,0)/1000,
    safeNum(avgDecadeMs,0)/1000,
    safeNum(avgRosaryMs,0)/1000,
    safeNum(avgChapletMs,0)/1000,
    safeNum(avgPeaceRosaryMs,0)/1000
  ];
  barWindow.update();
}

function mysteryPartTotal(setsParts, name) {
  const values = setsParts?.[name];
  if (!Array.isArray(values)) return 0;
  return values.reduce((sum, value) => sum + safeNum(value, 0), 0);
}

export function mysterySetBreakdown({ sets = {}, totals = {}, setsParts = {} } = {}) {
  const fifths = {};
  for (const name of ['joyful', 'luminous', 'sorrowful', 'glorious']) {
    fifths[name] = Math.max(safeNum(sets[name], 0), mysteryPartTotal(setsParts, name));
  }

  const knownFifths = fifths.joyful + fifths.luminous + fifths.sorrowful + fifths.glorious;
  const inferredNone = Math.max(0, safeNum(totals.decades, 0) - knownFifths);
  fifths.none = Math.max(
    safeNum(sets.none, 0),
    mysteryPartTotal(setsParts, 'none'),
    inferredNone,
  );

  return {
    none: fifths.none / 5,
    joyful: fifths.joyful / 5,
    sorrowful: fifths.sorrowful / 5,
    glorious: fifths.glorious / 5,
    luminous: fifths.luminous / 5,
    chaplet: safeNum(totals.chaplets, 0),
    peace: safeNum(totals.peaceRosaries, 0),
  };
}

export function updateDonut({ none=0, joyful=0, sorrowful=0, glorious=0, luminous=0, chaplet=0, peace=0 }) {
  if (!donutSets) return;
  donutSets.data.datasets[0].data = [none, joyful, sorrowful, glorious, luminous, chaplet, peace];
  donutSets.update();
}

export function updateParts(setsParts) {
  if (!setsParts || !partsChart) return;
  partsChart.data.datasets.forEach((dataset, part) => {
    dataset.data = partSets.map(name => safeNum(setsParts[name]?.[part], 0));
  });
  partsChart.update();
}
