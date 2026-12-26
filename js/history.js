import { deviceStorage } from '../design/storage.js';
import { barScales, themeBars, legendColors, legendItem, prayerLegend, legendIndex, peaceOutline,
  plotColor, plotShades, partSets, stripeColor } from './chart-style.js';
import { initHistoryEditor, HistoryTransport, decodeHistory, dated, deviceWall } from '../design/history-editor.js';
import { i18n } from './i18n.js';
import { historyCounts, rowsInPeriod, yearToDateMysteries } from './history-summary.js';
import { sleep, downloadBlob, globalProgressStart, globalProgressSet, globalProgressDone, progAggregateActive, platformFlags } from './utils.js';

// history.js — BLE history explorer card integration

const $ = (id) => document.getElementById(id);

const dom = {
  card: $('historyCard'),
  title: $('historyTitle'),
  uploadProg: $('histUploadProg'),
  counts: document.querySelectorAll('[data-history-count]'),
  periodCounts: document.querySelectorAll('[data-period-count]'),
  downloadProgress: $('histDownloadProgress'),
  editorProgress: $('heDownloadProgress'),
  backupProgress: $('heBackupProgress'),
  bucketSel: $('histBucketSel'),
  prevBtn: $('histPrevBtn'),
  nextBtn: $('histNextBtn'),
  periodLabel: $('histPeriodLabel'),
  chartCanvas: $('histChart'),
  legendRow1: $('histLegendRow1'),
  legendRow2: $('histLegendRow2'),
  activityTitle: $('histActivityTitle'),
  bucketLabel: $('histBucketLabel'),
};

const FALLBACK_LEGEND_SETS = ['None', 'Joyful', 'Sorrowful', 'Glorious', 'Luminous', 'Chaplet', 'Chaplet of Peace'];
const FALLBACK_LEGEND_ROMAN = ['I', 'II', 'III', 'IV', 'V'];

let legendSets = [...FALLBACK_LEGEND_SETS];
let legendIntentLabel = 'Intention';
let legendRoman = [...FALLBACK_LEGEND_ROMAN];
let historyStrings = null;

const isBluefyClient = !!(platformFlags && platformFlags.isBluefy);

const HISTORY_PROGRESS_DEFAULT = {
  download: 'Downloading history…',
  upload: 'Uploading history…',
};

function historyProgressLabel(kind) {
  if (kind === 'upload') {
    return historyStrings?.progressUpload || HISTORY_PROGRESS_DEFAULT.upload;
  }
  return historyStrings?.progressDownload || HISTORY_PROGRESS_DEFAULT.download;
}
const historyGlobalProgress = {
  active: false,
  label: null,
  max: 0,
};

function historyProgressEnsure(label, max, currentValue = 0) {
  if (progAggregateActive()) return false;
  const safeLabel = label || 'Working…';
  const safeMax = Number(max) > 0 ? Number(max) : 100;
  const safeValue = Math.max(0, Math.min(Number(currentValue) || 0, safeMax));
  if (!historyGlobalProgress.active) {
    try {
      globalProgressStart(safeLabel, safeMax);
      globalProgressSet(safeValue, safeLabel);
      historyGlobalProgress.active = true;
      historyGlobalProgress.label = safeLabel;
      historyGlobalProgress.max = safeMax;
    } catch {
      historyGlobalProgress.active = false;
      historyGlobalProgress.label = null;
      historyGlobalProgress.max = 0;
      return false;
    }
  } else {
    historyGlobalProgress.label = safeLabel;
    if (safeMax > 0 && historyGlobalProgress.max !== safeMax) {
      historyGlobalProgress.max = safeMax;
      try {
        globalProgressStart(historyGlobalProgress.label, safeMax);
        globalProgressSet(safeValue, historyGlobalProgress.label);
      } catch { }
    }
  }
  return true;
}

function historyProgressUpdate(value, label) {
  if (!historyGlobalProgress.active || progAggregateActive()) return;
  const safeLabel = historyGlobalProgress.label || label || 'Working…';
  const safeMax = historyGlobalProgress.max || 100;
  const clamped = Math.max(0, Math.min(Number(value) || 0, safeMax));
  try { globalProgressSet(clamped, safeLabel); } catch { }
}

function historyProgressComplete(defaultLabel) {
  const label = defaultLabel || historyGlobalProgress.label || 'Working…';
  const max = historyGlobalProgress.max || 100;
  if (historyGlobalProgress.active && !progAggregateActive()) {
    try { globalProgressSet(max, historyGlobalProgress.label || label); } catch { }
    try { globalProgressDone(350); } catch { }
  }
  historyGlobalProgress.active = false;
  historyGlobalProgress.label = null;
  historyGlobalProgress.max = 0;
}
let lastSummary = null;

// Dedicated History FS service (separate from wallpaper FS)
const FS_SVC_UUID = '12345678-1234-5678-1234-56789abcf100';
const FS_CTRL_UUID = '12345678-1234-5678-1234-56789abcf101';
const FS_INFO_UUID = '12345678-1234-5678-1234-56789abcf102';
const FS_DATA_UUID = '12345678-1234-5678-1234-56789abcf103';
const FS_STAT_UUID = '12345678-1234-5678-1234-56789abcf104';

const OPC = {
  LIST: 0x70,
  DELETE_LOG: 0x75,
  SET_RTC: 0x7A,
};

let serverRef = null;
let chCtrl = null;
let chInfo = null;
let chData = null;
let chStat = null;

let consentOk = false;
let connected = false;

let infoListener = null;
let dataListener = null;
let statListener = null;

let downloadActive = false;
let downloadTotal = 0;
let downloadSoFar = 0;
let editor;
let transport = null;
let deviceBytes = null;

let uploading = false;
let upTotal = 0;
let upSent = 0;
let historyProgressDelegated = false;
let historyProgressReporter = null;
export function setHistoryProgressDelegated(flag) {
  historyProgressDelegated = !!flag;
}
export function setHistoryProgressReporter(fn) {
  historyProgressReporter = typeof fn === 'function' ? fn : null;
}

const RETRY_MAX = 6;
const RETRY_DELAY_MS = 90;

const PK_NAME = ['NONE', 'JOYFUL', 'LUMINOUS', 'SORROWFUL', 'GLORIOUS', 'DIVINE_MERCY', 'PEACE'];
const PK_NAME_INTL = {
  en: ['None', 'Joyful', 'Luminous', 'Sorrowful', 'Glorious', 'Chaplet', 'Chaplet of Peace'],
  pl: ['Brak', 'Radosne', 'Tajemnice Światła', 'Bolesne', 'Chwalebne', 'Koronka', 'Koronka Pokoju'],
  de: ['Keins', 'Freudenreicher', 'Lichtreicher', 'Schmerzhafter', 'Glorreicher', 'Korone', 'Friedenskorone'],
  fr: ['Aucun', 'Joyeux', 'Lumineux', 'Douloureux', 'Glorieux', 'Chapelet', 'Chapelet de la Paix'],
  es: ['Ninguno', 'Gozosos', 'Luminosos', 'Dolorosos', 'Gloriosos', 'Coronilla', 'Coronilla de la Paz'],
  pt: ['Nenhum', 'Gozosos', 'Luminosos', 'Dolorosos', 'Gloriosos', 'Terço', 'Terço da Paz']
};

let gRows = [];
let histChart = null;
let periodAnchor = null;
let queueChain = Promise.resolve();

function getHistoryStrings() {
  try {
    const lang = (typeof window !== 'undefined' && window.currentLang) || 'en';
    const L = i18n[lang] || i18n.en;
    return L.history || i18n.en.history;
  } catch {
    return i18n.en.history;
  }
}

function enqueue(task) {
  const session = transport;
  const run = queueChain.then(async () => {
    if (!session || session !== transport || !connected || !consentOk) throw Error('Device is not ready.');
    editor.setBusy(true);
    try { return await task(); }
    finally { if (session === transport) editor.setBusy(false); }
  });
  queueChain = run.catch((err) => { log('task failed', err); });
  return run;
}

function log(...args) {
  console.log('[history]', ...args);
}

function showCounts(pills, summary) {
  const labels = (historyStrings || getHistoryStrings()).counts;
  for (const pill of pills) {
    const key = pill.dataset.historyCount ?? pill.dataset.periodCount;
    pill.textContent = summary
      ? (labels[key] ?? legendSets[partSets.indexOf(key)]) + ': ' + summary[key].toLocaleString(document.documentElement.lang)
      : '';
  }
}

const PK_LABEL_CACHE = new Map();

// UI translations provide legendSets in the "display" order:
//   [None, Joyful, Sorrowful, Glorious, Luminous, Chaplet]
// Device/history records use pk values in the "device" order:
//   0 None, 1 Joyful, 2 Luminous, 3 Sorrowful, 4 Glorious, 5 Chaplet
// Map pk -> index within legendSets display order.


function legendSetLabelForPk(sets, pk) {
  if (!Array.isArray(sets)) return null;
  const idx = legendIndex[pk];
  if (typeof idx !== 'number') return null;
  const label = sets[idx];
  return typeof label === 'string' && label ? label : null;
}

function lookupPkLabel(pk) {
  const key = `${historyStrings?.lang || 'fallback'}:${pk}`;
  if (PK_LABEL_CACHE.has(key)) return PK_LABEL_CACHE.get(key);

  let label = null;
  const strings = historyStrings;
  if (strings?.legendSets && Array.isArray(strings.legendSets)) {
    label = legendSetLabelForPk(strings.legendSets, pk);
  } else {
    const lang = strings?.lang;
    if (lang && PK_NAME_INTL[lang] && PK_NAME_INTL[lang][pk]) {
      label = PK_NAME_INTL[lang][pk];
    }
  }
  if (!label) label = PK_NAME[pk] || `PK${pk}`;

  PK_LABEL_CACHE.set(key, label);
  return label;
}

function clearPkLabelCache() {
  PK_LABEL_CACHE.clear();
}

function periodTextFallback(bucket) {
  // Simple, generic labels used only if concrete range cannot be computed
  switch (bucket) {
    case 'week': return 'This week';
    case 'month': return 'This month';
    case 'year': return 'This year';
    default: return 'Today';
  }
}

function updatePeriodLabelDisplay(bucket = dom.bucketSel?.value || 'day') {
  if (!dom.periodLabel) return;
  let txt = periodText(bucket);
  if (!txt || typeof txt !== 'string') {
    txt = periodTextFallback(bucket);
  }
  dom.periodLabel.textContent = txt;
}

function setCardMuted(muted) {
  if (!dom.card) return;
  dom.card.classList.toggle('history-muted', muted);
}

function setControlsEnabled(enabled) {
  editor?.setReady(enabled);
  const ctrls = [
    dom.bucketSel,
    dom.prevBtn,
    dom.nextBtn,
  ];
  ctrls.forEach((el) => {
    if (!el) return;
    el.disabled = !enabled;
  });
  if (dom.bucketSel && !enabled) {
    dom.bucketSel.value = 'week';
    setAnchorToNow('week');
  }
  setCardMuted(!enabled);
}

let badgeTimer;
function updateReadBadges(text = '') {
  clearTimeout(badgeTimer);
  for (const badge of [dom.editorProgress, dom.backupProgress]) {
    badge.hidden = !text;
    badge.lastElementChild.textContent = text;
  }
}

function resetProgress(completed = false) {
  if (completed) {
    // Keep the result visible for short reads, including an empty device file.
    updateReadBadges('100 % · ' + downloadTotal + ' B');
    // Keep the confirmation buttons in place until the dialog closes.
    badgeTimer = setTimeout(() => { dom.editorProgress.hidden = true; }, 3000);
  } else {
    updateReadBadges();
  }
  downloadActive = false;
  downloadTotal = 0;
  downloadSoFar = 0;
  if (dom.downloadProgress) {
    dom.downloadProgress.style.display = 'none';
    dom.downloadProgress.textContent = '';
  }
  historyProgressComplete(historyProgressLabel('download'));
}

function showProgress() {
  if (!dom.downloadProgress) return;
  if (!downloadActive) {
    dom.downloadProgress.style.display = 'none';
    return;
  }
  const label = historyProgressLabel('download');
  dom.downloadProgress.style.display = 'inline-flex';
  const soFar = downloadTotal > 0 ? Math.min(downloadSoFar, downloadTotal) : downloadSoFar;
  if (downloadTotal > 0) {
    const pct = Math.min(100, Math.floor((soFar * 100) / downloadTotal));
    updateReadBadges(`${pct} % · ${soFar} / ${downloadTotal} B`);
    dom.downloadProgress.textContent = `${label} ${soFar}/${downloadTotal} B (${pct}%)`;
    if (historyProgressDelegated && historyProgressReporter) {
      historyProgressReporter(pct);
    } else if (historyProgressEnsure(label, downloadTotal, soFar)) {
      historyProgressUpdate(soFar, label);
    }
  } else {
    updateReadBadges(`0 % · ${soFar} B`);
    dom.downloadProgress.textContent = `${label} ${soFar} B`;
    if (!(historyProgressDelegated && historyProgressReporter)) {
      const fallbackPct = downloadSoFar ? Math.min(95, 15 + Math.floor((Math.min(downloadSoFar, 65536) * 70) / 65536)) : 5;
      if (historyProgressEnsure(label, 100, fallbackPct)) {
        historyProgressUpdate(fallbackPct, label);
      }
    }
  }
}

function resetUploadProgress() {
  uploading = false;
  upTotal = 0;
  upSent = 0;
  if (dom.uploadProg) {
    dom.uploadProg.style.display = 'none';
    dom.uploadProg.textContent = '';
  }
  historyProgressComplete(historyProgressLabel('upload'));
}

function showUploadProgress() {
  if (!dom.uploadProg) return;
  if (!uploading) {
    dom.uploadProg.style.display = 'none';
    return;
  }
  dom.uploadProg.style.display = 'inline-flex';
  const label = historyProgressLabel('upload');
  const pct = upTotal ? Math.min(100, Math.floor((upSent * 100) / upTotal)) : 0;
  if (upTotal) {
    dom.uploadProg.textContent = `${label} ${upSent}/${upTotal} B (${pct}%)`;
    if (historyProgressEnsure(label, upTotal, upSent)) {
      historyProgressUpdate(upSent, label);
    }
  } else {
    dom.uploadProg.textContent = `${label} ${upSent} B`;
    const fallbackPct = upSent ? Math.min(95, 20 + Math.floor((Math.min(upSent, 65536) * 70) / 65536)) : 5;
    if (historyProgressEnsure(label, 100, fallbackPct)) {
      historyProgressUpdate(fallbackPct, label);
    }
  }
}

function formatRtcNowForDevice() {
  const now = deviceWall(new Date());
  const month = now.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const day = String(now.getUTCDate()).padStart(2, '0');
  const year = now.getUTCFullYear();

  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');

  return { date: `${month} ${day} ${year}`, time: `${hh}:${mm}:${ss}` };
}

function isGattBusy(err) {
  if (!err) return false;
  return String(err).includes('GATT operation already in progress');
}

async function writeCtrl(value, label = 'cmd') {
  const ctrl = chCtrl;
  for (let attempt = 0; attempt < RETRY_MAX; attempt++) {
    try {
      if (!ctrl || ctrl !== chCtrl || !consentOk) throw Error('Device disconnected.');
      await ctrl.writeValue(value);
      return;
    } catch (err) {
      if (isGattBusy(err) && attempt < RETRY_MAX - 1) {
        await sleep(RETRY_DELAY_MS * (attempt + 1));
        continue;
      }
      log(`${label} failed`, err);
      throw err;
    }
  }
}

async function setRtcNow() {
  const { date, time } = formatRtcNowForDevice();
  const encDate = new TextEncoder().encode(date);
  const encTime = new TextEncoder().encode(time);

  const pkt = new Uint8Array(1 + 1 + encDate.length + 1 + encTime.length);
  let o = 0;
  pkt[o++] = OPC.SET_RTC;
  pkt[o++] = encDate.length;
  pkt.set(encDate, o); o += encDate.length;
  pkt[o++] = encTime.length;
  pkt.set(encTime, o);

  log('SET_RTC', date, time);
  await transport.confirm(pkt);
}

async function doList() {
  await writeCtrl(Uint8Array.of(OPC.LIST), 'LIST');
}

function capacity() {
  return deviceStorage?.historyCapacity ?? 0x40000;
}

function cacheDevice(bytes) {
  deviceBytes = bytes;
  deviceStorage?.set('history', bytes?.length ?? null);
  editor.receive(bytes);
  updateChart(bytes ? decodeHistory(bytes) : null);
}

async function openAndRead() {
  const session = transport;
  let completed = false;
  downloadActive = true;
  showProgress();
  try {
    const bytes = await session.read(capacity(), isBluefyClient, (sent, total) => {
      if (session !== transport || !consentOk) return;
      downloadTotal = total;
      downloadSoFar = sent;
      showProgress();
    });
    if (session !== transport || !consentOk) throw Error('Device disconnected.');
    cacheDevice(bytes);
    completed = true;
  } catch (error) {
    if (session === transport) {
      cacheDevice(null);
      editor.report('History download rejected');
    }
    throw error;
  } finally {
    if (session === transport) resetProgress(completed);
  }
}

export function historyPage(page) {
  if (!deviceBytes || !connected || !consentOk || uploading || downloadActive) return null;
  const rows=decodeHistory(deviceBytes);
  const start=page*100;
  return {page,total:rows.length,records:rows.slice(start,start+100).map(({ts,pk,dec,intent,noDate})=>
    ({ts,pk,dec,intent,noDate}))};
}

export function currentYearMysteries() {
  if (!deviceBytes || !connected || !consentOk || uploading || downloadActive) return null;
  const now = new Date();
  return yearToDateMysteries(gRows, deviceWall(now).getUTCFullYear(), now.getTime());
}

export async function getHistoryData() {
  // Unified backup must never silently substitute a local draft.
  if (!deviceBytes || !connected || !consentOk || uploading) throw Error('History not loaded');
  return new Blob([deviceBytes], {type:'application/octet-stream'});
}

export function restoreHistoryData(data) {
  return enqueue(async () => {
    const session = transport;
    if (!data.length || data.length % 5) throw Error('Expected complete five-byte history records.');
    if (data.length > capacity()) throw Error('History file is too large.');
    updateReadBadges();
    uploading = true;
    upTotal = data.length;
    showUploadProgress();
    try {
      await session.restore(data, capacity(), chCtrl.maxValueLength || 20, (sent) => {
        upSent = sent;
        showUploadProgress();
      });
      if (session !== transport || !consentOk) throw Error('Device disconnected.');
      cacheDevice(data);
    } catch (error) {
      // The firmware may already have truncated the file. Require a fresh read.
      if (session === transport) cacheDevice(null);
      throw error;
    } finally {
      if (session === transport) resetUploadProgress();
    }
  });
}

export function resetHistoryData() {
  return enqueue(async () => {
    const session = transport;
    updateReadBadges();
    await session.confirm(Uint8Array.of(OPC.DELETE_LOG));
    if (session !== transport || !consentOk) throw Error('Device disconnected.');
    cacheDevice(new Uint8Array());
  });
}

const MONTH_SHORT_DEFAULT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK_DOW_DEFAULT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
let MONTH_SHORT = [...MONTH_SHORT_DEFAULT];
let WEEK_DOW = [...WEEK_DOW_DEFAULT];

function startOfTodayUTC() {
  const now = deviceWall(new Date());
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
}

function startOfFirmwareWeekUTC(d) {
  const dt = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
  const dow = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt;
}

function startOfMonthUTC(d) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
function startOfYearUTC(d) { return new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); }

function fixedLabels(mode) {
  if (mode === 'day') return Array.from({ length: 24 }, (_, h) => historyFormat & 1 ? (h%12 || 12)+(h<12?' AM':' PM') : String(h).padStart(2, '0'));
  if (mode === 'week') return WEEK_DOW.slice();
  if (mode === 'month') return Array.from({ length: 31 }, (_, d) => String(d + 1));
  if (mode === 'year') return MONTH_SHORT.slice();
  return [];
}

function setAnchorToNow(mode) {
  const now = deviceWall(new Date());
  if (mode === 'day') periodAnchor = startOfTodayUTC();
  else if (mode === 'week') periodAnchor = startOfFirmwareWeekUTC(now);
  else if (mode === 'month') periodAnchor = startOfMonthUTC(now);
  else if (mode === 'year') periodAnchor = startOfYearUTC(now);
  else periodAnchor = startOfTodayUTC();
}

function shiftAnchor(mode, dir) {
  if (!periodAnchor) return;
  if (mode === 'day') {
    periodAnchor = new Date(periodAnchor.getTime() + dir * 24 * 3600 * 1000);
  } else if (mode === 'week') {
    periodAnchor = new Date(periodAnchor.getTime() + dir * 7 * 24 * 3600 * 1000);
  } else if (mode === 'month') {
    const y = periodAnchor.getUTCFullYear();
    const m = periodAnchor.getUTCMonth();
    periodAnchor = new Date(Date.UTC(y, m + dir, 1));
  } else if (mode === 'year') {
    const y = periodAnchor.getUTCFullYear();
    periodAnchor = new Date(Date.UTC(y + dir, 0, 1));
  }
}

function getPeriodBounds(mode) {
  if (mode === 'day') {
    const s = new Date(Date.UTC(periodAnchor.getUTCFullYear(), periodAnchor.getUTCMonth(), periodAnchor.getUTCDate()));
    const e = new Date(s.getTime() + 24 * 3600 * 1000);
    return { start: s, end: e };
  }
  if (mode === 'week') {
    const s = startOfFirmwareWeekUTC(periodAnchor);
    const e = new Date(s.getTime() + 7 * 24 * 3600 * 1000);
    return { start: s, end: e };
  }
  if (mode === 'month') {
    const s = new Date(Date.UTC(periodAnchor.getUTCFullYear(), periodAnchor.getUTCMonth(), 1));
    const e = new Date(Date.UTC(periodAnchor.getUTCFullYear(), periodAnchor.getUTCMonth() + 1, 1));
    return { start: s, end: e };
  }
  if (mode === 'year') {
    const s = new Date(Date.UTC(periodAnchor.getUTCFullYear(), 0, 1));
    const e = new Date(Date.UTC(periodAnchor.getUTCFullYear() + 1, 0, 1));
    return { start: s, end: e };
  }
  return { start: startOfTodayUTC(), end: new Date() };
}

let historyFormat;
export function setHistoryFormat(fmt) {
  if (historyFormat === fmt) return;
  historyFormat = fmt;
  if (histChart) renderChart();
}

function fmtYMD(d) {
  if (Number.isInteger(historyFormat)) {
    const day = String(d.getUTCDate()).padStart(2,'0'), month = String(d.getUTCMonth()+1).padStart(2,'0');
    return (historyFormat & 2 ? month+'/'+day+'/' : day+'.'+month+'.') + d.getUTCFullYear();
  }
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function periodText(mode) {
  const H = getHistoryStrings();
  if (mode === 'day') return fmtYMD(periodAnchor);
  if (mode === 'week') {
    const { start, end } = getPeriodBounds('week');
    const sTxt = fmtYMD(start);
    const eTxt = fmtYMD(new Date(end.getTime() - 1));
    const label = H?.periodWeekLabel || H?.bucketOptions?.week || 'Week';
    return `${label}: ${sTxt} – ${eTxt}`;
  }
  if (mode === 'month') {
    const y = periodAnchor.getUTCFullYear();
    const m = MONTH_SHORT[periodAnchor.getUTCMonth()];
    return `${m} ${y}`;
  }
  if (mode === 'year') return String(periodAnchor.getUTCFullYear());
  return '';
}

function binIndexForDate(d, mode, periodStart) {
  if (mode === 'day') {
    const sameDay = d.getUTCFullYear() === periodStart.getUTCFullYear()
      && d.getUTCMonth() === periodStart.getUTCMonth()
      && d.getUTCDate() === periodStart.getUTCDate();
    return sameDay ? d.getUTCHours() : -1;
  }
  if (mode === 'week') {
    const diffMs = d - periodStart;
    if (diffMs < 0 || diffMs >= 7 * 24 * 3600 * 1000) return -1;
    return Math.floor(diffMs / (24 * 3600 * 1000));
  }
  if (mode === 'month') {
    const sameMonth = d.getUTCFullYear() === periodStart.getUTCFullYear()
      && d.getUTCMonth() === periodStart.getUTCMonth();
    return sameMonth ? (d.getUTCDate() - 1) : -1;
  }
  if (mode === 'year') {
    const sameYear = d.getUTCFullYear() === periodStart.getUTCFullYear();
    return sameYear ? d.getUTCMonth() : -1;
  }
  return -1;
}

function buildFirmwareHistoryStackOrder() {
  const items = [{ pk: 6, part: 1, isIntent: false }, { pk: 5, part: 1, isIntent: false }];
  for (let segment = 24; segment >= 0; segment--) {
    items.push({
      pk: Math.floor(segment / 5),
      part: (segment % 5) + 1,
      isIntent: false,
    });
  }
  items.push({ pk: 6, part: 1, isIntent: true }, { pk: 5, part: 1, isIntent: true });
  for (let segment = 24; segment >= 0; segment--) {
    items.push({
      pk: Math.floor(segment / 5),
      part: (segment % 5) + 1,
      isIntent: true,
    });
  }
  return items;
}

const FIRMWARE_HISTORY_STACK_ORDER = buildFirmwareHistoryStackOrder();

function buildDatasetsFixed(mode) {
  const { start: startUTC, end: endUTC } = getPeriodBounds(mode);
  const labels = fixedLabels(mode);
  const L = labels.length;
  const datasets = [];

  log('buildDatasetsFixed: inputs', { mode, records: gRows.length, startUTC, endUTC });

  const selected = rowsInPeriod(gRows, startUTC, endUTC);
  showCounts(dom.periodCounts, lastSummary && historyCounts(selected));
  const bins = selected.map(row => binIndexForDate(row.date, mode, startUTC));

  for (const item of FIRMWARE_HISTORY_STACK_ORDER) {
    const { pk, part, isIntent } = item;
    const data = new Array(L).fill(0);

    for (let i = 0; i < selected.length; i++) {
      const r = selected[i];
      const bin = bins[i];
      if (bin < 0 || bin >= L) continue;

      const rowIsPeace = r.pk === 6 && r.dec === 0;
      const rowIsChaplet = !rowIsPeace && r.dec === 0;
      if (pk === 6) {
        if (!rowIsPeace) continue;
      } else if (pk === 5) {
        if (!rowIsChaplet) continue;
      } else {
        if (rowIsPeace || rowIsChaplet || (r.pk >= 5 ? 0 : r.pk) !== pk || r.dec !== part) continue;
      }
      if (!!r.intent !== isIntent) continue;

      const weight = pk >= 5 ? 1 : 0.2;
      data[bin] += weight;
    }

    const base = plotColor(pk, part);
    const isPeace = pk === 6;
    const stripe = (window.pattern && window.pattern.draw)
      ? window.pattern.draw('diagonal', base, stripeColor, 6)
      : base;
    const label = `${lookupPkLabel(pk)}${pk >= 5 ? '' : (' ' + part)}`;

    datasets.push({
      label: isIntent ? `${label} (${legendIntentLabel})` : label,
      data,
      backgroundColor: isIntent ? stripe : base,
      borderColor: isPeace ? peaceOutline : 'transparent',
      borderWidth: isPeace ? 1 : 0,
      borderSkipped: isPeace ? false : 'start',
      maxBarThickness: 54,
      stack: 'all',
      meta: { pk, part, isIntent, baseColor: base }
    });

    if (data.some(Boolean)) {
      log('buildDatasetsFixed: dataset populated', { pk, part, isIntent, data });
    }
  }

  return { labels, datasets };
}

function renderChart() {
  if (!dom.chartCanvas || !window.Chart) return;
  const bucket = dom.bucketSel?.value || 'day';
  const { labels, datasets } = buildDatasetsFixed(bucket);
  log('renderChart: datasets built', { bucket, labels: labels.length, ds: datasets.length, first: datasets[0]?.data });

  const ctx = dom.chartCanvas.getContext('2d');
  if (!ctx) return;

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: barScales(),
    // Both ends of every stacked segment start on the zero line. Keep columns fixed.
    animations: {
      numbers: {
        properties: ['y', 'base'],
        from: context => context.chart.scales.y.getBasePixel(),
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700,
        easing: 'easeOutCubic'
      }
    }
  };

  updatePeriodLabelDisplay(bucket);

  if (!histChart) {
    log('renderChart: creating chart instance');
    histChart = new Chart(ctx, { type: 'bar', data: { labels, datasets }, options });
  } else {
    histChart.stop();
    histChart.data.labels = labels;
    histChart.data.datasets = datasets;
    histChart.update();
    log('renderChart: chart updated');
  }
}

function renderLegend() {
  for (const [prayers, parts] of [
    [dom.legendRow1, dom.legendRow2],
    [$('hePrayerLegend'), $('hePartLegend')],
  ]) {
    if (!prayers || !parts) continue;
    prayerLegend(prayers, legendSets);
    prayers.append(legendItem('#edf2f7', legendIntentLabel, true));
    parts.replaceChildren(...plotShades.none.map((color, i) => legendItem(color, legendRoman[i])));
  }
}

// History always shows device data, independently of local editor drafts.
function updateChart(entries) {
  gRows = (entries ?? []).filter(dated).map(row => ({
    ...row, date: deviceWall(new Date(row.ts * 1000))
  }));
  lastSummary = entries && { nrec: entries.length };
  showCounts(dom.counts, lastSummary);
  renderChart();
}

function onInfo(ev, storage) {
  for (const line of new TextDecoder().decode(ev.target.value).split('\n')) {
    if (!line.trim()) continue;
    try {
      const obj = JSON.parse(line);
      if (obj.name === 'history.bin' && Number.isSafeInteger(obj.size)) {
        storage?.set('history', obj.size);
      }
    } catch { /* Older firmware also sends plain text. */ }
  }
}


function wireUi() {
  const tones = {
    nrec: 'var(--sr-blue)',
    ...Object.fromEntries(partSets.map((key, i) => [key, legendColors[i]])),
    chaplets: legendColors[5],
    peaceRosaries: legendColors[6],
    intentions: 'var(--sr-muted)',
  };
  for (const pill of dom.periodCounts) {
    pill.style.setProperty('--tone', tones[pill.dataset.periodCount]);
    if (pill.dataset.periodCount === 'intentions') pill.style.setProperty('--stripe', stripeColor);
  }
  document.addEventListener('sr-section', event => {
    if (event.detail !== 'historyTitle' || !histChart) return;
    // The chart can be populated while the card is hidden and has no height.
    requestAnimationFrame(() => {
      if (!dom.chartCanvas.clientHeight) return;
      histChart.stop();
      histChart.resize();
      histChart.update();
    });
  });
  dom.bucketSel?.addEventListener('change', () => {
    setAnchorToNow(dom.bucketSel.value);
    renderChart();
  });
  dom.prevBtn?.addEventListener('click', () => {
    const mode = dom.bucketSel?.value || 'day';
    shiftAnchor(mode, -1);
    renderChart();
  });
  dom.nextBtn?.addEventListener('click', () => {
    const mode = dom.bucketSel?.value || 'day';
    shiftAnchor(mode, +1);
    renderChart();
  });
}

function bootDefaults() {
  resetProgress();
  resetUploadProgress();
  lastSummary = null;
  showCounts(dom.counts, lastSummary);
  if (dom.bucketSel) dom.bucketSel.value = 'day';
  periodAnchor = startOfTodayUTC();
  renderLegend();
}

async function cleanupCharacteristics() {
  try { chInfo?.removeEventListener('characteristicvaluechanged', infoListener); } catch { }
  try { chData?.removeEventListener('characteristicvaluechanged', dataListener); } catch { }
  try { chStat?.removeEventListener('characteristicvaluechanged', statListener); } catch { }
  for (const channel of [chInfo, chData, chStat]) {
    try { await channel?.stopNotifications(); } catch { /* Already disconnected. */ }
  }
}

export function initHistory() {
  wireUi();
  bootDefaults();
  editor = initHistoryEditor({
    download: downloadBlob,
    readDevice: () => enqueue(async () => {
      await openAndRead();
      return getHistoryData();
    }),
    restore: restoreHistoryData,
    clock: () => enqueue(setRtcNow),
    refresh: refreshHistory,
    clear: resetHistoryData,
  });
  setControlsEnabled(false);
}

export function applyHistoryI18n(dict) {
  if (!dict) return;
  historyStrings = { ...dict };
  clearPkLabelCache();
  if (dom.title && dict.title) dom.title.textContent = dict.title;
  if (dom.activityTitle && dict.activity) dom.activityTitle.textContent = dict.activity;
  if (dom.bucketLabel && dict.bucket) dom.bucketLabel.textContent = dict.bucket;
  //if (dom.prevBtn && dict.prev) dom.prevBtn.textContent = dict.prev;
  //if (dom.nextBtn && dict.next) dom.nextBtn.textContent = dict.next;
  if (dom.bucketSel && dict.bucketOptions) {
    const opts = dom.bucketSel.options;
    if (opts && opts.length >= 4) {
      if (dict.bucketOptions.day) opts[0].textContent = dict.bucketOptions.day;
      if (dict.bucketOptions.week) opts[1].textContent = dict.bucketOptions.week;
      if (dict.bucketOptions.month) opts[2].textContent = dict.bucketOptions.month;
      if (dict.bucketOptions.year) opts[3].textContent = dict.bucketOptions.year;
    }
  }
  if (Array.isArray(dict.legendSets) && dict.legendSets.length >= 7) {
    legendSets = dict.legendSets.slice();
  }
  if (dict.legendIntent) legendIntentLabel = dict.legendIntent;
  if (Array.isArray(dict.legendRoman) && dict.legendRoman.length >= 5) {
    legendRoman = dict.legendRoman.slice();
  }
  // --- NEW: calendar labels override (month + weekday) ---
  // Accept either dict.calendar.monthShort/weekDow OR dict.monthShort/weekDow
  const cal = dict.calendar || dict;
  if (Array.isArray(cal?.monthShort) && cal.monthShort.length === 12) {
    MONTH_SHORT = cal.monthShort.slice();
  } else {
    MONTH_SHORT = [...MONTH_SHORT_DEFAULT];
  }
  if (Array.isArray(cal?.weekDow) && cal.weekDow.length === 7) {
    WEEK_DOW = cal.weekDow.slice();
  } else {
    WEEK_DOW = [...WEEK_DOW_DEFAULT];
  }
  // ---
  updatePeriodLabelDisplay();
  showCounts(dom.counts, lastSummary);
  renderLegend();
  if (histChart) {
    renderChart();
  }
}

export function setHistoryConsent(ok) {
  consentOk = !!ok;
  setControlsEnabled(connected && consentOk);
}

export function primeHistoryServer(server) {
  serverRef = server;
}

export async function attachHistoryFS(server, { autoFetch = true } = {}) {
  serverRef = server;

  try {
    log('attachHistoryFS: acquiring history service');
    const svc = await server.getPrimaryService(FS_SVC_UUID);
    chCtrl = await svc.getCharacteristic(FS_CTRL_UUID); log('attachHistoryFS: CTRL ready');
    chInfo = await svc.getCharacteristic(FS_INFO_UUID); log('attachHistoryFS: INFO ready');
    chData = await svc.getCharacteristic(FS_DATA_UUID); log('attachHistoryFS: DATA ready');
    chStat = await svc.getCharacteristic(FS_STAT_UUID); log('attachHistoryFS: STAT ready');

    const storage = deviceStorage;
    infoListener = (ev) => onInfo(ev, storage);
    const ctrl = chCtrl;
    const session = new HistoryTransport(packet => {
      if (transport !== session || !consentOk) throw Error('Device disconnected.');
      return ctrl.writeValue(packet);
    });
    dataListener = ev => session.data(ev.target.value);
    statListener = ev => session.status(ev.target.value);

    const safeStart = async (char, name) => {
      const attempts = 2;
      for (let i = 0; i < attempts; i++) {
        try {
          await char.startNotifications();
          log(`attachHistoryFS: ${name} notifications started${i ? ' (retry)' : ''}`);
          await sleep(120);
          return;
        } catch (err) {
          const msg = err?.message || err;
          console.warn(`[history] ${name} startNotifications attempt ${i + 1} failed`, msg);
          if (i === attempts - 1) throw err;
          await sleep(180);
        }
      }
    };

    await safeStart(chInfo, 'INFO');
    await safeStart(chData, 'DATA');
    await safeStart(chStat, 'STAT');

    chInfo.addEventListener('characteristicvaluechanged', infoListener);
    chData.addEventListener('characteristicvaluechanged', dataListener);
    chStat.addEventListener('characteristicvaluechanged', statListener);

    if (server !== serverRef || !consentOk) throw Error('Device disconnected.');
    transport = session;
    connected = true;
    setControlsEnabled(consentOk && connected);
    log('attachHistoryFS: notifications started; consentOk=', consentOk);

    if (autoFetch) refreshHistory().catch(error => console.warn('Auto history fetch failed', error));
    enqueue(setRtcNow).catch(error => console.warn('RTC sync failed', error));

  } catch (e) {
    log('attachHistoryFS: failed', e);
    connected = false;
    setControlsEnabled(false);
    await cleanupCharacteristics();
    chCtrl = chInfo = chData = chStat = null;
    throw e;
  }
}

export function applyHistoryTheme(mode) {
  themeBars(histChart, mode);
}

export async function resetHistory() {
  transport?.close();
  transport = null;
  const cleanup = cleanupCharacteristics();
  serverRef = null;
  chCtrl = chInfo = chData = chStat = null;
  connected = false;
  consentOk = false;
  queueChain = Promise.resolve();
  resetProgress();
  resetUploadProgress();
  setControlsEnabled(false);
  editor?.setBusy(false);
  if (editor) cacheDevice(null);
  await cleanup;
}

export function onHistoryDisconnected() {
  resetHistory().catch(() => { });
}

export function refreshHistory() {
  if (!connected || !consentOk) return Promise.resolve();
  log('refreshHistory: queued');
  return enqueue(async () => {
    log('refreshHistory: running');
    const session = transport;
    editor.report('');
    await doList();
    if (session !== transport || !consentOk) throw Error('Device disconnected.');
    await openAndRead();
    log('refreshHistory: done');
  });
}
