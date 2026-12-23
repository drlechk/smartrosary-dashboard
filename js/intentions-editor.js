import { $, downloadBlob, openFilePicker } from './utils.js';
import { buildIntentionsBin, estimateIntentionsBytes, parseIntentionsBin } from './intentions-nvs.js';
import { MAX_INTENTIONS, exportIntentions, readIntentions, previewShape } from './intentions-model.js';
import { intentionLabel } from './intentions-messages.js';

export function initIntentionsEditor({ getLang, getDeviceLanguage, upload }) {
  const root = $('intentionsEditor');
  const el = id => $('ie' + id);
  const tr = key => intentionLabel(getLang(), key);
  const list = el('List');
  const title = el('Title');
  const desc = el('Desc');
  const screen = el('Screen');
  const preset = el('Presets');
  let rows = [];
  let index = 0;
  let auto;
  let hardwareId;
  let device = null;
  let local = false;
  let hideExpired;
  let dirty = false;
  let busy = false;
  let mode = null;
  let sending = false;
  let message = '';

  function report(key) {
    message = key;
    el('Status').textContent = key ? tr(key) : '';
    el('Status').toggleAttribute('data-error', ['invalid', 'failed', 'dirty', 'unavailable'].includes(key));
  }

  function controls() {
    const row = rows[index];
    const used = estimateIntentionsBytes(rows);
    const size = used == null ? tr('full') : used.toLocaleString(getLang()) + ' / ' + (20480).toLocaleString(getLang()) + ' B';
    el('Usage').textContent = [local && tr('local'), rows.length + ' / ' + MAX_INTENTIONS, size].filter(Boolean).join(' · ');
    el('Add').disabled = sending || rows.length >= MAX_INTENTIONS;
    el('Open').disabled = sending;
    preset.disabled = sending || preset.options.length <= 1;
    el('Revert').hidden = !local || !device;
    el('Revert').disabled = sending;
    for (const control of [list, title, desc, el('Remove'), el('Strength'), el('Json')]) {
      control.disabled = sending || !row;
    }
    el('Up').disabled = sending || index <= 0;
    el('Down').disabled = sending || !row || index >= rows.length - 1;
    el('Suggest').disabled = sending || !row?.desc;
    el('Undo').disabled = sending || row?.source == null;
    el('Bin').disabled = sending || !row || used == null;
    el('Upload').disabled = el('Bin').disabled || !mode || busy || !local;
  }

  function preview() {
    const row = rows[index];
    window.renderIntentionReader(el('Reader'), {
      index, title: title.value, desc: desc.value, set: row?.set, part: row?.part,
      shape: screen.hasAttribute('data-amoled-round') ? 'amoled' : screen.dataset.shape,
      lang: String(getDeviceLanguage?.() || getLang()).toLowerCase().split(/[-_]/)[0]
    });
  }

  function optionText(row, i) {
    return (i + 1) + '. ' + (row.title || '—');
  }

  function filter() {
    for (const [i, option] of Array.from(list.options).entries()) {
      option.hidden = IntentionExpiry.expired(rows[i]?.end, hideExpired);
    }
    const selected = list.options[index];
    if (!selected || selected.hidden) {
      index = Array.from(list.options).findIndex(option => !option.hidden);
      list.selectedIndex = index;
      title.value = rows[index]?.title ?? '';
      desc.value = rows[index]?.desc ?? '';
      preview();
      controls();
    }
  }

  function render() {
    list.replaceChildren(...rows.map((row, i) => new Option(optionText(row, i), String(i))));
    list.selectedIndex = index;
    filter();
    title.value = rows[index]?.title ?? '';
    desc.value = rows[index]?.desc ?? '';
    preview();
    controls();
  }

  function translate() {
    root.querySelectorAll('[data-ie]').forEach(node => node.textContent = tr(node.dataset.ie));
    for (const id of ['Up', 'Down']) {
      const button = el(id);
      button.title = tr(id.toLowerCase());
      button.setAttribute('aria-label', button.title);
    }
    preview();
    report(message);
    controls();
  }

  // Keep the last complete device read separate from a file or unsaved draft.
  function load(data, isLocal) {
    if (sending || (dirty && !confirm(tr('discard')))) return;
    rows = data.rows.map(row => ({ ...row }));
    auto = data.auto;
    if (isLocal && data.hideExpired != null) hideExpired = data.hideExpired;
    index = 0;
    dirty = false;
    local = isLocal;
    report('');
    render();
  }

  function receive(entries, scheduled) {
    device = entries && {
      rows: entries.map(({ title, desc, start, end, set, part }) => ({ title, desc, start, end, set, part })),
      auto: scheduled
    };
    if (!local && !sending) load(device ?? { rows: [] }, false);
    else controls();
  }

  function change() {
    local = true;
    dirty = true;
    report('');
  }

  function edit() {
    change();
    list.options[index].textContent = optionText(rows[index], index);
    preview();
    controls();
  }
  title.oninput = () => { rows[index].title = title.value; edit(); };
  desc.oninput = () => {
    rows[index].desc = desc.value;
    delete rows[index].source;
    edit();
  };
  list.onchange = () => {
    if (list.selectedIndex >= 0) index = list.selectedIndex;
    render();
  };
  el('Add').onclick = () => {
    if (rows.length >= MAX_INTENTIONS) return;
    change();
    index = rows.push({ title: '', desc: '' }) - 1;
    render();
    title.focus();
  };
  el('Remove').onclick = () => {
    if (!confirm(tr('delete'))) return;
    change();
    rows.splice(index, 1);
    index = Math.max(0, Math.min(index, rows.length - 1));
    render();
  };
  function move(delta) {
    change();
    const next = index + delta;
    [rows[index], rows[next]] = [rows[next], rows[index]];
    index = next;
    render();
  }
  el('Up').onclick = () => move(-1);
  el('Down').onclick = () => move(1);
  el('Revert').onclick = () => load(device, false);

  document.addEventListener('sr-hardware', event => {
    // A session reset does not identify a round device. Keep the last shape
    // behind the closed connection screen until a new device identifies itself.
    if (!event.detail) return;
    hardwareId = String(event.detail).trim().toLowerCase();
    screen.dataset.shape = previewShape(hardwareId);
    screen.toggleAttribute('data-amoled-round', hardwareId === 'esp32-s3-touch-amoled-1-75');
    preview();
  });
  el('Suggest').onclick = async () => {
    const row = rows[index];
    const font = '400 16px Montserrat';
    // Keep the six hyphenation dictionaries out of the dashboard startup path.
    const lines = await import('../design/line-breaks.js').catch(() => null);
    if (!lines) return report('unavailable');
    await document.fonts.load(font, row.desc).catch(() => {});
    if (row !== rows[index] || sending) return;
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = font;
    row.source ??= row.desc;
    row.desc = lines.suggest(row.source, getLang(), Number(el('Strength').value),
      text => ctx.measureText(text).width, ['portrait', 'landscape'].includes(screen.dataset.shape));
    desc.value = row.desc;
    edit();
  };
  el('Undo').onclick = () => {
    const row = rows[index];
    desc.value = row.desc = row.source;
    delete row.source;
    edit();
  };

  const presets = fetch('js/intentions-data.json').then(response => response.json()).then(({ items }) => {
    for (const item of items) preset.add(new Option(item.label, item.id));
    preset.onchange = () => {
      const item = items.find(entry => entry.id === preset.value);
      preset.value = '';
      if (item) {
        const entries=item.entries.map((entry,i)=>({...entry,desc:item.layouts?.[hardwareId]?.[i]??entry.desc}));
        load({ rows: readIntentions({...item,entries}) }, true);
      }
    };
    controls();
  }).catch(() => { preset.hidden = true; });
  document.dispatchEvent(new CustomEvent('sr-presets-loading', { detail: presets }));

  const file = el('File');
  el('Open').onclick = () => openFilePicker(file);
  file.onchange = async () => {
    const source = file.files[0];
    file.value = '';
    if (!source) return;
    try {
      if (source.size > 1024 * 1024) throw Error();
      if (/\.json$/i.test(source.name) || source.type === 'application/json') {
        const data = JSON.parse(await source.text());
        load({ rows: readIntentions(data), auto: data.scheduler?.auto, hideExpired: data.scheduler?.hideExpired }, true);
      } else {
        load({ rows: parseIntentionsBin(new Uint8Array(await source.arrayBuffer())) }, true);
      }
    } catch { report('invalid'); }
  };
  el('Json').onclick = () => {
    const text = JSON.stringify(exportIntentions(rows, auto, hideExpired), null, 2);
    downloadBlob(new Blob([text], { type: 'application/json' }), 'intentions.json');
  };
  el('Bin').onclick = () => {
    const bytes = buildIntentionsBin(exportIntentions(rows));
    downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'nvs-intentions.bin');
  };
  el('Upload').onclick = async () => {
    if (!mode || busy || sending || !local || !rows.length || estimateIntentionsBytes(rows) == null) return;
    if (mode === 'schedule') return report('dirty');
    if (!confirm(tr('confirm')) || (mode === 'legacy' && !confirm(tr('legacy')))) return;
    sending = true;
    controls();
    report('sending');
    try {
      await upload(rows, mode, tr('sending'), hideExpired);
      dirty = false;
      report('sent');
    } catch {
      report('failed');
    } finally {
      sending = false;
      controls();
    }
  };
  window.addEventListener('beforeunload', event => {
    if (!dirty && !sending) return;
    event.preventDefault();
    event.returnValue = true;
  });
  new MutationObserver(translate).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  translate();
  render();
  return {
    receive,
    filterExpired(hide, entries) {
      hideExpired = hide;
      if (!local) for (const [i, row] of rows.entries()) {
        if (entries[i]) {
          row.end = entries[i].end;
          row.start = entries[i].start;
        }
      }
      filter();
    },
    schedule(slot, set, part) {
      if (local || !rows[slot]) return;
      Object.assign(rows[slot], { set, part });
      if (index === slot) preview();
    },
    setAuto(value) {
      if (device) device.auto = value;
      if (!local) auto = value;
    },
    setState(nextMode, isBusy) {
      mode = nextMode;
      busy = isBusy;
      if (mode !== 'schedule' && message === 'dirty') report('');
      controls();
    }
  };
}
