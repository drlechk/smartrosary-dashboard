// Device wall dates are already converted to the chart's civil time.
export function rowsInPeriod(rows, start, end) {
  return rows.filter(row => row.date >= start && row.date < end);
}

export function historyCounts(rows) {
  const counts = { nrec: rows.length, decades: 0, chaplets: 0, peaceRosaries: 0, intentions: 0 };
  for (const row of rows) {
    if (row.dec !== 0) counts.decades++;
    else if (row.pk === 6) counts.peaceRosaries++;
    else counts.chaplets++;
    if (row.intent) counts.intentions++;
  }
  return counts;
}
