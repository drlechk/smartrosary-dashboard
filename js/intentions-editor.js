import { $, downloadBlob, openFilePicker } from './utils.js';
import { buildIntentionsBin, estimateIntentionsBytes, parseIntentionsBin } from './intentions-nvs.js';
import { MAX_INTENTIONS, exportIntentions, readIntentions, previewShape, packageDates } from './intentions-model.js';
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
  const original = el('Original');
  const sourceUrl = url => typeof url === 'string' && /^https:\/\/www\.popesprayer\.va\/wp-content\/uploads\/\d{4}\/\d{2}\/[\w-]+\.pdf$/.test(url) ? url : undefined;
  let rows = [];
  let index = 0;
  let auto;
  let hardwareId;
  let device = null;
  let local = false;
  let appendOnly = false;
  let hideExpired;
  let dirty = false;
  let busy = false;
  let mode = null;
  let sending = false;
  let message = '';

  function report(key) {
    message = key;
    el('Status').textContent = key ? tr(key) : '';
    el('Status').toggleAttribute('data-error', ['invalid', 'failed', 'dirty', 'unavailable', 'full', 'appendBlocked'].includes(key));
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
    const tag = IntentionExpiry.valid(row.start || 0, row.end) && IntentionExpiry.expired(row.end, true) ? '[' + IntentionExpiry.text(getLang()).tag + '] ' : '';
    return (i + 1) + '. ' + tag + (row.title || '—');
  }

  function updateLabels() {
    for (const [i, option] of Array.from(list.options).entries()) {
      option.textContent = optionText(rows[i], i);
    }
  }

  function render() {
    list.replaceChildren(...rows.map((row, i) => new Option(optionText(row, i), String(i))));
    list.selectedIndex = index;
    title.value = rows[index]?.title ?? '';
    desc.value = rows[index]?.desc ?? '';
    preview();
    controls();
  }

  function translate() {
    updateLabels();
    root.querySelectorAll('[data-ie]').forEach(node => node.textContent = tr(node.dataset.ie));
    for (const id of ['Up', 'Down', 'Remove']) {
      const button = el(id);
      button.title = tr(id.toLowerCase());
      button.setAttribute('aria-label', button.title);
    }
    preview();
    report(message);
    controls();
  }

  // Keep the last complete device read separate from a file or unsaved draft.
  function load(data, isLocal, keepEditing = false) {
    if (sending || (dirty && !confirm(tr('discard')))) return;
    const keepIndex = keepEditing && index >= 0 && index < data.rows.length;
    rows = data.rows.map(row => ({ ...row }));
    auto = data.auto;
    if (isLocal && data.hideExpired != null) hideExpired = data.hideExpired;
    if (!keepIndex) index = 0;
    dirty = false;
    local = isLocal;
    appendOnly = !!data.appendOnly;
    const url = sourceUrl(data.sourceUrl);
    original.hidden = !url;
    if (url) original.href = url;
    else original.removeAttribute('href');
    report('');
    render();
  }

  function receive(entries, scheduled, keepEditing = false) {
    device = entries && {
      rows: entries.map(({ title, desc, start, end, set, part }) => ({ title, desc, start, end, set, part })),
      auto: scheduled
    };
    if (!local && !sending) load(device ?? { rows: [] }, false, keepEditing);
    else controls();
  }

  function change() {
    local = true;
    dirty = true;
    original.hidden = true;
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

  function presetRows(item) {
    const entries = item.entries.map((entry, i) => ({
      ...entry, desc: item.layouts?.[hardwareId]?.[i] ?? entry.desc
    }));
    return readIntentions({ ...item, entries });
  }

  function planPackage(item, entries) {
    const dates = packageDates(item.months, entries.length);
    if (!dates || !confirm(tr('months') + '\n' + item.months[0] + ' – ' + item.months.at(-1))) return entries;
    return entries.map((row,i) => ({...row,...dates[i]}));
  }

  function loadPackage(item, entries) {
    if (device && (device.rows.length + entries.length > MAX_INTENTIONS ||
        estimateIntentionsBytes([...device.rows,...entries]) == null)) return report('full');
    load({rows:planPackage(item, entries), appendOnly:true, auto:device?.auto ?? false, sourceUrl:item.sourceUrl}, true);
  }

  let catalogue = [];
  const presets = fetch('js/intentions-data.json').then(response => response.json()).then(({ items }) => {
    for (const item of items) preset.add(new Option(item.label, item.id));
    catalogue = items.filter(item => item.type === 'package' && Array.isArray(item.entries)
      && item.entries.length && item.count === item.entries.length);
    preset.onchange = () => {
      const item = items.find(entry => entry.id === preset.value);
      preset.value = '';
      try {
        if (item) loadPackage(item, presetRows(item));
      } catch { report('invalid'); }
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
        if (data.appendOnly === true || data.months !== undefined || data.type === 'package' || (data.id && data.format === 'smartrosary-intentions-v1'))
          return loadPackage(data, readIntentions(data));
        load({ rows: readIntentions(data), sourceUrl: data.sourceUrl, auto: data.scheduler?.auto, hideExpired: data.scheduler?.hideExpired }, true);
      } else {
        load({ rows: parseIntentionsBin(new Uint8Array(await source.arrayBuffer())) }, true);
      }
    } catch { report('invalid'); }
  };
  el('Json').onclick = () => {
    const data = exportIntentions(rows, auto, hideExpired);
    if (appendOnly) data.appendOnly = true;
    const text = JSON.stringify(data, null, 2);
    downloadBlob(new Blob([text], { type: 'application/json' }), 'intentions.json');
  };
  el('Bin').onclick = () => {
    const bytes = buildIntentionsBin(exportIntentions(rows));
    downloadBlob(new Blob([bytes], { type: 'application/octet-stream' }), 'nvs-intentions.bin');
  };
  async function sendRows(entries, uploadMode, expiry, append = false) {
    sending = true;
    controls();
    report('sending');
    try {
      await upload(entries, uploadMode, tr('sending'), expiry, append);
      dirty = false;
      report('sent');
      return true;
    } catch {
      report('failed');
      return false;
    } finally {
      sending = false;
      controls();
    }
  }

  // A package request never changes the editor selection or overwrites a local draft.
  async function packages() {
    await presets;
    if (preset.hidden) throw Error('Package catalogue unavailable');
    return catalogue.map(({ id, label, language, count, months, sourceUrl: url }) => ({
      id, label, language, count, ...(months && {months:[...months]}), ...(sourceUrl(url) && { sourceUrl: url })
    }));
  }

  async function installPackage(id, allowed) {
    await presets;
    if (!allowed()) throw Error('Access revoked');
    const item = catalogue.find(entry => entry.id === id);
    if (!item || preset.hidden) return { status: 'package_not_found' };
    const ready = () => mode === 'records' && device && !local && !dirty && !busy && !sending;
    if (!ready()) return { status: 'unavailable', reason: 'Check the connection and save pending edits first.' };
    let entries;
    try {
      entries = presetRows(item);
      packageDates(item.months, entries.length);
      if (device.rows.length + entries.length > MAX_INTENTIONS ||
          estimateIntentionsBytes([...device.rows,...entries]) == null) return {status:'insufficient_space'};
    } catch { return { status: 'invalid_package' }; }
    const summary = 'WebMCP · ' + item.label + ' (' + item.language + ')\n' +
      (sourceUrl(item.sourceUrl) ? tr('original') + ' · ' + item.sourceUrl + '\n' : '') +
      tr('entries') + ' · ' + entries.length + '\n\n' + tr('append');
    if (!confirm(summary)) return { status: 'cancelled' };
    if (!allowed() || !ready()) throw Error('Access revoked');
    entries = planPackage(item, entries);
    if (!allowed() || !ready()) throw Error('Access revoked');
    const sent = await sendRows(entries, 'records', hideExpired, true);
    return { status: sent ? 'sent_reconnect_to_verify' : 'transfer_failed', id };
  }

  el('Upload').onclick = async () => {
    if (!mode || busy || sending || !local || !rows.length || estimateIntentionsBytes(rows) == null) return;
    if (mode === 'schedule') return report('dirty');
    if (appendOnly) {
      if (!device || mode !== 'records') return report('appendBlocked');
      if (device.rows.length + rows.length > MAX_INTENTIONS ||
          estimateIntentionsBytes([...device.rows,...rows]) == null) return report('full');
      if (confirm(tr('append'))) await sendRows(rows, mode, hideExpired, true);
      return;
    }
    if (!confirm(tr('confirm')) || (mode === 'legacy' && !confirm(tr('legacy')))) return;
    await sendRows(rows, mode, hideExpired);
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
    receive, packages, installPackage,
    hasDraft: () => local || dirty || sending,
    updateExpiry(hide, entries) {
      hideExpired = hide;
      if (!local) for (const [i, row] of rows.entries()) {
        if (entries[i]) {
          row.end = entries[i].end;
          row.start = entries[i].start;
        }
      }
      updateLabels();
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
