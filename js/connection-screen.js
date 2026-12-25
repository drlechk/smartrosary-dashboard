import { showBrowserAccess } from './browser-access.js';
import { i18n } from './i18n.js';

const splash = document.getElementById('dashboardSplash');
const tools = document.getElementById('splashTools');
const button = document.getElementById('splashConnect');
const bar = splash.querySelector('progress');
const status = document.getElementById('splashStatus');
const consent = document.getElementById('splashConsent');
const screenImage = document.getElementById('consentScreen');
const labels = () => i18n[document.documentElement.lang] || i18n.en;
let phase;
let lastPercent = 0;
let reveal;

const usb = document.getElementById('splashUSB');
const discoveryNotes = {
  de:'Rosary fehlt? Trenne aktive USB-Sitzungen und die Companion-App. Suche danach erneut über Bluetooth.',
  en:'Rosary missing? Disconnect active USB sessions and the Companion app, then search again via Bluetooth.',
  pl:'Nie widzisz różańca? Zakończ połączenia USB i rozłącz aplikację Companion. Wyszukaj ponownie przez Bluetooth.',
  fr:'Chapelet introuvable ? Déconnectez les sessions USB et l’application Companion, puis relancez la recherche Bluetooth.',
  es:'¿No aparece el rosario? Desconecta las sesiones USB y la aplicación Companion. Repite la búsqueda por Bluetooth.',
  pt:'O rosário não aparece? Desligue as sessões USB e a aplicação Companion. Volte a procurar por Bluetooth.'
};
const usbNotes = {
  de:'USB ab Firmware 2.03. ESP32-C3 nur über Bluetooth. Bestätige den Zugriff am Rosary.',
  en:'USB requires firmware 2.03 or later. ESP32-C3 uses Bluetooth only. Confirm access on the Rosary.',
  pl:'USB od wersji 2.03. ESP32-C3 tylko przez Bluetooth. Potwierdź dostęp na różańcu.',
  fr:'USB dès la version 2.03. ESP32-C3 uniquement en Bluetooth. Confirmez sur le rosaire.',
  es:'USB desde la versión 2.03. ESP32-C3 solo por Bluetooth. Confirma el acceso en el rosario.',
  pt:'USB a partir da versão 2.03. ESP32-C3 apenas por Bluetooth. Confirme o acesso no rosário.'
};
export async function initConnectionScreen(connect, connectUsb) {
  splash.initialized = true;
  await splash.assetsReady;
  // Share the actual header controls so the theme and locale survive the handoff.
  const language = document.getElementById('langSelect');
  language.addEventListener('change', () => {
    if (splash.open) queueMicrotask(() => showConnection());
  });
  // Load the matching preview while the browser is showing its device picker.
  function begin(transport, start) {
    splash.dataset.transport = transport;
    const lang = document.documentElement.lang;
    const folder = transport === 'usb' ? 'consent/usb' : 'consent';
    screenImage.src = 'design/' + folder + '/' + (Object.hasOwn(i18n, lang) ? lang : 'en') + '.webp';
    start();
  }
  button.onclick = () => begin('bluetooth', connect);
  if (usb) usb.onclick = () => begin('usb', connectUsb);
  showConnection();
}

export function showConnection(message = '') {
  reveal?.cancel();
  if (!splash.open) splash.showModal();
  splash.dataset.phase = 'idle';
  tools.append(document.getElementById('sr-mode'), document.getElementById('langSelect'));
  tools.hidden = false;
  bar.hidden = true;
  consent.hidden = true;
  const lang = document.documentElement.lang;
  const supported = typeof navigator.bluetooth?.requestDevice === 'function' && window.isSecureContext;
  const wired = !!usb && typeof navigator.serial?.requestPort==='function' && window.isSecureContext;
  if (usb) usb.hidden = !wired;
  button.textContent = wired ? 'Bluetooth' : labels().connect;
  button.hidden = !supported;
  if (message === 'bluetooth-picker') message = discoveryNotes[lang] || discoveryNotes.en;
  status.textContent = wired ? [message,usbNotes[lang] || usbNotes.en].filter(Boolean).join(' ') : supported ? message :
    document.querySelector('.sr-browser-hint')?.textContent || labels().errWB;
  showBrowserAccess(status, supported || wired);
  if (supported && !tools.contains(document.activeElement)) button.focus({preventScroll:true});
  delete status.dataset.key;
  lastPercent = 0;
  phase = null;
}

export function reportConnection(percent, key) {
  splash.dataset.phase = 'reading';
  const access = document.getElementById('browserAccess');
  if (access) access.hidden = true;
  tools.hidden = button.hidden = true;
  if (usb) usb.hidden = true;
  bar.hidden = false;
  bar.max = 100;
  phase = key || phase;
  consent.hidden = phase !== 'statusAwaitingConsent';
  lastPercent = Math.max(lastPercent, Math.round(percent));
  if (status.dataset.key === phase && lastPercent === bar.value) return;
  bar.value = lastPercent;
  status.dataset.key = phase;
  const message = phase === 'statusAwaitingConsent' && splash.dataset.transport === 'usb'
    ? labels().statusAwaitingUsbConsent : labels()[phase];
  status.textContent = message + ' · ' + lastPercent + ' %';
}

export async function revealDashboard(connected) {
  if (!connected()) throw new Error('Connection lost');
  reportConnection(100, 'statusReady');
  if (splash.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    reveal = splash.animate([{opacity:1},{opacity:0}], {delay:230, duration:260});
    try { await reveal.finished; } finally { reveal = undefined; }
  }
  if (!connected()) throw new Error('Connection lost');
  document.querySelector('.header-controls').append(...tools.children);
  splash.close();
  document.getElementById('connectBtn').focus({preventScroll:true});
}
