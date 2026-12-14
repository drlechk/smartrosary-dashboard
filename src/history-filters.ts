import { entryColor } from './history-colors';
import { dated, type Entry } from './history-records';

export type Period = 'all' | 'today' | 'last7' | 'last30' | 'dated' | 'undated' | 'custom';
export type HistoryFilter = {
  kinds: number[];
  parts: number[];
  intents: boolean[];
  period: Period;
  from: string;
  to: string;
};

const codes = [0,1,2,3,4,5,6,7];

export function allHistory(): HistoryFilter {
  return {kinds: [...codes], parts: [...codes], intents: [true,false], period: 'all', from: '', to: ''};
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
  const {kinds,parts,intents,period,from,to} = filter;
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
    if (!kinds.includes(row.pk) || !parts.includes(row.dec) || !intents.includes(row.intent)) return;
    if (period === 'undated' && dated(row)) return;
    if (period !== 'all' && period !== 'undated' && (!dated(row) || row.ts < start || row.ts >= end)) return;
    visible.push(index);
  });
  return visible;
}

function addLegend(root: HTMLElement, prayers: string[], parts: string[]) {
  // The last two reserved codes use the same pigment as V.
  for (let first = 0; first < prayers.length; first += 4) {
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    const body = table.createTBody();
    function heading(row: HTMLTableRowElement, name: string) {
      const th = document.createElement('th');
      th.scope = row === header ? 'col' : 'row';
      th.dataset.he = name;
      row.append(th);
    }
    for (const name of ['Prayer', ...parts.slice(0,5), 'V–VII']) heading(header, name);
    for (let kind = first; kind < first + 4; kind++) {
      const row = body.insertRow();
      heading(row, prayers[kind]!);
      for (let part = 0; part <= 5; part++) {
        const cell = row.insertCell();
        const swatch = document.createElement('span');
        swatch.style.backgroundColor = entryColor(kind,part);
        cell.append(swatch);
        if (kind === 5 || kind === 6) {
          cell.colSpan = 6;
          break;
        }
      }
    }
    root.append(table);
  }
}

// A native non-modal popover handles Escape, outside clicks and mutual exclusion.
// Keep it next to its trigger, even inside a scrolling or clipped card.
function anchorMenu(trigger: HTMLButtonElement, menu: HTMLElement) {
  trigger.popoverTargetElement = menu;
  function place() {
    const rect = trigger.getBoundingClientRect();
    const above = rect.top - 76;
    const below = window.innerHeight - rect.bottom - 12;
    const up = below < menu.scrollHeight && above > below;
    menu.style.maxHeight = Math.max(100, up ? above : below) + 'px';
    menu.style.left = Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = (up ? rect.top - menu.offsetHeight - 4 : rect.bottom + 4) + 'px';
  }
  menu.addEventListener('beforetoggle', event => {
    if ((event as ToggleEvent).newState === 'open') {
      requestAnimationFrame(place);
      window.addEventListener('resize', place);
      window.addEventListener('scroll', place);
    } else {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place);
    }
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget instanceof Node && !menu.contains(event.relatedTarget) && event.relatedTarget !== trigger) {
      menu.hidePopover();
    }
  });
}

export function initHistoryFilters(prayers: string[], parts: string[], changed: () => void) {
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById('he' + id) as T;
  const period = el<HTMLSelectElement>('Period');
  const from = el<HTMLInputElement>('From');
  const to = el<HTMLInputElement>('To');
  let filter = allHistory();
  let tr = (key: string) => key;
  addLegend(el<HTMLElement>('Legend'), prayers, parts);

  function selector<T>(id: string, title: string, names: string[], options: T[],
      get: () => T[], set: (selected: T[]) => void) {
    const button = el(id);
    const menu = el<HTMLElement>(id + 'Menu');
    const label = document.createElement('span');
    const count = document.createElement('span');
    button.append(label,count);
    anchorMenu(button, menu);
    const switches = ['All', ...names].map((name,i) => {
      const row = document.createElement('label');
      const text = document.createElement('span');
      text.dataset.he = name;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.role = 'switch';
      input.onchange = () => {
        set(i === 0 ? (input.checked ? [...options] : []) : options.filter((_,k) => switches[k+1]!.checked));
        changed();
      };
      if (id === 'Kinds' && i) {
        const dot = document.createElement('i');
        dot.style.backgroundColor = entryColor(i-1,3);
        row.append(dot);
      }
      row.append(text,input);
      menu.append(row);
      return input;
    });
    return () => {
      const selected = get();
      const all = selected.length === options.length;
      switches[0]!.checked = all;
      options.forEach((v,i) => switches[i+1]!.checked = selected.includes(v));
      button.classList.toggle('he-selected', !all);
      const singleIntent = id === 'Intents' && selected.length === 1;
      label.textContent = tr(singleIntent ? names[options.indexOf(selected[0]!)]! : title);
      count.textContent = all || singleIntent ? '' : selected.length + '/' + options.length;
      button.title = all ? tr('All') : names.filter((_,i) => switches[i+1]!.checked).map(tr).join(', ') || tr('No matching entries');
      return !all;
    };
  }
  const selectors = [
    selector('Kinds','Prayer types', prayers, codes, () => filter.kinds, v => filter.kinds = v),
    selector('Parts','Parts', parts, codes, () => filter.parts, v => filter.parts = v),
    selector('Intents','Intention', ['With intention','Without intention'], [true,false], () => filter.intents, v => filter.intents = v),
  ];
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
    },
    project(rows: readonly Entry[]) {
      const visible = filteredIndices(rows,filter);
      const active = selectors.map(update => update()).some(Boolean) || filter.period !== 'all';
      const custom = filter.period === 'custom';
      const invalid = custom && (!from.value || !to.value || from.value > to.value);
      period.classList.toggle('he-selected',filter.period !== 'all');
      el('DateFields').hidden = !custom;
      el('RangeError').hidden = !invalid;
      el('FilterNote').hidden = !active;
      el('ResetFilters').hidden = !active;
      el('NoMatches').hidden = !rows.length || !!visible.length || invalid;
      return {visible,active};
    },
  };
}
