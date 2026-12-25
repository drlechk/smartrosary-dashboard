import { isPercent } from './brightness.js';
import { lastMysteryColor } from '../design/history-colors.js';
import { $, u8ToStr, safeNum, supportsAudioSettings } from './utils.js';
import { setChartLabels, updateAverages, updateDonut, updateParts, applyChartTheme, mysterySetBreakdown } from './charts.js';
import { applyWallpaperI18n, setWallpaperLang, setWallpaperHardwareId } from './wallpaper.js';
import { applyHistoryI18n, applyHistoryTheme, setHistoryFormat } from './history.js';
import { i18n, formatLabels } from './i18n.js';
import { feedbackKind, validFormat, formatStamp } from './display-format.js';
import { breakingChangesApply, isUpdateAvailable } from './firmware-update.js';

let lang = 'pl';
try { if (typeof window !== 'undefined') window.currentLang = lang; } catch { }
let lastStats = null;
let lastSettings = null;
let lastDeviceStatus = null;
let lastRssi = null;
let lastStatusKey = null; // i18n key of last status (if set via key)
let lastStatusResolver = null;
let fwUpdateState = null; // { currentVersion, latestVersion, installerUrl, releaseMessage, breakingChanges }

const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
const setTxt = (id, value) => { const el = $(id); if (el) el.textContent = value; };

function applyFeedbackLabels(settings = lastSettings, labels = i18n[lang] || i18n.en) {
  const isAudioFeedback = supportsAudioSettings(settings)
    && settings?.feedbackMode === 'audio';
  setTxt('lblHaptic', isAudioFeedback
    ? (labels.lblAudioFeedback || i18n.en.lblAudioFeedback || 'Bell feedback')
    : labels.lblHaptic);
  setTxt('descHaptic', isAudioFeedback
    ? (labels.descAudioFeedback || i18n.en.descAudioFeedback || 'Bell tone on key/bead events.')
    : labels.descHaptic);
  setTxt('lblAudioFeedbackVolume',
    labels.lblAudioFeedbackVolume || i18n.en.lblAudioFeedbackVolume || 'Bell volume');
}

function normalizeSettingsStruct(settings) {
  if (!isPlainObject(settings)) return settings;
  const myst = settings.mystery;
  if (isPlainObject(myst)) {
    if (myst.sel != null && myst.selection == null) myst.selection = myst.sel;
    if (myst.selection != null) myst.sel = myst.selection;

    if (myst.iSel != null && myst.intentionSelected == null) myst.intentionSelected = !!myst.iSel;
    if (myst.intentionSelected != null) myst.iSel = !!myst.intentionSelected;
  }
  return settings;
}

function mergeSettings(base, patch) {
  patch = normalizeSettingsStruct(patch);
  if (!isPlainObject(patch)) return patch ?? base ?? null;
  const target = isPlainObject(base) ? { ...base } : {};
  for (const [key, val] of Object.entries(patch)) {
    target[key] = isPlainObject(val)
      ? mergeSettings(target[key], val)
      : val;
  }
  return normalizeSettingsStruct(target);
}

function cacheSettings(patch) {
  if (!patch) return lastSettings;
  if (patch.hardwareId && (patch.hardwareId !== lastSettings?.hardwareId ||
      patch.device !== lastSettings?.device || patch.fwVersion !== lastSettings?.fwVersion)) lastSettings = null;
  lastSettings = mergeSettings(lastSettings, patch);
  if (patch.hardwareId && !validFormat(patch.fmt)) delete lastSettings.fmt;
  const hw = lastSettings?.hardwareId || lastSettings?.hwType || lastSettings?.hardware || '';
  if (hw) void setWallpaperHardwareId(hw);
  return lastSettings;
}

export function getLang() { return lang; }
export function setLang(v) {
  lang = v;
  if (typeof document !== "undefined" && document.documentElement) document.documentElement.lang = lang;
  try { if (typeof window !== 'undefined') window.currentLang = v; } catch { }
  applyI18n();
}

// Status helpers so status can re-localize on language change
export function setStatusKey(key, fallback) {
  lastStatusKey = key || null;
  lastStatusResolver = null;
  const L = i18n[lang] || i18n.en;
  const msg = (key && L[key]) ? L[key] : (fallback ?? key ?? '');
  const el = $('status'); if (el) el.textContent = msg;
}
export function setStatusText(text, resolver) {
  lastStatusKey = null;
  lastStatusResolver = typeof resolver === 'function' ? resolver : null;
  const el = $('status'); if (el) el.textContent = text ?? '';
}

function renderFwUpdateBanner() {
  const banner = document.getElementById('fwUpdateBanner');
  if (!banner) return;

  if (!fwUpdateState?.currentVersion || !fwUpdateState?.latestVersion || !fwUpdateState?.installerUrl) {
    banner.hidden = true;
    return;
  }

  if (!isUpdateAvailable(fwUpdateState.currentVersion, fwUpdateState.latestVersion)) {
    banner.hidden = true;
    return;
  }

  const L = i18n[lang] || i18n.en;
  const textEl = document.getElementById('fwUpdateText');
  const linkEl = document.getElementById('fwUpdateLink');
  const current = fwUpdateState.currentVersion;
  const latest = fwUpdateState.latestVersion;

  const msg = typeof L.fwUpdateAvailable === 'function'
    ? L.fwUpdateAvailable({ current, latest })
    : (L.fwUpdateAvailable || `Firmware update available: ${current} → ${latest}`);

  if (textEl) textEl.textContent = msg;
  if (linkEl) {
    linkEl.href = fwUpdateState.installerUrl;
    linkEl.textContent = L.fwUpdateOpenInstaller || 'Open installer';
    linkEl.title = L.fwUpdateOpenInstaller || 'Open installer';
  }

  const msgEl = document.getElementById('fwUpdateMessage');
  if (msgEl) {
    const messages = [];
    if (fwUpdateState.breakingChanges && breakingChangesApply(fwUpdateState.breakingChanges, current)) {
      const breaking = fwUpdateState.breakingChanges.messages || fwUpdateState.breakingChanges;
      const bm = breaking[lang] || breaking['en'];
      if (bm) messages.push(bm);
    }
    if (fwUpdateState.releaseMessage) {
      const rm = fwUpdateState.releaseMessage[lang] || fwUpdateState.releaseMessage['en'];
      if (rm) messages.push(rm);
    }
    if (messages.length) {
      msgEl.textContent = messages.join('\n\n');
      msgEl.style.display = 'block';
    } else {
      msgEl.style.display = 'none';
    }
  }

  banner.hidden = false;
}

export function setFwUpdateBanner({ currentVersion, latestVersion, installerUrl, releaseMessage, breakingChanges }) {
  fwUpdateState = { currentVersion, latestVersion, installerUrl, releaseMessage, breakingChanges };
  renderFwUpdateBanner();
}

export function clearFwUpdateBanner() {
  fwUpdateState = null;
  renderFwUpdateBanner();
}

// Pages timestamps index.html on publication. Some browsers substitute the
// current time for document.lastModified if the server sends no timestamp.
let deployment;
function showDeployment() {
  const targets = [$('splashDeployInfo'), $('deployInfo')].filter(Boolean);
  if (!targets.length || !/^https?:/.test(document.location?.protocol || '')) return;
  deployment ??= fetch(document.location.href, {method:'HEAD', cache:'no-cache'})
    .then(response => response.ok ? Date.parse(response.headers.get('Last-Modified')) : NaN)
    .catch(() => NaN);
  deployment.then(stamp => {
    if (!Number.isFinite(stamp)) return;
    const date = new Date(stamp);
    const formatted = new Intl.DateTimeFormat(lang, {
      dateStyle:'medium', timeStyle:'short'
    }).format(date);
    for (const target of targets) {
      const time = document.createElement('time');
      time.dateTime = date.toISOString();
      time.textContent = formatted;
      target.replaceChildren((i18n[lang] || i18n.en).lastDeploy + ' · ', time);
      target.hidden = false;
    }
  });
}

export function applyI18n() {
  const L = i18n[lang] || i18n.en;

  setTxt('titleTxt', L.title.replace(/^Smart\s*Rosary\s*[·—-]\s*/i, ''));
  setTxt('connectBtn', $('connectBtn')?.dataset.connected === 'true' ? L.disconnect : L.connect);
  setTxt('refreshBtn', L.refresh);
  setTxt('resetBtn', L.reset);
  setTxt('backupBtn', L.backup);
  setTxt('restoreBtn', L.restore);

  showDeployment();

  // Unified Backup
  if (L.unified) {
    setTxt('backupAllBtn', L.unified.backupAll);
    setTxt('restoreAllBtn', L.unified.restoreAll);
    setTxt('resetAllBtn', L.unified.resetAll);
  }
  // Update status: if we have a tracked last key, re-localize it.
  // Otherwise, if status is empty or shows a default from another language, set localized default.
  const statusEl = $('status');
  if (statusEl && lastStatusResolver) {
    try {
      statusEl.textContent = lastStatusResolver() ?? '';
    } catch {
      statusEl.textContent = '';
      lastStatusResolver = null;
    }
  }
  if (!lastStatusResolver && lastStatusKey && (i18n[lang]?.[lastStatusKey] != null)) {
    statusEl.textContent = i18n[lang][lastStatusKey];
  } else if (statusEl) {
    const current = (statusEl.textContent || '').trim();
    const defaults = [i18n.en.statusNot, i18n.pl.statusNot, i18n.de.statusNot, i18n.fr?.statusNot, i18n.es?.statusNot, i18n.pt?.statusNot].filter(Boolean);
    if (!current || defaults.includes(current)) {
      statusEl.textContent = L.statusNot;
      lastStatusKey = 'statusNot';
      lastStatusResolver = null;
    }
  }

  setTxt('overviewTitle', L.overview);
  setTxt('lblBeads', L.beads);
  setTxt('lblDecades', L.decades);
  setTxt('lblRosaries', L.rosaries);
  setTxt('lblChaplets', L.chaplets);
  setTxt('lblPeaceRosaries', L.peaceRosaries);

  setTxt('averagesHeading', L.averages);
  setTxt('lblAvgBead', L.avgBead);
  setTxt('lblAvgDecade', L.avgDecade);
  setTxt('lblAvgRosary', L.avgRosary);
  setTxt('lblAvgChaplet', L.avgChaplet);
  setTxt('lblAvgPeaceRosary', L.avgPeaceRosary);
  setTxt('avgNote', L.avgNote);

  setTxt('donutTitle', L.donutTitle);
  setTxt('partsTitle', L.partsTitle);
  setTxt('bkNote', L.bkTip);

  setTxt('totalsTitle', L.totalsTitle);
  setTxt('lblTbeads', L.totBeads);
  setTxt('lblTdecades', L.totDecades);
  setTxt('lblTrosary', L.totRosary);
  setTxt('lblTchaplet', L.totChaplet);
  setTxt('lblTpeaceRosary', L.totPeaceRosary);

  setTxt('lblDevice', L.pillDevice);
  setTxt('lblFW', L.pillFW);
  setTxt('lblHW', L.pillHW || i18n.en.pillHW || 'HW');
  setTxt('lblFwWarning', L.lblFwWarning);
  setTxt('lblLastMystery', L.pillLastMystery);
  setTxt('lblBattery', L.pillBattery || i18n.en.pillBattery || 'Battery');
  setTxt('lblDeviceTime', L.pillDeviceTime || i18n.en.pillDeviceTime || 'Device time');
  setTxt('lblRssi', L.pillRssi || i18n.en.pillRssi || 'BLE RSSI');
  setTxt('pairedAppsTitle', L.pairedAppsTitle || i18n.en.pairedAppsTitle || 'Paired apps');
  setTxt('pairedAppsAuthorizeBtn', L.pairedAppsAuthorize || i18n.en.pairedAppsAuthorize || 'Authorize dashboard');

  setTxt('lblBackupRestore', L.backuprestore);

  setTxt('settingsTitle', L.settingsTitle);
  setTxt('lblVoice', L.lblVoice);
  setTxt('descVoice', L.descVoice);
  setTxt('lblVoiceVolume', L.lblVoiceVolume);
  applyFeedbackLabels(lastSettings, L);
  setTxt('lblPreset', L.lblPreset);
  setTxt('descPreset', L.descPreset);
  setTxt('lblAutosave', L.lblAutosave);
  setTxt('descAutosave', L.descAutosave);
  const [clock, date] = formatLabels[lang] || formatLabels.en;
  setTxt('lblClockFormat', clock);
  setTxt('lblDateFormat', date);
  setTxt('lblShutdownTimer', L.lblShutdownTimer);
  setTxt('descShutdownTimer', L.descShutdownTimer);
  setTxt('lblUsbOff', L.lblUsbOff);
  setTxt('descUsbOff', L.descUsbOff);
  setTxt('optShut60', L.optShut60);
  setTxt('optShut180', L.optShut180);
  setTxt('optShut300', L.optShut300);
  setTxt('optShut600', L.optShut600);
  setTxt('optShutNever', L.optShutNever);
  setTxt('lblDispBright', L.lblDispBright);
  setTxt('descDispBright', L.descDispBright);
  setTxt('lblWallBright', L.lblWallBright);
  setTxt('descWallBright', L.descWallBright);

  setTxt('rcTitle', L.rcTitle);
  setTxt('rcStatus', L.rcInactive);

  const IL = L.intentions || {};
  setTxt('schedulerHeading', IL.title || 'Intentions Scheduler');
  const intentionsIntro = $('intentionsIntro');
  if (intentionsIntro && IL.intro) intentionsIntro.textContent = IL.intro;
  const intentionsSaveBtn = $('intentionsSaveBtn');
  if (intentionsSaveBtn && IL.saveBtn) intentionsSaveBtn.textContent = IL.saveBtn;
  const intentionsDownloadBtn = $('intentionsDownloadBtn');
  if (intentionsDownloadBtn && IL.downloadBtn) intentionsDownloadBtn.textContent = IL.downloadBtn;
  const intentionsRestoreBtn = $('intentionsRestoreBtn');
  if (intentionsRestoreBtn && IL.restoreBtn) intentionsRestoreBtn.textContent = IL.restoreBtn;
  const intentionsResetBtn = $('intentionsResetBtn');
  if (intentionsResetBtn && IL.resetBtn) intentionsResetBtn.textContent = IL.resetBtn;
  const intentionsDeleteBtn = $('intentionsDeleteBtn');
  if (intentionsDeleteBtn && IL.deleteBtn) intentionsDeleteBtn.textContent = IL.deleteBtn;
  const intentionsEraseBtn = $('intentionsEraseBtn');
  if (intentionsEraseBtn && IL.eraseBtn) intentionsEraseBtn.textContent = IL.eraseBtn;
  setTxt('lblIntentions', IL.title || 'Intentions Scheduler');
  setTxt('descIntentionsAuto', IL.autoLabel || '');
  setTxt('intentionsAutoLabel', IL.autoLabel || '');
  const intentionsHint = $('intentionsHint');
  if (intentionsHint && IL.hint) intentionsHint.textContent = IL.hint;
  const intentionsEmpty = $('intentionsEmpty');
  if (intentionsEmpty && IL.emptyDisconnected) intentionsEmpty.textContent = IL.emptyDisconnected;
  const headerCells = document.querySelectorAll('#intentionsTable thead th');
  if (headerCells.length >= 5 && IL.table) {
    headerCells[0].textContent = IL.table.index ?? '#';
    headerCells[1].textContent = IL.table.title ?? headerCells[1].textContent;
    headerCells[2].textContent = IL.table.start ?? headerCells[2].textContent;
    headerCells[3].textContent = IL.table.set ?? headerCells[3].textContent;
    headerCells[4].textContent = IL.table.part ?? headerCells[4].textContent;
  }

  setChartLabels(L);
  renderPillsFromCache();
  renderDeviceStatus();
  renderFwUpdateBanner();
  setWallpaperLang(lang);
  applyWallpaperI18n();
  applyHistoryI18n({ ...L.history, calendar: L.calendar, lang });
}

export function initThemeToggle() {
  document.addEventListener('sr-theme', ({ detail }) => {
    applyChartTheme(detail);
    applyHistoryTheme(detail);
  });
  const btn = $('themeToggle');
  if (!btn) return;

  const THEME_KEY = 'dashboard-theme';
  const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;

  const readStoredTheme = () => {
    try {
      const stored = localStorage.getItem(THEME_KEY);
      return stored === 'light' || stored === 'dark' ? stored : null;
    } catch {
      return null;
    }
  };

  const writeStoredTheme = (value) => {
    try { localStorage.setItem(THEME_KEY, value); } catch { }
  };

  const applyTheme = (mode) => {
    document.body.classList.toggle('theme-light', mode === 'light');
    btn.textContent = mode === 'light' ? 'Dark' : 'Light';
    btn.title = mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
    btn.setAttribute('aria-pressed', String(mode === 'light'));
    try { applyChartTheme(mode); } catch { }
    try { applyHistoryTheme(mode); } catch { }
  };

  let theme = readStoredTheme() ?? (prefersLight ? 'light' : 'light');
  applyTheme(theme);

  btn.addEventListener('click', () => {
    theme = theme === 'light' ? 'dark' : 'light';
    applyTheme(theme);
    writeStoredTheme(theme);
  });
}

function fmtMs(ms) {
  if (ms == null || isNaN(ms)) return '—';
  ms = Math.max(0, Math.round(ms));
  if (ms < 1000) return `${ms} ms`;
  let s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  let m = Math.floor(s / 60); s = s % 60;
  if (m < 60) return `${m}m ${s}s`;
  let h = Math.floor(m / 60); m = m % 60;
  return `${h}h ${m}m ${s}s`;
}

function localizeSetName(enName, langCode = lang) {
  const idxMap = { None: 0, Joyful: 1, Sorrowful: 2, Glorious: 3, Luminous: 4, Chaplet: 5, Peace: 6 };
  const idx = idxMap[enName];
  if (idx == null) return enName;
  const L = i18n[langCode] || i18n.en;
  return (L.lastsets && L.lastsets[idx]) ? L.lastsets[idx] : enName;
}

export function renderPillsFromCache() {
  const deviceName = lastSettings?.device ?? lastStats?.device ?? '—';
  $('valDevice').textContent = deviceName;
  $('valFW').textContent = lastSettings?.fwVersion ?? '—';
  $('valHW').textContent = lastSettings?.hardwareId ?? lastSettings?.hwType ?? lastSettings?.hardware ?? '—';
  for (const field of ['Device', 'FW', 'HW']) {
    setTxt('he' + field, $('pill' + field).textContent);
  }

  const lastSetEN = lastStats?.lastMystery?.set;
  const lastIndex = lastStats?.lastMystery?.index;
  const lastSetLOC = lastSetEN ? localizeSetName(lastSetEN) : '—';
  const suffix = lastIndex ? ` #${lastIndex}` : '';
  const value = $('valLastMystery');
  value.textContent = `${lastSetLOC}${suffix}`;
  const color = lastMysteryColor(lastSetEN, Number(lastIndex));
  value.style.setProperty('--mystery-color', color ?? '');
  value.classList.toggle('has-color', !!color);
  renderDeviceStatus();
}

function firstNumber(...values) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}

function truthyStatus(value) {
  return value === true || value === 1 || value === '1' || String(value).toLowerCase() === 'true';
}

function formatDeviceTime(epoch) {
  const n = firstNumber(epoch);
  if (n == null || n <= 0) return '—';
  const d = new Date(n * 1000);
  if (Number.isNaN(d.getTime())) return '—';
  if (validFormat(lastSettings?.fmt)) return formatStamp(d, lastSettings.fmt);
  try {
    return d.toLocaleString(lang, { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toLocaleString();
  }
}

export function updateConnectionMetrics({ status = null, rssi = null } = {}) {
  if (status) lastDeviceStatus = { ...(lastDeviceStatus || {}), ...status };
  const statusRssi = status ? firstNumber(status.rssi, status.bleRssi) : null;
  if (rssi !== null && rssi !== undefined) lastRssi = rssi;
  else if (statusRssi !== null) lastRssi = statusRssi;
  renderDeviceStatus();
}

export function resetConnectionMetrics() {
  lastDeviceStatus = null;
  lastRssi = null;
  renderDeviceStatus();
  renderPairedApps({ supported: false, count: 0, max: null, slots: [], authorized: false });
}

export function batteryPercent() {
  const stats = lastStats || {};
  const percent = firstNumber(lastDeviceStatus?.soc, stats.soc, stats.battery, stats.batteryPercent);
  return percent == null ? null : Math.max(0, Math.min(100, Math.round(percent)));
}

function renderDeviceStatus() {
  const stats = lastStats || {};
  const status = lastDeviceStatus || {};
  const percent = batteryPercent();
  const charging = truthyStatus(status.charging) || truthyStatus(status.powered) || truthyStatus(status.externalPower) ||
    truthyStatus(stats.charging) || truthyStatus(stats.powered) || truthyStatus(stats.externalPower);
  const hasBattery = percent != null;
  const value = percent ?? 0;
  const battery = $('valBattery');
  if (battery) battery.textContent = hasBattery ? `${value}%` : '—';
  $('batteryLevel')?.setAttribute('width', String(value * 0.15));
  document.querySelector('.overview-status')?.classList.toggle('is-charging',charging);

  const timeEl = $('valDeviceTime');
  if (timeEl) timeEl.textContent = formatDeviceTime(status.rtc ?? stats.rtc);

  const rssiEl = $('valRssi');
  if (rssiEl) rssiEl.textContent = lastRssi == null ? '—' : `${Math.round(lastRssi)} dBm`;
}

function appPairingMeta(settings = lastSettings) {
  const pairing = settings?.appPairing;
  if (!pairing || typeof pairing !== 'object') return { supported: false, count: null, max: null, current: false, slots: [] };
  const slots = Array.isArray(pairing.slots) ? pairing.slots : [];
  return {
    supported: true,
    count: firstNumber(pairing.count, pairing.paired, pairing.pairedCount) ?? (slots.length ? slots.length : null),
    max: firstNumber(pairing.max, pairing.capacity),
    current: truthyStatus(pairing.current) || truthyStatus(pairing.cur) || truthyStatus(pairing.thisApp) || truthyStatus(pairing.matched),
    slots
  };
}

export function renderPairedApps({ supported, count, max, slots, authorized, canAuthorize = false, onAuthorize = null, onDelete = null } = {}) {
  const card = $('pairedAppsCard');
  if (!card) return;
  const L = i18n[lang] || i18n.en;
  const n = Number(count ?? 0);
  const totalSlots = Math.max(0, Math.floor(n || (Array.isArray(slots) ? slots.length : 0)));
  const visibleSlots = Array.isArray(slots) ? slots : [];
  const managedAppSlots = authorized && visibleSlots.length
    ? visibleSlots.filter((slot) => !slot.current)
    : visibleSlots;
  const show = !!supported && (authorized ? managedAppSlots.length > 0 : (n > 0 || visibleSlots.length > 0));
  card.hidden = !show;
  if (!show) return;

  const note = $('pairedAppsNote');
  const authBtn = $('pairedAppsAuthorizeBtn');
  const list = $('pairedAppsList');
  if (authBtn) {
    authBtn.hidden = true;
    authBtn.onclick = null;
  }
  const totalText = max ? `${n || visibleSlots.length} / ${max}` : `${n || visibleSlots.length}`;
  if (note) {
    note.textContent = authorized
      ? (L.pairedAppsManagedNote || i18n.en.pairedAppsManagedNote || 'These app pairings are stored on the connected rosary.')
      : `${L.pairedAppsSummary || i18n.en.pairedAppsSummary || 'Paired app slots'}: ${totalText}`;
  }
  if (!list) return;
  list.innerHTML = '';
  if (!authorized) {
    const placeholderCount = visibleSlots.length || totalSlots;
    for (let i = 0; i < placeholderCount; i++) {
      const slot = visibleSlots[i] || { slot: i, fingerprint: null, locked: true };
      const row = document.createElement('div');
      row.className = 'paired-app-row';
      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'paired-app-title';
      title.textContent = `${L.pairedAppSlot || i18n.en.pairedAppSlot || 'App slot'} ${slot.slot ?? i}`;
      const meta = document.createElement('div');
      meta.className = 'paired-app-meta';
      const detailText = slot.fingerprint
        ? `${L.pairedAppFingerprint || i18n.en.pairedAppFingerprint || 'ID'}: ${slot.fingerprint}`
        : (L.pairedAppStored || i18n.en.pairedAppStored || 'Paired app stored on this rosary.');
      meta.textContent = detailText;
      info.appendChild(title);
      info.appendChild(meta);
      row.appendChild(info);
      list.appendChild(row);
    }
    return;
  }
  managedAppSlots.forEach((slot) => {
    const row = document.createElement('div');
    row.className = 'paired-app-row';
    const info = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'paired-app-title';
    title.textContent = slot.fingerprint
      ? `App ${slot.fingerprint}`
      : `${L.pairedAppSlot || i18n.en.pairedAppSlot || 'App slot'} ${slot.slot}`;
    const meta = document.createElement('div');
    meta.className = 'paired-app-meta';
    meta.textContent = `${L.pairedAppSlot || i18n.en.pairedAppSlot || 'App slot'} ${slot.slot}${slot.current ? ` · ${L.pairedAppCurrent || i18n.en.pairedAppCurrent || 'current dashboard'}` : ''}`;
    info.appendChild(title);
    info.appendChild(meta);
    row.appendChild(info);
    if (!slot.current) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = L.pairedAppDelete || i18n.en.pairedAppDelete || 'Delete';
      btn.addEventListener('click', () => onDelete?.(slot.slot));
      row.appendChild(btn);
    }
    list.appendChild(row);
  });
}

export function renderPairedAppsFromCache() {
  const meta = appPairingMeta();
  const totalCount = Number(meta.count ?? 0);
  renderPairedApps({
    ...meta,
    count: totalCount,
    authorized: false,
    canAuthorize: false
  });
}

export function updateFromJson({ jsStats, jsSettings, jsParts }) {
  lastStats = jsStats;
  const mergedSettings = cacheSettings(jsSettings) || {};
  if (jsStats) {
    const statusPatch = {};
    for (const key of ['soc', 'rtc', 'charging', 'powered', 'externalPower']) {
      if (jsStats[key] !== undefined) statusPatch[key] = jsStats[key];
    }
    if (Object.keys(statusPatch).length) lastDeviceStatus = { ...(lastDeviceStatus || {}), ...statusPatch };
  }
  $('kpiBeads').textContent = (jsStats.totals?.beads ?? '—');
  $('kpiDecades').textContent = (jsStats.totals?.decades ?? '—');
  $('kpiRosaries').textContent = (jsStats.totals?.rosaries ?? '—');
  $('kpiChaplets').textContent = (jsStats.totals?.chaplets ?? '—');
  $('kpiPeaceRosaries').textContent = (jsStats.totals?.peaceRosaries ?? 0);

  $('valDevice').textContent = mergedSettings.device || jsStats.device || '—';
  $('valFW').textContent = mergedSettings.fwVersion || '—';
  $('valHW').textContent = mergedSettings.hardwareId || mergedSettings.hwType || mergedSettings.hardware || '—';

  const d = jsStats.durations || {};
  const avgBeadMs = safeNum(d.avgBeadMs, 0);
  const avgDecadeMs = safeNum(d.avgDecadeMs, 0);
  const avgRosaryMs = safeNum(d.avgRosaryMs, 0);
  const avgChapletMs = safeNum(d.avgChapletMs, 0);
  const avgPeaceRosaryMs = safeNum(d.avgPeaceRosaryMs, 0);
  const totBeadMs = safeNum(d.totalBeadMs, 0);
  const totDecadeMs = safeNum(d.totalDecadeMs, 0);
  const totRosaryMs = safeNum(d.totalRosaryMs, 0);
  const totChapletMs = safeNum(d.totalChapletMs, 0);
  const totPeaceRosaryMs = safeNum(d.totalPeaceRosaryMs, 0);

  $('kpiAvgBead').textContent = fmtMs(avgBeadMs);
  $('kpiAvgDecade').textContent = fmtMs(avgDecadeMs);
  $('kpiAvgRosary').textContent = fmtMs(avgRosaryMs);
  $('kpiAvgChaplet').textContent = fmtMs(avgChapletMs);
  $('kpiAvgPeaceRosary').textContent = fmtMs(avgPeaceRosaryMs);

  $('totRosary').textContent = fmtMs(totRosaryMs);
  $('totDecade').textContent = fmtMs(totDecadeMs);
  $('totBead').textContent = fmtMs(totBeadMs);
  $('totChaplet').textContent = fmtMs(totChapletMs);
  $('totPeaceRosary').textContent = fmtMs(totPeaceRosaryMs);

  updateAverages({ avgBeadMs, avgDecadeMs, avgRosaryMs, avgChapletMs, avgPeaceRosaryMs });

  updateDonut(mysterySetBreakdown({
    sets: jsStats.sets,
    totals: jsStats.totals,
    setsParts: jsParts?.setsParts,
  }));

  if (jsParts) {
    updateParts(jsParts.setsParts || {});
  }

  applySettingsUi(mergedSettings);
  renderPillsFromCache();
  renderDeviceStatus();
  // Record status key for localization and update immediately
  setStatusKey?.('statusUpdated', i18n[lang].statusUpdated);
}

export function wireLangSelector(onChange) {
  $('langSelect').addEventListener('change', (ev) => {
    setLang(ev.target.value);
    onChange?.();
  });
}

// ADD (near other exports)
export function updateSettingsOnly(jsSettings) {
  const merged = cacheSettings(jsSettings);
  applySettingsUi(merged);
  renderPillsFromCache();
}

function applySettingsUi(settings) {
  if (!settings) return;

  const L = i18n[getLang()] || i18n.en;
  applyFeedbackLabels(settings, L);

  const audio = settings.audio || {};
  const supportsAudio = supportsAudioSettings(settings);
  const hasVoice = supportsAudio && !!String(audio.voice || audio.v || '').trim();
  const rowVoice = document.getElementById('rowVoice');
  const rowVoiceVolume = document.getElementById('rowVoiceVolume');
  if (rowVoice) rowVoice.style.display = hasVoice ? 'flex' : 'none';
  if (rowVoiceVolume) rowVoiceVolume.style.display = hasVoice ? 'flex' : 'none';
  const swAudio = document.getElementById('swAudio');
  if (swAudio) {
    swAudio.disabled = !hasVoice;
    swAudio.checked = hasVoice && !!audio.enabled;
  }
  const voiceVolume = Math.max(0, Math.min(100, Number(audio.volume ?? 90)));
  const slAudioVolume = document.getElementById('slAudioVolume');
  const audioVolumeVal = document.getElementById('audioVolumeVal');
  if (slAudioVolume && audioVolumeVal) {
    slAudioVolume.disabled = !hasVoice;
    slAudioVolume.value = voiceVolume;
    audioVolumeVal.textContent = voiceVolume + '%';
  }

  const swH = document.getElementById('swHaptic');
  const feedback = feedbackKind(settings);
  const row = document.getElementById('rowFeedback');
  if (row) row.hidden = !feedback;
  if (swH) {
    swH.checked = !!settings.haptic;
    swH.disabled = !feedback;
  }
  for (const [id, mask] of [['ClockFormat',1],['DateFormat',2]]) {
    const field = document.getElementById(id[0].toLowerCase()+id.slice(1));
    if (!field) continue;
    const available = validFormat(settings.fmt);
    document.getElementById('row'+id).hidden = !available;
    field.disabled = !available;
    field.value = String(settings.fmt & mask);
  }
  setHistoryFormat(settings.fmt);
  const isAudioFeedback = supportsAudio && settings.feedbackMode === 'audio';
  const rowFeedbackVolume = document.getElementById('rowAudioFeedbackVolume');
  if (rowFeedbackVolume) rowFeedbackVolume.style.display = isAudioFeedback ? 'flex' : 'none';
  const feedbackVolume = Math.max(0, Math.min(100, Number(settings.feedbackVolume ?? 25)));
  const slFeedbackVolume = document.getElementById('slAudioFeedbackVolume');
  const feedbackVolumeVal = document.getElementById('audioFeedbackVolumeVal');
  if (slFeedbackVolume && feedbackVolumeVal) {
    slFeedbackVolume.disabled = !isAudioFeedback;
    slFeedbackVolume.value = feedbackVolume;
    feedbackVolumeVal.textContent = feedbackVolume + '%';
  }

  const swP = document.getElementById('swPreset');
  const swA = document.getElementById('swAutosave');
  const presetOn = !!settings.mystery?.preset;
  const autosaveOn = !!settings.mystery?.autosave;
  if (swP) swP.checked = presetOn;
  if (swA) swA.checked = autosaveOn;
  if (swP && swA) {
    swA.disabled = presetOn;
    swP.disabled = autosaveOn;
  }

  for (const [section, slider, label] of [
    ['display', 'slDispBright', 'slDispBrightVal'],
    ['wallpaper', 'slWallBright', 'wallBrightVal'],
  ]) {
    const value = settings[section]?.brightness;
    const control = document.getElementById(slider);
    const output = document.getElementById(label);
    if (control && output) {
      control.value = isPercent(value) ? value : 0;
      output.textContent = isPercent(value) ? value + '%' : '—';
    }
  }

  const fwEl = document.getElementById('valFW');
  if (fwEl) {
    fwEl.textContent = settings.fwVersion || '—';
    if (settings.fwVersion) {
      // Parse version like "v1.24" -> 1.24
      const vStr = settings.fwVersion.replace(/[^\d.]/g, '');
      const ver = parseFloat(vStr);
      const fwWarning = document.getElementById('fwWarning');
      if (fwWarning) {
        if (!isNaN(ver) && ver < 1.25) {
          fwWarning.style.display = 'block';
        } else {
          fwWarning.style.display = 'none';
        }
      }
    }
  }

  const selShutdown = document.getElementById('selShutdown');
  if (selShutdown) {
    if (settings.shutdownTimer !== undefined) {
      selShutdown.disabled = false;
      selShutdown.value = String(settings.shutdownTimer);
    } else {
      selShutdown.disabled = true;
      selShutdown.value = "-1"; // No timer reported
    }
  }
}
