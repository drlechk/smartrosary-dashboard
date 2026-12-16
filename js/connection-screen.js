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

export async function initConnectionScreen(connect) {
  splash.initialized = true;
  await splash.assetsReady;
  // Share the actual header controls so the theme and locale survive the handoff.
  const language = document.getElementById('langSelect');
  language.addEventListener('change', () => {
    if (splash.open) queueMicrotask(() => showConnection());
  });
  button.onclick = connect;
  showConnection();
}

export function showConnection(message = '') {
  if (!splash.open) splash.showModal();
  splash.dataset.phase = 'idle';
  tools.append(document.getElementById('sr-mode'), document.getElementById('langSelect'));
  tools.hidden = false;
  bar.hidden = true;
  consent.hidden = true;
  const lang = document.documentElement.lang;
  screenImage.src = 'design/consent/' + (Object.hasOwn(i18n, lang) ? lang : 'en') + '.webp';
  const supported = typeof navigator.bluetooth?.requestDevice === 'function' && window.isSecureContext;
  button.textContent = labels().connect;
  button.hidden = !supported;
  status.textContent = supported ? message :
    document.querySelector('.sr-browser-hint')?.textContent || labels().errWB;
  showBrowserAccess(status, supported);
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
  bar.hidden = false;
  bar.max = 100;
  phase = key || phase;
  consent.hidden = phase !== 'statusAwaitingConsent';
  lastPercent = Math.max(lastPercent, Math.round(percent));
  if (status.dataset.key === phase && lastPercent === bar.value) return;
  bar.value = lastPercent;
  status.dataset.key = phase;
  status.textContent = labels()[phase] + ' · ' + lastPercent + ' %';
}

export async function revealDashboard(connected) {
  if (!connected()) throw new Error('Connection lost');
  reportConnection(100, 'statusReady');
  if (splash.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await splash.animate([{opacity:1},{opacity:0}], {delay:230, duration:260}).finished;
  }
  if (!connected()) throw new Error('Connection lost');
  document.querySelector('.header-controls').append(...tools.children);
  splash.close();
  document.getElementById('connectBtn').focus({preventScroll:true});
}
