import { formatStamp, validFormat } from './display-format.js';
import { mysteries } from './live-text.js';

const profiles = new Map([
  ['esp32-01', ['ESP32', 240, 240]],
  ['esp32-c3', ['ESP32-C3', 240, 240]],
  ['esp32-c3-01', ['ESP32-C3', 240, 240]],
  ['esp32-s3-touch-amoled-1-75', ['ESP32-S3 AMOLED 1.75″', 466, 466]],
  ['esp32-s3-touch-amoled-1-8', ['ESP32-S3 AMOLED 1.8″', 368, 448]],
  ['esp32-s3-touch-amoled-1-8-portrait', ['ESP32-S3 AMOLED 1.8″', 368, 448]],
  ['esp32-s3-touch-amoled-1-8-landscape', ['ESP32-S3 AMOLED 1.8″', 448, 368]],
]);

const labels = {
  de: ['Live-Ansicht', 'Perle', 'Bildschirm', 'Rosenkranz', 'Geheimnis', 'Geheimnisse', 'Anliegen', 'Einstellungen', 'Friedens'],
  en: ['Live view', 'Bead', 'Screen', 'Rosary', 'Mystery', 'Mysteries', 'Intentions', 'Settings', 'Peace'],
  pl: ['Podgląd na żywo', 'Paciorek', 'Ekran', 'Różaniec', 'Tajemnica', 'Tajemnice', 'Intencje', 'Ustawienia', 'Pokoju'],
  fr: ['Vue en direct', 'Grain', 'Écran', 'Rosaire', 'Mystère', 'Mystères', 'Intentions', 'Réglages', 'Paix'],
  es: ['Vista en vivo', 'Cuenta', 'Pantalla', 'Rosario', 'Misterio', 'Misterios', 'Intenciones', 'Ajustes', 'Paz'],
  pt: ['Vista ao vivo', 'Conta', 'Tela', 'Rosário', 'Mistério', 'Mistérios', 'Intenções', 'Configurações', 'Paz'],
  it: ['Vista in tempo reale', 'Grano', 'Schermo', 'Rosario', 'Mistero', 'Misteri', 'Intenzioni', 'Impostazioni', 'Pace'],
  la: ['Conspectus vivus', 'Granum', 'Velum', 'Rosarium', 'Mysterium', 'Mysteria', 'Intentiones', 'Optiones', 'Pax'],
};

const colors = ["#b7bed1","#99ccff","#ffd483","#ff9d9e","#89dfbb","#f1ad82","#ffffff"];
const separators = ["#ffd68c","#ffb467","#78a6ff","#65ece8","#ff86b8","#77c8ff","#ffc857"];
const limit = (value, min, max) => Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : min;

export function liveModel(settings, state, lang) {
  const hardware = settings.hardwareId || settings.hwType || settings.hardware;
  const profile = profiles.get(String(hardware).trim().toLowerCase());
  if (!profile) return null;
  const [name, width, height] = profile;
  const flags = state?.flags || {};
  const fallback = settings.mystery || {};
  const index = flags.bead_index ?? fallback.beadIndex;
  if (!Number.isInteger(index)) return null;

  // Peace shares Chaplet's position on the wire. Only the type distinguishes it.
  const peace = (flags.rosary_type ?? fallback.type) === 'peace';
  const count = peace ? 22 : 59;
  const bead = limit(index, -1, count - 1);
  const set = peace ? 6 : limit(flags.mystery_pos ?? fallback.pos ?? fallback.sel, 0, 5);
  const part = limit(flags.mystery_part ?? fallback.part, 0, 5);
  const group = peace && bead > 0 ? limit(flags.peace_group || fallback.peaceGroup || Math.ceil(bead / 3), 1, 7) : 0;
  const key = peace ? (bead <= 0 ? bead : (bead - 1) % 3 + 1) : part;
  const language = String(settings.language?.id || lang).toLowerCase().split(/[-_]/)[0];
  const text = mysteries[language] || mysteries[lang] || mysteries.en;
  const title = text['mT' + set] || '';
  const short = peace ? (labels[language] || labels[lang] || labels.en)[8]
    : title.split('\n').find(line => !/^(mysteries|geheimnisse|mystères|misterios|mistérios|misteri|tajemnice|mysteria)$/i.test(line)) || '';

  // Firmware packs two LEDs per hex digit, most significant pair first.
  const hex = flags.bead_state || '';
  const packed = hex.length * 2 >= count && /^[0-9a-f]+$/i.test(hex);
  const leds = Array.from({ length: count }, (_, i) => {
    if (!packed) return i === bead ? 2 : Number(i < bead);
    return (parseInt(hex[i >> 1], 16) >> (i % 2 ? 0 : 2)) & 3;
  });
  return { name, width, height, count, bead, group, set, part, leds, short,
    title: title.replace('\n', ' '), description: text['m' + key + set] || '',
    screen: state?.screen, language, peace };
}

// Calculate in native pixels before mapping the screen to the SVG viewBox.
export function introLayout(width, height, peace) {
  const scale = Math.min(width, height) / 240;
  const px = v => Math.floor(v * scale);
  const m = px(14), r = px(36), round = width === height;
  const join = round ? px(110) : height / 2 - m;
  const pitch = (round ? 2 * Math.PI * join :
    2 * (width + height - 4 * (m + r)) + 2 * Math.PI * r) / 55;
  const y = i => peace ? px(38) : join - Math.round((4 - i) * pitch);
  return { y, cross: y(0) - px(32) };
}

function drawBeads(svg, { width, height, peace, count }) {
  const scale = 240 / Math.min(width, height);
  const w = width * scale, h = height * scale;
  const cx = w / 2, cy = h / 2;
  const round = w === h;
  const intro = introLayout(width, height, peace);
  svg.parentElement.style.setProperty('--cross-y', (50 + intro.cross * 100 / height) + '%');
  const ns = 'http://www.w3.org/2000/svg';
  svg.setAttribute('viewBox', [0, 0, w, h].join(' '));
  svg.replaceChildren();
  // Start at six o'clock and follow the glass clockwise, including the corners.
  const path = document.createElementNS(ns, 'path');
  const r = 36, edge = 14, inset = r + edge;
  path.setAttribute('d', [
    'M', cx, h-edge, 'H', inset, 'a36 36 0 0 1 -36 -36',
    'V', inset, 'a36 36 0 0 1 36 -36', 'H', w-inset, 'a36 36 0 0 1 36 36',
    'V', h-inset, 'a36 36 0 0 1 -36 36', 'Z',
  ].join(' '));
  const perimeter = round ? 0 : path.getTotalLength();
  for (let i = 0; i < count; i++) {
    const large = i === 0 || (!peace && (i - 4) % 11 === 0);
    let x = cx, y;
    if (i < (peace ? 1 : 4)) {
      y = cy + intro.y(i) * scale;
    } else {
      const t = peace ? (Math.floor((i - 1) / 3) + .5) / 7 + ((i - 1) % 3 - 1) * 13 / 360 : (i - 4) / 55;
      if (round) {
        const radius = peace ? 103 : 110;
        x = cx - radius * Math.sin(t * Math.PI * 2);
        y = cy + radius * Math.cos(t * Math.PI * 2);
      } else {
        ({ x, y } = path.getPointAtLength(t * perimeter));
      }
    }
    const led = document.createElementNS(ns, 'circle');
    led.setAttribute('cx', x);
    led.setAttribute('cy', y);
    led.setAttribute('r', large ? (round ? 6.5 : 7.5) : peace ? 5.5 : round ? 4.5 : 5);
    if (large) led.classList.add('separator');
    svg.append(led);
  }
  // Draw the current bead last, including the outline above adjacent beads.
  const cursor = document.createElementNS(ns, 'g');
  cursor.classList.add('cursor');
  for (const fill of ['white', 'color-mix(in srgb, var(--tone) 44%, black)', 'white']) {
    const layer = document.createElementNS(ns, 'circle');
    layer.style.fill = fill;
    layer.style.stroke = 'none';
    cursor.append(layer);
  }
  svg.append(cursor);
}

function render(root, model, lang) {
  const { name, width, height, count, set, group, screen, title, part, short, description, leds, language } = model;
  const [heading, bead, display, rosary, mystery, mysteriesLabel, intentions, settings] = labels[lang] || labels.en;
  const $ = id => root.querySelector('#live' + id);
  const shape = width === height ? 'round' : width < height ? 'portrait' : 'landscape';
  $('Device').toggleAttribute('data-amoled-round', width === 466 && height === 466);
  if (width !== Number($('Device').dataset.width) || shape !== $('Device').dataset.shape || $('Beads').childElementCount !== count + 1) {
    $('Device').dataset.width = String(width);
    $('Device').dataset.shape = shape;
    drawBeads($('Beads'), model);
  }
  root.style.setProperty('--tone', colors[set]);
  root.style.setProperty('--separator', separators[set]);
  root.style.setProperty('--contrast', '#080e17');
  const text = (id, value) => {
    const el = $(id);
    if (el.textContent !== value) el.textContent = value;
  };
  text('Title', heading);
  text('Model', name + ' · ' + width + ' × ' + height);
  text('Pill', short);
  const track = $('Prayer').parentElement;
  track.dataset.resolution = Math.min(width, height);
  if ($('Prayer').textContent !== description) {
    text('Prayer', description);
    track.dataset.copy = description;
  }
  text('Set', title || rosary);
  text('Description', description || (set === 5 && part ? mystery + ' ' + part : ''));
  text('BeadLabel', bead);
  text('Bead', (model.bead + 1) + ' / ' + count);
  text('GroupLabel', (mysteries[lang] || mysteries.en).m46);
  text('Group', group + ' / 7');
  $('Group').parentElement.hidden = !group;
  const screens = { rosary, mystery, mysteries: mysteriesLabel, intention: intentions, intentions, info: 'Info' };
  const page = screen?.startsWith('settings') ? settings : screens[screen];
  text('ScreenLabel', display);
  text('Screen', page || '');
  $('Screen').parentElement.hidden = !page;
  $('Set').lang = $('Description').lang = $('Prayer').lang = $('Pill').lang = language;
  const circles = $('Beads').children;
  leds.forEach((value, i) => {
    circles[i].classList.toggle('on', value > 0);
  });
  const cursor = circles[count];
  const current = circles[model.bead];
  cursor.style.display = current ? '' : 'none';
  if (current) {
    cursor.setAttribute('transform', `translate(${current.getAttribute('cx')} ${current.getAttribute('cy')})`);
    const radius = current.classList.contains('separator') ? (shape === 'round' ? 6 : 6.5)
      : Number(current.getAttribute('r'));
    // Match the firmware's whole-pixel inset on the native panel.
    const scale = Math.min(width, height) / 240;
    const inset = Math.round(3.5 * scale) / scale;
    const stroke = Math.floor(2 * scale) / scale;
    [inset, inset - stroke, 0].forEach((extra, i) => cursor.children[i].setAttribute('r', radius + extra));
  }
}

// Match the firmware's CET/CEST wall clock, including when the browser is abroad.
const deviceClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

// The device reports Unix seconds, or uptime when its clock is unset.
export function liveTime(epoch, elapsedMs, fmt) {
  if (!Number.isFinite(epoch) || epoch < 1577836800 || epoch > 4102444800) return '';
  const date = new Date(epoch * 1000 + elapsedMs);
  if (!Number.isFinite(date.getTime())) return '';
  return validFormat(fmt) ? formatStamp(date, fmt, true) : deviceClock.format(date);
}

export function liveWallpaper(settings, state, { deviceFiles, presets, sdPicture }) {
  const index = state?.flags?.wallpaper_index ?? settings?.wallpaper?.imageIndex;
  const brightness = state?.flags?.wallpaper_brightness ?? settings?.wallpaper?.brightness ?? 100;
  if (!Number.isInteger(index) || index < 0 || !Number.isFinite(brightness) ||
      brightness <= 0 || brightness > 100) return null;
  const name = deviceFiles[index]?.name;
  const preset = sdPicture ? presets.find(item=>item.id===sdPicture) : installedPreset(name,presets);
  return preset?.fullUrl ? { url: preset.fullUrl, opacity: brightness / 100 } : null;
}

export function installedPreset(name, presets) {
  if (typeof name !== 'string') return null;
  const match = /^\/?(?:[0-9]+[_ -])?([a-z0-9-]+)\.bin$/i.exec(name);
  if (!match) return null;
  const id = match[1].toLowerCase().replace(/-g$/, '-graphic');
  // Never load a URL supplied by the device.
  return presets.find(p => p.id === id);
}

export function initLiveView(client, getLang, busy, catalog) {
  const root = document.getElementById('liveView');
  const prayer = root.querySelector('#livePrayer');
  const track = prayer.parentElement;
  const glass = track.closest('.rosary-glass');
  const observer = new ResizeObserver(() => {
    const size = Math.min(glass.clientWidth, glass.clientHeight);
    if (!size) return;
    const overflow = prayer.getBoundingClientRect().width > track.parentElement.getBoundingClientRect().width;
    track.classList.toggle('scrolling', overflow);
    if (overflow) {
      // The firmware moves the description at 90 device pixels per second.
      const distance = track.getBoundingClientRect().width * Number(track.dataset.resolution) / size;
      track.style.setProperty('--duration', distance / 90 + 's');
    }
  });
  observer.observe(prayer);
  observer.observe(glass);
  const background = root.querySelector('#liveWallpaper');
  let currentUrl;
  function showWallpaper(value) {
    if (currentUrl !== value?.url) {
      currentUrl = value?.url;
      background.hidden = true;
      if (currentUrl) {
        background.onload = () => { background.hidden = false; };
        background.src = currentUrl;
      } else {
        background.onload = null;
        background.removeAttribute('src');
      }
    }
    if (value) background.style.opacity = String(value.opacity);
  }
  const clock = root.querySelector('#liveClock');
  let sample, sampledAt, lastEpoch, clockTimer;
  function tick() {
    clock.textContent = liveTime(sample?.rtc, Date.now() - sampledAt, settings?.fmt);
  }
  function updateClock(visible) {
    if (!visible || !liveTime(sample?.rtc, 0)) {
      if (clockTimer !== undefined) clearInterval(clockTimer);
      clockTimer = undefined;
      clock.textContent = '';
      return;
    }
    tick();
    if (clockTimer === undefined) clockTimer = setInterval(tick, 1000);
  }
  let ready = false;
  let settings, state, stop, channel, lastUpdate;
  function refresh() {
    const connected = client.device?.gatt?.connected && client.consentOk;
    const visible = ready && connected && settings && !document.hidden && !root.closest('.sr-inactive');
    if (!visible || channel !== client.chUi) {
      stop?.();
      stop = state = null;
    }
    if (visible && !stop) {
      channel = client.chUi;
      stop = client.watchUiState(snapshot => {
        lastUpdate = Date.now();
        state = snapshot;
        refresh();
      }, busy);
    }
    // Never substitute the stored bead position while waiting for a UI snapshot.
    if (state && Date.now() - lastUpdate > 6000) state = null;
    const lang = getLang();
    const model = visible && (!stop || state) && liveModel(settings, state, lang);
    root.hidden = !model;
    showWallpaper(model && catalog ? liveWallpaper(settings, state, catalog()) : null);
    updateClock(Boolean(model));
    if (model) {
      const soc = sample?.soc ?? sample?.batteryPercent ?? sample?.battery;
      const valid = Number.isFinite(soc) && soc >= 0 && soc <= 100;
      root.querySelector('#liveBattery').toggleAttribute('hidden', !valid);
      root.querySelector('#liveCharge').setAttribute('width', valid ? soc * .15 : 0);
      root.querySelector('#livePower').toggleAttribute('hidden', !(sample?.charging || sample?.powered || sample?.externalPower));
      root.querySelector('#livePlay').toggleAttribute('hidden', !settings.audio?.autoPlay);
      render(root, model, lang);
    }
  }
  document.addEventListener('sr-wallpaper', refresh);
  document.addEventListener('sr-section', refresh);
  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('sr-hardware', event => {
    if (!event.detail) {
      ready = false;
      settings = sample = null;
      refresh();
    }
  });
  return {
    refresh,
    snapshot() {
      refresh();
      if (root.hidden || !state || Date.now()-lastUpdate>6000) return null;
      const model=liveModel(settings,state,getLang());
      if (!model) return null;
      return {...model,ageMs:Date.now()-lastUpdate,clock:clock.textContent,
        charging:!!(sample?.charging || sample?.powered || sample?.externalPower)};
    },
    metrics(value) {
      // Reusing a cached stats object must not restart its clock.
      if (value !== sample || value?.rtc !== lastEpoch) sampledAt = Date.now();
      sample = value;
      lastEpoch = value?.rtc;
      refresh();
    },
    ready() {
      // Older firmware has no UI stream. Wait for its next settings reading.
      if (settings) delete settings.mystery;
      ready = true;
      refresh();
    },
    settings(value) {
      settings = { ...settings, ...value };
      refresh();
    }
  };
}
