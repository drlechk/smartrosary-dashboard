import { initHistoryConfirmation } from './history-upload';
import { initHistoryFilters } from './history-filters';
export { initHistoryConfirmation };
export { allHistory, filteredIndices } from './history-filters';
import { entryColor } from './history-colors';
import { translated } from './theme';
import { translate } from './history-messages';
import { newPrayer, dated, decodeHistory, encodeHistory, localTime, sortedIndices, withTime, type Entry, type SortField } from './history-records';

export { HistoryTransport } from './history-transport';
export * from './history-records';

const prayers = ['None','Joyful','Luminous','Sorrowful','Glorious','Divine Mercy','Chaplet of Peace','Other'];
const parts = ['Complete','I','II','III','IV','V','VI','VII'];
type Actions = {
  download: (blob: Blob, name: string) => boolean;
  readDevice: () => Promise<Blob>;
  restore: (bytes: Uint8Array) => Promise<void>;
  clock: () => Promise<void>;
  refresh: () => Promise<void>;
  clear: () => Promise<void>;
};

export function initHistoryEditor(actions: Actions) {
  const root = document.getElementById('historyEditor')!;
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById('he' + id) as T;
  const dialog = el<HTMLDialogElement>('Dialog');
  const file = el<HTMLInputElement>('File');
  const time = el<HTMLInputElement>('Time');
  const kind = el<HTMLSelectElement>('Kind');
  const part = el<HTMLSelectElement>('Part');
  const intent = el<HTMLInputElement>('Intent');
  const body = root.querySelector('tbody')!;
  const sorts = root.querySelectorAll<HTMLButtonElement>('[data-sort]');
  let rows: Entry[] = [];
  let original: Uint8Array | null = null;
  let device: Uint8Array | null = null;
  let local = '';
  let dirty = false;
  let ready = false;
  let busy = false;
  let pending = false;
  let visible: number[] = [];
  const filters = initHistoryFilters(prayers, parts, () => {
    page = 0;
    render();
  });
  let selected = -1;
  const sizeSelect = el<HTMLSelectElement>('PageSize');
  let pageSize = Number(sizeSelect.value);
  let page = 0;
  let field: SortField = 'ts';
  let descending = true;
  let message = '';
  let tr = (key: string) => key;
  let formatter: Intl.DateTimeFormat;

  function report(key: string) {
    message = key;
    el('Status').textContent = tr(key);
  }

  function controls() {
    const locked = busy || pending;
    const offline = !ready || locked;
    el('Connected').hidden = !ready;
    el('Open').disabled = locked;
    el('Add').disabled = locked || !original;
    el('Raw').disabled = !original;
    el('Save').disabled = !rows.length;
    el('Revert').hidden = !device || !(dirty || local);
    el('Revert').disabled = locked || el('Revert').hidden;
    el('Upload').disabled = offline || !rows.length || !(dirty || local);
    for (const id of ['Clock','Refresh','Clear']) el(id).disabled = offline;
    body.querySelectorAll('button').forEach(button => button.disabled = locked);
  }

  function showPage() {
    const pages = Math.ceil(visible.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    el('Pages').hidden = pages === 0;
    el('PageNav').hidden = pages <= 1;
    el('Page').textContent = (page + 1) + ' / ' + pages;
    el('Prev').disabled = page === 0;
    el('Next').disabled = page >= pages - 1;
    for (const button of sorts) {
      button.parentElement!.setAttribute('aria-sort', button.dataset.sort !== field ? 'none' :
        descending ? 'descending' : 'ascending');
    }
    const indices = sortedIndices(rows, field, descending, visible).slice(page * pageSize, (page + 1) * pageSize);
    body.replaceChildren();
    for (const index of indices) {
      const row = rows[index]!;
      const line = body.insertRow();
      const color = entryColor(row.pk, row.dec);
      line.style.setProperty('--prayer', color);
      const date = line.insertCell();
      date.textContent = dated(row) ? formatter.format(row.ts * 1000) : tr('Date unavailable');
      if (!dated(row)) date.title = tr(row.noDate ? 'device time was not set' : 'invalid timestamp');
      line.insertCell().textContent = tr(prayers[row.pk]!);
      line.insertCell().textContent = tr(parts[row.dec]!);
      line.insertCell().textContent = row.intent ? '✓' : '—';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = tr('Edit');
      edit.setAttribute('aria-label', tr('Edit entry') + ' ' + (index + 1));
      edit.onclick = () => {
        selected = index;
        el('EditTitle').textContent=tr('Edit entry');
        el('Delete').hidden=false;
        time.value = localTime(row);
        time.required = !!time.value;
        kind.selectedIndex = row.pk;
        part.selectedIndex = row.dec;
        intent.checked = row.intent;
        el('Error').textContent = '';
        newOptions();
        dialog.showModal();
      };
      line.insertCell().append(edit);
    }
    controls();
  }

  function render() {
    const projection = filters.project(rows);
    visible = projection.visible;
    const count = projection.active ? visible.length + ' / ' + rows.length : rows.length;
    el('Count').textContent = count + ' · ' + (rows.length * 5) + ' B';
    el('Source').textContent = [local || (original ? tr('Device') : ''), dirty ? tr('edited') : ''].filter(Boolean).join(' · ');
    el('Empty').hidden = !!original;
    el('Table').hidden = !visible.length;
    showPage();
  }

  function load(bytes: Uint8Array | null, name = '') {
    const decoded = bytes ? decodeHistory(bytes) : [];
    dialog.close();
    original = bytes;
    local = name;
    rows = decoded;
    dirty = false;
    page = 0;
    report('');
    render();
  }

  // A refresh, a disconnect or a unified backup restore must not discard a draft.
  function receive(bytes: Uint8Array | null) {
    device = bytes;
    if (!dirty && !local && !dialog.open) load(device);
    else {
      if (!local) local = 'history.bin';
      render();
    }
  }

  function commitEdit() {
    dirty = true;
    dialog.close();
    report('');
    render();
  }

  const full=el<HTMLInputElement>('Full');
  function newOptions() {
    const adding=selected<0;
    const k=kind.selectedIndex;
    el('FullLabel').hidden=!adding || k<1 || k>4;
    const hide=adding && ((!el('FullLabel').hidden && full.checked) || k===5 || k===6);
    part.parentElement!.hidden=hide;
    for(const option of part.options) option.hidden=adding && (option.index===0 || option.index>5);
  }
  full.onchange=kind.onchange=newOptions;
  el('Add').onclick=()=>{
    if(!original || busy || pending)return;
    selected=-1;
    el('EditTitle').textContent=tr('Add prayer');
    el('Delete').hidden=true;
    time.required=true;
    time.value=localTime({ts:Math.floor(Date.now()/1000),pk:1,dec:1,intent:false,noDate:false});
    kind.selectedIndex=part.selectedIndex=1;
    full.checked=true;
    intent.checked=false;
    el('Error').textContent='';
    newOptions();
    dialog.showModal();
  };
  el('Cancel').onclick = () => dialog.close();
  el('Delete').onclick = () => {
    if (selected<0 || !confirm(tr('Delete this entry?'))) return;
    rows.splice(selected, 1);
    commitEdit();
  };
  el('Form').onsubmit = event => {
    event.preventDefault();
    try {
      const pk=kind.selectedIndex;
      const row = withTime(selected<0?{ts:0,pk,dec:1,intent:false,noDate:true}:rows[selected]!, time.value);
      const entry={...row,pk,dec:part.selectedIndex,intent:intent.checked};
      if(selected<0){
        rows.push(...newPrayer(entry,full.checked));
        page=0;
      }else rows[selected]=entry;
      commitEdit();
    } catch (e) {
      el('Error').textContent = tr((e as Error).message);
    }
  };
  for (const button of sorts) button.onclick = () => {
    const next = button.dataset.sort as SortField;
    descending = next === field ? !descending : next === 'ts';
    field = next;
    page = 0;
    showPage();
  };
  sizeSelect.onchange = () => {
    // Keep the first visible entry on the new page.
    const first = page * pageSize;
    pageSize = Number(sizeSelect.value);
    page = Math.floor(first / pageSize);
    showPage();
  };
  el('Next').onclick = () => { page++; showPage(); };
  el('Prev').onclick = () => { page--; showPage(); };

  async function run(task: () => Promise<void>) {
    if (pending || busy) return;
    pending = true;
    controls();
    report('');
    try {
      await task();
    } catch (e) {
      report(e instanceof Error && e.name === 'Error' ? e.message : 'Transfer failed');
    } finally {
      pending = false;
      controls();
    }
  }
  const discard = () => !dirty || confirm(tr('Discard local changes?'));
  el('Revert').onclick = () => { if (discard()) load(device); };
  el('Open').onclick = () => file.click();
  file.onchange = () => {
    const source = file.files?.[0];
    file.value = '';
    if (!source || !discard()) return;
    void run(async () => {
      if (!source.size || source.size % 5) throw Error('Choose a complete history.bin file.');
      if (source.size > 0x40000) throw Error('History file is too large.');
      load(new Uint8Array(await source.arrayBuffer()), source.name);
    });
  };
  el('Raw').onclick = () => {
    if (original) actions.download(new Blob([original.slice()]), 'history.bin');
  };
  el('Save').onclick = () => actions.download(new Blob([encodeHistory(rows)]), 'history-edited.bin');
  const prompt = initHistoryConfirmation(el<HTMLDialogElement>('UploadDialog'), {
    readDevice: actions.readDevice,
    download: actions.download,
    confirm: operation => {
      if (!ready) return;
      void run(async () => {
        if (operation === 'clear') {
          await actions.clear();
          report('Device history deleted.');
          return;
        }
        const bytes = encodeHistory(rows);
        await actions.restore(bytes);
        load(bytes);
        report('Device confirmed');
      });
    }
  });
  el('Upload').onclick = () => { if (ready && !busy && !pending) void prompt.open('upload'); };
  el('Clear').onclick = () => { if (ready && !busy && !pending) void prompt.open('clear'); };
  document.addEventListener('sr-section', event => {
    if ((event as CustomEvent).detail !== root.dataset.section) prompt.close();
  });
  el('Refresh').onclick = () => void run(async () => {
    await actions.refresh();
    report(dirty || local ? 'Device history refreshed. The local draft is still open.' : 'History refreshed.');
  });
  el('Clock').onclick = () => void run(async () => {
    await actions.clock();
    report('Device confirmed');
  });
  window.addEventListener('beforeunload', event => {
    if (!dirty && !pending && !dialog.open) return;
    event.preventDefault();
    event.returnValue = true;
  });
  translated(lang => {
    tr = key => translate(lang, key);
    prompt.translate(tr);
    filters.translate(tr);
    formatter = new Intl.DateTimeFormat(lang, {dateStyle:'medium', timeStyle:'medium'});
    root.querySelectorAll<HTMLElement>('[data-he]').forEach(node => node.textContent = tr(node.dataset.he!));
    for (const [select, names] of [[kind, prayers], [part, parts]] as const) {
      const previous = select.selectedIndex;
      select.replaceChildren(...names.map(name => new Option(tr(name))));
      select.selectedIndex = Math.max(0, previous);
    }
    report(message);
    render();
  });
  return {
    receive, report,
    setReady(value: boolean) {
      ready = value;
      if (!ready) prompt.close();
      controls();
    },
    setBusy(value: boolean) { busy = value; controls(); }
  };
}
