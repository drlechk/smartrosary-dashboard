import {themePreview} from './theme-preview.js';
import {installer} from './audio-transfer.js';
import {wifiUpdates} from './wifi-updates.js';
import {mediaBrowser} from './media-browser.js';
import {sdPanel} from './sd-media.js';
import { initPrayerWallpapers } from './prayer-wallpapers.js';
import { initConnectionScreen, reportConnection, revealDashboard, showConnection } from './connection-screen.js';
import { $, u8ToStr, sleep, packKV, le32, setGlobalStatus, globalProgressStart, globalProgressSet, globalProgressDone, progAggregateStart, progAggregateSet, progAggregateEnter, progAggregateLeave, progAggregateDone, progAggregateActive, platformFlags, supportsAudioSettings } from './utils.js';
import { deviceStorage, startStorage, stopStorage } from '../design/storage.js';
import { completeBrightness } from './brightness.js';
import { BleClient } from './ble.js';
import { initLiveView } from './live-view.js';
import { dashboardTools } from './dashboard-tools.js';
import { initCharts, mysterySetBreakdown } from './charts.js';
import { initWebMCP, deviceStatus, prayerCounts } from './webmcp.js';
import { applyI18n, batteryPercent, getLang, setLang, updateFromJson, wireLangSelector, updateSettingsOnly, setStatusKey, setStatusText, initThemeToggle, setFwUpdateBanner, clearFwUpdateBanner, updateConnectionMetrics, resetConnectionMetrics, renderPairedApps } from './ui.js';
import { doBackup } from './backup.js';
import { validFormat, feedbackKind } from './display-format.js';
import { restoreFromJson } from './restore.js';
import { initRemote } from './remote.js';
import { i18n } from './i18n.js';
import { liveWallpaperCatalog, wallpaperFiles, wallpaperBusy, attachWallpaperFS, resetWallpaperFS, setWallpaperConsent } from './wallpaper.js';
import { historyPage, initHistory, currentYearMysteries, setHistoryConsent, attachHistoryFS, resetHistory as resetHistoryCard, refreshHistory, primeHistoryServer, setHistoryProgressDelegated, setHistoryProgressReporter, getHistoryData, restoreHistoryData, resetHistoryData } from './history.js';
import { initIntentions } from './intentions.js';
import { initUnifiedBackup } from './unified-backup.js';
import { getBackupData } from './backup.js';
import { getInstallerUrl, getLatestFirmwareVersion, isUpdateAvailable, normalizeVersionString } from './firmware-update.js';

const client = new BleClient();
const wifi = wifiUpdates(client,getLang,()=>files.busy() || wallpaperBusy() ||
  backgrounds.busy() || changingConnection || standaloneProgress.active || progAggregateActive());
const files = mediaBrowser(client, getLang, {
  wifi,
  progress: (name,n) => {
    if (!standaloneProgress.active) standaloneProgressBegin(name);
    standaloneProgressUpdate(n,name);
  },
  done: n => standaloneProgressComplete(350,n),
  changed: async hasFiles => {
    const session = deviceStorage;
    const packet=await client.requestUiCommand('device.status.get');
    if(!session || session!==deviceStorage)return;
    if(packet.ok && !savingTheme)showSoundTheme(packet.soundTheme,packet.soundMask ?? themeMask);
    if(!hasFiles)return;
    await liveWallpaperCatalog()?.refresh?.();
    if(session===deviceStorage)await cardMedia.load(session,true);
  },
});
const backgrounds = initPrayerWallpapers(client, wallpaperFiles, liveWallpaperCatalog);
const cardMedia = sdPanel(client, getLang, liveWallpaperCatalog, (id,mask)=>{ if(!savingTheme) showSoundTheme(id,mask); }, saveSoundTheme, files.internalAudio, backgrounds.setPack);
const muteLabels = {
  de:'Lautsprecher stumm', pl:'Głośnik wyciszony', en:'Speaker muted',
  pt:'Altifalante silenciado', es:'Altavoz silenciado', fr:'Haut-parleur en sourdine'
};
let currentTheme = null;
// Only expose the switch when this firmware reports the preference.
let usbOff = null;
let pendingUsbOff = null;
function showUsbOff(value) {
  if (pendingUsbOff) return;
  if (typeof value === 'boolean') {
    usbOff = value;
    $('usbOffError').textContent = '';
  }
  const supported = typeof usbOff === 'boolean';
  $('rowUsbOff').hidden = !supported;
  $('swUsbOff').checked = usbOff === true;
  $('swUsbOff').disabled = !supported;
}
$('swUsbOff').addEventListener('change', async event => {
  const session = deviceStorage;
  const toggle = event.target;
  const wanted = toggle.checked;
  if (!session || pendingUsbOff || toggle.disabled || usbOff === wanted) return;
  pendingUsbOff = session;
  toggle.disabled = true;
  $('usbOffError').textContent = '';
  try {
    await writePrefKey('usb-off', 0x01, wanted);
    if (deviceStorage !== session) return;
    const reply = await client.requestUiCommand('device.status.get');
    if (!reply?.ok || reply.usbOff !== wanted) throw new Error('USB setting not confirmed');
    if (deviceStorage === session) usbOff = wanted;
  } catch {
    if (deviceStorage === session) $('usbOffError').textContent = (i18n[getLang()] || i18n.en).usbOffFailed;
  } finally {
    if (pendingUsbOff === session) {
      pendingUsbOff = null;
      showUsbOff();
    }
  }
});

const previewTheme=themePreview(installer,getLang);
let savingTheme = false;
let themeMask = 0;
function showSoundTheme(id, mask = themeMask) {
  themeMask = Number.isInteger(mask) ? mask : 0;
  const [label, ...themes] = (i18n[getLang()] || i18n.en).soundThemes;
  const select = $('soundTheme');
  currentTheme = Number.isInteger(id) && themes[id] && (themeMask & (1 << id)) ? id : null;
  $('rowSoundTheme').style.display = currentTheme === null ? 'none' : 'flex';
  select.disabled = savingTheme || currentTheme === null;
  if (currentTheme === null) return previewTheme(null);
  cardMedia.themeChanged(currentTheme);
  $('soundThemeLabel').textContent = label;
  if (select.dataset.lang !== getLang() || select.dataset.mask !== String(themeMask)) {
    select.replaceChildren(...themes.flatMap((name,i) =>
      themeMask & (1 << i) ? [new Option(name, String(i))] : []));
    select.dataset.mask = String(themeMask);
    select.dataset.lang = getLang();
  }
  select.value = String(currentTheme);
  previewTheme(currentTheme);
}
$('soundTheme').addEventListener('change', event => saveSoundTheme(Number(event.target.value)));
async function saveSoundTheme(id) {
  const session = deviceStorage;
  if (!session || savingTheme || currentTheme === null || id === currentTheme) return;
  savingTheme = true;
  $('soundTheme').disabled = true;
  previewTheme(null);
  try {
    await writePrefKey('afeed-theme', 0x21, id);
    if (deviceStorage === session) { currentTheme = id; return true; }
  } catch (error) {
    if (deviceStorage === session) setStatusText((i18n[getLang()] || i18n.en).statusWriteFailed(error.message));
  } finally {
    savingTheme = false;
    showSoundTheme(currentTheme);
  }
}
const soundOnLabels = {
  de:'Ton an', pl:'Dźwięk włączony', en:'Sound on',
  pt:'Som ligado', es:'Sonido activado', fr:'Son activé'
};
let currentMute = null;
function showMute(muted) {
  if (muted !== null && typeof muted !== 'boolean') return;
  currentMute = muted;
  const badge = $('speakerMuted');
  for (const el of [badge, $('liveMuted')]) {
    el.toggleAttribute('hidden', muted === null);
    el.classList.toggle('is-muted', muted === true);
  }
  const labels = muted ? muteLabels : soundOnLabels;
  badge.title = badge.lastElementChild.textContent = muted === null ? '' : labels[getLang()] || labels.en;
}
new MutationObserver(() => { showMute(currentMute); showSoundTheme(currentTheme); })
  .observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
// Only a live device report is authoritative. A disconnect can also be
// the expected reboot at the end of a successful OTA transfer.
const seenOta = new Map();
let pendingOta = null;
function reportOta(status) {
  const id = client.device?.id;
  if (!id || !Number.isSafeInteger(status?.otaFailed) || status.otaFailed <= 0 ||
      seenOta.get(id) === status.otaFailed) return;
  pendingOta = {id, event:status.otaFailed};
  showPendingOta();
}
function showPendingOta() {
  const dialog = $('otaNotice');
  if (!pendingOta || pendingOta.id !== client.device?.id || !client.device?.gatt?.connected ||
      $('dashboardSplash').open || dialog.open) return;
  const labels = i18n[getLang()] || i18n.en;
  $('otaNoticeTitle').textContent = labels.otaNoticeTitle;
  $('otaNoticeBody').textContent = labels.otaNoticeBody;
  $('otaRetry').textContent = labels.fwUpdateOpenInstaller;
  $('otaRetry').href = getInstallerUrl(document.documentElement.lang);
  dialog.showModal();
  seenOta.set(pendingOta.id, pendingOta.event);
  pendingOta = null;
}
function onDeviceStatus(event) {
  if (!deviceStorage || event.target !== client.chUi) return;
  try {
    const packet = JSON.parse(new TextDecoder().decode(event.target.value).split('\0')[0]);
    if (packet.ok && packet.cmd === 'device.status.get') {
      showMute(packet.muted);
      cardMedia.changed(packet.sdRev);
      if (!savingTheme && 'soundTheme' in packet) showSoundTheme(packet.soundTheme, packet.soundMask ?? themeMask);
      reportOta(packet);
      showUsbOff(packet.usbOff);
    }
  } catch { /* Other UI messages may span several packets. */ }
}
document.addEventListener('sr-wall-manual', () => void backgrounds.load());
document.addEventListener('sr-section', event => {
  files.show(event.detail==='filesTitle');
  if (['wpTitle','settingsTitle'].includes(event.detail) && !changingConnection && client.device?.gatt?.connected) {
    void backgrounds.load();
  }
});
client.addEventListener('rssi', (ev) => {
  try { updateConnectionMetrics({ rssi: ev.detail?.rssi }); } catch { }
});

const standaloneProgress = {
  active: false,
  label: null,
  max: 100,
};

function standaloneProgressBegin(label, max = 100, initialValue = 0) {
  if (progAggregateActive()) return false;
  const safeLabel = label || 'Working…';
  const safeMax = Number(max) > 0 ? Number(max) : 100;
  const safeInitial = Math.max(0, Math.min(Number(initialValue) || 0, safeMax));
  try {
    globalProgressStart(safeLabel, safeMax);
    globalProgressSet(safeInitial, safeLabel);
    standaloneProgress.active = true;
    standaloneProgress.label = safeLabel;
    standaloneProgress.max = safeMax;
    return true;
  } catch {
    standaloneProgress.active = false;
    standaloneProgress.label = null;
    standaloneProgress.max = 100;
    return false;
  }
}

function standaloneProgressUpdate(value, label) {
  if (!standaloneProgress.active || progAggregateActive()) return;
  const safeLabel = label || standaloneProgress.label || 'Working…';
  const safeMax = standaloneProgress.max || 100;
  const clamped = Math.max(0, Math.min(Number(value) || 0, safeMax));
  try { globalProgressSet(clamped, safeLabel); } catch { }
}

function standaloneProgressComplete(delayMs = 400, finalValue) {
  if (!standaloneProgress.active) return;
  if (!progAggregateActive()) {
    const safeLabel = standaloneProgress.label || 'Working…';
    const safeMax = standaloneProgress.max || 100;
    const finalVal = finalValue != null
      ? Math.max(0, Math.min(Number(finalValue) || 0, safeMax))
      : safeMax;
    try { globalProgressSet(finalVal, safeLabel); } catch { }
    try { globalProgressDone(delayMs); } catch { }
  }
  standaloneProgress.active = false;
  standaloneProgress.label = null;
  standaloneProgress.max = 100;
}

let fwCheckInFlight = false;
let fwLastDeviceVersion = null;
let fwPendingDeviceVersion = null;
let lastPairingMeta = { supported: false, count: 0, max: null };
let lastPairingSlots = [];
let pairingRefreshSeq = 0;
let lastSuccessfulSettings = null;
let lastSuccessfulStats = null;
let lastSuccessfulParts = null;
function syncedStatistics() {
  const stats=lastSuccessfulStats;
  if (!stats) return null;
  const durations={};
  for (const prefix of ['avg','total']) {
    for (const kind of ['Bead','Decade','Rosary','Chaplet','PeaceRosary']) {
      const field=prefix+kind+'Ms';
      durations[field]=Number.isFinite(stats.durations?.[field]) ? stats.durations[field] : null;
    }
  }
  const setsParts={};
  for(const key of ['none','joyful','luminous','sorrowful','glorious']) {
    const row=lastSuccessfulParts?.setsParts?.[key];
    if (Array.isArray(row) && row.length===5 && row.every(Number.isSafeInteger)) setsParts[key]=row;
  }
  return {durations,setsParts,sets:mysterySetBreakdown({sets:stats.sets,totals:stats.totals,setsParts})};
}

const webMCP = initWebMCP({
  dashboard: dashboardTools({
    lang:getLang,client,remote:{command:(...args)=>remoteAPI.command(...args)},
    live:()=>liveView.snapshot(),planner:(...args)=>intentions.plannerPage(...args),
    history:historyPage,statistics:syncedStatistics,
    busy:()=>wifi.busy() || files.busy() || wallpaperBusy() || backgrounds.busy() ||
      changingConnection || settingsRealtime.inFlight || standaloneProgress.active || progAggregateActive()
  }),
  lang: getLang,
  status: () => deviceStatus(lastSuccessfulSettings, client.server?.wifi ? 'wifi' : client.device?.transport, batteryPercent(), cardMedia.sdReady()),
  counts: () => ({ ...prayerCounts(lastSuccessfulStats?.totals), yearToDate: currentYearMysteries() }),
  packages: () => intentions.packages(),
  install: (id, allowed) => intentions.installPackage(id, allowed),
  schedule: (request, allowed) => intentions.scheduleIntention(request, allowed)
});

function pairingMetaFromSettings(settings) {
  const pairing = settings?.appPairing;
  if (!pairing || typeof pairing !== 'object') return { supported: false, count: 0, max: null };
  const slots = Array.isArray(pairing.slots) ? pairing.slots : [];
  const count = Number(pairing.count ?? pairing.paired ?? pairing.pairedCount ?? 0) || 0;
  const max = Number(pairing.max ?? pairing.capacity ?? pairing.slots ?? 0) || null;
  return { supported: true, count, max, slots };
}

async function deletePairedAppSlot(slot) {
  const L = i18n[getLang()] || i18n.en;
  const confirmText = typeof L.pairedAppDeleteConfirm === 'function'
    ? L.pairedAppDeleteConfirm(slot)
    : `Delete paired app slot ${slot}?`;
  if (!confirm(confirmText)) return;
  await client.deleteAppPairingSlot(null, slot);
  await refreshPairedAppsCard();
  status(() => L.pairedAppDeleted || L.statusUpdated || 'Paired app removed.');
}

async function refreshPairedAppsCard(settings = null) {
  const seq = ++pairingRefreshSeq;
  const nextMeta = pairingMetaFromSettings(settings);
  if (nextMeta.supported) lastPairingMeta = nextMeta;
  const meta = nextMeta.supported ? nextMeta : lastPairingMeta;
  if (!meta.supported || meta.count <= 0) {
    lastPairingSlots = [];
    renderPairedApps({ supported: false, count: 0, max: meta.max, slots: [], authorized: false });
    return;
  }
  let slots = lastPairingSlots.length
    ? lastPairingSlots
    : (Array.isArray(meta.slots) ? meta.slots : []);
  if (client.chAppPairing) {
    try {
      const readSlots = await client.readAppPairingSlots(null);
      if (Array.isArray(readSlots) && readSlots.length) {
        slots = readSlots;
        lastPairingSlots = readSlots;
      } else if (!lastPairingSlots.length) {
        slots = [];
      }
    } catch (err) {
      console.warn('Paired-app slot IDs unavailable:', err?.message || err);
      slots = lastPairingSlots.length ? lastPairingSlots : slots;
    }
  }
  if (seq !== pairingRefreshSeq) return;
  renderPairedApps({
    supported: true,
    count: slots.length || meta.count,
    max: meta.max,
    slots,
    authorized: slots.length > 0,
    canAuthorize: false,
    onDelete: slots.length ? deletePairedAppSlot : null
  });
}

async function runFwUpdateCheck(deviceFwVersionRaw) {
  const installerUrl = getInstallerUrl(document.documentElement.lang);
  const current = normalizeVersionString(deviceFwVersionRaw);
  if (!current) {
    try { clearFwUpdateBanner(); } catch { }
    return;
  }

  try {
    const { version: latest, releaseMessage, breakingChanges } = await getLatestFirmwareVersion();
    if (latest && isUpdateAvailable(current, latest)) {
      setFwUpdateBanner({ currentVersion: current, latestVersion: latest, installerUrl, releaseMessage, breakingChanges });
    } else {
      clearFwUpdateBanner();
    }
  } catch (err) {
    // If the installer manifest can't be reached/parsed, keep the UI quiet.
    console.warn('[fw] update check failed', err?.message || err);
  }
}

function scheduleFwUpdateCheck(deviceFwVersionRaw) {
  const current = normalizeVersionString(deviceFwVersionRaw);
  if (!current) {
    fwLastDeviceVersion = null;
    fwPendingDeviceVersion = null;
    try { clearFwUpdateBanner(); } catch { }
    return;
  }
  if (current === fwLastDeviceVersion) return;
  fwLastDeviceVersion = current;

  if (fwCheckInFlight) {
    fwPendingDeviceVersion = current;
    return;
  }

  fwCheckInFlight = true;
  (async () => {
    let next = current;
    try {
      while (next) {
        fwPendingDeviceVersion = null;
        await runFwUpdateCheck(next);
        next = fwPendingDeviceVersion;
      }
    } finally {
      fwCheckInFlight = false;
    }
  })();
}

initHistory();
const intentions = initIntentions({
  wifi,
  backgrounds,
  client, setStatus: status, getDeviceLanguage: () => lastSuccessfulSettings?.language?.id
});

const unifiedBackup = initUnifiedBackup({
  getStatsData: async () => getBackupData({
    client,
    chSettings: client.chSettings,
    chParts: client.chParts,
    chStats: client.chStats,
    robustRead: client.robustRead.bind(client)
  }),
  restoreStatsData: async (data) => {
    await restoreFromJson(data, {
      chCtrl: client.chCtrl,
      waitReady: client.waitReady.bind(client),
      writePrefKey,
      writeStatKey,
      supportsFormat: validFormat(lastSuccessfulSettings?.fmt),
      supportsPeace: lastSuccessfulStats?.totals?.peaceRosaries !== undefined,
      onProgress: (step, total) => {
        const pct = Math.round((step / total) * 100);
        try { globalProgressSet(pct, 'Restoring Stats...'); } catch { }
      }
    });
    setTimeout(refreshOnce, 500);
  },
  resetStatsData: async () => {
    await client.chCtrl.writeValue(new Uint8Array([0x01]));
    await client.waitReady();
    setTimeout(refreshOnce, 500);
  },
  getHistoryData,
  restoreHistoryData,
  resetHistoryData,
  getIntentionsData: intentions.getIntentionsData,
  getIntentionsBinData: intentions.getIntentionsBinData,
  isIntentionsAvailable: intentions.isAvailable,
  restoreIntentionsData: async (data) => {
    await intentions.restoreIntentionsData(data);
    await intentions.refresh();
  },
  restoreIntentionsBinData: async (bin) => {
    await intentions.restoreIntentionsBinData(bin);
    await intentions.refresh();
  },
  resetIntentionsData: async () => {
    await intentions.resetIntentionsData();
    await intentions.refresh();
  },
  setStatus: status
});

const CARD_SELECTOR = '.card';
function setCardsMuted(muted) {
  document.querySelectorAll(CARD_SELECTOR).forEach((card) => {
    card.classList.toggle('card-muted', muted);
  });
}

setCardsMuted(true);

function status(value) {
  let resolver = null;
  let text = '';
  if (typeof value === 'function') {
    resolver = value;
    try {
      const result = value();
      text = result != null ? String(result) : '';
    } catch (err) {
      console.warn('Status resolver failed', err);
      resolver = null;
      text = '';
    }
  } else if (value && typeof value === 'object' && typeof value.text === 'string') {
    text = value.text;
    if (typeof value.resolver === 'function') resolver = value.resolver;
  } else if (value != null) {
    text = String(value);
  }
  try { setStatusText(text, resolver); } catch { $('status').textContent = text; }
  try { setGlobalStatus(text); } catch { }
}

function isJsonWhitespace(ch) {
  return ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t';
}

function scanLooseJsonValue(text, start) {
  const len = text.length;
  let i = start;
  if (i >= len) return { index: len, ok: false };
  const first = text[i];
  if (first === '"') {
    i++;
    let escape = false;
    while (i < len) {
      const ch = text[i];
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        return { index: i + 1, ok: true };
      }
      i++;
    }
    return { index: i, ok: false };
  }
  if (first === '{' || first === '[') {
    const stack = [first];
    i++;
    let inString = false;
    let escape = false;
    while (i < len && stack.length) {
      const ch = text[i];
      if (inString) {
        if (escape) {
          escape = false;
        } else if (ch === '\\') {
          escape = true;
        } else if (ch === '"') {
          inString = false;
        }
        i++;
        continue;
      }
      if (ch === '"') {
        inString = true;
        i++;
        continue;
      }
      if (ch === '{' || ch === '[') {
        stack.push(ch);
      } else if (ch === '}' || ch === ']') {
        const opener = stack[stack.length - 1];
        if ((ch === '}' && opener === '{') || (ch === ']' && opener === '[')) {
          stack.pop();
        } else {
          return { index: i + 1, ok: true };
        }
      }
      i++;
    }
    return { index: i, ok: stack.length === 0 };
  }
  while (i < len && text[i] !== ',' && text[i] !== '}' && text[i] !== ']' && !isJsonWhitespace(text[i])) {
    i++;
  }
  return { index: i, ok: true };
}

function stripJsonPropertyLoose(text, propName) {
  const needle = `"${propName}"`;
  const idx = text.indexOf(needle);
  if (idx === -1) return { text, changed: false, truncated: false };

  let start = idx;
  while (start > 0 && isJsonWhitespace(text[start - 1])) start--;

  let precedingCommaIdx = -1;
  if (start > 0 && text[start - 1] === ',') {
    precedingCommaIdx = start - 1;
  }

  const colonIdx = text.indexOf(':', idx + needle.length);
  if (colonIdx === -1) {
    const cutStart = precedingCommaIdx !== -1 ? precedingCommaIdx : start;
    return { text: text.slice(0, cutStart), changed: true, truncated: true };
  }

  let valueStart = colonIdx + 1;
  while (valueStart < text.length && isJsonWhitespace(text[valueStart])) valueStart++;

  const scan = scanLooseJsonValue(text, valueStart);
  if (!scan.ok) {
    const cutStart = precedingCommaIdx !== -1 ? precedingCommaIdx : start;
    return { text: text.slice(0, cutStart), changed: true, truncated: true };
  }

  let end = scan.index;
  while (end < text.length && isJsonWhitespace(text[end])) end++;

  const hasTrailingComma = end < text.length && text[end] === ',';
  let sliceStart = start;
  if (hasTrailingComma) {
    end++;
    while (end < text.length && isJsonWhitespace(text[end])) end++;
  } else if (precedingCommaIdx !== -1) {
    sliceStart = precedingCommaIdx;
    while (sliceStart > 0 && isJsonWhitespace(text[sliceStart - 1])) sliceStart--;
  }

  return { text: text.slice(0, sliceStart) + text.slice(end), changed: true, truncated: false };
}

function repairLooseJsonStructure(text) {
  let out = text.replace(/,\s*([}\]])/g, '$1');
  let inString = false;
  let escape = false;
  const stack = [];
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{' || ch === '[') {
      stack.push(ch);
    } else if (ch === '}' || ch === ']') {
      if (stack.length) {
        const opener = stack[stack.length - 1];
        if ((ch === '}' && opener === '{') || (ch === ']' && opener === '[')) {
          stack.pop();
        }
      }
    }
  }

  if (inString) {
    out += '"';
  }

  while (stack.length) {
    const opener = stack.pop();
    out += opener === '{' ? '}' : ']';
  }

  return out;
}

function extractBalancedJsonCandidate(text, startIndex) {
  let inString = false;
  let escape = false;
  const stack = [];
  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{' || ch === '[') {
      stack.push(ch);
      continue;
    }
    if (ch === '}' || ch === ']') {
      if (!stack.length) {
        return i === startIndex ? null : text.slice(startIndex, i + 1);
      }
      const opener = stack[stack.length - 1];
      if ((ch === '}' && opener === '{') || (ch === ']' && opener === '[')) {
        stack.pop();
        if (!stack.length) return text.slice(startIndex, i + 1);
      }
    }
  }
  return stack.length ? null : text.slice(startIndex);
}

function parseJsonWithFallback(str, context, { dropEntries } = {}) {
  if (!str) throw new Error(`${context} JSON empty`);
  const trimmed = str.replace(/\u0000/g, '').trim();
  const candidates = [];
  const seen = new Set();
  const addCandidate = (candidate) => {
    const normalized = typeof candidate === 'string' ? candidate.trim() : '';
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    candidates.push(normalized);
  };
  addCandidate(trimmed);
  addCandidate(trimmed.replace(/,\s*([}\]])/g, '$1'));
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '{' || ch === '[') {
      const match = extractBalancedJsonCandidate(trimmed, i);
      if (match) addCandidate(match);
    }
  }

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch (err) {
      console.warn(`${context} JSON candidate failed`, err, candidate);
    }
  }

  try {
    return JSON.parse(trimmed);
  } catch (err) {
    console.warn(`${context} JSON parse failed`, err);
    console.log(`${context} JSON raw:`, trimmed);
    let working = trimmed;
    let lastErr = err;

    if (dropEntries) {
      const result = stripJsonPropertyLoose(working, 'entries');
      if (result.changed) {
        working = result.text;
        console.warn(`${context} JSON: trimming entries payload${result.truncated ? ' (truncated)' : ''}`);
        try {
          return JSON.parse(working);
        } catch (errTrim) {
          console.warn(`${context} JSON trim parse failed`, errTrim);
          lastErr = errTrim;
        }
      }
    }

    const repaired = repairLooseJsonStructure(working);
    if (repaired !== working) {
      try {
        console.warn(`${context} JSON recovered by repairing structure`);
        return JSON.parse(repaired);
      } catch (errRepair) {
        lastErr = errRepair;
        working = repaired;
      }
    } else {
      working = repaired;
    }

    let lastBrace = working.lastIndexOf('}');
    while (lastBrace > -1) {
      const candidate = working.slice(0, lastBrace + 1);
      try {
        console.warn(`${context} JSON recovered by truncating tail`);
        return JSON.parse(candidate);
      } catch (errCandidate) {
        lastErr = errCandidate;
        lastBrace = working.lastIndexOf('}', lastBrace - 1);
      }
    }

    throw lastErr;
  }
}

async function refreshOnce(initial = false) {
  const session = deviceStorage;
  const L = i18n[getLang()];
  const progressLabel = L?.statusRefreshing || 'Refreshing…';
  const standaloneActive = !initial && standaloneProgressBegin(progressLabel, 100, 4);
  const updateStandaloneProgress = (pct) => {
    if (!standaloneActive) return;
    standaloneProgressUpdate(Math.max(0, Math.min(100, pct)), progressLabel);
  };
  let jsSettings = null;
  let jsStats = null;
  let jsParts = null;
  try {
    if (!client.chStats || !client.chSettings) return false;
    console.log('[stats] refreshOnce: starting read');
    await sleep(200);
    if (session !== deviceStorage) return false;
    updateStandaloneProgress(12);

    const vSettings = await client.robustRead(client.chSettings);
    if (session !== deviceStorage) return false;
    console.log('[stats] settings characteristic length', vSettings?.byteLength ?? (vSettings?.buffer?.byteLength));
    updateStandaloneProgress(28);

    let vPartsMaybe = null;
    if (client.chParts) {
      try {
        vPartsMaybe = await client.robustRead(client.chParts);
        console.log('[stats] parts characteristic length', vPartsMaybe?.byteLength ?? (vPartsMaybe?.buffer?.byteLength));
        updateStandaloneProgress(40);
      } catch (errParts) {
        if (initial) return false;
        console.warn('Parts characteristic read skipped:', errParts);
      }
    }

    if (session !== deviceStorage) return false;
    const rawSettings = u8ToStr(vSettings);
    const rawParts = vPartsMaybe ? u8ToStr(vPartsMaybe) : null;
    console.debug('Raw settings text', rawSettings);
    if (rawParts != null) console.debug('Raw parts text', rawParts);
    const cleanedSettings = rawSettings ? rawSettings.split('\0')[0] : '';
    const cleanedParts = rawParts ? rawParts.split('\0')[0] : null;
    if (!cleanedSettings?.trim() || cleanedSettings.trim() === '{}') return false;

    try { jsSettings = initial ? JSON.parse(cleanedSettings) : parseJsonWithFallback(cleanedSettings, 'Settings', { dropEntries: true }); }
    catch (parseErr) {
      console.warn('Settings JSON failed after recovery', parseErr);
      if (lastSuccessfulSettings) {
        jsSettings = lastSuccessfulSettings;
        console.warn('Using last successful settings payload as fallback');
      } else {
        return false;
      }
    }
    if (initial && (!jsSettings || typeof jsSettings !== 'object' || Array.isArray(jsSettings) || !Object.keys(jsSettings).length)) return false;
    await completeBrightness(jsSettings, client, lastSuccessfulSettings);
    if (session !== deviceStorage) return false;
    if (jsSettings) lastSuccessfulSettings = jsSettings;

    // Firmware update info (non-blocking UI banner)
    try { scheduleFwUpdateCheck(jsSettings?.fwVersion); } catch { }

    if (cleanedParts != null) {
      try { jsParts = initial ? JSON.parse(cleanedParts) : parseJsonWithFallback(cleanedParts, 'Parts'); }
      catch (parseErr) {
        if (initial) return false;
        console.warn('Parts JSON failed after recovery', parseErr);
        jsParts = lastSuccessfulParts || null;
      }
    }
    if (jsParts) lastSuccessfulParts = jsParts;

    await sleep(80);
    if (session !== deviceStorage) return false;
    let rawStats = '';
    try {
      const vStats = await client.robustRead(client.chStats);
      if (session !== deviceStorage) return false;
      console.log('[stats] stats characteristic length', vStats?.byteLength ?? (vStats?.buffer?.byteLength));
      updateStandaloneProgress(58);
      rawStats = u8ToStr(vStats);
    } catch (statsReadErr) {
      console.warn('[stats] Stats characteristic read failed; applying settings-only update', statsReadErr);
      if (session !== deviceStorage) return false;
      if (jsSettings) {
        try { applyRemoteSettingsOnly(jsSettings); } catch { }
      }
      return false;
    }

    console.debug('Raw stats text', rawStats);
    const cleanedStats = rawStats ? rawStats.split('\0')[0] : '';
    if (!cleanedStats?.trim() || cleanedStats.trim() === '{}') {
      if (lastSuccessfulStats) {
        jsStats = lastSuccessfulStats;
      } else if (jsSettings) {
        try { applyRemoteSettingsOnly(jsSettings); } catch { }
      }
      if (!jsStats && jsSettings) {
        return false;
      }
    } else {
      try { jsStats = initial ? JSON.parse(cleanedStats) : parseJsonWithFallback(cleanedStats, 'Stats'); }
      catch (parseErr) {
        console.warn('Stats JSON failed after recovery', parseErr);
        jsStats = lastSuccessfulStats || null;
      }
    }
    if (initial && (!jsStats || typeof jsStats !== 'object' || Array.isArray(jsStats) || !Object.keys(jsStats).length)) return false;
    if (jsStats) lastSuccessfulStats = jsStats;
    if (!jsStats && jsSettings) {
      try { applyRemoteSettingsOnly(jsSettings); } catch { }
      return false;
    }

    try {
      // A file listing is useful even on older firmware without sd.get.
      if (initial && session === deviceStorage) await cardMedia.load(session,false);
      if (client.chUi) {
        const statusResponse = await client.requestUiCommand('device.status.get');
        if (session !== deviceStorage) return false;
        if (statusResponse?.ok === true) {
          for (const key of ['soc', 'rtc', 'charging', 'powered', 'externalPower']) {
            if (statusResponse[key] !== undefined) jsStats[key] = statusResponse[key];
          }
          if (session === deviceStorage) {
            reportOta(statusResponse);
            showUsbOff(statusResponse.usbOff);
            if (!savingTheme) showSoundTheme(statusResponse.soundTheme, statusResponse.soundMask ?? themeMask);
            showMute(statusResponse.muted);
            await cardMedia.load(session,statusResponse.sd===1);
            if (session !== deviceStorage) return false;
            wifi.connect(jsSettings,statusResponse);
          }
          updateConnectionMetrics({ status: statusResponse, rssi: client.rssi });
        }
      }
    } catch (statusErr) {
      console.warn('Extended device status skipped:', statusErr?.message || statusErr);
      updateConnectionMetrics({ rssi: client.rssi });
    }

    if (session !== deviceStorage) return false;
    // Resolve the browser even when device.status.get was unavailable.
    if (initial && session === deviceStorage && !jsSettings?.requireConsent && !jsStats?.requireConsent)
      files.connect(session,client.chUi ? jsSettings : {});

    // Firmware may signal consent requirement in-band
    if (jsSettings?.requireConsent || jsStats?.requireConsent) {
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        return client.device?.transport === 'usb' ? Ln.statusAwaitingUsbConsent : Ln.statusAwaitingConsent;
      });
      console.warn('Device reports consent required for info reads.');
      return false;
    }

    console.log('[stats] settings parsed keys', Object.keys(jsSettings || {}));
    console.log('[stats] stats parsed keys', Object.keys(jsStats || {}));
    if (jsParts) console.log('[stats] parts parsed keys', Object.keys(jsParts || {}));
    updateStandaloneProgress(78);

    liveView.metrics(jsStats);
    updateFromJson({ jsStats, jsSettings, jsParts });
    applyRemoteHardwareId(jsSettings);
    await refreshPairedAppsCard(jsSettings);
    if (session !== deviceStorage) return false;
    updateStandaloneProgress(100);
    try { setStatusKey('statusUpdated', L?.statusUpdated); } catch {
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        return Ln.statusUpdated || 'Ready.';
      });
    }
    return true;
  } catch (e) {
    if (session !== deviceStorage) return false;
    console.error(e);
    const errMsg = e?.message || String(e);
    status(() => {
      const Ln = i18n[getLang()] || i18n.en;
      const formatter = Ln.statusReadFailed || ((msg) => `Read failed: ${msg}`);
      return formatter(errMsg);
    });
    return false;
  } finally {
    if (standaloneActive) {
      standaloneProgressComplete(400);
    }
  }
}

async function refreshUntilValid(connected) {
  for (let i = 0; i < 5 && connected(); i++) {
    // A previous device or a partial read must not satisfy the initial transfer.
    lastSuccessfulSettings = lastSuccessfulStats = lastSuccessfulParts = null;
    if (await refreshOnce(true)) return;
    if (i === 2 && connected()) await client.reacquire();
    if (i < 4 && connected()) await sleep(250 * (i + 1));
  }
  throw new Error('Incomplete device information');
}

// Pref/stat writers using pacing
async function writePrefKey(key, type, value) {
  let valBytes;
  switch (type) {
    case 0x01: valBytes = new Uint8Array([value ? 1 : 0]); break;
    case 0x11: valBytes = new Uint8Array([Number(value) & 0xff]); break;
    case 0x12: { const v = Number(value) >>> 0; valBytes = new Uint8Array([v & 0xff, (v >> 8) & 0xff]); } break;
    case 0x14: valBytes = le32(value); break;
    case 0x21: valBytes = le32(value); break;
    case 0x18: valBytes = le32(value).concat(le32(0)); break; // not used here; kept simple
    case 0x31: valBytes = new TextEncoder().encode(String(value)); break;
    default: throw new Error('bad type');
  }
  const payload = packKV(0x50, type, key, valBytes);
  await client.chCtrl.writeValue(payload);
  await client.waitReady();
}
async function writeStatKey(key, type, value) {
  let valBytes;
  switch (type) {
    case 0x11: valBytes = new Uint8Array([Number(value) & 0xff]); break;
    case 0x12: { const v = Number(value) >>> 0; valBytes = new Uint8Array([v & 0xff, (v >> 8) & 0xff]); } break;
    case 0x14: valBytes = le32(value); break;
    case 0x18: { // u64
      const hi = (BigInt(value) >> 32n) & 0xffffffffn;
      const lo = BigInt(value) & 0xffffffffn;
      const b = new Uint8Array(8);
      const le32x = (n) => { const a = new Uint8Array(4); const x = Number(n) & 0xffffffff; a[0] = x & 255; a[1] = (x >> 8) & 255; a[2] = (x >> 16) & 255; a[3] = (x >> 24) & 255; return a; };
      b.set(le32x(lo), 0); b.set(le32x(hi), 4);
      valBytes = b;
    } break;
    default: throw new Error('bad type');
  }
  const payload = packKV(0x53, type, key, valBytes);
  await client.chCtrl.writeValue(payload);
  await client.waitReady();
}

async function handleConnect(transport='bluetooth') {
  const L = i18n[getLang()];
  const step = (key, percent) => {
    setStatusKey(key, L[key]);
    reportConnection(percent, key);
  };
  let choosing = true;
  try {
    stopSettingsPolling();
    fwLastDeviceVersion = fwPendingDeviceVersion = null;
    clearFwUpdateBanner();
    step('statusRequestingDevice', 0);
    await client.connect((key, percent) => {
      choosing = false;
      step(key, percent);
    },transport);
    startStorage(getLang());
    const session = deviceStorage;
    const connected = () => session === deviceStorage && client.consentOk && client.device?.gatt?.connected;
    const check = () => {
      if (!connected()) throw new Error('Device disconnected');
    };
    check();
    updateConnectionAction();
    intentions.onConnected();
    setWallpaperConsent(true);
    setHistoryConsent(true);

    step('statusReadingInfo', 20);
    await refreshUntilValid(connected);
    check();
    step('statusBindingWallpaper', 40);
    await attachWallpaperFS(client.server);
    check();
    client.chUi?.addEventListener('characteristicvaluechanged', onDeviceStatus);
    await backgrounds.load();
    check();
    if (intentions.isAvailable()) {
      step('statusLoadingIntentions', 55);
      const complete = await intentions.refresh({
        silent: true, initial: true,
        onProgress: fraction => reportConnection(55 + 20 * fraction)
      });
      if (!complete) throw new Error('Incomplete intentions');
      check();
    }
    step('statusLoadingHistory', 75);
    primeHistoryServer(client.server);
    setHistoryProgressDelegated(true);
    setHistoryProgressReporter(pct => reportConnection(78 + 0.19 * pct));
    await attachHistoryFS(client.server, { autoFetch: false });
    check();
    reportConnection(78);
    await refreshHistory();
    check();
    step('statusHistoryReady', 98);

    // Subscribe to settings live updates
    const needsSettingsPoll = platformFlags?.isBluefy || platformFlags?.isLikelyIOS;
    if (client.chSettings) {
      let notifReady = false;
      try {
        await client.chSettings.startNotifications();
        notifReady = true;
      } catch (err) {
        console.warn('Settings startNotifications failed', err);
      }
      client.chSettings.addEventListener('characteristicvaluechanged', (ev) => {
        if (deviceStorage !== session || ev.target !== client.chSettings) return;
        try {
          const u8 = new Uint8Array(ev.target.value.buffer, ev.target.value.byteOffset, ev.target.value.byteLength);
          const textPayload = new TextDecoder().decode(u8);
          applySettingsPayload(textPayload, 'Settings-notif');
        } catch (e) { console.warn('settings notif parse failed', e); }
      });
      if (!notifReady || needsSettingsPoll) {
        startSettingsPolling(!notifReady ? 'notifications failed' : 'ios/bluefy safeguard');
      }
      if (!settingsRealtime.timer) startSettingsPolling('post-subscribe');
    }
    check();
    setCardsMuted(false);
    remoteAPI.onRemoteAvailability({ touch: !!client.touchChar, keys: !!client.keysChar });
    $('refreshBtn').disabled = false;
    unifiedBackup.updateButtons(false, true);
    for (const id of ['slDispBright','slWallBright','swPreset','swAutosave']) $(id).disabled = false;
    liveView.ready();
    setStatusKey('statusReady', L.statusReady);
    await revealDashboard(connected);
    if (connected()) {
      webMCP.connect(connected);
      showPendingOta();
    }
  } catch (error) {
    const cancelled = choosing && error.name === 'NotFoundError';
    if (!cancelled) console.warn('Initial sync failed', error);
    const message = cancelled ? (transport === 'bluetooth' ? 'bluetooth-picker' : '') : error.name === 'NotAllowedError' ? L.consentFailed : L.syncFailed;
    await handleDisconnect(!!client.device?.gatt?.connected, message);
  } finally {
    setHistoryProgressDelegated(false);
    setHistoryProgressReporter(null);
  }
}

async function handleDisconnect(closeGatt = true, message = '') {
  manualRefresh = null;
  webMCP.disconnect();
  // Cover the last complete screen before any component drops its hardware profile.
  showConnection(message || intentions.disconnectMessage());
  pendingOta = null;
  $('otaNotice').close();
  showSoundTheme(null, 0);
  pendingUsbOff = null;
  usbOff = null;
  $('usbOffError').textContent = '';
  showUsbOff();
  client.chUi?.removeEventListener('characteristicvaluechanged', onDeviceStatus);
  showMute(null);
  wifi.reset();
  files.reset();
  cardMedia.reset();
  backgrounds.reset();
  stopStorage();
  try { resetWallpaperFS(); } catch { }
  try { await resetHistoryCard(); } catch { }
  stopSettingsPolling();
  fwLastDeviceVersion = null;
  fwPendingDeviceVersion = null;
  lastPairingMeta = { supported: false, count: 0, max: null };
  lastPairingSlots = [];
  pairingRefreshSeq++;
  try { clearFwUpdateBanner(); } catch { }
  try { resetConnectionMetrics(); } catch { }
  if (closeGatt) {
    try { await client.disconnect(); } catch (error) { console.warn('Disconnect failed', error); }
  }
  intentions.onDisconnected();
  setCardsMuted(true);
  const L = i18n[getLang()];
  try { setStatusKey('statusDisconnected', L?.statusDisconnected); } catch {
    status(() => {
      const Ln = i18n[getLang()] || i18n.en;
      return Ln.statusDisconnected || 'Disconnected.';
    });
  }
  $('refreshBtn').disabled = true;
  unifiedBackup.updateButtons(false, false);
  $('swHaptic').disabled = true;
  for (const id of ['rowFeedback','rowClockFormat','rowDateFormat']) $(id).hidden = true;
  $('swAutosave').disabled = true;
  $('swPreset').disabled = true;
  $('slDispBright').disabled = true;
  $('slWallBright').disabled = true;
  remoteAPI.onRemoteAvailability({ touch: false, keys: false });
  remoteAPI.setHardwareId('');
  setHistoryConsent(false);
  setWallpaperConsent(false);
}

// UI handlers
let updatingFromDevice = false;
const settingsRealtime = { timer: null, inFlight: false };
let settingsFailCount = 0;

async function applySettingsPayload(textPayload, contextLabel) {
  if (!textPayload) return;
  const trimmed = textPayload.split('\0')[0];
  if (!trimmed.trim() || trimmed.trim() === '{}') return;
  try {
    const js = parseJsonWithFallback(trimmed, contextLabel, { dropEntries: true });
    if (!js || js.requireConsent) return;
    const session = deviceStorage;
    const prior = lastSuccessfulSettings;
    // Polling repeats the same compact packet. Query sliders on explicit
    // refresh and actual notifications, not on every keepalive read.
    await completeBrightness(js, contextLabel === 'Settings-poll' ? null : client, prior);
    if (session !== deviceStorage || (contextLabel === 'Settings-poll' && prior !== lastSuccessfulSettings)) return;
    lastSuccessfulSettings = js;
    updatingFromDevice = true;
    applyRemoteSettingsOnly(js);
    refreshPairedAppsCard(js).catch((err) => console.warn('Paired-app refresh failed:', err?.message || err));
    try { scheduleFwUpdateCheck(js?.fwVersion); } catch { }
  } catch (err) {
    console.warn(`${contextLabel} parse failed`, err);
  } finally {
    updatingFromDevice = false;
  }
}

const liveView = initLiveView(client, getLang, () =>
  manualRefresh || wifi.busy() || files.busy() || wallpaperBusy() || backgrounds.busy() || changingConnection || settingsRealtime.inFlight || standaloneProgress.active ||
  progAggregateActive() || !!document.querySelector('#globalProg:not([hidden]):not(.idle)'), () => ({...liveWallpaperCatalog(),sdPicture:cardMedia.picture()}));

function applyRemoteHardwareId(settings) {
  if (deviceStorage) { liveView.settings(settings); showMute(supportsAudioSettings(settings) ? settings?.audio?.muted : null); }
  const hw = String(settings?.hardwareId || settings?.hwType || settings?.hardware || settings?.hw || '').trim().toLowerCase();
  if (!hw) return;
  if (deviceStorage) document.dispatchEvent(new CustomEvent('sr-hardware', { detail: hw }));
  deviceStorage?.setHardware(hw);
  showUsbOff();
  remoteAPI.setHardwareId(hw);
}

function applyRemoteSettingsOnly(settings) {
  applyRemoteHardwareId(settings);
  updateSettingsOnly(settings);
}

function stopSettingsPolling() {
  if (settingsRealtime.timer) {
    clearInterval(settingsRealtime.timer);
    settingsRealtime.timer = null;
  }
  settingsRealtime.inFlight = false;
  settingsFailCount = 0;
}

function startSettingsPolling(reason = 'fallback') {
  if (settingsRealtime.timer) return;
  console.log('[settings] starting poll loop', reason);
  const interval = (platformFlags?.isBluefy || platformFlags?.isLikelyIOS) ? 1200 : 2200;
  settingsRealtime.timer = setInterval(async () => {
    if (manualRefresh || progAggregateActive() || changingConnection || wifi.busy() || files.busy() || wallpaperBusy() || backgrounds.busy() || !client?.chSettings || settingsRealtime.inFlight) return;
    settingsRealtime.inFlight = true;
    const session = deviceStorage;
    try {
      const v = await client.robustRead(client.chSettings);
      const raw = u8ToStr(v);
      if (session !== deviceStorage) return;
      await applySettingsPayload(raw, 'Settings-poll');
      settingsFailCount = 0;
    } catch (err) {
      if (session !== deviceStorage) return;
      console.warn('Settings poll read failed', err?.message || err);
      settingsFailCount++;
      if (settingsFailCount >= 3) {
        settingsFailCount = 0;
        try {
          console.warn('Settings poll triggering characteristic reacquire');
          await client.reacquire();
        } catch (reErr) {
          console.warn('Settings poll reacquire failed', reErr?.message || reErr);
        }
      }
    } finally {
      if (session === deviceStorage) settingsRealtime.inFlight = false;
    }
  }, interval);
}
let manualRefresh = null;
let changingConnection = false;
function updateConnectionAction() {
  const button = $('connectBtn');
  const connected = !!client.device?.gatt?.connected;
  const labels = i18n[getLang()] || i18n.en;
  // Keep manual choices until the Bluetooth session actually changes.
  if ((button.dataset.connected === 'true') !== connected) {
    $('historyEditor').open = connected && !!document.getElementById(location.hash.slice(1))?.closest('#historyEditor');
    $('intentionsEditor').open = connected;
  }
  button.dataset.connected = String(connected);
  button.textContent = connected ? labels.disconnect + (client.device?.transport==='usb' ? ' · USB' : '') : labels.connect;
  button.disabled = changingConnection;
  for (const id of ['splashConnect', 'splashUSB']) {
    const control = $(id);
    if (control) control.disabled = changingConnection;
  }
}

async function changeConnection(action) {
  if (changingConnection) return;
  changingConnection = true;
  updateConnectionAction();
  try {
    await action();
  } finally {
    changingConnection = false;
    updateConnectionAction();
  }
}

function wireControls() {
  updateConnectionAction();
  $('connectBtn').addEventListener('click', () =>
    changeConnection(client.device?.gatt?.connected ? handleDisconnect : handleConnect));
  client.addEventListener('disconnected', () => {
    if (client.device?.gatt?.connected) return;
    if (!changingConnection) {
      void changeConnection(() => handleDisconnect(false));
      return;
    }
    webMCP.disconnect();
    // A link may drop during the final fade into a freshly connected session.
    if (!$('dashboardSplash').open || $('dashboardSplash').dataset.phase === 'reading') showConnection();
    stopStorage();
    resetWallpaperFS();
    void resetHistoryCard();
  });
  $('refreshBtn').addEventListener('click', async () => {
    const session = deviceStorage;
    if (!session || manualRefresh || changingConnection || progAggregateActive() ||
        backgrounds.busy() || files.busy() || wifi.busy() || wallpaperBusy()) return;
    manualRefresh = session;
    $('refreshBtn').disabled = true;
    const current = () => session === deviceStorage && client.consentOk && client.device?.gatt?.connected;
    try {
      if (!await intentions.beforeRefresh() || !current()) return;
      // Let the last background poll finish before reading a new snapshot.
      const deadline = performance.now() + 10000;
      while (settingsRealtime.inFlight && current()) {
        if (performance.now() >= deadline) {
          setStatusText(i18n[getLang()].refreshIncomplete);
          return;
        }
        await sleep(40);
      }
      if (!current()) return;
      await refreshDashboard(current);
    } finally {
      if (manualRefresh === session) {
        manualRefresh = null;
        if (current()) $('refreshBtn').disabled = false;
      }
    }
  });

  async function refreshDashboard(current) {
    const L = i18n[getLang()];
    const plan = [
      { id: 'stats', weight: 45 },
      { id: 'history', weight: 35 },
      { id: 'intentions', weight: 20 },
    ];
    const segTimers = new Map();

    const updateSegment = (id, value) => {
      const seg = segTimers.get(id);
      const clamped = Math.max(0, Math.min(100, Number(value) || 0));
      if (seg) seg.current = Math.max(seg.current, clamped);
      progAggregateSet(id, clamped);
    };

    const beginSegment = (id, { initial = 10, peak = 85, duration = 8000 } = {}) => {
      const safeInitial = Math.max(0, Math.min(initial, peak));
      progAggregateEnter(id);
      progAggregateSet(id, safeInitial);
      const seg = {
        initial: safeInitial,
        peak,
        duration,
        current: safeInitial,
        timer: null,
      };
      const startTs = Date.now();
      seg.timer = setInterval(() => {
        const elapsed = Date.now() - startTs;
        const ratio = Math.min(1, elapsed / seg.duration);
        const computed = seg.initial + (seg.peak - seg.initial) * ratio;
        if (computed > seg.current) {
          seg.current = computed;
          progAggregateSet(id, computed);
        }
        if (ratio >= 1 && seg.timer) {
          clearInterval(seg.timer);
          seg.timer = null;
        }
      }, 420);
      segTimers.set(id, seg);
      return seg;
    };

    const finishSegment = (id, finalValue = 100) => {
      const seg = segTimers.get(id);
      if (seg?.timer) {
        clearInterval(seg.timer);
        seg.timer = null;
      }
      if (id === 'history') {
        try { setHistoryProgressReporter(null); } catch { }
        try { setHistoryProgressDelegated(false); } catch { }
      }
      segTimers.delete(id);
      progAggregateLeave(id);
      progAggregateSet(id, Math.max(0, Math.min(100, Number(finalValue) || 0)));
    };

    try { globalProgressStart(L?.statusRefreshing || 'Refreshing…', 100); } catch { }
    progAggregateStart(plan);

    try {
      let incomplete = false;
      const statsSeg = beginSegment('stats', { initial: 12, peak: 85, duration: 6500 });
      let statsOk = false;
      try {
        statsOk = await refreshOnce();
      } catch (err) {
        incomplete = true;
        console.warn('Stats refresh during manual refresh failed:', err);
      } finally {
        const target = statsOk ? Math.max(statsSeg.initial + 30, 72) : statsSeg.initial + 20;
        updateSegment('stats', Math.min(100, target));
        finishSegment('stats');
      }

      if (!current()) return;
      const historySeg = beginSegment('history', { initial: 10, peak: 88, duration: 8000 });
      try {
        setHistoryProgressDelegated(true);
        setHistoryProgressReporter((pct) => {
          const normalized = Math.max(0, Math.min(100, Number(pct) || 0));
          const mapped = historySeg.initial + (historySeg.peak - historySeg.initial) * (normalized / 100);
          if (mapped > historySeg.current) {
            historySeg.current = mapped;
            progAggregateSet('history', mapped);
          }
        });
        let historySucceeded = false;
        try {
          await refreshHistory();
          historySucceeded = true;
        } catch (e) {
          incomplete = true;
          console.warn('History refresh failed:', e);
        } finally {
          const target = historySucceeded ? Math.max(historySeg.initial + 40, 92) : historySeg.initial + 20;
          updateSegment('history', Math.min(100, target));
        }
      } finally {
        finishSegment('history');
      }

      if (!current()) return;
      const intentSeg = beginSegment('intentions', { initial: 12, peak: 85, duration: 6000 });
      let intentionsSucceeded = false;
      try {
        intentionsSucceeded = await intentions.refresh({ silent: true });
      } catch (e) {
        console.warn('Intentions refresh failed:', e);
      } finally {
        const target = intentionsSucceeded ? Math.max(intentSeg.initial + 35, 88) : intentSeg.initial + 18;
        updateSegment('intentions', Math.min(100, target));
        finishSegment('intentions');
      }

      if (current()) await backgrounds.load();
      if (current() && (incomplete || !statsOk || (intentions.isAvailable() && !intentionsSucceeded))) {
        setStatusText(L.refreshIncomplete);
      }
    } finally {
      try { setHistoryProgressReporter(null); } catch { }
      try { setHistoryProgressDelegated(false); } catch { }
      for (const [id, seg] of segTimers) {
        if (seg.timer) clearInterval(seg.timer);
        progAggregateLeave(id);
        progAggregateSet(id, 100);
      }
      segTimers.clear();
      progAggregateDone();
    }
  }

  // Settings switches and sliders
  $('swPreset').addEventListener('change', async (e) => {
    if (updatingFromDevice) return;
    try {
      $('swAutosave').disabled = e.target.checked;
      await writePrefKey("m-preset-en", 0x01, e.target.checked ? 1 : 0);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
      });
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
        return formatter(errMsg);
      });
    }
  });
  $('swAutosave').addEventListener('change', async (e) => {
    if (updatingFromDevice) return;
    try {
      $('swPreset').disabled = e.target.checked;
      await writePrefKey("m-autosave-en", 0x01, e.target.checked ? 1 : 0);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
      });
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
        return formatter(errMsg);
      });
    }
  });
  $('swHaptic').addEventListener('change', async (e) => {
    if (!feedbackKind(lastSuccessfulSettings)) return;
    if (updatingFromDevice) return;
    try {
      await writePrefKey("haptic-en", 0x01, e.target.checked ? 1 : 0);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
      });
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
        return formatter(errMsg);
      });
    }
  });

  $('swAudio')?.addEventListener('change', async (e) => {
    if (updatingFromDevice) return;
    try {
      await writePrefKey("audio-en", 0x01, e.target.checked ? 1 : 0);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
      });
    } catch (err) {
      console.error(err);
      const errMsg = err?.message || String(err);
      status(() => {
        const Ln = i18n[getLang()] || i18n.en;
        const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
        return formatter(errMsg);
      });
    }
  });

  let audioVolumeDebounce = null;
  $('slAudioVolume')?.addEventListener('input', (e) => {
    $('audioVolumeVal').textContent = e.target.value + '%';
    if (updatingFromDevice) return;
    const val = Math.max(0, Math.min(100, Number(e.target.value | 0)));
    if (audioVolumeDebounce) clearTimeout(audioVolumeDebounce);
    audioVolumeDebounce = setTimeout(async () => {
      try {
        await writePrefKey("audio-vol", 0x21, val);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
        });
      } catch (err) {
        console.error(err);
        const errMsg = err?.message || String(err);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
          return formatter(errMsg);
        });
      }
    }, 250);
  });

  let audioFeedbackDebounce = null;
  $('slAudioFeedbackVolume')?.addEventListener('input', (e) => {
    $('audioFeedbackVolumeVal').textContent = e.target.value + '%';
    if (updatingFromDevice) return;
    const val = Math.max(0, Math.min(100, Number(e.target.value | 0)));
    if (audioFeedbackDebounce) clearTimeout(audioFeedbackDebounce);
    audioFeedbackDebounce = setTimeout(async () => {
      try {
        await writePrefKey("afeed-vol", 0x21, val);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
        });
      } catch (err) {
        console.error(err);
        const errMsg = err?.message || String(err);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
          return formatter(errMsg);
        });
      }
    }, 250);
  });

  let brDebounce = null;
  $('slDispBright').addEventListener('input', (e) => {
    $('slDispBrightVal').textContent = e.target.value + '%';
    if (updatingFromDevice) return;
    const val = Math.max(0, Math.min(100, Number(e.target.value | 0)));
    if (brDebounce) clearTimeout(brDebounce);
    brDebounce = setTimeout(async () => {
      try {
        await writePrefKey("disp-bright", 0x21, val);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
        });
      } catch (err) {
        console.error(err);
        const errMsg = err?.message || String(err);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
          return formatter(errMsg);
        });
      }
    }, 140);
  });

  let wbDebounce = null;
  $('slWallBright').addEventListener('input', (e) => {
    $('wallBrightVal').textContent = e.target.value + '%';
    if (updatingFromDevice) return;
    const val = Math.max(0, Math.min(100, Number(e.target.value | 0)));
    if (wbDebounce) clearTimeout(wbDebounce);
    wbDebounce = setTimeout(async () => {
      try {
        await writePrefKey("wall-bright", 0x21, val);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
        });
      } catch (err) {
        console.error(err);
        const errMsg = err?.message || String(err);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
          return formatter(errMsg);
        });
      }
    }, 140);
  });

  let formatBusy = false;
  for (const [id, mask] of [['clockFormat',1],['dateFormat',2]]) {
    $(id).addEventListener('change', async (event) => {
      const current = lastSuccessfulSettings?.fmt;
      if (formatBusy || updatingFromDevice || !deviceStorage || !validFormat(current)) return;
      const session = deviceStorage;
      const fmt = (current & ~mask) | Number(event.target.value);
      formatBusy = true;
      $('clockFormat').disabled = $('dateFormat').disabled = true;
      try {
        await writePrefKey('fmt', 0x11, fmt);
        if (session !== deviceStorage) return;
        lastSuccessfulSettings = {...lastSuccessfulSettings,fmt};
        applyRemoteSettingsOnly(lastSuccessfulSettings);
        status(() => (i18n[getLang()] || i18n.en).settingsSaved);
      } catch (err) {
        if (session !== deviceStorage) return;
        applyRemoteSettingsOnly(lastSuccessfulSettings);
        status(() => (i18n[getLang()] || i18n.en).statusWriteFailed(String(err)));
      } finally {
        formatBusy = false;
      }
    });
  }
  const selShutdown = $('selShutdown');
  if (selShutdown) {
    selShutdown.addEventListener('change', async (e) => {
      if (updatingFromDevice) return;
      const val = Number(e.target.value);
      try {
        await writePrefKey("a-shut", 0x21, val);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          return Ln.settingsSaved || Ln.statusUpdated || 'Settings updated.';
        });
      } catch (err) {
        console.error(err);
        const errMsg = err?.message || String(err);
        status(() => {
          const Ln = i18n[getLang()] || i18n.en;
          const formatter = Ln.statusWriteFailed || ((msg) => `Write failed: ${msg}`);
          return formatter(errMsg);
        });
      }
    });
  }

  // Lang selector
  wireLangSelector(() => {
    // refresh labels + charts when language changes
    webMCP.render();
    deviceStorage?.setLanguage(getLang());
    cardMedia.render();
    liveView.refresh();
    try { intentions.onLangChange(); } catch { }
  });
}

// Remote control init (needs to read chars on connection)
const remoteAPI = (function () {
  let api = { onRemoteAvailability: () => { }, setHardwareId: () => { } };
  return api;
})();

// Boot
(function init() {
  initThemeToggle();
  initCharts();
  const requested = new URLSearchParams(location.search).get('lang');
  const picker = document.getElementById('langSelect');
  if (requested && Array.from(picker.options).some(option => option.value === requested)) picker.value = requested;
  setLang(picker.value || 'pl');
  webMCP.render();
  applyI18n();

  // remote module setup
  const r = initRemote({
    getTouchChar: () => client.touchChar,
    getKeysChar: () => client.keysChar,
    i18nL: i18n[getLang()],
  });
  remoteAPI.onRemoteAvailability = r.onRemoteAvailability;
  remoteAPI.setHardwareId = r.setHardwareId;
  remoteAPI.command = r.command;

  wireControls();
  void initConnectionScreen(() => changeConnection(handleConnect), () => changeConnection(() => handleConnect('usb')));
})();
