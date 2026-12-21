// Same on-disk layout as the firmware and the standalone SmartRosary history editor.
export type Entry = { ts: number; pk: number; dec: number; intent: boolean; noDate: boolean };

export function dated(row: Entry) {
  return !row.noDate && row.ts >= 1577836800 && row.ts < 4102444800;
}

export function decodeHistory(bytes: Uint8Array): Entry[] {
  if (bytes.length % 5) throw Error('Expected complete five-byte history records.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rows: Entry[] = [];
  for (let i = 0; i < bytes.length; i += 5) {
    const flags = view.getUint8(i + 4);
    rows.push({ts: view.getUint32(i, true), pk: flags >> 5, dec: (flags >> 2) & 7,
      intent: !!(flags & 1), noDate: !!(flags & 2)});
  }
  return rows;
}

export function encodeHistory(rows: readonly Entry[]) {
  const bytes = new Uint8Array(rows.length * 5);
  const view = new DataView(bytes.buffer);
  rows.forEach(({ts, pk, dec, intent, noDate}, i) => {
    view.setUint32(i * 5, ts, true);
    bytes[i * 5 + 4] = pk << 5 | dec << 2 | Number(noDate) << 1 | Number(intent);
  });
  return bytes;
}

// Preserve unknown timestamps and the exact instant in a repeated DST hour.
export function localTime(row: Entry) {
  if (!dated(row)) return '';
  const d = new Date(row.ts * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function withTime(row: Entry, value: string): Entry {
  if (value.length === 16) value += ':00';
  if (value === localTime(row)) return row;
  const result = {...row, ts: Date.parse(value) / 1000, noDate: false};
  if (!dated(result) || localTime(result) !== value) throw Error('Choose a valid date between 2020 and 2099.');
  return result;
}

// Represent firmware wall time with UTC accessors for the existing chart buckets.
const clock = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Berlin',
  year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', hourCycle:'h23',
  minute:'2-digit', second:'2-digit'});
export function deviceWall(date: Date) {
  const t = Object.fromEntries(clock.formatToParts(date).map(p => [p.type, Number(p.value)]));
  return new Date(Date.UTC(t.year!, t.month! - 1, t.day!, t.hour!, t.minute!, t.second!));
}

export type SortField = 'ts' | 'pk' | 'dec' | 'intent';
export function sortedIndices(rows: readonly Entry[], field: SortField, descending: boolean, indices?: readonly number[]) {
  const value = (r: Entry) => field === 'ts' && !dated(r) ? -1 : Number(r[field]);
  const order = indices ? [...indices] : rows.map((_, i) => i);
  return order.sort((a, b) =>
    (value(rows[a]!) - value(rows[b]!)) * (descending ? -1 : 1));
}

export function newPrayer(row: Entry, full: boolean): Entry[] {
  if (row.pk===5 || row.pk===6) return [{...row,dec:0}];
  if (full && row.pk>=1 && row.pk<=4) return [1,2,3,4,5].map(dec=>({...row,dec}));
  if (row.dec<1 || row.dec>5) throw Error('Invalid part');
  return [row];
}
