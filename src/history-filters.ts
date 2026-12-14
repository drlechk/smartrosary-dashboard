import { dated, type Entry } from './history-records';

export type Period = 'all' | 'today' | 'last7' | 'last30' | 'dated' | 'undated' | 'custom';
export type HistoryFilter = {
  kinds: number[];
  part: number | null;
  intent: boolean | null;
  period: Period;
  from: string;
  to: string;
};

export function allHistory(): HistoryFilter {
  return {kinds: [], part: null, intent: null, period: 'all', from: '', to: ''};
}

function localDay(now: Date, shift = 0) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + shift);
}

function dateValue(day: Date) {
  return [day.getFullYear(), String(day.getMonth()+1).padStart(2,'0'), String(day.getDate()).padStart(2,'0')].join('-');
}

// Store source indices only. Local midnight after the last day is exclusive,
// including when a daylight saving transition changes the length of that day.
export function filteredIndices(rows: readonly Entry[], filter: HistoryFilter, now = new Date()) {
  const {kinds,part,intent,period,from,to} = filter;
  const days = period === 'today' ? 1 : period === 'last7' ? 7 : period === 'last30' ? 30 : 0;
  let start = -Infinity, end = Infinity;
  if (days) {
    start = localDay(now, 1-days).getTime() / 1000;
    end = localDay(now, 1).getTime() / 1000;
  } else if (period === 'custom') {
    start = Date.parse(from + 'T00:00:00') / 1000;
    end = localDay(new Date(to + 'T00:00:00'), 1).getTime() / 1000;
    if (!(start < end)) return [];
  }
  const visible: number[] = [];
  rows.forEach((row,index) => {
    if (kinds.length && !kinds.includes(row.pk)) return;
    if (part !== null && row.dec !== part) return;
    if (intent !== null && row.intent !== intent) return;
    if (period === 'undated' && dated(row)) return;
    if (period !== 'all' && period !== 'undated' && (!dated(row) || row.ts < start || row.ts >= end)) return;
    visible.push(index);
  });
  return visible;
}

export function initHistoryFilters(prayers: string[], parts: string[], changed: () => void) {
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById('he' + id) as T;
  const dialog = el<HTMLDialogElement>('FilterDialog');
  const period = el<HTMLSelectElement>('Period');
  const from = el<HTMLInputElement>('From');
  const to = el<HTMLInputElement>('To');
  const part = el<HTMLSelectElement>('FilterPart');
  const intent = el<HTMLSelectElement>('FilterIntent');
  let filter = allHistory();
  let tr = (key: string) => key;
  const checks = prayers.map(name => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    const text = document.createElement('span');
    text.dataset.he = name;
    label.append(input,text);
    el('Kinds').append(label);
    return input;
  });
  function updateAll() {
    el<HTMLInputElement>('AllKinds').checked = !checks.some(box => box.checked);
  }
  function clearKinds() {
    checks.forEach(box => box.checked = false);
    updateAll();
  }
  el('AllKinds').onchange = clearKinds;
  for (const check of checks) check.onchange = () => {
    if (checks.every(box => box.checked)) clearKinds();
    else updateAll();
  };
  el('Filter').onclick = () => {
    checks.forEach((box,i) => box.checked = filter.kinds.includes(i));
    updateAll();
    part.value = String(filter.part ?? '');
    intent.value = String(filter.intent ?? '');
    dialog.showModal();
  };
  el('CancelFilter').onclick = () => dialog.close();
  el('FilterForm').onsubmit = event => {
    event.preventDefault();
    filter.kinds = checks.flatMap((box,i) => box.checked ? [i] : []);
    filter.part = part.value === '' ? null : Number(part.value);
    filter.intent = intent.value === '' ? null : intent.value === 'true';
    dialog.close();
    changed();
  };
  period.onchange = () => {
    filter.period = period.value as Period;
    if (filter.period === 'custom' && !filter.from && !filter.to) {
      const now = new Date();
      filter.from = from.value = dateValue(localDay(now,-6));
      filter.to = to.value = dateValue(now);
    }
    changed();
  };
  from.onchange = to.onchange = () => {
    filter.from = from.value;
    filter.to = to.value;
    changed();
  };
  el('ResetFilters').onclick = () => {
    filter = allHistory();
    period.value = filter.period;
    from.value = to.value = '';
    changed();
  };
  return {
    translate(fn: typeof tr) {
      tr = fn;
      const previous = part.value;
      part.replaceChildren(new Option(tr('All'),''), ...parts.map((p,i) => new Option(tr(p),String(i))));
      part.value = previous;
    },
    project(rows: readonly Entry[]) {
      const visible = filteredIndices(rows,filter);
      const summary = filter.kinds.map(k => tr(prayers[k]!));
      if (filter.part !== null) summary.push(tr('Part') + ' ' + tr(parts[filter.part]!));
      if (filter.intent !== null) summary.push(tr(filter.intent ? 'With intention only' : 'Without intention only'));
      const active = summary.length > 0 || filter.period !== 'all';
      const custom = filter.period === 'custom';
      const invalid = custom && (!from.value || !to.value || from.value > to.value);
      el('Filter').classList.toggle('he-selected',summary.length > 0);
      el('Criteria').textContent = summary.join(' · ');
      el('Criteria').hidden = !summary.length;
      el('DateFields').hidden = !custom;
      el('RangeError').hidden = !invalid;
      el('FilterNote').hidden = !active;
      el('ResetFilters').hidden = !active;
      el('NoMatches').hidden = !rows.length || !!visible.length || invalid;
      return {visible,active};
    },
  };
}
