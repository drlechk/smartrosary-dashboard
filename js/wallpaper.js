// wallpaper.js — SPIFFS image explorer for SmartRosary (Wallpaper card)

// --- import i18n dictionary (ESM) ---
import { i18n } from './i18n.js';
import { downloadBlob, openFilePicker, loadImageSource, globalProgressStart, globalProgressSet, globalProgressDone, progAggregateActive, platformFlags, isLikelyGattError } from './utils.js';
import { makeLogger } from './debug-log.js';

const log = (...args) => console.log('[wallpaper]', ...args);
const dbg = makeLogger('wallpaper');
const isBluefyClient = !!(platformFlags && platformFlags.isBluefy);
const isChromeFamily = !!(platformFlags && platformFlags.isChromeFamily);
const isAndroidChrome = !!(platformFlags && platformFlags.isAndroidChrome);
const CANVAS_BG = '#2f3642';
const BLUEFY_FLUSH_ROWS = 24;
const BLUEFY_FLUSH_INTERVAL_MS = 140;
const FS_READ_READY_CMD = 0x13;
const FS_READ_READY_ARM = 0x80;
const FS_READ_READY_RELEASE = 0x01;
const FS_READ_READY_CANCEL = 0x40;

let debugWallpaperChunks = false;
try {
  const stored = window?.localStorage?.getItem('wpChunkDebug') === '1';
  debugWallpaperChunks = stored || isBluefyClient;
} catch {}
const logChunk = (...args) => { if (debugWallpaperChunks) log(...args); };

let wpLang = 'en';
export function setWallpaperLang(code) {
  wpLang = (i18n && i18n[code]) ? code : 'en';
}
const WP = () => (i18n?.[wpLang]?.wp || i18n.en.wp);

function _applyStaticTexts() {
  if (ui.title)      ui.title.textContent      = WP().title || 'Wallpaper';
  if (ui.selectBtn)  ui.selectBtn.textContent  = WP().select || 'Select file…';
  if (ui.uploadBtn)  ui.uploadBtn.textContent  = WP().upload || 'Upload';
  if (ui.saveBinBtn) ui.saveBinBtn.textContent = WP().saveBin || 'Save .bin';
  if (ui.savePngBtn) ui.savePngBtn.textContent = WP().savePng || 'Save .png';
  if (ui.fullMsg) {
    const rawMsg = WP().fullBanner || '🚫 Storage full (5/5) — delete one on the device first.';
    ui.fullMsg.textContent = rawMsg.replace('5/5', `${MAX_IMAGES}/${MAX_IMAGES}`);
  }

  const thFile    = document.querySelector('#wpFilesPanel thead th.name');
  const thSize    = document.querySelector('#wpFilesPanel thead th.size');
  const thActions = document.querySelector('#wpFilesPanel thead th.actions');
  if (thFile)    thFile.textContent    = WP().thFile    || 'File';
  if (thSize)    thSize.textContent    = WP().thSize    || 'Size';
  if (thActions) thActions.textContent = WP().thActions || 'Actions';

  if (ui.presetSelect) {
    ui.presetSelect.title = WP().presetTitle || 'Choose a preset';
   // Only update existing placeholder; do NOT create here
   const ph = ui.presetSelect.querySelector('option[data-placeholder], option[value=""]');
   if (ph) ph.textContent = WP().presetPlaceholder || '— Preset —';
  }
}


// Small helpers for localized strings
export function applyWallpaperI18n() {
  const w = WP();
  if (ui.title)      ui.title.textContent      = w.title;
  if (ui.selectBtn)  ui.selectBtn.textContent  = w.select;
  if (ui.uploadBtn)  ui.uploadBtn.textContent  = w.upload;
  if (ui.saveBinBtn) ui.saveBinBtn.textContent = w.saveBin;
  if (ui.savePngBtn) ui.savePngBtn.textContent = w.savePng;
  if (ui.fullMsg) {
    const rawMsg = w.fullBanner || '🚫 Storage full (5/5) — delete one on the device first.';
    ui.fullMsg.textContent = rawMsg.replace('5/5', `${MAX_IMAGES}/${MAX_IMAGES}`);
  }

  // Table headers
  const thFile    = document.querySelector('#wpFilesPanel thead th.name');
  const thSize    = document.querySelector('#wpFilesPanel thead th.size');
  const thActions = document.querySelector('#wpFilesPanel thead th.actions');
  if (thFile)    thFile.textContent    = w.thFile;
  if (thSize)    thSize.textContent    = w.thSize;
  if (thActions) thActions.textContent = w.thActions;

  // Preset select placeholder
  if (ui.presetSelect) {
    ui.presetSelect.title = w.presetTitle;
    const ph = ui.presetSelect.querySelector('option[data-placeholder], option[value=""]');
    if (ph) ph.textContent = w.presetPlaceholder;
  }
}

// ==== SPIFFS UUIDs (do not clash with existing OTA UUIDs) ====
const FS_SVC_UUID  = "12345678-1234-5678-1234-56789abcf000";
const FS_CTRL_UUID = "12345678-1234-5678-1234-56789abcf001";
const FS_INFO_UUID = "12345678-1234-5678-1234-56789abcf002";
const FS_DATA_UUID = "12345678-1234-5678-1234-56789abcf003";
const FS_STAT_UUID = "12345678-1234-5678-1234-56789abcf004";
const bluefyReadGate = { armed:false };

const TAG_LIST = 0xE0;   // ... 0xE1 (chunked listing)
const TAG_DATA = 0x90;   // ... 0x91 (read/write data)

export let MAX_IMAGES = 5;

export function setWallpaperMaxImages(max) {
  if (MAX_IMAGES !== max) {
    MAX_IMAGES = max;
    _applyStaticTexts();
    if (typeof files !== 'undefined' && Array.isArray(files)) {
      _renderList({ files });
    }
  }
}

const WALLPAPER_HARDWARE_PROFILES = {
  'esp32-s3-touch-amoled-1-75': {
    width: 466,
    height: 466,
    manifestKey: '466',
    maxImages: 10,
    round: true,
  },
  'esp32-s3-touch-amoled-1-8-portrait': {
    width: 368,
    height: 448,
    manifestKey: '368x448',
    maxImages: 10,
    round: false,
  },
  'esp32-s3-touch-amoled-1-8-landscape': {
    width: 448,
    height: 368,
    manifestKey: '448x368',
    maxImages: 10,
    round: false,
  },
};

function wallpaperProfileForHardware(hwId) {
  return WALLPAPER_HARDWARE_PROFILES[hwId] || {
    width: 240,
    height: 240,
    manifestKey: '240',
    maxImages: 5,
    round: true,
  };
}

export function wallpaperMaxImagesForHardware(hwId) {
  return wallpaperProfileForHardware(hwId).maxImages;
}

let TARGET_W = 240, TARGET_H = 240;

// Adaptive upload/read controls
const CHUNK_MAX = 200;         // your previous cap
const CHUNK_MIN = 40;          // conservative floor
const CHUNK_STEP_UP = 16;      // how we ramp back up
const CREDIT_STALL_MS = 2000;  // backoff if no credits for this long
const PROGRESS_HARD_TIMEOUT_MS = 30000; // abort if no progress this long

let lastCreditTs = 0;
let lastProgressTs = 0;

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const ui = {
  // header + state
  title: $('wpTitle'),
  listBtn: $('wpListBtn'),
  conn: $('wpConn'),

  // file table
  filesPanel: $('wpFilesPanel'),
  filesBody: $('wpFiles'),

  // canvas + progress
  canvas: $('wpCanvas'),
  prog: $('wpProg'),
  progText: $('wpProgText'),

  // actions
  selectBtn: $('wpSelectBtn'),     // open picker
  uploadBtn: $('wpUploadBtn'),     // Upload staged buffer
  fileInput: $('wpFileInput'),

  // optional preset select (safe if missing)
  presetSelect: $('wpPresetSelect'),

  // downloads (optional, after READ)
  saveBinBtn: $('wpSaveBinBtn'),
  savePngBtn: $('wpSavePngBtn'),

  fullMsg:       $('wpFullMsg'),       // 🚫 5/5 banner
};



// ---------- State ----------
let serverRef = null;
let fsCtrl=null, fsInfo=null, fsData=null, fsStat=null;
let fsCredits = 0;
let fsLastError = null; // latest FS error from status stream
let fsBindPromise = null;

let consent = false;
let connected = false;

let files = [];
let lastShownName = null; // normalized "/name.bin" last "show" sent to device

// staged upload (selected by user but not auto-uploaded)
let staged = { type:null, name:null, bytes:null, w:0, h:0, pixelOffset:4, fromCanvas:false };

let dlBlob = null;     // for Save .bin after read

// visible view context + offscreen work canvas
let viewCtx = null;
let workCanvas = null, workCtx = null;

// read-in-progress
let readState = null;

// busy flags so idle status packets don't hide progress mid-transfer
const busy = { uploading:false, reading:false };
let currentGlobalProgressLabel = null;
let currentGlobalProgressMax = null;

// ---------- Utils ----------
function _gattPropsSnapshot(char) {
  try {
    const p = char?.properties;
    if (!p) return null;
    return {
      notify: !!p.notify,
      indicate: !!p.indicate,
      read: !!p.read,
      write: !!p.write,
      writeWithoutResponse: !!p.writeWithoutResponse
    };
  } catch {
    return null;
  }
}

function _canDelete() {
  return Array.isArray(files) && files.length > 1;
}

const _norm = (s) => (s && s.startsWith('/') ? s : '/' + s);
const _toKiB = (n) => (n/1024).toFixed(1)+' KiB';
const _sleep = (ms)=>new Promise(r=>setTimeout(r,ms));
const WRITE_GAP_MS = isAndroidChrome ? 18 : (isChromeFamily ? 6 : 0);

function _cleanName(name) {
  let base = (name||'image').replace(/^.*[\\/]/,'').replace(/\s+/g,'');
  if (!/\.(bin|rgb565|565|raw)$/i.test(base)) base = base.replace(/\.[^.]*$/,'') + '.bin';
  return base;
}
function _clip16Bin(name) {
  const ext = '.bin';
  let stem = (name||'image').replace(/\.[^.]*$/,'');
  if (stem.length > 16 - ext.length) stem = stem.slice(0, 16 - ext.length);
  return stem + ext;
}
function _crc32(bytes){
  let crc = 0xFFFFFFFF>>>0;
  for (let i=0;i<bytes.length;i++){
    crc ^= bytes[i];
    for (let j=0;j<8;j++) crc = (crc>>>1) ^ (0xEDB88320 & -(crc & 1));
  }
  return (~crc)>>>0;
}

// ---------- Progress helpers ----------
function _hideProgress() {
  if (ui.prog) ui.prog.value = 0;
  if (ui.progText) ui.progText.textContent = '';
  const wrap = document.querySelector('#wpCard .wp-progress');
  if (wrap) wrap.style.display = 'none';
  if (!progAggregateActive() && currentGlobalProgressLabel) {
    const finalValue = (currentGlobalProgressMax != null && currentGlobalProgressMax > 0)
      ? currentGlobalProgressMax
      : 100;
    try { globalProgressSet(finalValue, currentGlobalProgressLabel); } catch {}
  }
  if (!progAggregateActive()) {
    try { globalProgressDone(400); } catch {}
  }
  currentGlobalProgressLabel = null;
  currentGlobalProgressMax = null;
}

function _showProgress(max, label) {
  if (ui.prog) {
    ui.prog.max = max;
    ui.prog.value = 0;
  }
  if (ui.progText) ui.progText.textContent = label || '';

  const wrap = document.querySelector('#wpCard .wp-progress');
  if (wrap) wrap.style.display = 'flex';   // flex column per CSS
  const effectiveLabel = label || 'Working…';
  const effectiveMax = Number(max) > 0 ? Number(max) : 100;
  currentGlobalProgressMax = effectiveMax;
  if (!progAggregateActive()) {
    try {
      globalProgressStart(effectiveLabel, effectiveMax);
      globalProgressSet(0, effectiveLabel);
      currentGlobalProgressLabel = effectiveLabel;
    } catch {
      currentGlobalProgressLabel = null;
      currentGlobalProgressMax = null;
    }
  } else {
    currentGlobalProgressLabel = null;
    currentGlobalProgressMax = null;
  }
}

// ---------- Muted handling ----------
function _updateMuted(){
  const card = document.getElementById('wpCard');
  if (!card) return;
  const muted = !(connected && consent);
  card.classList.toggle('wp-muted', muted);
  card.classList.toggle('card-muted', muted);
  card.style.removeProperty('opacity');
  card.style.removeProperty('filter');
}

// ---------- Public hooks (ES module) ----------
export function setWallpaperConsent(ok) {
  consent = !!ok;
  _updateMuted();
  _uiEnable(connected && consent);
  if (connected && consent) _list();
}

export async function attachWallpaperFS(server) {
  serverRef = server;
  await _initCanvas();
  _hideProgress(); // ensure hidden on load

  try {
    log('attachWallpaperFS: acquiring filesystem service');
    const fss = await server.getPrimaryService(FS_SVC_UUID);
    fsCtrl = await fss.getCharacteristic(FS_CTRL_UUID); log('attachWallpaperFS: CTRL ready');
    fsInfo = await fss.getCharacteristic(FS_INFO_UUID); log('attachWallpaperFS: INFO ready');
    fsData = await fss.getCharacteristic(FS_DATA_UUID); log('attachWallpaperFS: DATA ready', { props: _gattPropsSnapshot(fsData) });
    fsStat = await fss.getCharacteristic(FS_STAT_UUID); log('attachWallpaperFS: STAT ready');

    const safeStart = async (char, name) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await char.startNotifications();
          log(`attachWallpaperFS: ${name} notifications started${attempt ? ' (retry)' : ''}`);
          await _sleep(120);
          return;
        } catch (err) {
          console.warn(`[wallpaper] ${name} startNotifications attempt ${attempt + 1} failed`, err?.message || err);
          if (attempt === 1) throw err;
          await _sleep(180);
        }
      }
    };

    await safeStart(fsInfo, 'INFO');
    await safeStart(fsData, 'DATA');
    await safeStart(fsStat, 'STAT');

    fsInfo.addEventListener('characteristicvaluechanged', _onFsInfo);
    fsData.addEventListener('characteristicvaluechanged', _onFsData);
    fsStat.addEventListener('characteristicvaluechanged', _onFsStat);
    log('attachWallpaperFS: listeners attached', {
      info: !!fsInfo,
      data: !!fsData,
      stat: !!fsStat
    });

    connected = true;
    _updateMuted();
    _uiEnable(connected && consent);
    log('attachWallpaperFS: ready', { consent });


    if (connected && consent) {
      _list().catch((err) => console.warn('Wallpaper list failed', err));
    }
  } catch (e) {
    connected = false;
    _updateMuted();
    _uiEnable(false);
    log('attachWallpaperFS: failed', e);
    throw e;
  }
}

export function resetWallpaperFS() {
  connected = false;
  fsCtrl=fsInfo=fsData=fsStat=null;
  fsLastError = null;
  fsBindPromise = null;
  _resetUrls();
  _clearPreview();
  _uiEnable(false);
  _updateMuted();
  _hideProgress();
}

function _isInvalidCharError(err) {
  if (!err) return false;
  if (err.name === 'InvalidStateError') return true;
  const msg = String(err.message || '').toLowerCase();
  return msg.includes('no longer valid') || msg.includes('gatt characteristic');
}

function _detachFsListeners() {
  try { fsInfo?.removeEventListener('characteristicvaluechanged', _onFsInfo); } catch {}
  try { fsData?.removeEventListener('characteristicvaluechanged', _onFsData); } catch {}
  try { fsStat?.removeEventListener('characteristicvaluechanged', _onFsStat); } catch {}
  try { fsInfo?.stopNotifications?.(); } catch {}
  try { fsData?.stopNotifications?.(); } catch {}
  try { fsStat?.stopNotifications?.(); } catch {}
}

async function _rebindFsService() {
  if (!serverRef) throw new Error('Wallpaper FS server not attached');
  if (fsBindPromise) return fsBindPromise;

  fsBindPromise = (async () => {
    _detachFsListeners();
    fsCtrl = fsInfo = fsData = fsStat = null;

    const svc = await serverRef.getPrimaryService(FS_SVC_UUID);
    const ctrl = await svc.getCharacteristic(FS_CTRL_UUID);
    const info = await svc.getCharacteristic(FS_INFO_UUID);
    const data = await svc.getCharacteristic(FS_DATA_UUID);
    const stat = await svc.getCharacteristic(FS_STAT_UUID);

    const safeStart = async (char, name) => {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await char.startNotifications();
          log(`_rebindFsService: ${name} notifications started${attempt ? ' (retry)' : ''}`);
          await _sleep(120);
          return;
        } catch (err) {
          console.warn(`[wallpaper] rebind ${name} startNotifications attempt ${attempt + 1} failed`, err?.message || err);
          if (attempt === 1) throw err;
          await _sleep(180);
        }
      }
    };

    await safeStart(info, 'INFO');
    await safeStart(data, 'DATA');
    await safeStart(stat, 'STAT');

    info.addEventListener('characteristicvaluechanged', _onFsInfo);
    data.addEventListener('characteristicvaluechanged', _onFsData);
    stat.addEventListener('characteristicvaluechanged', _onFsStat);

    fsCtrl = ctrl;
    fsInfo = info;
    fsData = data;
    fsStat = stat;
    log('_rebindFsService: characteristics rebound', {
      dataProps: _gattPropsSnapshot(fsData)
    });

    connected = true;
    fsLastError = null;
    fsCredits = 0;
    lastCreditTs = performance.now();
    lastProgressTs = performance.now();
    _updateMuted();
    _uiEnable(connected && consent);
  })();

  try {
    await fsBindPromise;
  } finally {
    fsBindPromise = null;
  }
}

function _isFsActive() {
  try {
    const dev = fsCtrl?.service?.device;
    return !!(dev && dev.gatt && dev.gatt.connected);
  } catch {
    return connected;
  }
}

async function _ensureFsService() {
  if (!fsCtrl || !_isFsActive()) {
    connected = false;
    await _rebindFsService();
  }
}

async function _writeFs(buf) {
  await _ensureFsService();
  let attempts = 0;
  while (true) {
    try {
      await fsCtrl.writeValue(buf);
      if (WRITE_GAP_MS) await _sleep(WRITE_GAP_MS);
      return;
    } catch (err) {
      if (_isInvalidCharError(err)) {
        dbg.error('write:invalidChar', err, { len: buf?.byteLength ?? buf?.length ?? 0 });
        connected = false;
        await _rebindFsService();
        continue;
      }
      if (isChromeFamily && isLikelyGattError(err) && attempts < 2) {
        attempts++;
        dbg.error('write:gattRetry', err, { attempt: attempts, len: buf?.byteLength ?? buf?.length ?? 0 });
        await _sleep(60 * attempts);
        continue;
      }
      dbg.error('write:fail', err, { len: buf?.byteLength ?? buf?.length ?? 0 });
      throw err;
    }
  }
}

// ---------- UI wiring ----------
ui.selectBtn?.addEventListener('click', () => {
  if (!ui.fileInput) return;
  openFilePicker(ui.fileInput);
});

ui.fileInput?.addEventListener('change', async (e) => {

  if (Array.isArray(files) && files.length >= MAX_IMAGES) {
    // Reflect lock purely in UI; no alert needed
    if (ui.fullMsg) ui.fullMsg.style.display = 'block';
    if (ui.uploadBtn) ui.uploadBtn.disabled = true;
    e.target.value = '';
    return;
  }

  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;

  // preview only; do not upload yet
  log('file selected', { name: f.name, type: f.type, size: f.size });
  if (/^image\/(png|jpe?g|webp)$/i.test(f.type) || /\.(png|jpe?g|jpg|webp)$/i.test(f.name)) {
    const imgSource = await loadImageSource(f);
    await _drawToCanvasCover(imgSource);
    staged = { type:'canvas', name:f.name, bytes:null, w:TARGET_W, h:TARGET_H, pixelOffset:4, fromCanvas:true };
  } else if (/\.(bin|rgb565|565|raw)$/i.test(f.name) || /octet-stream/.test(f.type)) {
    const buf = new Uint8Array(await f.arrayBuffer());
    const det = _detectFormat(buf, f.name);
    await _previewRaw(buf, det.w, det.h, det.offset);
    staged = { type:'raw', name:f.name, bytes:buf, w:det.w, h:det.h, pixelOffset:det.offset, fromCanvas:false };
  } else {
    alert(WP().unsupportedFile || 'Unsupported file. Use PNG/JPEG/WebP or RGB565 .bin/.raw.');
    return;
  }

  // enable Upload only when staged and space available & permitted
  if (ui.uploadBtn) ui.uploadBtn.disabled = !(connected && consent) || _isFull();
});

ui.uploadBtn?.addEventListener('click', async () => {
  if (!staged || !staged.type) { alert(WP().select || 'Select file…'); return; }
  if (!connected || !consent) { alert(WP().connectFirst || 'Connect and allow on device first.'); return; }
  if (_isFull()) { alert(WP().fullShort || 'Storage full (5/5). Delete one first.'); return; }

  try {
    log('upload click', { staged });
    if (staged.fromCanvas) {
      await _uploadFromCanvas(staged.name || 'image.bin');
    } else {
      const fname = _clip16Bin(_cleanName(staged.name || 'image.bin'));
      await _uploadBytes(staged.bytes, fname, staged.w, staged.h, staged.pixelOffset);
    }

    _clearStaged();
    if (ui.uploadBtn) ui.uploadBtn.disabled = true;
  } catch (err) {
    console.error('Wallpaper upload failed', err);
    const msg = err?.message || WP().uploadFailed || 'Upload failed.';
    const statusEl = document.getElementById('status');
    if (statusEl) statusEl.textContent = msg;
    if (ui.prog) ui.prog.style.display = 'none';
    if (ui.progText) ui.progText.textContent = msg;
    if (ui.uploadBtn) ui.uploadBtn.disabled = false;
  }
});

// optional manual list refresh (if you keep a button)
ui.listBtn?.addEventListener('click', () => _list());

// ---------- Small helpers ----------
function _isFull(){ return Array.isArray(files) && files.length >= MAX_IMAGES; }

function _uiEnable(ok) {
  log('_uiEnable', { ok, connected, consent, staged: !!staged?.type, full: _isFull() });
  if (ui.listBtn)    ui.listBtn.disabled = !ok; // safe
  if (ui.uploadBtn)  ui.uploadBtn.disabled = !ok || !staged.type || _isFull();
  if (ui.conn)       ui.conn.textContent = ok ? 'Connected' : (WP().connectFirst || 'Connect first to enable');
  // Keep table header visible always
  if (ui.filesPanel) ui.filesPanel.style.display = 'block';
}

// ---------- Canvas setup & drawing ----------
async function _initCanvas() {
  if (viewCtx) return;

  log('_initCanvas');
  _resizeViewCanvas();

  // work
  workCanvas = document.createElement('canvas');
  workCanvas.width = TARGET_W; workCanvas.height = TARGET_H;
  workCtx = workCanvas.getContext('2d', { alpha:false, willReadFrequently:true });
  try {
    workCtx.save();
    workCtx.fillStyle = CANVAS_BG;
    workCtx.fillRect(0,0,workCanvas.width, workCanvas.height);
    workCtx.restore();
  } catch {}

  // A section change can reveal the canvas without resizing the window.
  const redraw = () => {
    if (!ui.canvas.clientWidth || !ui.canvas.clientHeight) return;
    _resizeViewCanvas();
    _blit();
  };
  new ResizeObserver(redraw).observe(ui.canvas);
  window.addEventListener('resize', redraw);
}

function _resizeViewCanvas() {
  if (!ui.canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const cssW = ui.canvas.clientWidth;
  const cssH = ui.canvas.clientHeight;
  // The backing store is already scaled by DPR. Never scale it again while hidden.
  if (!cssW || !cssH) {
    viewCtx ??= ui.canvas.getContext('2d', { alpha:false });
    return;
  }
  ui.canvas.width  = Math.round(cssW * dpr);
  ui.canvas.height = Math.round(cssH * dpr);
  viewCtx = ui.canvas.getContext('2d', { alpha:false });
  viewCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  viewCtx.imageSmoothingEnabled = true;
  try {
    viewCtx.save();
    viewCtx.fillStyle = CANVAS_BG;
    viewCtx.fillRect(0,0,ui.canvas.clientWidth, ui.canvas.clientHeight);
    viewCtx.restore();
  } catch {}
}

function _applyCanvasProfile(profile) {
  if (!ui.canvas) return;
  const stage = ui.canvas.closest('.rosary-stage');
  stage.dataset.shape = profile.round ? 'round' : profile.width < profile.height ? 'portrait' : 'landscape';
  if (!viewCtx) return;
  _resizeViewCanvas();
  if (workCanvas && workCtx) {
    workCanvas.width = TARGET_W;
    workCanvas.height = TARGET_H;
    _clearPreview();
  }
}

function _blit() {
  if (!viewCtx) return;
  try {
    viewCtx.save();
    viewCtx.fillStyle = CANVAS_BG;
    viewCtx.fillRect(0,0,ui.canvas.clientWidth, ui.canvas.clientHeight);
    viewCtx.restore();
  } catch {
    viewCtx.clearRect(0,0,ui.canvas.clientWidth, ui.canvas.clientHeight);
  }
  viewCtx.drawImage(
    workCanvas, 0,0, workCanvas.width, workCanvas.height,
    0,0, ui.canvas.clientWidth, ui.canvas.clientHeight
  );
}

function _clearPreview() {
  if (!workCtx) return;
  workCtx.save();
  workCtx.fillStyle = CANVAS_BG;
  workCtx.fillRect(0,0,workCanvas.width, workCanvas.height);
  workCtx.restore();
  _blit();
}

async function _drawToCanvasCover(bmp) {
  workCanvas.width = TARGET_W; workCanvas.height = TARGET_H;
  const srcW = bmp.width || bmp.naturalWidth || bmp.videoWidth;
  const srcH = bmp.height || bmp.naturalHeight || bmp.videoHeight;
  if (!srcW || !srcH) throw new Error('Invalid image dimensions');
  const s = Math.max(TARGET_W / srcW, TARGET_H / srcH);
  const dw = Math.round(srcW * s), dh = Math.round(srcH * s);
  const dx = Math.round((TARGET_W - dw)/2), dy = Math.round((TARGET_H - dh)/2);
  workCtx.save();
  workCtx.fillStyle = CANVAS_BG;
  workCtx.fillRect(0,0,TARGET_W,TARGET_H);
  workCtx.restore();
  workCtx.drawImage(bmp, dx, dy, dw, dh);
  _blit();
  try { bmp.close(); } catch {}
}

// ---------- Progress overlay on view canvas ----------
function _workYtoViewY(y) {
  return y * (ui.canvas.clientHeight / workCanvas.height);
}
function _drawBadge(edgeYWork, pct, redrawBase) {
  if (redrawBase) redrawBase();
  const ctx = viewCtx;
  const y = Math.min(ui.canvas.clientHeight - 12, Math.max(14, _workYtoViewY(edgeYWork)));
  const label = `${Math.round(pct)}%`;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.font = Math.max(16, Math.floor(ui.canvas.clientHeight * 0.08)) + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.65)";
  ctx.strokeText(label, ui.canvas.clientWidth/2, y);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, ui.canvas.clientWidth/2, y);
  ctx.restore();
}
function _fadeBadge(edgeYWork, redrawBase){
  const D = 650; const t0 = performance.now();
  function frame(now){
    const tt = Math.min(1, (now - t0) / D);
    const a = 1 - tt;
    if (redrawBase) redrawBase();
    const ctx = viewCtx;
    const y = Math.max(14, _workYtoViewY(edgeYWork) - 12);
    const label = "100%";
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = Math.max(16, Math.floor(ui.canvas.clientHeight * 0.08)) + "px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.strokeText(label, ui.canvas.clientWidth/2, y);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, ui.canvas.clientWidth/2, y);
    ctx.restore();
    if (tt < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---------- Format detect/preview for raw/bin ----------
function _detectLvglHeader(bytes){
  if (bytes.length < 4) return null;
  const v  =  bytes[0] | (bytes[1]<<8) | (bytes[2]<<16) | (bytes[3]<<24);
  const cf =  v & 0xFF;
  const w4 = (v >> 8)  & 0xFFF;
  const h2 = (v >> 20) & 0xFFF;
  if (cf !== 4) return null;
  const w = w4 / 4;
  const h = h2 / 2;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w<=0 || h<=0) return null;
  if (bytes.length !== 4 + w*h*2) return null;
  return { w, h, offset: 4, bigEndian: true };
}
function _detectFormat(bytes, nameHint) {
  const lv = _detectLvglHeader(bytes);
  if (lv) return lv;

  let w=0,h=0;
  const m = /_(\d+)x(\d+)\./.exec(nameHint||'');
  if (m) { w=parseInt(m[1],10)||0; h=parseInt(m[2],10)||0; }
  if (w&&h && bytes.length === w*h*2) return { w, h, offset:0, bigEndian:true };

  if ((bytes.length % 2) === 0) {
    const px = bytes.length/2;
    const s = Math.round(Math.sqrt(px));
    if (s*s === px) return { w:s, h:s, offset:0, bigEndian:true };
  }
  return { w:TARGET_W, h:TARGET_H, offset:0, bigEndian:true };
}
function _drawRowsRGB565(bytes, w, h, img, startRow, rowCount, {offset=0, bigEndian=true}={}){
  const rgba = img.data;
  let siBase = offset + startRow*w*2;
  let diBase = startRow*w*4;
  for (let r=0; r<rowCount; r++) {
    let si = siBase + r*w*2;
    let di = diBase + r*w*4;
    for (let x=0; x<w; x++) {
      const b0 = bytes[si++], b1 = bytes[si++];
      const v  = bigEndian ? ((b0<<8) | b1) : (b0 | (b1<<8));
      const R5=(v>>11)&31, G6=(v>>5)&63, B5=v&31;
      rgba[di++] = (R5*255/31)|0;
      rgba[di++] = (G6*255/63)|0;
      rgba[di++] = (B5*255/31)|0;
      rgba[di++] = 255;
    }
  }
}
async function _previewRaw(buf, w, h, offset){
  workCanvas.width = w; workCanvas.height = h;
  const img = workCtx.createImageData(w,h);
  _drawRowsRGB565(buf, w, h, img, 0, h, { offset, bigEndian:true });
  workCtx.putImageData(img, 0, 0);
  _blit();
}

// ---------- Conversions ----------
function _canvasToLVGL(cf=4){
  const W = workCanvas.width, H = workCanvas.height;
  const img = workCtx.getImageData(0,0,W,H).data;
  const out = new Uint8Array(4 + W*H*2);
  const headerVal = (cf & 0xFF) | ((W * 4) << 8) | ((H * 2) << 20);
  out[0]= headerVal & 0xFF;
  out[1]=(headerVal>>8) & 0xFF;
  out[2]=(headerVal>>16)& 0xFF;
  out[3]=(headerVal>>24)& 0xFF;
  let di=4;
  for (let i=0;i<img.length;i+=4){
    const r=img[i], g=img[i+1], b=img[i+2];
    const v = ((r*31/255)&31)<<11 | ((g*63/255)&63)<<5 | ((b*31/255)&31);
    out[di++] = (v>>8)&0xFF; out[di++] = v & 0xFF;
  }
  return out;
}

// ---------- FS ops ----------
async function _list() {
  log('_list', { connected, consent });
  if (!connected || !consent) return;
  // FS_LS_BEGIN path="/" pattern=""
  await _writeFs(new Uint8Array([0x10, 0x01, 0x00, '/'.charCodeAt(0)]));
  if (!busy.uploading && !busy.reading) _hideProgress();
}
async function _listAfter(ms=300){ await _sleep(ms); await _list(); }

function _resetBluefyGateState() {
  if (isBluefyClient && bluefyReadGate.armed) {
    _writeFs(new Uint8Array([FS_READ_READY_CMD, FS_READ_READY_CANCEL]))
      .catch((err) => console.warn('[wallpaper] Bluefy gate cancel failed', err));
  }
  bluefyReadGate.armed = false;
  log('Bluefy gate reset');
}
async function _armBluefyReadGate() {
  if (!isBluefyClient) return;
  _resetBluefyGateState();
  log('Bluefy gate arm request');
  try {
    await _writeFs(new Uint8Array([FS_READ_READY_CMD, FS_READ_READY_ARM]));
    bluefyReadGate.armed = true;
    log('Bluefy gate armed');
  } catch (err) {
    console.warn('[wallpaper] Bluefy gate arm failed', err);
  }
}
function _releaseBluefyReadGate(reason) {
  if (!isBluefyClient || !bluefyReadGate.armed) return;
  log('Bluefy gate release', { reason });
  _writeFs(new Uint8Array([FS_READ_READY_CMD, FS_READ_READY_RELEASE]))
    .catch((err) => console.warn('[wallpaper] Bluefy gate release failed', reason, err));
}

async function _read(name) {
  _resetUrls(); _clearPreview();
  _clearBluefyFlushTimer();
  const enc = new TextEncoder();
  const nm = enc.encode(name.startsWith('/')? name : '/'+name);
  const buf = new Uint8Array(2 + nm.length);
  buf[0]=0x11; buf[1]=nm.length; buf.set(nm,2);
  if (isBluefyClient) await _armBluefyReadGate();
  readState = {
    name, header:false, size:0, off:0, w:0, h:0, offset:4, rowsDrawn:0, bigEndian:true, buf:null,
    firstDataTs:0, dataChunks:0, headerTs:0, noDataWarnTimer:null
  };
  log('_read begin', {
    name,
    bluefy:isBluefyClient,
    fsDataBound: !!fsData,
    fsDataProps: _gattPropsSnapshot(fsData),
    fsInfoBound: !!fsInfo,
    fsStatBound: !!fsStat
  });
  await _writeFs(buf);
}
async function _show(name) {
  const enc = new TextEncoder();
  const nm = enc.encode(name.startsWith('/')? name : '/'+name);
  const buf = new Uint8Array(2 + nm.length);
  buf[0]=0x40; buf[1]=nm.length; buf.set(nm,2);
  await _writeFs(buf);
  lastShownName = _norm(name);
}
async function _delete(name) {
  const enc = new TextEncoder();
  const nm = enc.encode(name.startsWith('/')? name : '/'+name);
  const buf = new Uint8Array(2 + nm.length);
  buf[0]=0x30; buf[1]=nm.length; buf.set(nm,2);
  await _writeFs(buf);
}
async function _rename(from, to) {
  const enc = new TextEncoder();
  const a = enc.encode(from.startsWith('/')? from : '/'+from);
  const b = enc.encode(to  .startsWith('/')? to   : '/'+to);
  const buf = new Uint8Array(3 + a.length + b.length);
  buf[0]=0x31; buf[1]=a.length; buf[2]=b.length; buf.set(a,3); buf.set(b,3+a.length);
  await _writeFs(buf);
}

// ---------- Uploads ----------
async function _uploadFromCanvas(nameHint) {
  const bytes = _canvasToLVGL();
  await _uploadBytes(bytes, _clip16Bin(_cleanName(nameHint||'image.bin')), workCanvas.width, workCanvas.height, 4);
}
async function _uploadBytes(bytes, filename, w, h, pixelOffset = 4) {
  busy.uploading = true;

  try {
    if (typeof preventStandby === 'function') preventStandby();

    fsLastError = null;
    dbg.log('upload:begin', { filename, size: bytes?.length ?? 0, w, h, pixelOffset, isChromeFamily, isAndroidChrome });

    // --- WRITE_BEGIN header ---
    const enc = new TextEncoder();
    const nm  = enc.encode(filename);
    const sz  = bytes.length >>> 0;

    const hdr = new Uint8Array(1 + 1 + 2 + 2 + 4 + nm.length);
    hdr[0] = 0x20;              // WRITE_BEGIN
    hdr[1] = nm.length;
    hdr[2] =  w & 0xFF;
    hdr[3] = (w >> 8) & 0xFF;
    hdr[4] =  h & 0xFF;
    hdr[5] = (h >> 8) & 0xFF;
    hdr[6] =  sz        & 0xFF;
    hdr[7] = (sz >>  8) & 0xFF;
    hdr[8] = (sz >> 16) & 0xFF;
    hdr[9] = (sz >> 24) & 0xFF;
    hdr.set(nm, 10);

    await _writeFs(hdr);

    // --- Fresh credit state every upload ---
    fsCredits = 0;
    lastCreditTs   = performance.now();
    lastProgressTs = performance.now();

    _throwIfFsError();

    // --- Wait explicitly for the first credit (fixes "stuck at ~0.5 KiB") ---
    while (fsCredits <= 0) {
      _throwIfFsError();
      const now = performance.now();
      if (now - lastCreditTs > CREDIT_STALL_MS) {
        // just nudge the timestamp; device will emit 0x01 when ready
        lastCreditTs = now;
      }
      if (now - lastProgressTs > PROGRESS_HARD_TIMEOUT_MS) {
        throw new Error('Upload timed out waiting for initial credit');
      }
      await _sleep(10);
      _throwIfFsError();
    }

    // --- Chunk sizing (BLE 517 MTU typical, but cap to CHUNK_MAX) ---
    const mtu = 517;
    let payload  = (mtu >= 23) ? (mtu - 3) : 20;  // ATT header
    let baseChunk = payload - 1 /*tag*/ - 4 /*CRC*/;
    let dynChunk  = Math.min(CHUNK_MAX, Math.max(CHUNK_MIN, baseChunk));
    dbg.log('upload:chunkInit', { mtu, payload, baseChunk, dynChunk, CHUNK_MIN, CHUNK_MAX });

    // --- Progress UI / overlay ---
    _showProgress(sz, WP().uploading || 'Uploading…');

    const rowBytes = w * 2;
    const uploadLabel = WP().uploading || 'Uploading…';
    let   sent     = 0;

    const redrawBase = () => {
      const avail = Math.max(0, sent - pixelOffset);
      const rows  = Math.min(h, Math.floor(avail / rowBytes));
      _blit();
      viewCtx.save();
      viewCtx.fillStyle = 'rgba(0,0,0,0.35)';
      const yv = _workYtoViewY(rows);
      viewCtx.fillRect(0, yv, ui.canvas.clientWidth, ui.canvas.clientHeight - yv);
      viewCtx.restore();
      return rows;
    };

    // 0% badge
    let rowsRevealed = redrawBase();
    _drawBadge(rowsRevealed, 0, redrawBase);

    // --- Send chunks ---
    for (let off = 0; off < sz; ) {
      _throwIfFsError();

      // credit gate
      while (fsCredits <= 0) {
        _throwIfFsError();
        const now = performance.now();
        if (now - lastCreditTs > CREDIT_STALL_MS) {
          dbg.log('upload:creditStall', { dynChunk, CREDIT_STALL_MS });
          dynChunk = Math.max(CHUNK_MIN, (dynChunk / 2) | 0); // backoff
          lastCreditTs = now;
        }
        if (now - lastProgressTs > PROGRESS_HARD_TIMEOUT_MS) {
          throw new Error('Upload timed out: no progress from device');
        }
        await _sleep(10);
        _throwIfFsError();
      }
      fsCredits--;

      const n     = Math.min(dynChunk, sz - off);
      const slice = bytes.subarray(off, off + n);
      const c     = _crc32(slice);

      const pkt = new Uint8Array(1 + n + 4);
      pkt[0] = 0x21;            // WRITE_DATA
      pkt.set(slice, 1);
      pkt[1 + n] =  c        & 0xFF;
      pkt[2 + n] = (c >>  8) & 0xFF;
      pkt[3 + n] = (c >> 16) & 0xFF;
      pkt[4 + n] = (c >> 24) & 0xFF;

      // write with small retry
      let wrote = false, tries = 0;
      while (!wrote && tries < 3) {
        try {
          await _writeFs(pkt);
          wrote = true;
        } catch (err) {
          tries++;
          dbg.error('upload:chunkRetry', err, { tries, off, n, dynChunk });
          await _sleep(20);
          if (tries >= 3) throw err;
        }
      }

      _throwIfFsError();

      off  += n;
      sent  = off;
      lastProgressTs = performance.now();

      if (ui.prog) ui.prog.value = off;
      const pct = Math.floor((off * 100) / sz);
      if (!progAggregateActive()) {
        try {
          globalProgressSet(sent, currentGlobalProgressLabel || uploadLabel);
        } catch {}
      }
      if (ui.progText) {
        const doneKiB  = off / 1024;
        const totalKiB = sz  / 1024;
        ui.progText.textContent =
          (WP().kib ? WP().kib(doneKiB, totalKiB)
                    : `${doneKiB.toFixed(1)} KiB / ${totalKiB.toFixed(1)} KiB`);
      }

      const pctBadge = (sent * 100) / sz;
      rowsRevealed = redrawBase();
      _drawBadge(rowsRevealed, pctBadge, redrawBase);

      // gentle ramp-up if credits flowing quickly
      if (performance.now() - lastCreditTs < 300) {
        dynChunk = Math.min(CHUNK_MAX, dynChunk + CHUNK_STEP_UP);
      }
    }

    // try a CLOSE/flush (0x22); ignore errors
    try { await _writeFs(new Uint8Array([0x22])); } catch {}

    // finish visuals
    _blit();
    _fadeBadge(h, _blit);
    _hideProgress();

    // show on device and refresh list
    await _sleep(120);
    await _show(filename);
    await _listAfter(300);

  } finally {
    busy.uploading = false;
    if (typeof releaseWakeLock === 'function') releaseWakeLock();
    dbg.log('upload:end', {});
  }
}

// ---------- FS notifications ----------
function _fsStatusMessage(code) {
  const hex = code.toString(16).padStart(2, '0');
  const w = WP();
  switch (code) {
    case 0xE9: return w.errNoFs || 'Wallpaper storage unavailable on device.';
    case 0xF1: return w.errRead || 'Failed to open file on device.';
    case 0xF2: return w.errCreate || 'Failed to create file on device.';
    case 0xF3: return w.errSession || 'Upload session is not active. Try again.';
    case 0xC3: return w.errCrc || 'Device rejected chunk (CRC mismatch).';
    case 0xF4: return w.errWrite || 'Device write failed (check free space).';
    case 0xF5: return w.errDelete || 'Delete failed on device.';
    case 0xF6: return w.errRename || 'Rename failed on device.';
    case 0xFE: return w.errUnknown ? (typeof w.errUnknown === 'function' ? w.errUnknown(`0x${hex}`) : w.errUnknown) : `Device reported error (0x${hex}).`;
    default:
      if (code >= 0x80) {
        if (typeof w.errUnknown === 'function') return w.errUnknown(`0x${hex}`);
        return w.errUnknown || `Device reported error (0x${hex}).`;
      }
      return '';
  }
}

function _recordFsError(code, aux) {
  const previous = fsLastError?.code;
  const message = _fsStatusMessage(code) || `Device reported error (0x${code.toString(16)})`;
  fsLastError = { code, aux, message };
  dbg.log('fsStat:error', { code, aux, message });
  console.warn('[WallpaperFS] status 0x' + code.toString(16) + ' aux=' + aux);
  if (ui.prog) ui.prog.style.display = 'none';
  if (ui.progText) ui.progText.textContent = message;
  const statusEl = document.getElementById('status');
  if (statusEl && message) statusEl.textContent = message;
  if (previous !== code) console.error(message);
}

function _throwIfFsError() {
  if (!fsLastError) return;
  const err = fsLastError;
  fsLastError = null;
  throw new Error(err.message || `Device error (0x${err.code.toString(16)})`);
}

function _onFsStat(e){
  const dv = e.target.value;
 // Device may pack multiple bytes; count all 0x01 credits.
 let added = 0;
 for (let i = 0; i < dv.byteLength; i++) {
   const code = dv.getUint8(i);
   if (code === 0x01) {
     fsCredits++;
     added++;
   } else if (code === 0x00) {
     if (!busy.uploading && !busy.reading) _hideProgress();
   }
 }
 if (added) lastCreditTs = performance.now();
 if (added && debugWallpaperChunks) dbg.log('fsStat:credit', { added, fsCredits });
}
let listChunks = [];
function _onFsInfo(e){
  const dv = e.target.value;
  log('_onFsInfo', { len: dv.byteLength, first: dv.getUint8(0) });

  // READ header
    if (dv.byteLength === 10 && dv.getUint8(0) === 0x11) {
      busy.reading = true;
      readState = {
        name: (readState?.name)||'',
        header:true,
      w: dv.getUint16(1, true),
      h: dv.getUint16(3, true),
      size: dv.getUint32(6, true),
      off: 0, rowsDrawn: 0, offset: 4, bigEndian:true, buf:null, imgData:null,
      pendingRows:0, lastFlushTs: performance.now(), lightPreview:isBluefyClient,
      firstDataTs:0, dataChunks:0, headerTs: performance.now(), noDataWarnTimer:null
    };
    workCanvas.width = readState.w; workCanvas.height = readState.h;
    readState.imgData = workCtx.createImageData(readState.w, readState.h);
    log('READ header', {
      name: readState.name,
      w: readState.w,
      h: readState.h,
      size: readState.size,
      offset: readState.offset,
      bluefyMode: !!readState.lightPreview
    });

    const needRaw = readState.w * readState.h * 2;
    if (readState.size === needRaw) readState.offset = 0; // raw without LVGL header

    _blit();
    _showProgress(readState.size, WP().receiving || 'Receiving…');

    // draw 0% overlay
    const redrawBase0 = () => {
      _blit();
      viewCtx.save();
      viewCtx.fillStyle = "rgba(0,0,0,0.35)";
      const yv = _workYtoViewY(0);
      viewCtx.fillRect(0, yv, ui.canvas.clientWidth, ui.canvas.clientHeight - yv);
      viewCtx.restore();
    };
    _drawBadge(0, 0, redrawBase0);
    readState.noDataWarnTimer = setTimeout(() => {
      if (!readState || !readState.header) return;
      if (readState.off > 0) return;
      log('READ waiting for FS_DATA', {
        name: readState.name,
        size: readState.size,
        fsDataBound: !!fsData,
        fsDataProps: _gattPropsSnapshot(fsData),
        reading: busy.reading
      });
    }, 1500);
    if (isBluefyClient) {
      _releaseBluefyReadGate('header ready');
    }
    return;
  }

  // Plain JSON listing
  const b0 = dv.getUint8(0);
  if (b0 === 0x7B /* '{' */) {
    try {
      const txt = new TextDecoder().decode(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
      log('_onFsInfo plain JSON', txt);
      const obj = JSON.parse(txt);
      if (obj && Array.isArray(obj.files)) {
        _renderList(obj);
      } else {
        log('_onFsInfo ignoring JSON without files[]');
      }
    } catch(e){ console.warn('List parse error', e); }
    return;
  }

  // Chunked listing
  const tag = b0, last = (tag & 1) === 1;
  if ((tag & 0xFE) === TAG_LIST) {
    log('_onFsInfo chunked', { tag, last, len: dv.byteLength });
    const chunk = new Uint8Array(dv.buffer, dv.byteOffset+1, dv.byteLength-1);
    listChunks.push(chunk);
    if (last) {
      const totalLen = listChunks.reduce((a,c)=>a+c.length,0);
      const total = new Uint8Array(totalLen);
      let off=0; for (const c of listChunks){ total.set(c,off); off+=c.length; }
      listChunks = [];
      try {
        const txt = new TextDecoder().decode(total);
        _renderList(JSON.parse(txt));
      } catch(e){ console.warn('Chunked list parse error', e); }
    }
  }
}
function _flushReadRows(targetRows) {
  if (!readState || !workCtx) return readState?.rowsDrawn || 0;
  if (!readState.imgData) {
    readState.imgData = workCtx.createImageData(readState.w, readState.h);
  }
  const startRow = readState.rowsDrawn || 0;
  const clampedTarget = Math.min(readState.h, Math.max(startRow, targetRows || 0));
  const rowsToDraw = clampedTarget - startRow;
  if (rowsToDraw <= 0) return readState.rowsDrawn || 0;
  logChunk('flushRows', {
    startRow,
    target: clampedTarget,
    rowsToDraw,
    offset: readState.offset,
    bytesAvailable: readState.off
  });
  _drawRowsRGB565(readState.buf, readState.w, readState.h, readState.imgData, startRow, rowsToDraw, { offset: readState.offset });
  workCtx.putImageData(readState.imgData, 0, 0);
  readState.rowsDrawn = clampedTarget;
  return readState.rowsDrawn;
}

function _clearBluefyFlushTimer() {
  if (readState?.pendingTimer) {
    clearTimeout(readState.pendingTimer);
    readState.pendingTimer = null;
  }
}

function _maybeFlushBluefyRows(force = false) {
  if (!readState || !readState.lightPreview) return;
  const pending = Math.max(readState.pendingRows || 0, readState.rowsDrawn || 0);
  const drawn = readState.rowsDrawn || 0;
  const now = performance.now();
  logChunk('_maybeFlushBluefyRows', {
    force,
    pending,
    drawn,
    since: now - (readState.lastFlushTs || 0)
  });
  if (!force) {
    const gap = pending - drawn;
    const since = now - (readState.lastFlushTs || 0);
    if (gap <= 0) {
      _clearBluefyFlushTimer();
      return;
    }
    if (gap < BLUEFY_FLUSH_ROWS && since < BLUEFY_FLUSH_INTERVAL_MS) {
      if (!readState.pendingTimer) {
        readState.pendingTimer = setTimeout(() => {
          readState.pendingTimer = null;
          _maybeFlushBluefyRows(true);
        }, BLUEFY_FLUSH_INTERVAL_MS - since);
      }
      return;
    }
  }
  _clearBluefyFlushTimer();
  const target = force ? pending : pending;
  _flushReadRows(target);
  readState.lastFlushTs = now;
  readState.pendingRows = target;
  _blit();
}

function _onFsData(e){
  if (!readState || !readState.header) return;
  const dv = e.target.value;
  const tag = dv.getUint8(0);
  const last = (tag & 1) === 1;
  const now = performance.now();
  if (!readState.firstDataTs) {
    readState.firstDataTs = now;
    log('FS_DATA first packet', {
      name: readState.name,
      delayMs: Math.round(now - (readState.headerTs || now)),
      len: dv.byteLength,
      tag,
      last
    });
  }
  readState.dataChunks = (readState.dataChunks || 0) + 1;
  if (readState.dataChunks <= 3 || last) {
    log('FS_DATA packet', {
      name: readState.name,
      chunkIndex: readState.dataChunks,
      len: dv.byteLength,
      tag,
      last,
      offBefore: readState.off,
      expected: readState.size
    });
  }
  logChunk('_onFsData chunk', {
    tag,
    last,
    chunk: dv.byteLength - 1,
    newOff: readState.off,
    size: readState.size,
    rowsDrawn: readState.rowsDrawn,
    bluefyMode: !!readState.lightPreview
  });
  if ((tag & 0xFE) !== TAG_DATA) return;

  const bytes = new Uint8Array(dv.buffer, dv.byteOffset+1, dv.byteLength-1);
  if (!readState.buf) readState.buf = new Uint8Array(readState.size);
  readState.buf.set(bytes, readState.off);
  readState.off += bytes.length;
  readState.lastProgressTs = performance.now();
  if (readState.lightPreview) {
    logChunk('_onFsData accumulate', {
      bytes: bytes.length,
      newOff: readState.off,
      size: readState.size
    });
  }

  if (ui.prog) ui.prog.value = readState.off;
  const receiveLabel = WP().receiving || 'Receiving…';
  if (!progAggregateActive()) {
    try {
      globalProgressSet(readState.off, currentGlobalProgressLabel || receiveLabel);
    } catch {}
  }
  if (ui.progText) {
    const doneKiB = readState.off/1024, totalKiB = readState.size/1024;
    ui.progText.textContent = (WP().kib ? WP().kib(doneKiB, totalKiB) : `${doneKiB.toFixed(1)} KiB / ${totalKiB.toFixed(1)} KiB`);
  }

  // progressive draw
  const rowBytes = readState.w * 2;
  const availBytes = Math.max(0, readState.off - readState.offset);
  const availRows  = Math.min(readState.h, Math.floor(availBytes / rowBytes));
  if (availRows > (readState.rowsDrawn || 0)) {
    if (readState.lightPreview) {
      const newPending = Math.max(readState.pendingRows || 0, availRows);
      if (newPending !== readState.pendingRows) {
        logChunk('pendingRows update', { from: readState.pendingRows || 0, to: newPending });
      }
      readState.pendingRows = newPending;
      _maybeFlushBluefyRows();
    } else {
      const drawnRows = _flushReadRows(availRows);
      const redrawBase = () => {
        _blit();
        viewCtx.save();
        viewCtx.fillStyle = "rgba(0,0,0,0.35)";
        const yv = _workYtoViewY(drawnRows);
        viewCtx.fillRect(0, yv, ui.canvas.clientWidth, ui.canvas.clientHeight - yv);
        viewCtx.restore();
      };
      const pct = (readState.off / readState.size) * 100;
      _drawBadge(drawnRows, pct, redrawBase);
    }
  } else if (!readState.lightPreview) {
    const pct = (readState.off / readState.size) * 100;
    const redrawBase = () => {
      _blit();
      viewCtx.save();
      viewCtx.fillStyle = "rgba(0,0,0,0.35)";
      const yv = _workYtoViewY(readState.rowsDrawn || 0);
      viewCtx.fillRect(0, yv, ui.canvas.clientWidth, ui.canvas.clientHeight - yv);
      viewCtx.restore();
    };
    _drawBadge(readState.rowsDrawn || 0, pct, redrawBase);
  }

  // done
  if (last && readState.off >= readState.size) {
    if (readState.noDataWarnTimer) {
      clearTimeout(readState.noDataWarnTimer);
      readState.noDataWarnTimer = null;
    }
    if (readState.lightPreview) {
      readState.pendingRows = Math.max(readState.pendingRows || 0, readState.h);
      _maybeFlushBluefyRows(true);
    }
    const finalRows = readState.lightPreview ? (readState.rowsDrawn || readState.pendingRows || 0) : _flushReadRows(readState.h);
    log('READ complete', {
      rows: finalRows,
      bytes: readState.off,
      size: readState.size,
      bluefyMode: !!readState.lightPreview,
      chunks: readState.dataChunks || 0
    });
    _blit();
    if (!readState.lightPreview) {
      _fadeBadge(readState.h, _blit);
    }

    _clearBluefyFlushTimer();
    _releaseBluefyReadGate('read complete');
    _resetBluefyGateState();
    _showSaveButtons(readState.name, readState.buf);

    busy.reading = false;
    _hideProgress();
  }
}

// ---------- File list / actions ----------
const actionPaths = {
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  slideshow: 'M3 4h18v16H3z M10 8l6 4-6 4z',
  delete: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  edit: 'M4 16 17 3l4 4L8 20l-5 1z M14 6l4 4',
};

function _mkIconBtn(iconName, tooltip, onclick) {
  const b = document.createElement('button');
  b.className = 'icon-btn';
  b.innerHTML = '<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="' + actionPaths[iconName] + '"/></svg>';
  b.title = tooltip;
  b.onclick = onclick;
  return b;
}

function _findNextNameFromList(list, current) {
  if (!list || list.length === 0) return null;
  const sorted = [...list].sort((a,b)=> a.name.localeCompare(b.name));
  const cur = _norm(current);
  for (const f of sorted) {
    if (_norm(f.name) > cur) return f.name;
  }
  return sorted[0].name; // wrap-around
}

async function _deleteWithSwitch(name){
  // hard guard in case of races
  if (!_canDelete()) {
    alert(WP().mustKeepOne || 'At least one image must remain on the device.');
    return;
  }

  const deleting   = _norm(name);
  const wasCurrent = _norm(lastShownName) === deleting;

  // compute candidate from current in-memory list first
  const localAfter = (files || []).filter(f => _norm(f.name) !== deleting);

  // If deleting would leave 0, block (extra safety)
  if (localAfter.length === 0) {
    alert(WP().mustKeepOne || 'At least one image must remain on the device.');
    return;
  }

  const candidateNext = _findNextNameFromList(localAfter, deleting);

  if (wasCurrent) { _clearPreview(); _resetUrls(); }

  await _delete(name);
  await _sleep(150);

  // switch immediately on device (before listing)
  if (wasCurrent && candidateNext) {
    await _show(candidateNext);
    lastShownName = _norm(candidateNext);
  }

  await _listAfter(300);
}

async function _renderList(j) {
  files = (j.files || [])
    .filter(f => /\.(bin|rgb565|565|raw)$/i.test(f.name))
    .sort((a,b)=> a.name.localeCompare(b.name));

  const isFull = Array.isArray(files) && files.length >= MAX_IMAGES;

  // Toggle the 🚫 Full banner
  if (ui.fullMsg) ui.fullMsg.style.display = isFull ? 'block' : 'none';

  // Hard-disable picking/uploading when full
  if (ui.selectBtn)  ui.selectBtn.disabled  = isFull || !(connected && consent);
  if (ui.uploadBtn)  ui.uploadBtn.disabled  = isFull || !staged.type || !(connected && consent);
  if (ui.fileInput)  ui.fileInput.disabled  = isFull;

  // Optional: lock presets if present
  if (ui.presetSelect) {
    ui.presetSelect.disabled = isFull || !(connected && consent);
    ui.presetSelect.title = isFull ? (WP().fullShort || 'Storage full — delete one on the device first.') : (WP().presetTitle || '');
  }

  const tb = ui.filesBody;
  if (!tb) return;
  tb.innerHTML = '';

  for (const f of files) {
    const tr  = document.createElement('tr');

    // Name
    const tdN = document.createElement('td');
    tdN.className = 'name';
    const dispName = f.name.startsWith('/') ? f.name.slice(1) : f.name;
    tdN.textContent = dispName;
    tdN.title = dispName;

    // Size
    const tdS = document.createElement('td');
    tdS.className = 'size';
    tdS.textContent = _toKiB(f.size);

    // Actions
    const tdA = document.createElement('td');
    tdA.className = 'actions';

    const bDown = _mkIconBtn('download', (WP().actDownload || 'Download (preview here)'), async () => { await _read(f.name); });
    const bShow = _mkIconBtn('slideshow', (WP().actShow || 'Show on device'), async () => { await _show(f.name); });
    const bDel  = _mkIconBtn('delete', (WP().actDelete || 'Delete'), async () => {
      // click-time guard (UI might be stale)
      if (!_canDelete()) {
        alert(WP().mustKeepOne || 'At least one image must remain on the device.');
        return;
      }
      const msg = (WP().confirmDelete ? WP().confirmDelete(dispName) : ('Delete ' + dispName + '?'));
      if (!confirm(msg)) return;
      await _deleteWithSwitch(f.name);
    });
    // If only one image is present, disable Delete button and adjust tooltip
    if (!_canDelete()) {
      bDel.disabled = true;
      bDel.title = WP().cannotDeleteLast || 'Cannot delete the last remaining image.';
    }
    const bRen  = _mkIconBtn('edit',     (WP().actRename || 'Rename'), async () => {
      const promptMsg = (WP().promptRename ? WP().promptRename(dispName) : 'New name (with extension):');
      let nn = prompt(promptMsg, dispName);
      if (!nn || nn === dispName) return;
      if (!/\.(bin|rgb565|565|raw)$/i.test(nn)) nn += '.bin';
      await _rename(f.name, nn);
      await _listAfter(300);
    });

    const wrap = document.createElement('div');
    wrap.className = 'actions-wrap';
    wrap.append(bDown, bShow, bDel, bRen);

    tdA.append(wrap);
    tr.append(tdN, tdS, tdA);
    tb.append(tr);
  }

  // Safety net: if the currently shown image disappeared, show the next
  if (lastShownName && !files.some(f => _norm(f.name) === _norm(lastShownName))) {
    const next = _findNextNameFromList(files, lastShownName);
    if (next) {
      await _show(next);
      lastShownName = _norm(next);
    } else {
      _clearPreview();
      _resetUrls();
      lastShownName = null;
    }
  }

  // Update Upload button availability (in case of full/space freed)
  if (ui.uploadBtn) ui.uploadBtn.disabled = !(connected && consent) || !staged.type || _isFull();
}

// ---------- Save buttons after READ ----------
function _resetUrls() {
  dlBlob = null;
  if (ui.saveBinBtn) ui.saveBinBtn.style.display = 'none';
  if (ui.savePngBtn) ui.savePngBtn.style.display = 'none';
}
function _showSaveButtons(name, bytes) {
  _resetUrls();
  const clean = (name||'image.bin').replace(/^\/+/, '');
  dlBlob = new Blob([bytes], { type:'application/octet-stream' });

  if (ui.saveBinBtn) {
    ui.saveBinBtn.style.display='inline-block';
    ui.saveBinBtn.textContent = WP().saveBin || 'Save .bin';
    ui.saveBinBtn.onclick = () => {
      if (dlBlob) downloadBlob(dlBlob, clean);
    };
  }
  if (ui.savePngBtn) {
    ui.savePngBtn.style.display='inline-block';
    ui.savePngBtn.textContent = WP().savePng || 'Save .png';
    ui.savePngBtn.onclick = () => {
      const targetName = clean.replace(/\.bin$/i, '.png');
      if (ui.canvas?.toBlob) {
        ui.canvas.toBlob((blob) => {
          if (blob) {
            downloadBlob(blob, targetName);
          }
        }, 'image/png');
      } else if (ui.canvas) {
        const dataUrl = ui.canvas.toDataURL('image/png');
        const opened = window.open(dataUrl, '_blank');
        if (!opened) {
          const link = document.createElement('a');
          link.href = dataUrl;
          link.target = '_blank';
          link.rel = 'noopener';
          document.body.appendChild(link);
          link.click();
          link.remove();
        }
      }
    };
  }
}

// ---------- Staging helpers ----------
function _clearStaged(){ staged = { type:null, name:null, bytes:null, w:0, h:0, pixelOffset:4, fromCanvas:false }; }

// ---------- PRESETS (optional UI) ----------
let loadedPresets = [];
let currentHwId = null;

export async function setWallpaperHardwareId(hwId) {
  if (currentHwId === hwId && loadedPresets.length > 0) return;
  currentHwId = hwId;
  const profile = wallpaperProfileForHardware(hwId);
  setWallpaperMaxImages(profile.maxImages);
  TARGET_W = profile.width;
  TARGET_H = profile.height;
  loadedPresets = [];
  _applyCanvasProfile(profile);

  const baseUrl = 'https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/';
  try {
    const res = await fetch(baseUrl + 'manifest.json?t=' + Date.now(), {cache: 'no-store'});
    if (res.ok) {
      const manifest = await res.json();
      loadedPresets = manifest[profile.manifestKey] || [];
      // attach base url to avoid logic in change listener
      loadedPresets.forEach(p => p.fullUrl = baseUrl + p.url);
    }
  } catch(e) {
    console.warn('Failed to fetch wallpaper manifest', e);
  }
  _initPresetsUI();
}

function _initPresetsUI() {
  if (!ui.presetSelect) return;
  ui.presetSelect.innerHTML = '';
  const optPh = document.createElement('option');
  optPh.value = '';
  optPh.textContent = WP().presetPlaceholder || '— Preset —';
  optPh.setAttribute('data-placeholder', '1');
  ui.presetSelect.appendChild(optPh);

  for (const p of loadedPresets) {
    const opt = document.createElement('option');
    opt.value = p.id; 
    opt.textContent = p.label;
    opt.dataset.url = p.fullUrl;
    ui.presetSelect.appendChild(opt);
  }
  ui.presetSelect.title = WP().presetTitle || 'Choose a preset';
  ui.presetSelect.dataset._filled = '1';
}

// Handle preset choose (preview + stage, keep selection)
ui.presetSelect?.addEventListener('change', async (e) => {
  const id = e.target.value;
  if (!id) return;

  // If full, show banner and revert selection — no alert
  if (Array.isArray(files) && files.length >= MAX_IMAGES) {
    if (ui.fullMsg) ui.fullMsg.style.display = 'block';
    e.target.value = '';
    return;
  }
  if (!connected || !consent) {
    e.target.value = '';
    return;
  }

  // capacity / state checks
  if (_isFull()) { alert(WP().fullShort || 'Storage is full. Delete one first.'); e.target.value = ''; return; }
  if (!connected || !consent) { alert(WP().connectFirst || 'Connect and allow on device first.'); e.target.value = ''; return; }

  const opt = e.target.selectedOptions[0];
  const url = opt ? opt.dataset.url : null;
  if (!url) { e.target.value = ''; return; }

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf  = await res.arrayBuffer();
    const name = url.split('/').pop() || 'preset';
    const contentType = res.headers.get('content-type') || '';

    // Emulate the same staging as file input
    if (/^image\/(png|jpe?g|webp)$/i.test(contentType) || /\.(png|jpe?g|jpg|webp)$/i.test(name)) {
      const bmp = await loadImageSource(new Blob([buf], { type: contentType || 'image/png' }));
      await _drawToCanvasCover(bmp);
      staged = { type:'canvas', name, bytes:null, w:TARGET_W, h:TARGET_H, pixelOffset:4, fromCanvas:true };
    } else if (/\.(bin|rgb565|565|raw)$/i.test(name) || /octet-stream/.test(contentType||'')) {
      const u8 = new Uint8Array(buf);
      const det = _detectFormat(u8, name);
      await _previewRaw(u8, det.w, det.h, det.offset);
      staged = { type:'raw', name, bytes:u8, w:det.w, h:det.h, pixelOffset:det.offset, fromCanvas:false };
    } else {
      alert(WP().unsupportedPreset || 'Unsupported preset. Use PNG/JPEG/WebP or RGB565 .bin/.raw.');
      e.target.value = '';
      return;
    }

    if (ui.uploadBtn) ui.uploadBtn.disabled = !(connected && consent) || _isFull();
  } catch (err) {
    console.error(err);
    alert(WP().presetLoadFailed || 'Failed to load preset. See console for details.');
    e.target.value = '';
  }
});

// Ensure progress is hidden if the script loads before attach
_hideProgress();
// Apply initial static texts
_applyStaticTexts();

// ===== END =====
