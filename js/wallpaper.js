import { installedPreset } from './live-view.js';
import {wallpaperGallery} from '../design/gallery.js';
// wallpaper.js — SPIFFS image explorer for SmartRosary (Wallpaper card)

// --- import i18n dictionary (ESM) ---
import { i18n } from './i18n.js';
import { downloadBlob, openFilePicker, loadImageSource, globalProgressStart, globalProgressSet, globalProgressDone, progAggregateActive, platformFlags, isLikelyGattError } from './utils.js';
import { wallpaperTransfer } from './wallpaper-transfer.js';
import { makeLogger } from './debug-log.js';

const log = (...args) => console.log('[wallpaper]', ...args);
const dbg = makeLogger('wallpaper');
const isChromeFamily = !!(platformFlags && platformFlags.isChromeFamily);
const isAndroidChrome = !!(platformFlags && platformFlags.isAndroidChrome);
const CANVAS_BG = '#2f3642';
let wpLang = 'en';
export function setWallpaperLang(code) {
  wpLang = (i18n && i18n[code]) ? code : 'en';
}
const WP = () => (i18n?.[wpLang]?.wp || i18n.en.wp);

function _applyStaticTexts() {
  if (ui.restart) ui.restart.textContent = WP().restart;
  if (ui.installed) ui.installed.textContent = WP().installed;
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

  if (ui.gallery) ui.gallery.textContent = wallpaperGallery.labels()[0];
  if (ui.presetSelect) {
    ui.presetSelect.title = WP().presetTitle || 'Choose a preset';
   // Only update existing placeholder; do NOT create here
   const ph = ui.presetSelect.querySelector('option[data-placeholder], option[value=""]');
   if (ph) ph.textContent = WP().presetPlaceholder || '— Preset —';
  }
}


// Small helpers for localized strings
export function applyWallpaperI18n() {
  _applyStaticTexts();
  if (haveListing) renderInventory();
}

// ==== SPIFFS UUIDs (do not clash with existing OTA UUIDs) ====
const FS_SVC_UUID  = "12345678-1234-5678-1234-56789abcf000";
const FS_CTRL_UUID = "12345678-1234-5678-1234-56789abcf001";
const FS_INFO_UUID = "12345678-1234-5678-1234-56789abcf002";
const FS_DATA_UUID = "12345678-1234-5678-1234-56789abcf003";
const FS_STAT_UUID = "12345678-1234-5678-1234-56789abcf004";
const TAG_LIST = 0xE0;   // ... 0xE1 (chunked listing)
export let MAX_IMAGES = 5;

export function setWallpaperMaxImages(max) {
  if (MAX_IMAGES !== max) {
    MAX_IMAGES = max;
    _applyStaticTexts();
    if (typeof files !== 'undefined' && Array.isArray(files)) {
      if (haveListing) _renderList({ files: deviceFiles });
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

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const ui = {
  // header + state
  title: $('wpTitle'),
  installed: $('wpInstalled'),
  restart: $('wpRestart'),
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
  gallery: $('wpGallery'),
  presetSelect: $('wpPresetSelect'),

  // downloads (optional, after READ)
  saveBinBtn: $('wpSaveBinBtn'),
  savePngBtn: $('wpSavePngBtn'),

  fullMsg:       $('wpFullMsg'),       // 🚫 5/5 banner
};



// ---------- State ----------
let serverRef = null;
let fsCtrl=null, fsInfo=null, fsData=null, fsStat=null;
let fsBindPromise = null;

let consent = false;
let connected = false;

let files = [];
// Keep the device order for imageIndex even when the table uses locale sorting.
let deviceFiles = [];
let haveListing = false;
export const liveWallpaperCatalog = () => ({
  shape: ui.filesPanel?.dataset.shape, deviceFiles, presets: loadedPresets, categories: presetCategories,
  reload: () => setWallpaperHardwareId(currentHwId),
  refresh: _list,
  internal: haveListing ? files.map(({name})=>{
    const item = installedPreset(name,loadedPresets);
    return {kind:'picture',id:name,image:item?.fullUrl,
      label:item ? wallpaperGallery.describe(item).name : name.replace(/^\//,'')};
  }) : null,
  open(name) {
    if (!connected || !consent || wallpaperBusy()) return;
    const index=files.findIndex(file=>file.name===name);
    if(index>=0) $('wpSlots').querySelectorAll('button')[index]?.click();
  }
});
function wallpaperChanged() {
  document.dispatchEvent(new Event('sr-wallpaper'));
}
export const wallpaperFiles = () => files;
let lastShownName = null; // normalized "/name.bin" last "show" sent to device

// staged upload (selected by user but not auto-uploaded)
let staged = { type:null, name:null, bytes:null, w:0, h:0, pixelOffset:4, fromCanvas:false };

let dlBlob = null;     // for Save .bin after read

// visible view context + offscreen work canvas
let viewCtx = null;
let workCanvas = null, workCtx = null;

let transfer = null;
export const wallpaperBusy = () => transfer !== null;
let currentGlobalProgressLabel = null;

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
// ---------- Progress helpers ----------
function _hideProgress() {
  if (ui.prog) ui.prog.value = 0;
  if (ui.progText) ui.progText.textContent = '';
  const wrap = document.querySelector('#wpCard .wp-progress');
  if (wrap) wrap.style.display = 'none';
  if (!progAggregateActive()) {
    try { globalProgressDone(400); } catch {}
  }
  currentGlobalProgressLabel = null;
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
  if (!progAggregateActive()) {
    try {
      globalProgressStart(effectiveLabel, effectiveMax);
      globalProgressSet(0, effectiveLabel);
      currentGlobalProgressLabel = effectiveLabel;
    } catch {
      currentGlobalProgressLabel = null;
    }
  } else {
    currentGlobalProgressLabel = null;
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
    // Older devices without this optional service have no list to request.
    const fss = await server.getPrimaryService(FS_SVC_UUID).catch(error => {
      if (error.name !== 'NotFoundError') throw error;
      return null;
    });
    if (!fss) return;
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
      // A completed GATT write only acknowledges the request, not the directory.
      listChunks = [];
      let timer;
      const response = new Promise((resolve, reject) => {
        initialList = {resolve, reject};
        timer = setTimeout(() => reject(new Error('Wallpaper list timed out')), 15000);
      });
      try {
        await Promise.all([response, _list()]);
      } finally {
        clearTimeout(timer);
        initialList = null;
      }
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
  initialList?.reject(new Error('Device disconnected'));
  connected = false;
  if (transfer) {
    transfer.fail();
    _endTransfer(transfer);
  }
  _detachFsListeners();
  fsCtrl=fsInfo=fsData=fsStat=null;
  serverRef = null;
  listChunks = [];
  lastShownName = null;
  files = [];
  deviceFiles = [];
  wallpaperChanged();
  haveListing = false;
  ui.filesBody?.replaceChildren();
  $('wpSlots')?.replaceChildren();
  $('wpCapacity')?.replaceChildren();
  $('wpUnknown').hidden = $('wpDetails').hidden = true;
  $('wpPicture').close();
  $('wpDetails').open = false;
  _clearStaged();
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
  try { fsInfo?.stopNotifications?.()?.catch(() => {}); } catch {}
  try { fsData?.stopNotifications?.()?.catch(() => {}); } catch {}
  try { fsStat?.stopNotifications?.()?.catch(() => {}); } catch {}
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
  if (!f || wallpaperBusy()) return;
  _resetUrls();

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
    _blit();
    console.error('Wallpaper upload failed', err);
    const msg = err?.message || WP().uploadFailed || 'Upload failed.';
    const statusEl = document.getElementById('status');
    if (statusEl) statusEl.textContent = msg;
    if (ui.prog) ui.prog.style.display = 'none';
    if (ui.progText) ui.progText.textContent = msg;
    if (ui.uploadBtn) ui.uploadBtn.disabled = !connected || !consent || _isFull();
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
  const shape = profile.round ? 'round' : profile.width < profile.height ? 'portrait' : 'landscape';
  if (ui.filesPanel) {
    ui.filesPanel.dataset.shape = shape;
    ui.filesPanel.style.setProperty('--wp-ratio', String(profile.width / profile.height));
  }
  if (!ui.canvas) return;
  const stage = ui.canvas.closest('.rosary-stage');
  stage.dataset.shape = shape;
  stage.toggleAttribute('data-amoled-round', profile.round && profile.width === 466);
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
    if (wallpaperBusy() || !connected) return;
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
  if (wallpaperBusy() || !connected || !consent) return;
  // FS_LS_BEGIN path="/" pattern=""
  await _writeFs(new Uint8Array([0x10, 0x01, 0x00, '/'.charCodeAt(0)]));
  if (!wallpaperBusy()) _hideProgress();
}
async function _listAfter(ms=300){ await _sleep(ms); await _list(); }

function _lockWallpaper(locked) {
  const card = $('wpCard');
  if (card) card.inert = locked;
  if ($('refreshBtn')) $('refreshBtn').disabled = locked || !connected;
}

function _startTransfer() {
  const ctrl = fsCtrl;
  const session = wallpaperTransfer(packet => {
    if (transfer !== session || !connected || !consent || ctrl !== fsCtrl) throw new Error(WP().connectFirst);
    // A data write appends bytes. Never retry a write with unknown delivery.
    return ctrl.writeValueWithResponse ? ctrl.writeValueWithResponse(packet) : ctrl.writeValue(packet);
  }, WP().incomplete);
  transfer = session;
  _lockWallpaper(true);
  if (typeof preventStandby === 'function') preventStandby();
  if ($('status')?.textContent === WP().incomplete) $('status').textContent = '';
  return session;
}

function _endTransfer(session) {
  if (transfer !== session) return;
  transfer = null;
  _lockWallpaper(false);
  if (typeof releaseWakeLock === 'function') releaseWakeLock();
  _hideProgress();
}

function _progress(done, size, rows) {
  if (ui.prog) ui.prog.value = done;
  if (ui.progText) ui.progText.textContent = WP().kib?.(done / 1024, size / 1024) ?? (_toKiB(done) + ' / ' + _toKiB(size));
  if (!progAggregateActive()) globalProgressSet(done, currentGlobalProgressLabel);
  _blit();
  if (done === size) return;
  const y = _workYtoViewY(rows);
  viewCtx.save();
  viewCtx.fillStyle = 'rgba(0,0,0,0.35)';
  viewCtx.fillRect(0, y, ui.canvas.clientWidth, ui.canvas.clientHeight - y);
  viewCtx.restore();
  _drawBadge(rows, Math.min(99, done * 100 / size));
}

async function _read(name) {
  if (wallpaperBusy() || !connected || !consent) return;
  const session = _startTransfer();
  _resetUrls();
  _clearStaged();
  _clearPreview();
  if (ui.uploadBtn) ui.uploadBtn.disabled = true;
  let img, drawn = 0, lastPaint = 0;
  try {
    const result = await session.read(_norm(name), ({ w, h, offset, bytes }, done) => {
      if (!done) {
        workCanvas.width = w;
        workCanvas.height = h;
        img = workCtx.createImageData(w, h);
        _showProgress(bytes.length, WP().receiving);
      }
      const rows = Math.max(0, Math.floor((done - offset) / (2 * w)));
      if (done && done < bytes.length && (rows <= drawn || performance.now() - lastPaint < 50)) return;
      if (rows > drawn) {
        _drawRowsRGB565(bytes, w, h, img, drawn, rows - drawn, { offset });
        workCtx.putImageData(img, 0, 0, 0, drawn, w, rows - drawn);
        drawn = rows;
      }
      lastPaint = performance.now();
      _progress(done, bytes.length, rows);
    });
    if (transfer !== session) return;
    // Repaint from the completed buffer as well as the incremental rows.
    // A profile/layout change while reading must not leave missing stripes.
    await _previewRaw(result.bytes, result.w, result.h, result.offset);
    _showSaveButtons(name, result.bytes);
    _fadeBadge(result.h, _blit);
  } catch (error) {
    if (transfer !== session) return;
    _clearPreview();
    if ($('status')) $('status').textContent = error.message || WP().incomplete;
    console.warn('[wallpaper] incomplete download', error);
  } finally {
    _endTransfer(session);
  }
}

async function _show(name) {
  const enc = new TextEncoder();
  const nm = enc.encode(name.startsWith('/')? name : '/'+name);
  const buf = new Uint8Array(2 + nm.length);
  buf[0]=0x40; buf[1]=nm.length; buf.set(nm,2);
  await _writeFs(buf);
  lastShownName = _norm(name);
  document.dispatchEvent(new Event('sr-wall-manual'));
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
  if (wallpaperBusy()) return;
  if (w !== TARGET_W || h !== TARGET_H || bytes.length !== pixelOffset + 2 * w * h) {
    throw new Error(WP().unsupportedFile);
  }
  const session = _startTransfer();
  try {
    _showProgress(bytes.length, WP().uploading);
    _progress(0, bytes.length, 0);
    let lastPaint = 0;
    await session.upload(bytes, filename, w, h, done => {
      if (done < bytes.length && performance.now() - lastPaint < 50) return;
      lastPaint = performance.now();
      _progress(done, bytes.length, Math.max(0, Math.floor((done - pixelOffset) / (w * 2))));
    });
    _fadeBadge(h, _blit);
  } finally {
    _endTransfer(session);
  }
}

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

function _onFsStat(e) {
  const view = e.target.value;
  if (!view.byteLength) return;
  const code = view.getUint8(0);
  transfer?.status(code, _fsStatusMessage(code));
}

function _onFsData(e) {
  transfer?.data(e.target.value);
}

let initialList = null;
let listChunks = [];
function acceptList(obj) {
  if (!Array.isArray(obj?.files)) throw new Error('Invalid wallpaper list');
  const pending = initialList;
  _renderList(obj).then(() => pending?.resolve(), error => {
    if (pending) pending.reject(error);
    else console.warn('Wallpaper list failed', error);
  });
}
function _onFsInfo(e){
  if (e.target !== fsInfo) return;
  const dv = e.target.value;
  if (!dv.byteLength) return;
  if (dv.getUint8(0) === 0x11) {
    transfer?.header(dv);
    return;
  }

  // Plain JSON listing
  const b0 = dv.getUint8(0);
  if (b0 === 0x7B /* '{' */) {
    try {
      const txt = new TextDecoder().decode(new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength));
      log('_onFsInfo plain JSON', txt);
      const obj = JSON.parse(txt);
      acceptList(obj);
    } catch(e){ initialList?.reject(e); console.warn('List parse error', e); }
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
        acceptList(JSON.parse(txt));
      } catch(e){ initialList?.reject(e); console.warn('Chunked list parse error', e); }
    }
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

const inventoryLabels={
  en:['Free','Details','Custom or unknown image'],
  de:['Frei','Details','Eigenes oder unbekanntes Bild'],
  pl:['Wolne','Szczegóły','Własny lub nierozpoznany obraz'],
  es:['Libres','Detalles','Imagen propia o desconocida'],
  pt:['Livres','Detalhes','Imagem pessoal ou desconhecida'],
  fr:['Libres','Détails','Image personnelle ou inconnue'],
  it:['Liberi','Dettagli','Immagine personale o sconosciuta']
};
function openPicture(file, title, thumbnail, actions) {
  const dialog = $('wpPicture');
  const close = $('wpPictureClose');
  close.setAttribute('aria-label', wallpaperGallery.labels()[10]);
  close.onclick = () => dialog.close();
  $('wpPictureTitle').textContent = title;
  $('wpPicturePreview').replaceChildren(thumbnail.cloneNode(true));
  const prayer = $('wpPicturePrayer');
  prayer.dataset.prayerFile = _norm(file);
  prayer.replaceChildren();
  $('wpPictureStatus').replaceChildren();
  const buttons = $('wpPictureActions');
  buttons.replaceChildren();
  for (const [action, label, handler, id] of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.disabled = action.disabled;
    if (id) {
      button.id = id;
      button.hidden = !action.isConnected;
    }
    button.title = action.title;
    button.onclick = () => {
      if (!connected || !consent || wallpaperBusy()) return;
      if (handler) return handler();
      dialog.close();
      action.click();
    };
    buttons.append(button);
  }
  dialog.showModal();
  document.dispatchEvent(new Event('sr-wallpaper-dialog'));
}

function renderInventory() {
  const tb = ui.filesBody;
  if (!tb) return;
  tb.replaceChildren();
  const [free,details,unknown] = inventoryLabels[wpLang] || inventoryLabels.en;
  $('wpCapacity').textContent = files.length+' / '+MAX_IMAGES+' · '+free+' '+Math.max(0,MAX_IMAGES-files.length);
  const slots=$('wpSlots');
  slots.replaceChildren();
  const legend=$('wpUnknown');
  legend.textContent='↓ '+unknown+' · '+WP().actDownload;
  legend.hidden=true;
  const panel=$('wpDetails');
  const dialog=$('wpPicture');
  if (dialog.open && !files.some(f=>_norm(f.name)===$('wpPicturePrayer').dataset.prayerFile)) dialog.close();
  panel.hidden=!files.length;
  panel.querySelector('summary').textContent=details;

  for (const f of files) {
    const tr  = document.createElement('tr');

    // Name
    const tdN = document.createElement('td');
    tdN.className = 'name';
    const dispName = f.name.startsWith('/') ? f.name.slice(1) : f.name;
    const known=installedPreset(f.name,loadedPresets);
    const slot=document.createElement('button');
    slot.type='button';
    const label=known ? wallpaperGallery.describe(known).name : unknown;
    slot.title=label+' · '+dispName;
    slot.setAttribute('aria-label',slot.title);
    slot.setAttribute('aria-controls','wpPicture');
    slot.setAttribute('aria-haspopup','dialog');
    const icon=document.createElement('span');
    icon.className='wp-thumb';
    icon.textContent='↓';
    icon.setAttribute('aria-hidden','true');
    const mini=icon.cloneNode(true);
    const bDown = _mkIconBtn('download', (WP().actDownload || 'Download (preview here)'), async () => { await _read(f.name); });
    const wrap = document.createElement('div');
    function unknownThumbnail(){
      legend.hidden=false;
      slot.title=unknown+' · '+dispName;
      slot.setAttribute('aria-label',slot.title);
      icon.replaceChildren('↓');
      mini.replaceChildren('↓');
      wrap.prepend(bDown);
      if (dialog.open && $('wpPicturePrayer').dataset.prayerFile === _norm(f.name)) {
        $('wpPicturePreview').replaceChildren(icon.cloneNode(true));
        $('wpPictureTitle').textContent = dispName;
        $('wpPictureDownload').hidden = false;
      }
    }
    if(known?.fullUrl) {
      const img=document.createElement('img');
      img.alt='';
      img.referrerPolicy='no-referrer';
      img.onerror=unknownThumbnail;
      img.src=known.fullUrl;
      icon.replaceChildren(img);
      mini.replaceChildren(img.cloneNode());
    } else unknownThumbnail();
    slot.append(icon);
    slots.append(slot);
    const miniButton = document.createElement('button');
    miniButton.type = 'button';
    miniButton.className = 'wp-mini';
    miniButton.setAttribute('aria-label',slot.title);
    miniButton.setAttribute('aria-haspopup','dialog');
    miniButton.onclick = () => slot.click();
    miniButton.append(mini);
    tdN.append(miniButton,dispName);
    tdN.title = dispName;
    const assignments = document.createElement('td');
    assignments.dataset.prayerFile = _norm(f.name);


    // Size
    const tdS = document.createElement('td');
    tdS.className = 'size';
    tdS.textContent = _toKiB(f.size);

    // Actions
    const tdA = document.createElement('td');
    tdA.className = 'actions';

    const bShow = _mkIconBtn('slideshow', (WP().actShow || 'Show on device'), async () => { await _show(f.name); });
    const remove = async () => {
      // click-time guard (UI might be stale)
      if (!_canDelete()) {
        alert(WP().mustKeepOne || 'At least one image must remain on the device.');
        return;
      }
      const msg = (WP().confirmDelete ? WP().confirmDelete(dispName) : ('Delete ' + dispName + '?'));
      if (!confirm(msg)) return;
      dialog.close();
      await _deleteWithSwitch(f.name);
    };
    const bDel = _mkIconBtn('delete', WP().actDelete || 'Delete', remove);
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

    wrap.className = 'actions-wrap';
    wrap.append(bShow, bDel, bRen);
    slot.onclick = () => openPicture(f.name, icon.querySelector('img') ? label : dispName, icon, [
      [bShow, bShow.title], [bDown, bDown.title, null, 'wpPictureDownload'], [bDel, WP().actDelete || 'Delete', remove]
    ]);

    tdA.append(wrap);
    tr.append(tdN, tdS, assignments, tdA);
    tb.append(tr);
  }

  document.dispatchEvent(new Event('sr-files-rendered'));
  for(let n=files.length;n<MAX_IMAGES;n++){
    const space=document.createElement('span');
    space.className='wp-free';
    space.setAttribute('aria-hidden','true');
    space.title=free;
    slots.append(space);
  }
}

async function _renderList(j) {
  const changed = haveListing && JSON.stringify(deviceFiles.map(f=>f.name)) !==
      JSON.stringify((j.files || []).map(f=>f.name));
  haveListing = true;
  deviceFiles = j.files || [];
  wallpaperChanged();
  files = deviceFiles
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
  if (ui.gallery) ui.gallery.textContent = wallpaperGallery.labels()[0];
  if (ui.presetSelect) {
    ui.presetSelect.disabled = isFull || !(connected && consent);
    if (ui.gallery) ui.gallery.disabled = !(connected && consent);
    ui.presetSelect.title = isFull ? (WP().fullShort || 'Storage full — delete one on the device first.') : (WP().presetTitle || '');
  }

  renderInventory();
  if (changed) document.dispatchEvent(new Event('sr-wall-manual'));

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
  for (const button of [ui.saveBinBtn, ui.savePngBtn]) {
    if (!button) continue;
    button.hidden = true;
    button.onclick = null;
  }
}
function _showSaveButtons(name, bytes) {
  _resetUrls();
  const clean = (name||'image.bin').replace(/^\/+/, '');
  dlBlob = new Blob([bytes], { type:'application/octet-stream' });

  if (ui.saveBinBtn) {
    ui.saveBinBtn.hidden = false;
    ui.saveBinBtn.textContent = WP().saveBin || 'Save .bin';
    ui.saveBinBtn.onclick = () => {
      if (dlBlob) downloadBlob(dlBlob, clean);
    };
  }
  if (ui.savePngBtn) {
    ui.savePngBtn.hidden = false;
    ui.savePngBtn.textContent = WP().savePng || 'Save .png';
    ui.savePngBtn.onclick = () => {
      const targetName = clean.replace(/\.bin$/i, '.png');
      workCanvas.toBlob(blob => {
        if (blob) downloadBlob(blob, targetName);
      }, 'image/png');
    };
  }
}

// ---------- Staging helpers ----------
function _clearStaged(){ staged = { type:null, name:null, bytes:null, w:0, h:0, pixelOffset:4, fromCanvas:false }; }

// ---------- PRESETS (optional UI) ----------
let loadedPresets = [];
let presetCategories = [];
let currentHwId = null;

export async function setWallpaperHardwareId(hwId) {
  if (currentHwId === hwId && (loadedPresets.length > 0 || wallpaperBusy())) return;
  currentHwId = hwId;
  const profile = wallpaperProfileForHardware(hwId);
  setWallpaperMaxImages(profile.maxImages);
  TARGET_W = profile.width;
  TARGET_H = profile.height;
  loadedPresets = [];
  wallpaperChanged();
  _applyCanvasProfile(profile);

  const baseUrl = 'https://raw.githubusercontent.com/drlechk/smartrosary-wallpaper/main/';
  try {
    const res = await fetch(baseUrl + 'manifest.json?t=' + Date.now(), {cache: 'no-store'});
    if (res.ok) {
      const [manifest,categories] = await Promise.all([res.json(),wallpaperGallery.loadCategories()]);
      if (currentHwId !== hwId) return;
      presetCategories = categories;
      loadedPresets = manifest[profile.manifestKey] || [];
      wallpaperGallery.setCatalog(loadedPresets);
      // attach base url to avoid logic in change listener
      loadedPresets.forEach(p => p.fullUrl = baseUrl + p.url);
      wallpaperChanged();
    }
  } catch(e) {
    console.warn('Failed to fetch wallpaper manifest', e);
  }
  _initPresetsUI();
  if(haveListing)renderInventory();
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
    const info = wallpaperGallery.describe(p);
    opt.textContent = info.name + ' · ' + wallpaperGallery.labels()[info.style];
    opt.dataset.url = p.fullUrl;
    ui.presetSelect.appendChild(opt);
  }
  ui.presetSelect.title = WP().presetTitle || 'Choose a preset';
  ui.presetSelect.dataset._filled = '1';
}

ui.gallery?.addEventListener('click',async()=>{
  if (!connected || !consent || wallpaperBusy()) return;
  const hw=currentHwId;
  if (!loadedPresets.length) await setWallpaperHardwareId(hw);
  if (!loadedPresets.length) return alert(WP().presetLoadFailed);
  // Landing-page selections are suggestions. Only accept IDs in this
  // hardware's catalog and keep the normal preview and upload confirmations.
  const requested = new URLSearchParams(location.search).get('wallpaper');
  const initial = ui.presetSelect.value || loadedPresets.find(item=>item.id===requested)?.id;
  wallpaperGallery.show({
    items:loadedPresets,categories:presetCategories,round:TARGET_W===TARGET_H,
    initial:initial?[initial]:[],
    error:WP().presetLoadFailed,
    apply:async ([item])=>{
      if(!connected || !consent || currentHwId!==hw || wallpaperBusy())throw Error('Session changed');
      if(_isFull()){alert(WP().fullShort);return;}
      ui.presetSelect.value=item.id;
      await stagePreset({target:ui.presetSelect});
    }
  });
});

// Handle preset choose (preview + stage, keep selection)
ui.presetSelect?.addEventListener('change', stagePreset);
async function stagePreset(e) {
  const id = e.target.value;
  if (!id || wallpaperBusy()) return;
  _resetUrls();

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

  if(ui.uploadBtn)ui.uploadBtn.disabled=true;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf  = await res.arrayBuffer();
    if (ui.presetSelect.value!==id || !connected || !consent) return;
    const name = id.replace(/-graphic$/, '-g')+'.png';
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
}

// Ensure progress is hidden if the script loads before attach
_hideProgress();
// Apply initial static texts
_applyStaticTexts();

// ===== END =====
