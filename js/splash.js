(() => {
  const splash = document.getElementById('dashboardSplash');
  let mode;
  try { mode = localStorage.getItem('dashboard-theme'); } catch { /* Optional storage. */ }
  if (mode !== 'light' && mode !== 'dark') mode = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.srTheme = mode;
  splash.showModal();
  splash.addEventListener('cancel', event => event.preventDefault());
  // Slow fonts or presets must not block pairing. Never expose an uninitialized dashboard.
  let finish;
  splash.assetsReady = new Promise(resolve => { finish = resolve; });
  const timeout = setTimeout(() => {
    finish();
    if (!splash.initialized) {
      const reload = document.getElementById('splashConnect');
      reload.textContent = '↻ Reload';
      reload.hidden = false;
      reload.onclick = () => location.reload();
      bar.hidden = true;
    }
  }, 15000);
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
  const advance = () => { if (splash.dataset.phase === 'boot') bar.value++; };
  Promise.all(tasks.map(task => task.then(advance, advance))).then(() => {
    if (splash.initialized) clearTimeout(timeout);
    finish();
  });
})();
