export const MAX_INTENTIONS = 32;

export function previewShape(id) {
  switch (String(id).trim().toLowerCase()) {
    case 'esp32-s3-touch-amoled-1-8':
    case 'esp32-s3-touch-amoled-1-8-portrait': return 'portrait';
    case 'esp32-s3-touch-amoled-1-8-landscape': return 'landscape';
    default: return 'round';
  }
}

// Accept standalone editor exports, a canonical package or a single preset.
export function readIntentions(data) {
  let rows = data.entries;
  if (Array.isArray(data.titles) && Array.isArray(data.descs)) {
    if (data.titles.length !== data.descs.length ||
        (data.numIntentions != null && data.numIntentions !== data.titles.length)) {
      throw new Error('Incomplete intentions');
    }
    rows = data.titles.map((title, i) => ({ title, desc: data.descs[i] }));
  } else if (typeof data.title === 'string') {
    rows = [data];
  }
  if (!Array.isArray(rows) || rows.length > MAX_INTENTIONS) throw new Error('Invalid intention count');
  return rows.map(({ title, desc }, i) => {
    if (typeof title !== 'string' || typeof desc !== 'string' || /[\0\r\n]/.test(title) || desc.includes('\0')) {
      throw new Error('Invalid intention text');
    }
    const schedule = data.scheduler;
    if (!schedule) return { title, desc };
    return { title, desc, start: schedule.starts?.[i], ...(schedule.ends ? { end: schedule.ends[i] } : {}), set: schedule.sets?.[i], part: schedule.parts?.[i] };
  });
}

export function exportIntentions(rows, auto, hideExpired) {
  const titles = rows.map(row => row.title);
  const data = { numIntentions: rows.length, iS: titles.join('\n'), titles, descs: rows.map(row => row.desc) };
  if (auto != null) {
    data.scheduler = {
      ...(typeof hideExpired === 'boolean' ? {hideExpired} : {}),
      auto: !!auto, starts: rows.map(row => Number(row.start) || 0),
      ...(rows.some(row => row.end) ? { ends: rows.map(row => row.end || 0) } : {}),
      sets: rows.map(row => Number(row.set) || 0), parts: rows.map(row => Number(row.part) || 0)
    };
  }
  return data;
}

// Calendar dates use the same UTC day boundaries as the manual scheduler.
export function packageDates(months, count) {
  if (months === undefined) return null;
  if (!Array.isArray(months) || !count || months.length !== count || new Set(months).size !== count)
    throw Error('Invalid calendar');
  return months.map(month => {
    if (typeof month !== 'string' || !/^20[2-9]\d-(0[1-9]|1[0-2])$/.test(month)) throw Error('Invalid month');
    const [y,m] = month.split('-').map(Number);
    return {start:Date.UTC(y,m-1,1)/1000, end:Date.UTC(y,m,1)/1000-1, set:0, part:0};
  });
}
