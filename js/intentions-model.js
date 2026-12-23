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
