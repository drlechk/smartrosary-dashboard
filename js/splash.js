(() => {
  const splash = document.getElementById('dashboardSplash');
  if (!splash.showModal || location.protocol === 'file:') return;
  let mode;
  try { mode = localStorage.getItem('dashboard-theme'); } catch { /* Optional storage. */ }
  if (mode !== 'light' && mode !== 'dark') mode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.srTheme = mode;
  splash.showModal();
  splash.addEventListener('cancel', event => event.preventDefault());
  // A stalled transfer must never permanently block the connection controls.
  const timeout = setTimeout(() => splash.remove(), 15000);
  const bar = splash.querySelector('progress');
  const sky = new Image();
  sky.src = 'design/' + (mode === 'dark' ? 'night' : 'sky') + '.svg';
  const dom = new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  let presets;
  document.addEventListener('sr-presets-loading', event => { presets = event.detail; }, { once: true });
  const scripts = [...document.querySelectorAll('script[defer][src]:not([data-cf-beacon]), script[type="module"]')];
  const tasks = [
    splash.querySelector('img').decode(), sky.decode(),
    ...scripts.map(script => new Promise(resolve => {
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', resolve, { once: true });
    })),
    dom, dom.then(() => presets),
    dom.then(() => document.fonts.load('600 14px Manrope')),
    dom.then(() => document.fonts.load('16px Montserrat', 'AŁ')),
    dom.then(() => document.fonts.ready),
  ];
  bar.max = tasks.length;
  // Count each settled resource once, even when an optional asset is unavailable.
  const advance = () => { bar.value++; };
  Promise.all(tasks.map(task => task.then(advance, advance))).then(async () => {
    if (!splash.isConnected) return;
    if (splash.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await splash.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 260, duration: 320 }).finished;
    }
    clearTimeout(timeout);
    splash.remove();
  });
})();
