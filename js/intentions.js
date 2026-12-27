import { intentionLabel } from './intentions-messages.js';
import { initIntentionsEditor } from './intentions-editor.js';
import { MAX_INTENTIONS, exportIntentions } from './intentions-model.js';
import { OP, $, enc, dec, packKV, le32, sleep, platformFlags, isLikelyGattError, globalProgressStart, globalProgressSet, globalProgressDone, progAggregateActive, downloadBlob, openFilePicker } from './utils.js';
import { i18n } from './i18n.js';
import { getLang } from './ui.js';
import { deviceStorage } from '../design/storage.js';
import { buildIntentionsBin, crc32Bytes, estimateIntentionsBytes } from './intentions-nvs.js';
import { UUID } from './ble.js';
import { makeLogger } from './debug-log.js';
import { readFullIntentionEntry } from './intentions-entry-reader.js';

const log = (...args) => {
  try { console.log('[intentions]', ...args); } catch { }
};
const dbg = makeLogger('intentions');

const OP_SET_PREF = 0x50;
const TYPE_BOOL = 0x01;
const TYPE_U8 = 0x11;
const TYPE_U32 = 0x14;
const TYPE_I32 = 0x21;

const INTENTIONS_WRITE_BEGIN = 0x80;
const INTENTIONS_FIELD_BEGIN = 0x81;
const INTENTIONS_FIELD_CHUNK = 0x82;
const INTENTIONS_COMMIT = 0x83;
const INTENTIONS_FIELD_TITLE = 0;
const INTENTIONS_FIELD_DESC = 1;

const DEFAULT_SET_LABELS = ['None', 'Joyful', 'Sorrowful', 'Glorious', 'Luminous', 'Chaplet'];

const ROW_LIMIT = MAX_INTENTIONS;
const EXPORT_VERSION = 1;
const NVS_FILENAME = 'nvs-intentions.bin';
const NVS_CHUNK_SIZE = 320;

const isChromeFamily = !!platformFlags?.isChromeFamily;
const isAndroidChrome = !!platformFlags?.isAndroidChrome;
const WRITE_GAP_MS = isAndroidChrome ? 15 : (isChromeFamily ? 5 : 0);

async function writeValuePaced(ch, payload) {
  let attempts = 0;
  while (true) {
    try {
      await ch.writeValue(payload);
      if (WRITE_GAP_MS) await sleep(WRITE_GAP_MS);
      return;
    } catch (err) {
      if (isChromeFamily && isLikelyGattError(err) && attempts < 2) {
        attempts++;
        dbg.error('write:gattRetry', err, { attempt: attempts, len: payload?.byteLength ?? payload?.length ?? 0 });
        await sleep(80 * attempts);
        continue;
      }
      dbg.error('write:fail', err, { len: payload?.byteLength ?? payload?.length ?? 0 });
      throw err;
    }
  }
}

function toUint8(view) {
  if (!view) return new Uint8Array();
  if (view.buffer) {
    return new Uint8Array(view.buffer, view.byteOffset || 0, view.byteLength || 0);
  }
  return new Uint8Array(view);
}

function epochToDateInput(epoch) {
  if (!epoch) return '';
  const d = new Date(epoch * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateInputToEpoch(value) {
  if (!value) return 0;
  const parts = value.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const [year, month, day] = parts;
  return Math.floor(Date.UTC(year, month - 1, day) / 1000);
}

const IL = () => {
  const lang = getLang();
  return (i18n[lang] && i18n[lang].intentions) ? i18n[lang].intentions : i18n.en.intentions;
};

const getMysteryOptions = () => {
  const sets = i18n[getLang()]?.sets || DEFAULT_SET_LABELS;
  const order = [
    { idx: 0, value: 0 }, // None
    { idx: 1, value: 1 }, // Joyful
    { idx: 4, value: 2 }, // Luminous
    { idx: 2, value: 3 }, // Sorrowful
    { idx: 3, value: 4 }, // Glorious
  ];
  return order.map(({ idx, value }) => ({
    value,
    label: sets[idx] || DEFAULT_SET_LABELS[idx],
  }));
};

function defaultMonthStartEpoch(idx) {
  if (idx >= 12) return 0;
  const now = new Date();
  const baseYear = now.getUTCFullYear();
  return Math.floor(Date.UTC(baseYear, idx, 1) / 1000);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function u8(val) {
  const v = Number(val) & 0xff;
  return new Uint8Array([v]);
}

function le16(val) {
  const v = Number(val) & 0xffff;
  return new Uint8Array([v & 0xff, (v >> 8) & 0xff]);
}

function safeJsonParse(text) {
  if (!text) return { present: false };
  const cleaned = text.replace(/\u0000/g, '').trim();
  if (!cleaned) return { present: false };
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    throw new Error(IL().invalidJson);
  }
}

async function getIntentionsWriteChar(client) {
  if (client.chIntentionsBin) return client.chIntentionsBin;
  try {
    const svc = client.service || (client.server && await client.server.getPrimaryService(UUID.OTA_SVC));
    if (!svc) return null;
    const ch = await svc.getCharacteristic(UUID.INTENTIONS_BIN);
    client.chIntentionsBin = ch;
    return ch;
  } catch (err) {
    console.warn('intentions write char missing', err);
    return null;
  }
}

export function initIntentions({ wifi, client, setStatus, getDeviceLanguage, backgrounds }) {
  const saveBtn = $('intentionsSaveBtn');
  const selectBtn = $('intentionsSelectBtn');
  const downloadBtn = $('intentionsDownloadBtn');
  const restoreBtn = $('intentionsRestoreBtn');
  const restoreInput = $('intentionsRestoreInput');
  const resetBtn = $('intentionsResetBtn');
  const deleteBtn = $('intentionsDeleteBtn');
  const eraseBtn = $('intentionsEraseBtn');
  const autoToggles = [$('intentionsAuto'), $('swIntentionsAuto')];
  const table = $('intentionsTable');
  const tbody = table ? table.querySelector('tbody') : null;
  const emptyState = $('intentionsEmpty');
  const card = $('intentionsCard');

  const state = {
    summary: null,
    entries: [],
    dirty: false,
    available: false,
    busy: false,
  };

  const editor = initIntentionsEditor({ getLang, getDeviceLanguage, upload: uploadDraft });
  let uploadMode = null;
  let restartTimer, notice;
  const tr = key => intentionLabel(getLang(), key);
  const restart = $('intentionsRestart');
  restart.oncancel = event => event.preventDefault();

  // Record COMMIT arms a five-second firmware reboot. Do not start a second
  // transfer, even if the serial port stays open across a software reset.
  function waitForRestart(message) {
    notice = message;
    uploadMode = null;
    setAvailable(false, tr(message));
    $('restartMessage').textContent = tr(message);
    restart.showModal();
    const device = client.device;
    restartTimer = setTimeout(() => {
      if (client.device === device && device.gatt.connected) {
        void device.gatt.disconnect();
      }
    }, 7500);
  }
  const expiry = IntentionExpiry.mount(getLang, async hide => {
    const summary = state.summary;
    if (typeof summary?.hideExpired !== 'boolean' || state.busy) return;
    const previous = summary.hideExpired;
    summary.hideExpired = hide;
    setBusy(true);
    try {
      await writePref('i-hide', TYPE_BOOL, u8(hide ? 1 : 0));
      if (state.summary === summary) setStatus(() => IL().statusUpdated);
    } catch (error) {
      if (state.summary !== summary) return;
      summary.hideExpired = previous;
      setStatus(() => IL().statusSaveFailed + ' ' + error.message);
    } finally {
      if (state.summary === summary) setBusy(false);
    }
  }, hide => editor.updateExpiry(hide, state.entries));
  const supportsExpiry = () => typeof state.summary?.hideExpired === 'boolean';
  function checkDates(entries) {
    for (const entry of entries) {
      if (!IntentionExpiry.valid(entry.start, entry.end ?? 0)) throw Error(IntentionExpiry.text(getLang()).invalid);
      if (entry.end && !supportsExpiry()) throw Error(IntentionExpiry.text(getLang()).upgrade);
    }
  }

  function updateSave() {
    if (!saveBtn) return;
    const repeat = !state.dirty && backgrounds?.canRepeat?.();
    saveBtn.disabled = state.busy || !state.available || !state.entries.length ||
      !!backgrounds?.busy?.() || (!state.dirty && !repeat);
    saveBtn.toggleAttribute('data-repeat-image', !!repeat);
    saveBtn.title = repeat ? tr('imageAgain') : '';
    saveBtn.textContent = repeat ? tr('imageAgain') : IL().saveBtn;
  }
  backgrounds?.onPlannerState?.(updateSave);

  function updateActions() {
    expiry.sync(state.summary?.hideExpired, state.busy || !state.available);
    editor.setState(state.dirty ? 'schedule' : uploadMode, state.busy);
    const hasEntries = !!state.entries.length;
    selectBtn.textContent = tr('multi');
    selectBtn.disabled = state.busy || !hasEntries || !state.available || uploadMode !== 'records';
    updateSave();
    if (downloadBtn) downloadBtn.disabled = state.busy || !state.available || !hasEntries;
    if (restoreBtn) restoreBtn.disabled = state.busy || !state.available;
    if (resetBtn) resetBtn.disabled = state.busy || !state.available;
    if (deleteBtn) deleteBtn.disabled = state.busy || !state.available;
    if (eraseBtn) eraseBtn.disabled = state.busy || !state.available;
    for (const toggle of autoToggles) {
      toggle.disabled = state.busy || !hasEntries || !state.available;
      toggle.checked = hasEntries && !!state.summary?.auto;
    }
    if (tbody) {
      tbody.querySelectorAll('button, input, select').forEach((control) => {
        control.disabled = state.busy || !state.available;
      });
    }
  }

  function setBusy(flag) {
    log('setBusy', flag);
    state.busy = flag;
    updateActions();
  }

  function setAvailable(flag, message) {
    log('setAvailable', { available: flag, message });
    const strings = IL();
    state.available = flag;
    if (card) card.classList.toggle('card-muted', !flag);
    if (!flag) {
      showEmpty(message || strings.serviceMissing);
      state.summary = null;
      state.entries = [];
      state.dirty = false;
    } else {
      showEmpty(strings.promptLoad);
    }
    updateActions();
  }

  function showEmpty(message) {
    if (table) table.style.display = 'none';
    if (emptyState) {
      emptyState.textContent = message;
      emptyState.style.display = 'block';
    }
  }

  function showTable() {
    if (table) table.style.display = 'table';
    if (emptyState) emptyState.style.display = 'none';
  }

  function resetTable() {
    if (tbody) tbody.innerHTML = '';
    showEmpty(IL().promptLoad);
    updateActions();
  }

  function markDirty() {
    if ($('intentionsSaveStatus')) $('intentionsSaveStatus').textContent = '';
    if (!state.available) return;
    state.dirty = true;
    updateActions();
  }

  function clearDirty() {
    state.dirty = false;
    updateActions();
  }

  function renderTable() {
    const strings = IL();
    const tableLabels = strings.table || {};
    if (!tbody) return;
    expiry.reset();
    expiry.sync(state.summary?.hideExpired, state.busy || !state.available);
    tbody.innerHTML = '';
    if (!state.entries.length) {
      showEmpty(strings.emptyList);
      return;
    }
    showTable();

    state.entries.forEach((entry) => {
      let updateDisplays = () => { };

      const tr = document.createElement('tr');
      tr.className = 'intentions-row';
      tr.classList.toggle('editing', !!entry.editing);

      const tdIndex = document.createElement('td');
      tdIndex.dataset.label = tableLabels.index ?? '#';
      const indexWrap = document.createElement('div');
      indexWrap.className = 'intentions-index-wrap';
      const indexNumber = document.createElement('span');
      indexNumber.className = 'intentions-index';
      indexNumber.textContent = String(entry.index + 1);
      indexWrap.appendChild(indexNumber);

      // A stable icon also keeps the edit toggle in place when its label changes.
      const icon = (button, path) => {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns,'svg');
        svg.setAttribute('viewBox','0 0 24 24');
        svg.setAttribute('aria-hidden','true');
        const line = document.createElementNS(ns,'path');
        line.setAttribute('d',path);
        svg.append(line);
        button.append(svg);
      };
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'intentions-toggle';
      icon(toggleBtn,'M4 20l1-5L17 3l4 4L9 19z M14 6l4 4');
      const updateToggleLabel = () => {
        toggleBtn.title = entry.editing ? (strings.collapseEdit || 'Collapse') : (strings.editEntry || 'Edit');
        toggleBtn.setAttribute('aria-label',toggleBtn.title);
        toggleBtn.setAttribute('aria-expanded', entry.editing ? 'true' : 'false');
      };
      updateToggleLabel();
      toggleBtn.addEventListener('click', () => {
        entry.editing = !entry.editing;
        tr.classList.toggle('editing', entry.editing);
        updateToggleLabel();
      });
      indexWrap.appendChild(toggleBtn);

      tdIndex.appendChild(indexWrap);
      tr.appendChild(tdIndex);

      const tdTitle = document.createElement('td');
      tdTitle.className = 'intentions-title-cell';
      tdTitle.dataset.label = tableLabels.title ?? 'Intention';

      const titleWrap = document.createElement('div');
      titleWrap.className = 'intentions-title-wrap';

      const titleSpan = document.createElement('span');
      titleSpan.className = 'intentions-title';
      const titleText = entry.title || strings.fallbackTitle(entry.index + 1);
      titleSpan.textContent = titleText;
      titleSpan.title = titleText;
      titleWrap.appendChild(titleSpan);

      const entryDeleteBtn = document.createElement('button');
      entryDeleteBtn.type = 'button';
      entryDeleteBtn.className = 'intentions-entry-delete';
      icon(entryDeleteBtn,'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7');
      entryDeleteBtn.title = strings.deleteEntry || 'Delete';
      entryDeleteBtn.setAttribute('aria-label', strings.deleteEntryLabel
        ? strings.deleteEntryLabel(titleText)
        : `Delete ${titleText}`);
      entryDeleteBtn.addEventListener('click', async () => {
        await deleteEntry(entry);
      });
      indexWrap.appendChild(entryDeleteBtn);

      const rawDesc = (entry.desc || '').trim();
      let descRow = null;
      let descToggle = null;

      if (rawDesc.length) {
        const descId = `intent-desc-${entry.index}`;
        descToggle = document.createElement('button');
        descToggle.type = 'button';
        descToggle.className = 'intentions-desc-toggle';
        icon(descToggle,'M9 5l7 7-7 7');
        descToggle.title = strings.descShow;
        descToggle.setAttribute('aria-label', strings.descShow);
        descToggle.setAttribute('aria-controls', descId);
        descToggle.setAttribute('aria-expanded', 'false');

        const descCell = document.createElement('td');
        descCell.colSpan = 5;
        descCell.className = 'intentions-desc-cell';

        const descText = document.createElement('div');
        descText.className = 'intentions-desc-text';
        descText.id = descId;
        descText.textContent = rawDesc;
        descText.setAttribute('aria-hidden', 'true');

        descCell.appendChild(descText);
        descRow = document.createElement('tr');
        descRow.className = 'intentions-desc-row';
        descRow.hidden = true;
        descRow.appendChild(descCell);

        descToggle.addEventListener('click', () => {
          const stringsClick = IL();
          const expanded = descToggle.getAttribute('aria-expanded') === 'true';
          const nextState = !expanded;
          descToggle.title = nextState ? stringsClick.descHide : stringsClick.descShow;
          descToggle.setAttribute('aria-expanded', String(nextState));
          descToggle.setAttribute('aria-label', nextState ? stringsClick.descHide : stringsClick.descShow);
          descText.setAttribute('aria-hidden', String(!nextState));
          descRow.hidden = !nextState;
          descRow.classList.toggle('open', nextState);
        });

        indexWrap.appendChild(descToggle);
      }

      tdTitle.appendChild(titleWrap);
      const wallpaper = document.createElement('div');
      wallpaper.className = 'schedule-wallpaper';
      tdTitle.appendChild(wallpaper);
      tr.appendChild(tdTitle);

      const tdDate = document.createElement('td');
      tdDate.className = 'intentions-date-cell';
      tdDate.dataset.label = tableLabels.start ?? 'Start Date';
      const inputDate = document.createElement('input');
      inputDate.type = 'date';
      inputDate.value = epochToDateInput(entry.start);
      inputDate.addEventListener('change', () => {
        entry.start = dateInputToEpoch(inputDate.value);
        markDirty();
        updateDisplays();
      });
      const showDatePicker = () => {
        try {
          if (typeof inputDate.showPicker === 'function') {
            inputDate.showPicker();
          }
        } catch {
          // Native picker not available; ignore.
        }
      };
      inputDate.addEventListener('focus', showDatePicker);
      inputDate.addEventListener('click', showDatePicker);
      const dateDisplay = document.createElement('div');
      dateDisplay.className = 'intentions-display';
      const endDisplay = document.createElement('div');
      endDisplay.className = 'intentions-display expiry-line';
      inputDate.setAttribute('aria-label', tdDate.dataset.label);
      const dateEdit = document.createElement('div');
      dateEdit.className = 'intentions-edit';
      const startLabel = document.createElement('label');
      startLabel.textContent = tdDate.dataset.label;
      startLabel.append(inputDate);
      dateEdit.append(startLabel);
      tdDate.append(dateDisplay, endDisplay);
      expiry.attach(entry, tr, inputDate, dateEdit, endDisplay, (end, valid) => {
        if (end && valid) state.summary.hideExpired = true;
        markDirty();
      });
      const duration = dateEdit.querySelector('.expiry-duration');
      if (duration) {
        const label = document.createElement('label');
        label.textContent = duration.getAttribute('aria-label');
        label.append(duration);
        dateEdit.append(label);
      }
      tdDate.appendChild(dateEdit);
      tr.appendChild(tdDate);

      const tdSet = document.createElement('td');
      tdSet.className = 'intentions-set-cell';
      tdSet.dataset.label = tableLabels.set ?? 'Mystery';
      const selectSet = document.createElement('select');
      getMysteryOptions().forEach((opt) => {
        const option = document.createElement('option');
        option.value = String(opt.value);
        option.textContent = opt.label;
        if (opt.value === entry.set) option.selected = true;
        selectSet.appendChild(option);
      });
      selectSet.setAttribute('aria-label',tdSet.dataset.label);
      const setDisplay = document.createElement('div');
      setDisplay.className = 'intentions-display';
      const setEdit = document.createElement('div');
      setEdit.className = 'intentions-edit';
      setEdit.appendChild(selectSet);
      tdSet.appendChild(setDisplay);
      tdSet.appendChild(setEdit);
      tr.appendChild(tdSet);

      const tdPart = document.createElement('td');
      tdPart.className = 'intentions-part-cell';
      tdPart.dataset.label = tableLabels.part ?? 'Part';
      const selectPart = document.createElement('select');
      const blank = document.createElement('option');
      blank.value = '0';
      blank.textContent = '—';
      selectPart.appendChild(blank);
      for (let i = 1; i <= 5; i++) {
        const option = document.createElement('option');
        option.value = String(i);
        option.textContent = String(i);
        selectPart.appendChild(option);
      }
      selectPart.value = String(entry.part || 0);
      selectPart.setAttribute('aria-label',tdPart.dataset.label);
      const partDisplay = document.createElement('div');
      partDisplay.className = 'intentions-display';
      const partEdit = document.createElement('div');
      partEdit.className = 'intentions-edit';
      partEdit.appendChild(selectPart);
      tdPart.appendChild(partDisplay);
      tdPart.appendChild(partEdit);
      tr.appendChild(tdPart);

      updateDisplays = () => {
        wallpaper.dataset.intention = String(entry.index);
        wallpaper.dataset.set = selectSet.value;
        wallpaper.dataset.part = selectPart.value;
        backgrounds?.schedule(wallpaper);
        dateDisplay.textContent = inputDate.value || '—';
        const selectedSet = selectSet.options[selectSet.selectedIndex];
        setDisplay.textContent = selectedSet ? selectedSet.textContent : '—';
        const partVal = Number(selectPart.value) || 0;
        partDisplay.textContent = partVal ? String(partVal) : '—';
      };
      updateDisplays();

      selectSet.addEventListener('change', () => {
        entry.set = Number(selectSet.value) || 0;
        markDirty();
        editor.schedule(state.entries.indexOf(entry), entry.set, entry.part);
        updateDisplays();
      });

      selectPart.addEventListener('change', () => {
        entry.part = Number(selectPart.value) || 0;
        markDirty();
        editor.schedule(state.entries.indexOf(entry), entry.set, entry.part);
        updateDisplays();
      });

      entry.controls = {
        dateInput: inputDate,
        setSelect: selectSet,
        partSelect: selectPart,
        dateDisplay,
        setDisplay,
        partDisplay,
        row: tr,
      };

      tbody.appendChild(tr);
      if (descRow) {
        tbody.appendChild(descRow);
      }
    });
    expiry.filter();
  }

  async function readSummary() {
    if (!client.chIntentions) throw new Error(IL().summaryMissing);
    log('readSummary: request');
    const value = await client.chIntentions.readValue();
    const text = dec.decode(toUint8(value));
    const parsed = safeJsonParse(text);
    log('readSummary: response', { count: parsed.count });
    return parsed;
  }

  async function readEntry(index) {
    if (!client.chIntentEntry) throw new Error(IL().entryMissing);
    log('readEntry: request', index);
    const parsed = await readFullIntentionEntry({
      index,
      writeRequest: (payload) => writeValuePaced(client.chIntentEntry, payload),
      // USB acknowledges the selector after preparing the requested page.
      // A separate READY event may be lost. The reader still checks slot and offset.
      waitReady: () => {
        if (client.device?.transport === 'usb') client.readyFlag = false;
        else return client.waitReady();
      },
      readValue: () => client.chIntentEntry.readValue(),
      pause: sleep,
    });
    log('readEntry: response', { index, bytes: parsed.desc_total });
    return parsed;
  }

  async function beforeRefresh() {
    if (state.busy || restart.open || $('intentionsDelete').open) return false;
    if (!state.dirty) return true;
    if (!confirm(tr('saveBeforeRefresh'))) return false;
    return save();
  }

  window.addEventListener('beforeunload', event => {
    if (!state.dirty) return;
    event.preventDefault();
    event.returnValue = true;
  });

  function sameSchedule(a, b) {
    return a.start === b.start && a.end === b.end && a.set === b.set && a.part === b.part;
  }

  async function refresh({ verify = false, keepEditing = false, silent = false, ignoreBusy = false, onProgress } = {}) {
    if (!state.available) return false;
    if (state.busy && !ignoreBusy) return false;
    if (state.dirty && !ignoreBusy) return false;
    const editing = keepEditing ? state.entries.map(entry => entry.editing) : [];
    uploadMode = null;
    const alreadyBusy = state.busy;
    if (!alreadyBusy) setBusy(true);
    const strings = IL();
    const progressLabel = strings.statusLoading || 'Loading intentions…';
    const useStandaloneProgress = !silent && !progAggregateActive();
    let standaloneProgressActive = false;
    const updateStandaloneProgress = (pct) => {
      if (!standaloneProgressActive) return;
      try { globalProgressSet(Math.max(0, Math.min(100, pct)), progressLabel); } catch { }
    };
    if (useStandaloneProgress) {
      try {
        globalProgressStart(progressLabel, 100);
        standaloneProgressActive = true;
        updateStandaloneProgress(5);
      } catch {
        standaloneProgressActive = false;
      }
    }
    if (!silent) setStatus(() => IL().statusLoading);
    const storage = deviceStorage;
    storage?.set('intentions', null);
    log('refresh: begin', { silent, ignoreBusy });
    try {
      const summary = await readSummary();
      updateStandaloneProgress(20);
      if (storage !== deviceStorage) return false;
      if (!summary.requireConsent && (typeof summary.present !== 'boolean' || (summary.present &&
          (!Number.isInteger(summary.count) || summary.count < 0 || summary.count > ROW_LIMIT)))) return false;
      if (verify && (summary.requireConsent || !summary.present || summary.count !== state.entries.length ||
          summary.auto !== state.summary.auto || summary.hideExpired !== state.summary.hideExpired)) return false;

      // Keep the draft and previous table intact until the last page has been checked.
      if (summary.requireConsent) {
        if (state.dirty) return false;
        state.summary = summary;
        const consentDefault = 'Allow the dashboard on the device, then try again.';
        const consentMsg =
          strings.consentRequired ||
          consentDefault;
        state.entries = [];
        renderTable();
        clearDirty();
        showEmpty(consentMsg);
        updateActions();
        log('refresh: requireConsent flag from device');
        setStatus(() => IL().consentRequired || consentDefault);
        updateStandaloneProgress(100);
        return false;
      }

      if (!summary.present || !summary.count) {
        state.summary = summary;
        state.entries = [];
      }
      if (summary.count === 0 && typeof summary.present === 'boolean') {
        storage?.set('intentions', 0);
        uploadMode = 'records';
        editor.receive([], summary.auto);
      }
      if (!summary.present) {
        resetTable();
        clearDirty();
        const msg = strings.emptySchedule;
        showEmpty(msg);
        if (!silent) setStatus(() => IL().emptySchedule);
        updateStandaloneProgress(100);
        return true;
      }

      const count = Math.min(Number(summary.count) || 0, ROW_LIMIT);
      log('refresh: summary', { count, auto: summary.auto, selected: summary.selected });
      if (!count) {
        state.entries = [];
        renderTable();
        clearDirty();
        showEmpty(strings.emptySchedule);
        updateActions();
        updateStandaloneProgress(100);
        return true;
      }
      const names = typeof summary.names === 'string' ? summary.names.split('\n') : [];
      const schedule = typeof summary.entries === 'string' && summary.entries.length
        ? summary.entries.split(',')
        : [];

      const records = [];
      const incoming = [];
      for (let idx = 0; idx < count; idx++) {
        const detail = await readEntry(idx);
        if (storage !== deviceStorage) return false;
        if (!detail.present || detail.requireConsent) return false;
        records.push(detail);
        onProgress?.((idx + 1) / count);
        const fallbackTitle = names[idx] || strings.fallbackTitle(idx + 1);
        const scheduleParts = (schedule[idx] || '').split('|');
        const scheduledStart = Number(scheduleParts[0]) || 0;
        const scheduledSet = Number(scheduleParts[1]) || 0;
        const scheduledPart = Number(scheduleParts[2]) || 0;

        const start = detail.start ?? scheduledStart;
        if (typeof summary.hideExpired === 'boolean' && !Number.isInteger(detail.end)) throw Error(strings.entryMissing);

        incoming.push({
          original: { start, end: detail.end ?? 0, set: detail.set ?? scheduledSet, part: detail.part ?? scheduledPart },
          rawTitle: detail.title,
          index: idx,
          editing: !!editing[idx],
          title: detail.title || fallbackTitle,
          desc: detail.desc || '',
          start,
          end: detail.end ?? 0,
          set: detail.set !== undefined ? detail.set : scheduledSet,
          part: detail.part !== undefined ? detail.part : scheduledPart,
          controls: null,
        });
        if (standaloneProgressActive) {
          const progressBase = 25;
          const progressSpan = 55;
          const pct = progressBase + (count ? ((idx + 1) / count) * progressSpan : progressSpan);
          updateStandaloneProgress(Math.min(85, pct));
        }
      }

      if (verify && incoming.some((entry, idx) => {
        const expected = state.entries[idx];
        return !sameSchedule(entry, expected) || entry.rawTitle !== expected.rawTitle || entry.desc !== expected.desc;
      })) return false;
      state.summary = summary;
      state.entries = incoming;
      if (records.length === summary.count && records.every(record => record.present && !record.requireConsent)) {
        storage?.set('intentions', estimateIntentionsBytes(records));
        uploadMode = 'records';
        // Include the schedule fallback even when entry packets contain only title and text.
        editor.receive(state.entries, summary.auto, keepEditing);
      }
      renderTable();
      clearDirty();
      updateActions();
      updateStandaloneProgress(95);

      if (!silent) {
        const selectedIndex = summary.selected != null ? Number(summary.selected) + 1 : null;
        setStatus(() => {
          const s = IL();
          const base = selectedIndex != null ? s.statusSelected(selectedIndex) : s.statusLoaded;
          return `${base}.`;
        });
      }
      updateStandaloneProgress(100);
      log('refresh: completed', { entries: state.entries.length });
      return true;
    } catch (err) {
      console.error(err);
      log('refresh: error', err?.message || err);
      if (!silent) {
        const errMsg = err?.message || String(err);
        setStatus(() => {
          const s = IL();
          const base = s.statusLoadFailed || 'Intentions load failed';
          return `${base}: ${errMsg}`;
        });
      }
      return false;
    } finally {
      if (!alreadyBusy) setBusy(false);
      if (standaloneProgressActive) {
        try { globalProgressDone(400); } catch { }
      }
      log('refresh: end');
    }
  }

  async function writePref(key, type, valueBytes, retry = true) {
    if (!client.chCtrl) throw new Error('Control characteristic missing');
    const payload = packKV(OP_SET_PREF, type, key, valueBytes);
    client.readyFlag = false;
    if (retry) await writeValuePaced(client.chCtrl, payload);
    else await client.chCtrl.writeValue(payload);
    await client.waitReady();
  }

  // Firmware 2.18 stages i-auto and i-pos in RAM until REST_DONE commits
  // preferences and reloads them. The initial SET_PREF ACK is not durable.
  async function commitSchedule() {
    client.readyFlag = false;
    await client.chCtrl.writeValue(Uint8Array.of(OP.REST_DONE));
    await client.waitReady(8000);
  }

  async function writeIntentionField(index, field, value, write) {
    const bytes = enc.encode(String(value ?? ''));
    const begin = new Uint8Array(8);
    begin[0] = INTENTIONS_FIELD_BEGIN;
    begin.set(le16(index), 1);
    begin[3] = field & 0xff;
    begin.set(le32(bytes.length), 4);
    await write(begin);

    const chunkSize = isAndroidChrome ? 150 : 240;
    let offset = 0;
    while (offset < bytes.length) {
      const len = Math.min(chunkSize, bytes.length - offset);
      const packet = new Uint8Array(6 + len);
      packet[0] = INTENTIONS_FIELD_CHUNK;
      packet.set(le16(index), 1);
      packet[3] = field & 0xff;
      packet.set(le16(offset), 4);
      packet.set(bytes.slice(offset, offset + len), 6);
      await write(packet);
      offset += len;
    }
  }

  function recordWriter(send) {
    const session = deviceStorage;
    return async payload => {
      if (!session || session !== deviceStorage || !client.consentOk) throw Error('session');
      if (send) return send(12, payload);
      if (!client.chIntentEntry) throw new Error(IL().entryMissing);
      // Do not retry an ambiguous COMMIT. It schedules a device restart.
      client.readyFlag = false;
      if (payload[0] === INTENTIONS_COMMIT) await client.chIntentEntry.writeValue(payload);
      else await writeValuePaced(client.chIntentEntry, payload);
      await client.waitReady(8000);
    };
  }

  async function replaceIntentionRecords(entries, onProgress = () => { }, send, offset = 0) {
    const write = recordWriter(send);
    const count = entries.length;
    if (offset + count > ROW_LIMIT) throw Error('Too many intentions');
    const begin = new Uint8Array(3);
    begin[0] = INTENTIONS_WRITE_BEGIN;
    begin.set(le16(offset + count), 1);
    await write(begin);

    const fieldCount = Math.max(1, count * 2);
    let completedFields = 0;
    for (let index = 0; index < count; index++) {
      await writeIntentionField(offset + index, INTENTIONS_FIELD_TITLE, entries[index].title,write);
      completedFields += 1;
      onProgress(completedFields / fieldCount);
      await writeIntentionField(offset + index, INTENTIONS_FIELD_DESC, entries[index].desc,write);
      completedFields += 1;
      onProgress(completedFields / fieldCount);
    }

    await write(Uint8Array.of(INTENTIONS_COMMIT));
    onProgress(1);
  }

  async function uploadDraft(entries, mode, label, hideExpired, append = false) {
    checkDates(entries);
    const storage = deviceStorage;
    if (!storage || !client.consentOk || !client.device?.gatt?.connected ||
        state.busy || state.dirty || mode !== uploadMode || progAggregateActive() ||
        !entries.length || entries.length > ROW_LIMIT || estimateIntentionsBytes(entries) == null) {
      throw new Error('Intentions transfer unavailable');
    }
    const refreshButton = $('refreshBtn');
    setBusy(true);
    refreshButton.disabled = true;
    try {
      // Record commit restarts the device. Move dates with their original text
      // before commit, retaining all slots (including those hidden in the editor).
      let offset = 0;
      if (append) {
        if (mode !== 'records' || !client.chIntentEntry) throw Error('Record writer required');
        const summary = await readSummary();
        offset = summary.count;
        if (storage !== deviceStorage || summary.requireConsent || !Number.isInteger(offset) ||
            offset !== state.entries.length || (offset > 0 && summary.present !== true) ||
            offset + entries.length > ROW_LIMIT || estimateIntentionsBytes([...state.entries,...entries]) == null ||
            (entries.some(r=>r.end) && typeof summary.hideExpired !== 'boolean')) throw Error('Refresh intentions');
        // Update only the new schedule slots. Existing dates, pictures and global settings stay intact.
        for (const [j,row] of entries.entries()) {
          const key = 'i' + pad2(offset+j);
          for (const [suffix,value] of [['s',row.start],['e',row.end],['m',row.set],['p',row.part]]) {
            if (storage !== deviceStorage) throw Error('session');
            if (suffix === 'e' && typeof summary.hideExpired !== 'boolean') continue;
            const date = suffix === 's' || suffix === 'e';
            await writePref(key+suffix, date ? TYPE_U32 : TYPE_U8, date ? le32(value || 0) : u8(value || 0));
          }
        }
        if (summary.hideExpired === false && entries.some(row=>row.end)) {
          if (storage !== deviceStorage) throw Error('session');
          await writePref('i-hide',TYPE_BOOL,u8(0));
        }
      } else if (supportsExpiry() && entries.some(row => row.end != null)) {
        for (const [i, row] of entries.entries()) {
          await writePref(`i${pad2(i)}s`, TYPE_U32, le32(row.start || 0));
          await writePref(`i${pad2(i)}e`, TYPE_U32, le32(row.end || 0));
          await writePref(`i${pad2(i)}m`, TYPE_U8, u8(row.set || 0));
          await writePref(`i${pad2(i)}p`, TYPE_U8, u8(row.part || 0));
        }
        await writePref('i-cnt', TYPE_U8, u8(entries.length));
        await writePref('i-hide', TYPE_BOOL, u8(hideExpired ? 1 : 0));
      }
      if (mode === 'legacy' && !client.chIntentEntry && client.chIntentionsBin) {
        await uploadIntentionsBin(buildIntentionsBin(exportIntentions(entries)), { statusLabel: label });
      } else if (mode === 'records' && client.chIntentEntry) {
        storage.set('intentions', null);
        globalProgressStart(label, 100);
        try {
          await wifi.run(label, (send,show) => {
            if(storage!==deviceStorage)throw Error('session');
            return replaceIntentionRecords(entries, fraction => {
              globalProgressSet(fraction * 100, label);
              show?.(Math.floor(fraction*100));
            },send,offset);
          });
        } finally {
          globalProgressDone(400);
        }
      } else {
        throw new Error('Intentions service changed');
      }
      // Commit restarts the rosary. Wait for a complete read before another write.
      if (storage !== deviceStorage) return;
      editor.receive(null);
      waitForRestart('sent');
    } finally {
      if (storage === deviceStorage) {
        setBusy(false);
        refreshButton.disabled = false;
      }
    }
  }

  async function chooseDeletions(entries, target) {
    const dialog = $('intentionsDelete');
    const choices = $('deleteChoices');
    const confirmButton = $('confirmDelete');
    const strings = IL();
    $('deleteTitle').textContent = strings.deleteEntry;
    $('deleteHint').textContent = tr('deleteSelection');
    $('cancelDelete').textContent = (i18n[getLang()] || i18n.en).unified.cancel;
    choices.replaceChildren();
    const selected = new Set(target < 0 ? [] : [target]);
    const update = () => {
      confirmButton.disabled = selected.size === 0;
      confirmButton.textContent = strings.deleteEntry + ' (' + selected.size + ')';
    };
    for (const [index, entry] of entries.entries()) {
      const row = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = index === target;
      box.onchange = () => {
        if (box.checked) selected.add(index);
        else selected.delete(index);
        update();
      };
      const label = document.createElement('span');
      label.textContent = (index + 1) + '. ' + (entry.title || strings.fallbackTitle(index + 1));
      if (IntentionExpiry.expired(entry.end, true)) {
        const expired = document.createElement('small');
        expired.textContent = IntentionExpiry.text(getLang()).tag;
        label.append(expired);
      }
      row.append(box, label);
      choices.append(row);
    }
    update();
    dialog.returnValue = '';
    const closed = new Promise(resolve => dialog.addEventListener('close', resolve, {once:true}));
    dialog.showModal();
    choices.scrollTop = 0;
    if (target >= 0) choices.children[target].scrollIntoView({block:'nearest'});
    await closed;
    choices.replaceChildren();
    return dialog.returnValue === 'delete' ? selected : null;
  }

  async function verifyRow(index, expected) {
    const row = await readEntry(index);
    if (!row.present || row.requireConsent || row.title !== expected.rawTitle || row.desc !== expected.desc ||
        !sameSchedule({ ...row, end: row.end ?? 0 }, expected) ||
        (supportsExpiry() && !Number.isInteger(row.end))) throw Error(tr('verifyList'));
  }

  // The assistant supplies its own title. Never return an inventory, text or device errors.
  async function scheduleIntention(request, allowed) {
    const session = deviceStorage;
    const entries = state.entries;
    const summary = state.summary;
    const valid = () => allowed() && session && session === deviceStorage && entries === state.entries &&
      summary === state.summary && state.available && client.consentOk && client.device?.gatt?.connected &&
      !state.dirty && !editor.hasDraft() && uploadMode === 'records' && !progAggregateActive() &&
      !restart.open && !$('intentionsDelete').open;
    const unavailable = { status: 'unavailable' };
    if (state.busy || !valid() || !supportsExpiry() || typeof summary?.auto !== 'boolean') return unavailable;
    const key = text => text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    const title = key(request.title);
    const matches = entries.filter(row => row.rawTitle && key(row.rawTitle) === title &&
      (request.slot === undefined || request.slot === row.index + 1));
    if (!title || matches.length !== 1) return unavailable;
    const [row] = matches;
    const { start, end, set, part } = request;
    const next = { start, end, set, part };
    const number = row.index + 1;
    const choice = getMysteryOptions().find(option => option.value === set);
    checkDates([next]);
    const prompt = ['WebMCP · #' + number + ' · ' + row.rawTitle,
      epochToDateInput(start) + ' – ' + epochToDateInput(end) + ' · 23:59:59 UTC',
      choice.label + ' · ' + IL().table.part + ' ' + part, '', tr('confirmSingle')].join('\n');
    if (!confirm(prompt)) return { status: 'cancelled' };
    if (state.busy || !valid()) return unavailable;
    setBusy(true);
    let started = false;
    const guard = () => { if (!valid()) throw Error('session'); };
    const verify = async expected => {
      guard();
      const actual = await readSummary();
      guard();
      if (actual.requireConsent || !actual.present || actual.count !== entries.length ||
          actual.auto !== summary.auto || actual.hideExpired !== summary.hideExpired) throw Error('stale');
      await verifyRow(row.index, expected);
      guard();
    };
    try {
      await verify(row);
      const dates = [['s','start'], ['e','end']];
      if (row.end && start > row.end) dates.reverse();
      for (const [suffix, field] of [...dates, ['m','set'], ['p','part']]) {
        if (row[field] === next[field]) continue;
        guard();
        started = true;
        const date = field === 'start' || field === 'end';
        await writePref('i' + pad2(row.index) + suffix, date ? TYPE_U32 : TYPE_U8,
          date ? le32(next[field]) : u8(next[field]), false);
      }
      if (started) {
        guard();
        await commitSchedule();
      }
      await verify({ ...row, ...next });
      Object.assign(row, next, { original: next });
      editor.receive(entries, summary.auto, true);
      renderTable();
      setStatus(() => IL().statusUpdated);
      return { status: 'verified', slot: number };
    } catch {
      if (started && session === deviceStorage && entries === state.entries) {
        // A dropped ACK may mean a partial save. Require a fresh read before further writes.
        setAvailable(false, tr('checkSingle'));
        setStatus(() => tr('checkSingle'));
      }
      return started ? { status: 'unverified_reconnect' } : unavailable;
    } finally {
      if (session === deviceStorage && entries === state.entries) setBusy(false);
      else if (session === deviceStorage && !state.available) setBusy(false);
    }
  }

  async function deleteEntry(targetEntry) {
    if (!state.available || state.busy || uploadMode !== 'records' || progAggregateActive()) return;
    if (state.dirty) { alert(tr('dirty')); return; }
    if ($('intentionsDelete').open || restart.open) return;
    const storage = deviceStorage;
    const entries = state.entries;
    const targetIndex = entries.indexOf(targetEntry);
    if (!storage || (targetEntry && targetIndex < 0) || !client.consentOk) return;
    const removed = await chooseDeletions(entries, targetIndex);
    if (!removed?.size || storage !== deviceStorage || entries !== state.entries ||
        state.busy || state.dirty || !state.available || !client.consentOk ||
        uploadMode !== 'records' || progAggregateActive()) return;
    const strings = IL();
    const remaining = entries.filter((_, index) => !removed.has(index));
    try { checkDates(remaining); } catch (err) { alert(err.message); return; }
    const progressLabel = strings.statusDeletingEntry || 'Deleting intention…';
    const useStandaloneProgress = !progAggregateActive();
    let standaloneProgressActive = false;
    const updateProgress = (pct) => {
      if (!standaloneProgressActive) return;
      try { globalProgressSet(Math.max(0, Math.min(100, pct)), progressLabel); } catch { }
    };

    setBusy(true);
    const refreshButton = $('refreshBtn');
    refreshButton.disabled = true;
    setStatus(() => IL().statusDeletingEntry || 'Deleting intention…');
    try {
      if (useStandaloneProgress) {
        globalProgressStart(progressLabel, 100);
        standaloneProgressActive = true;
        updateProgress(5);
      }

      const latest = await readSummary();
      if (storage !== deviceStorage || !client.consentOk) return;
      if (latest.requireConsent || latest.present !== true || latest.count !== entries.length ||
          latest.auto !== state.summary.auto || typeof latest.auto !== 'boolean' ||
          latest.hideExpired !== state.summary.hideExpired || !Number.isInteger(latest.selected)) {
        throw Error(tr('verifyList'));
      }
      const selected = Math.max(0, latest.selected);
      const before = entries.slice(0, selected).filter((_, i) => !removed.has(i)).length;
      const nextSelected = Math.max(0, Math.min(before, remaining.length - 1));
      const nextAuto = remaining.length > 0 && !!latest.auto;
      const savePref = (...args) => {
        if (storage !== deviceStorage || !client.consentOk) throw Error('session');
        return writePref(...args);
      };
      // A matching count alone cannot detect another edit or a reordered list.
      for (const entry of entries) {
        if (storage !== deviceStorage || !client.consentOk) return;
        await verifyRow(entry.index, entry);
        updateProgress(5 + (entry.index + 1) * 25 / entries.length);
      }
      if (storage !== deviceStorage || !client.consentOk) return;
      notice = 'verifyList';
      storage.set('intentions', null);
      const write = recordWriter();
      const begin = count => write(Uint8Array.of(INTENTIONS_WRITE_BEGIN, ...le16(count)));
      // Keep the original tail readable until every moved record is verified.
      // An interruption must not pre-shift the rest of the calendar.
      const first = Math.min(...removed);
      if (first < remaining.length) await begin(entries.length);
      for (let index = first; index < remaining.length; index++) {
        const entry = remaining[index];
        await writeIntentionField(index, INTENTIONS_FIELD_TITLE, entry.rawTitle, write);
        await writeIntentionField(index, INTENTIONS_FIELD_DESC, entry.desc, write);
        await savePref(`i${pad2(index)}s`, TYPE_U32, le32(entry.start));
        if (supportsExpiry()) await savePref(`i${pad2(index)}e`, TYPE_U32, le32(entry.end));
        await savePref(`i${pad2(index)}m`, TYPE_U8, u8(entry.set));
        await savePref(`i${pad2(index)}p`, TYPE_U8, u8(entry.part));
        await verifyRow(index, entry);
        updateProgress(30 + (index + 1 - first) * 60 / (remaining.length - first));
      }
      await begin(remaining.length);
      if (supportsExpiry()) await savePref('i-hide', TYPE_BOOL, u8(latest.hideExpired ? 1 : 0));
      await savePref('i-pos', TYPE_I32, le32(nextSelected));
      await savePref('i-cnt', TYPE_U8, u8(remaining.length));
      await savePref('i-auto', TYPE_BOOL, u8(nextAuto ? 1 : 0));
      if (storage !== deviceStorage || !client.consentOk) return;
      await commitSchedule();
      await write(Uint8Array.of(INTENTIONS_COMMIT));
      if (storage !== deviceStorage) return;
      waitForRestart('deleted');
      setStatus(() => tr('deleted'));
    } catch (err) {
      if (storage !== deviceStorage) return;
      log('deleteEntry: error', err?.message || err);
      setStatus(() => tr('verifyList'));
      // A stale read or partial write must not become the next deletion's source.
      uploadMode = null;
      setAvailable(false, tr('verifyList'));
    } finally {
      if (storage === deviceStorage) {
        setBusy(false);
        refreshButton.disabled = false;
      }
      if (standaloneProgressActive) {
        try { globalProgressDone(450); } catch { }
      }
    }
  }

  async function save({ ignoreBusy = false } = {}) {
    if (!state.available || !state.entries.length || (state.busy && !ignoreBusy)) return false;
    const session = deviceStorage;
    const draft = state.entries;
    const summary = state.summary;
    const checkSession = () => {
      if (session !== deviceStorage || draft !== state.entries || summary !== state.summary) throw Error('session');
    };
    const persist = async (...args) => {
      checkSession();
      await writePref(...args);
    };
    const alreadyBusy = state.busy;
    if (!alreadyBusy) setBusy(true);
    const strings = IL();
    const progressLabel = strings.statusSaving || 'Saving intentions schedule…';
    const useStandaloneProgress = !progAggregateActive();
    let standaloneProgressActive = false;
    const updateStandaloneProgress = (pct) => {
      if (!standaloneProgressActive) return;
      try { globalProgressSet(Math.max(0, Math.min(100, pct)), progressLabel); } catch { }
    };
    if (useStandaloneProgress) {
      try {
        globalProgressStart(progressLabel, 100);
        standaloneProgressActive = true;
        updateStandaloneProgress(5);
      } catch {
        standaloneProgressActive = false;
      }
    }
    setStatus(() => IL().statusSaving);
    log('save: begin', { entries: state.entries.length });
    dbg.log('save:begin', { entries: state.entries.length, isChromeFamily, isAndroidChrome });
    try {
      checkDates(draft);
      const current = await readSummary();
      checkSession();
      if (current.requireConsent || !current.present || current.count !== draft.length ||
          typeof current.hideExpired !== typeof summary.hideExpired) throw Error(tr('verifySchedule'));
      // A list can change without changing its length. Check every intended
      // destination before writing, also on retries after a partial save.
      const edits = [];
      for (const entry of draft) {
        if (entry.original && sameSchedule(entry, entry.original)) continue;
        const original = await readEntry(entry.index);
        checkSession();
        if (!original.present || original.requireConsent || original.title !== entry.rawTitle ||
            original.desc !== entry.desc) throw Error(tr('verifySchedule'));
        edits.push({ entry, original });
      }
      for (const { entry, original } of edits) {
        entry.original = null;
        const key = 'i' + pad2(entry.index);
        // Keep sub-day timestamps and untouched fields exactly as stored.
        if (entry.start !== original.start) await persist(key + 's', TYPE_U32, le32(entry.start));
        if (supportsExpiry() && entry.end !== original.end) await persist(key + 'e', TYPE_U32, le32(entry.end));
        if (entry.set !== original.set) await persist(key + 'm', TYPE_U8, u8(entry.set));
        if (entry.part !== original.part) await persist(key + 'p', TYPE_U8, u8(entry.part));
        updateStandaloneProgress(15 + (entry.index + 1) * 65 / draft.length);
      }
      if (supportsExpiry()) await persist('i-hide', TYPE_BOOL, u8(summary.hideExpired ? 1 : 0));
      await persist('i-auto', TYPE_BOOL, u8(summary.auto ? 1 : 0));
      checkSession();
      await commitSchedule();
      checkSession();
      updateStandaloneProgress(90);
      setStatus(() => IL().statusSavedRefreshing);
      if (!await refresh({ silent: true, ignoreBusy: true, keepEditing: true, verify: true })) {
        throw Error(tr('verifySchedule'));
      }
      setStatus(() => tr('scheduleStored'));
      const feedback = $('intentionsSaveStatus');
      if (feedback) feedback.textContent = tr('scheduleStored');
      updateStandaloneProgress(100);
      log('save: completed');
      dbg.log('save:completed', {});
      return true;
    } catch (err) {
      if (draft !== state.entries) return false;
      console.error(err);
      log('save: error', err?.message || err);
      dbg.error('save:error', err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const s = IL();
        const base = s.statusSaveFailed || 'Intentions save failed';
        return `${base}: ${errMsg}`;
      });
      return false;
    } finally {
      if (!alreadyBusy && session === deviceStorage) setBusy(false);
      if (standaloneProgressActive) {
        try { globalProgressDone(450); } catch { }
      }
      log('save: end');
      dbg.log('save:end', {});
    }
  }

  function buildExportPayload() {
    const entries = state.entries.map((entry, idx) => {
      const startEpoch = entry.start ?? 0;
      const setVal = Number(entry.controls?.setSelect?.value ?? entry.set ?? 0) || 0;
      const partVal = Number(entry.controls?.partSelect?.value ?? entry.part ?? 0) || 0;
      return {
        index: idx,
        start: startEpoch,
        end: entry.end || 0,
        set: setVal,
        part: partVal,
      };
    });
    const summary = state.summary || {};
    return {
      version: EXPORT_VERSION,
      generatedAt: new Date().toISOString(),
      auto: !!summary.auto,
      hideExpired: summary.hideExpired,
      selected: summary.selected != null ? Number(summary.selected) : null,
      count: entries.length,
      entries,
    };
  }

  function parseRestorePayload(data) {
    if (!data || typeof data !== 'object') throw new Error(IL().invalidJson || 'Invalid JSON payload');
    const rawEntries = Array.isArray(data.entries)
      ? data.entries
      : Array.isArray(data.intentions)
        ? data.intentions
        : null;
    if (!rawEntries || !rawEntries.length) {
      throw new Error(IL().restoreNoEntries || 'No intentions found in file.');
    }
    const existingByIndex = new Map();
    state.entries.forEach((e) => { existingByIndex.set(e.index, e); });
    const strings = IL();
    const normalized = rawEntries.slice(0, ROW_LIMIT).map((entry, idx) => {
      const setVal = Math.max(0, Math.min(5, Number(entry?.set) || 0));
      const partVal = Math.max(0, Math.min(5, Number(entry?.part) || 0));
      const startVal = Number(entry?.start ?? 0) || 0;
      const index = Number.isFinite(entry?.index) ? Number(entry.index) : idx;
      const existing = existingByIndex.get(index);
      const title = existing?.title || strings.fallbackTitle(index + 1);
      const desc = existing?.desc || '';
      return {
        index,
        title,
        rawTitle: existing?.rawTitle,
        desc,
        start: startVal,
        end: entry?.end ?? 0,
        set: setVal,
        part: partVal,
        controls: null,
      };
    });
    normalized.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    normalized.forEach((entry, idx) => { entry.index = idx; });
    const auto = data.auto;
    checkDates(normalized);
    return { entries: normalized, auto, hideExpired: data.hideExpired ?? normalized.some(e => e.end) };
  }

  async function downloadIntentions() {
    if (!state.available) {
      alert(IL().connectFirst || 'Connect to the rosary first.');
      return;
    }
    if (state.busy) return;
    if (!state.entries.length) {
      alert(IL().emptyList || 'No intentions found on the device.');
      return;
    }
    const strings = IL();
    try {
      const payload = buildExportPayload();
      setStatus(() => strings.statusDownloading || 'Preparing intentions download…');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const now = new Date();
      const stamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}`;
      downloadBlob(blob, `intentions_${stamp}.json`);
      setStatus(() => strings.statusUpdated || 'Intentions updated.');
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const base = strings.statusDownloadFailed || 'Intentions download failed';
        return `${base}: ${errMsg}`;
      });
    }
  }

  async function restoreFromData(data) {
    if (!state.available) {
      alert(IL().connectFirst || 'Connect to the rosary first.');
      return;
    }
    if (state.busy) return;
    const strings = IL();

    let parsed = null;
    try {
      parsed = parseRestorePayload(data);
    } catch (err) {
      console.error(err);
      alert(err?.message || (strings.invalidJson || 'Invalid JSON payload'));
      return;
    }

    // Unified restore handles confirmation
    // if (state.dirty && !confirm(strings.confirmDiscard || 'Discard unsaved intention edits?')) return;
    // if (!confirm(strings.confirmRestore || 'Restore and overwrite the intentions schedule from this file?')) return;

    state.entries = parsed.entries;
    state.summary = state.summary || {};
    if (supportsExpiry()) state.summary.hideExpired = parsed.hideExpired;
    if (parsed.auto != null) state.summary.auto = !!parsed.auto;
    renderTable();
    clearDirty();
    markDirty();

    try {
      setStatus(() => strings.statusRestoring || 'Restoring intentions…');
      if (!await save()) return;
      setStatus(() => strings.statusRestoreDone || strings.statusUpdated || 'Intentions restored.');
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const base = strings.statusRestoreFailed || 'Intentions restore failed';
        return `${base}: ${errMsg}`;
      });
    } finally {
      updateActions();
    }
  }

  async function restoreFromFile(file) {
    if (!file) return;
    const strings = IL();
    let data = null;
    try {
      const text = await file.text();
      data = JSON.parse(text);
    } catch (err) {
      console.error(err);
      alert(strings.invalidJson || 'Invalid JSON payload');
      return;
    }
    // Legacy button flow needs confirmation
    if (state.dirty && !confirm(strings.confirmDiscard || 'Discard unsaved intention edits?')) return;
    if (!confirm(strings.confirmRestore || 'Restore and overwrite the intentions schedule from this file?')) return;

    await restoreFromData(data);
  }

  // ... existing uploadIntentionsBin ...

  async function deleteIntentions(skipConfirm = false) {
    if (!state.available || state.busy) return;
    const strings = IL();
    if (!skipConfirm && !confirm(strings.confirmDelete || 'Delete all intentions from the device? This cannot be undone.')) return;
    setBusy(true);
    try {
      setStatus(() => strings.statusDeleting || 'Deleting intentions…');
      const blank = buildIntentionsBin({ numIntentions: 0, iS: '', titles: [], descs: [] });
      await uploadIntentionsBin(blank, { empty: true, statusLabel: strings.statusDeleting });
      await writePref('i-cnt', TYPE_U8, u8(0));
      await writePref('i-auto', TYPE_BOOL, u8(0));
      await commitSchedule();
      state.summary = null;
      state.entries = [];
      renderTable();
      clearDirty();
      showEmpty(strings.emptySchedule || 'No intentions stored on the device.');
      setStatus(() => strings.statusDeleteDone || strings.statusUpdated || 'Intentions deleted.');
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const base = strings.statusDeleteFailed || 'Intentions delete failed';
        return `${base}: ${errMsg}`;
      });
    } finally {
      setBusy(false);
      updateActions();
    }
  }




  async function uploadIntentionsBin(data, { statusLabel, empty = false }) {
    const storage = deviceStorage;
    const ch = await getIntentionsWriteChar(client);
    if (!ch) throw new Error('Intentions upload characteristic missing');
    const strings = IL();
    storage?.set('intentions', null);
    const label = statusLabel || strings.statusDeleting || 'Deleting intentions…';
    const useStandaloneProgress = !progAggregateActive();
    let standaloneProgressActive = false;
    const updateStandaloneProgress = (pct) => {
      if (!standaloneProgressActive) return;
      try { globalProgressSet(Math.max(0, Math.min(100, pct)), label); } catch { }
    };
    if (useStandaloneProgress) {
      try {
        globalProgressStart(label, 100);
        standaloneProgressActive = true;
        updateStandaloneProgress(4);
      } catch {
        standaloneProgressActive = false;
      }
    }
    try {
      const chunkSize = isAndroidChrome ? 160 : NVS_CHUNK_SIZE;
      dbg.log('uploadBin:begin', { size: data?.length ?? 0, chunkSize, isChromeFamily, isAndroidChrome });
      await writeValuePaced(ch, enc.encode(NVS_FILENAME));
      await client.waitReady(8000);
      let offset = 0;
      let chunkIdx = 0;
      while (offset < data.length) {
        const len = Math.min(chunkSize, data.length - offset);
        const chunk = data.slice(offset, offset + len);
        const pkt = new Uint8Array(len + 4);
        pkt.set(chunk);
        const crc = crc32Bytes(chunk);
        const dv = new DataView(pkt.buffer, pkt.byteOffset, pkt.byteLength);
        dv.setUint32(len, crc, true);
        await writeValuePaced(ch, pkt);
        await client.waitReady(8000);
        offset += len;
        chunkIdx++;
        if ((chunkIdx % 8) === 0) dbg.log('uploadBin:progress', { chunkIdx, offset, total: data.length, len });
        const pct = Math.min(95, Math.round((offset / data.length) * 100));
        updateStandaloneProgress(pct);
      }
      updateStandaloneProgress(100);
      if (empty) storage?.set('intentions', 0);
      dbg.log('uploadBin:completed', { total: data.length, chunks: chunkIdx });
    } finally {
      if (standaloneProgressActive) {
        try { globalProgressDone(400); } catch { }
      }
    }
  }

  async function resetSchedule(skipConfirm = false) {
    if (!state.available || state.busy) return;
    const strings = IL();
    if (!skipConfirm && !confirm(strings.confirmReset || 'Reset the intentions schedule on the device?')) return;
    if (!state.entries.length) {
      alert(strings.emptyList || 'No intentions found on the device.');
      return;
    }

    // Normalize schedule fields back to defaults but keep titles/descriptions intact.
    state.entries.forEach((entry, idx) => {
      const nextStart = idx < 12 ? defaultMonthStartEpoch(idx) : 0;
      entry.start = nextStart;
      entry.end = 0;
      entry.set = 0;
      entry.part = 0;
      if (entry.controls?.dateInput) entry.controls.dateInput.value = epochToDateInput(nextStart);
      if (entry.controls?.setSelect) entry.controls.setSelect.value = '0';
      if (entry.controls?.partSelect) entry.controls.partSelect.value = '0';
    });
    state.summary = state.summary || {};
    state.summary.auto = false;
    if (supportsExpiry()) state.summary.hideExpired = false;
    renderTable();
    markDirty();
    const alreadyBusy = state.busy;
    if (!alreadyBusy) setBusy(true);
    try {
      setStatus(() => strings.statusResetting || 'Resetting intentions…');
      if (!await save({ ignoreBusy: true })) return;
      setStatus(() => strings.statusResetDone || strings.statusUpdated || 'Intentions reset.');
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const base = strings.statusResetFailed || 'Intentions reset failed';
        return `${base}: ${errMsg}`;
      });
    } finally {
      if (!alreadyBusy) setBusy(false);
      updateActions();
    }
  }

  async function deleteIntentions() {
    if (!state.available || state.busy) return;
    const strings = IL();
    if (!confirm(strings.confirmDelete || 'Delete all intentions from the device? This cannot be undone.')) return;
    setBusy(true);
    try {
      setStatus(() => strings.statusDeleting || 'Deleting intentions…');
      const blank = buildIntentionsBin({ numIntentions: 0, iS: '', titles: [], descs: [] });
      await uploadIntentionsBin(blank, { empty: true, statusLabel: strings.statusDeleting });
      await writePref('i-cnt', TYPE_U8, u8(0));
      await writePref('i-auto', TYPE_BOOL, u8(0));
      await commitSchedule();
      state.summary = null;
      state.entries = [];
      renderTable();
      clearDirty();
      showEmpty(strings.emptySchedule || 'No intentions stored on the device.');
      setStatus(() => strings.statusDeleteDone || strings.statusUpdated || 'Intentions deleted.');
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const base = strings.statusDeleteFailed || 'Intentions delete failed';
        return `${base}: ${errMsg}`;
      });
    } finally {
      setBusy(false);
      updateActions();
    }
  }

  async function eraseIntentionsPartition() {
    if (!state.available || state.busy) return;
    const strings = IL();
    const confirmMsg = strings.confirmErase || 'Delete the entire intentions partition (schedule and entries)? This cannot be undone.';
    if (!confirm(confirmMsg)) return;
    setBusy(true);
    try {
      setStatus(() => strings.statusErasing || 'Erasing intentions partition…');
      const blank = buildIntentionsBin({ numIntentions: 0, iS: '', titles: [], descs: [] });
      await uploadIntentionsBin(blank, { empty: true, statusLabel: strings.statusErasing });
      await writePref('i-cnt', TYPE_U8, u8(0));
      await writePref('i-auto', TYPE_BOOL, u8(0));
      await commitSchedule();
      // Clear scheduler slots so firmware doesn't retain stale selections.
      for (let idx = 0; idx < ROW_LIMIT; idx++) {
        const id = pad2(idx);
        await writePref(`i${id}s`, TYPE_U32, le32(0));
        await writePref(`i${id}m`, TYPE_U8, u8(0));
        await writePref(`i${id}p`, TYPE_U8, u8(0));
      }
      state.summary = null;
      state.entries = [];
      renderTable();
      clearDirty();
      showEmpty(strings.emptySchedule || 'No intentions stored on the device.');
      await refresh({ silent: true, ignoreBusy: true });
      setStatus(() => strings.statusEraseDone || strings.statusUpdated || 'Intentions partition erased.');
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      setStatus(() => {
        const base = strings.statusEraseFailed || 'Intentions partition erase failed';
        return `${base}: ${errMsg}`;
      });
    } finally {
      setBusy(false);
      updateActions();
    }
  }

  function onConnected() {
    log('onConnected');
    uploadMode = !client.chIntentEntry && client.chIntentionsBin ? 'legacy' : null;
    const available = !!(client.chIntentions && client.chIntentEntry);
    if (!available) {
      setAvailable(false, IL().editorMissing);
      return;
    }
    setAvailable(true);
    state.summary = null;
    state.entries = [];
    state.dirty = false;
    clearDirty();
    resetTable();
  }

  function onDisconnected() {
    if ($('intentionsSaveStatus')) $('intentionsSaveStatus').textContent = '';
    log('onDisconnected');
    clearTimeout(restartTimer);
    $('intentionsDelete').close('cancel');
    restart.close();
    notice = null;
    uploadMode = null;
    editor.receive(null);
    state.summary = null;
    state.entries = [];
    state.dirty = false;
    state.busy = false;
    state.available = false;
    showEmpty(IL().emptyDisconnected);
    if (card) card.classList.add('card-muted');
    updateActions();
    clearDirty();
  }

  selectBtn.addEventListener('click', () => deleteEntry(null));

  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      if (!state.available || !state.entries.length || state.busy || backgrounds?.busy?.()) return;
      if (state.dirty) void save();
      else if (backgrounds?.canRepeat?.()) void backgrounds.repeat();
    });
  }

  // The setting is independent of unsaved date and mystery edits.
  for (const toggle of autoToggles) {
    toggle.addEventListener('change', async () => {
      const summary = state.summary;
      if (!summary || toggle.disabled) return;
      const previous = summary.auto;
      summary.auto = toggle.checked;
      setBusy(true);
      try {
        await writePref('i-auto', TYPE_BOOL, u8(summary.auto ? 1 : 0));
        if (state.summary !== summary) return;
        await commitSchedule();
        if (state.summary !== summary) return;
        const actual = await readSummary();
        if (state.summary !== summary) return;
        if (actual.requireConsent || actual.auto !== summary.auto) throw Error(IL().summaryMissing);
        editor.setAuto(summary.auto);
        setStatus(() => IL().statusUpdated);
      } catch (err) {
        if (state.summary !== summary) return;
        summary.auto = previous;
        setStatus(() => IL().statusSaveFailed + ': ' + (err?.message || err));
      } finally {
        if (state.summary === summary) setBusy(false);
      }
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      downloadIntentions();
    });
  }

  if (restoreInput) {
    restoreInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      await restoreFromFile(file);
    });
  }

  if (restoreBtn) {
    restoreBtn.addEventListener('click', () => {
      if (!state.available) {
        alert(IL().connectFirst || 'Connect to the rosary first.');
        return;
      }
      if (!restoreInput) return;
      openFilePicker(restoreInput);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      resetSchedule();
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener('click', () => {
      deleteIntentions();
    });
  }

  if (eraseBtn) {
    eraseBtn.addEventListener('click', () => {
      eraseIntentionsPartition();
    });
  }

  showEmpty(IL().emptyDisconnected);
  updateActions();

  return {
    onConnected,
    onDisconnected,
    disconnectMessage: () => notice ? tr(notice) : '',
    refresh,
    beforeRefresh,
    onLangChange: () => {
      // Re-render with current language strings without refetching data.
      renderTable();
      updateActions();
    },
    isAvailable: () => state.available,
    packages: editor.packages,
    installPackage: editor.installPackage,
    scheduleIntention,
    plannerPage(page,includeText) {
      if (!state.available || state.busy || !state.summary) return null;
      const {entries,auto,hideExpired,selected}=buildExportPayload();
      const start=page*8;
      return {page,total:entries.length,auto,hideExpired,selected,unsaved:!!state.dirty,
        entries:entries.slice(start,start+8).map(({index,...fields})=>{
          const row=state.entries[index];
          return {slot:index+1,title:row.rawTitle || row.title,...fields,
            ...(includeText?{text:row.desc}: {})};
        })};
    },
    getIntentionsData: async () => {
      if (!state.available || !state.entries.length) return null;
      return buildExportPayload();
    },
    getIntentionsBinData: async () => {
      if (!state.available || !state.entries.length) return null;
      const schedule = state.entries.map((entry) => {
        const startEpoch = entry.start ?? 0;
        const setVal = Number(entry.controls?.setSelect?.value ?? entry.set ?? 0) || 0;
        const partVal = Number(entry.controls?.partSelect?.value ?? entry.part ?? 0) || 0;
        return `${startEpoch}|${setVal}|${partVal}`;
      }).join(',');
      const titles = state.entries.map((entry) => entry.title || '');
      const descs = state.entries.map((entry) => entry.desc || '');
      return buildIntentionsBin({
        numIntentions: state.entries.length,
        iS: titles.join('\n'),
        iSched: schedule,
        titles,
        descs,
      });
    },
    restoreIntentionsData: restoreFromData,
    restoreIntentionsBinData: async (bin) => {
      if (!state.available) {
        alert(IL().connectFirst || 'Connect to the rosary first.');
        return;
      }
      if (state.busy) return;
      const strings = IL();
      const bytes = bin instanceof Uint8Array ? bin : new Uint8Array(bin || []);
      if (!bytes.length) throw new Error(strings.invalidBin || 'Invalid intentions partition file.');
      setBusy(true);
      try {
        setStatus(() => strings.statusRestoring || 'Restoring intentions…');
        await uploadIntentionsBin(bytes, { statusLabel: strings.statusRestoring || 'Restoring intentions…' });
        await refresh({ silent: true, ignoreBusy: true });
        setStatus(() => strings.statusRestoreDone || strings.statusUpdated || 'Intentions restored.');
      } finally {
        setBusy(false);
        updateActions();
      }
    },
    resetIntentionsData: () => resetSchedule(true),
  };
}
