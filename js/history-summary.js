import { legendIndex, partSets } from './chart-style.js';

// Device wall dates are already converted to the chart's civil time.
export function rowsInPeriod(rows, start, end) {
  return rows.filter(row => row.date >= start && row.date < end);
}

export function historyCounts(rows) {
  const counts = {
    nrec: rows.length,
    none: 0, joyful: 0, sorrowful: 0, glorious: 0, luminous: 0,
    chaplets: 0, peaceRosaries: 0, intentions: 0,
  };
  for (const row of rows) {
    if (row.dec !== 0) counts[partSets[legendIndex[row.pk]] ?? 'none']++;
    else if (row.pk === 6) counts.peaceRosaries++;
    else counts.chaplets++;
    if (row.intent) counts.intentions++;
  }
  return counts;
}

// Use the same device calendar and mystery order as the history chart.
// Return only the twenty decade counts. Never export timestamps or intention flags.
export function yearToDateMysteries(rows, year, nowMs) {
  const groups = {};
  for (const name of partSets.slice(1, 5)) groups[name] = { total: 0, parts: [0, 0, 0, 0, 0] };
  let any = false;
  for (const { date, ts, pk, dec } of rows) {
    if (date.getUTCFullYear() !== year || ts * 1000 > nowMs ||
        pk < 1 || pk > 4 || dec < 1 || dec > 5) continue;
    const group = groups[partSets[legendIndex[pk]]];
    group.total++;
    group.parts[dec - 1]++;
    any = true;
  }
  return any ? { year, groups } : null;
}
