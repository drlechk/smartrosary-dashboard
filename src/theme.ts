// Marienlicht — shared by independent sites. No cross-origin runtime dependency.
const modes = {
  en: ['Light mode', 'Dark mode'], pl: ['Tryb jasny', 'Tryb ciemny'],
  de: ['Heller Modus', 'Dunkler Modus'], fr: ['Mode clair', 'Mode sombre'],
  es: ['Modo claro', 'Modo oscuro'], pt: ['Modo claro', 'Modo escuro'],
  it: ['Modalità chiara', 'Modalità scura'], la: ['Modus clarus', 'Modus obscurus']
} as const;
export type Locale = keyof typeof modes;

export function locale(): Locale {
  const language = document.documentElement.lang.split('-')[0] ?? '';
  return Object.hasOwn(modes, language) ? language as Locale : 'en';
}

export function translated(render: (lang: Locale) => void) {
  render(locale());
  new MutationObserver(() => render(locale())).observe(document.documentElement, {
    attributes: true, attributeFilter: ['lang']
  });
}

export function enableTheme() {
  const root = document.documentElement;
  const previous = document.querySelector<HTMLButtonElement>('#themeToggle');
  const button = document.querySelector<HTMLButtonElement>('#sr-mode');
  if (!button) return;
  const preference = matchMedia('(prefers-color-scheme: dark)');
  const key = 'dashboard-theme';
  let saved: string | null = null;
  try { saved = localStorage.getItem(key); } catch { /* Storage is optional. */ }
  if (saved !== 'light' && saved !== 'dark') saved = null;
  let dark = false;
  function refreshLabel(lang: Locale) {
    if (!button) return;
    button.title = modes[lang][dark ? 0 : 1];
    button.setAttribute('aria-label', button.title);
    button.textContent = dark ? '☀' : '☾';
  }
  function apply() {
    dark = saved ? saved === 'dark' : preference.matches;
    const mode = dark ? 'dark' : 'light';
    root.dataset.srTheme = mode;
    root.dataset.theme = mode;
    root.classList.toggle('theme-light', !dark);
    document.body.classList.toggle('theme-light', !dark);
    document.body.classList.toggle('dark', dark);
    refreshLabel(locale());
    document.dispatchEvent(new CustomEvent('sr-theme', { detail: mode }));
  }
  apply();
  previous?.setAttribute('hidden', '');
  button.hidden = false;
  translated(refreshLabel);
  button.addEventListener('click', () => {
    saved = dark ? 'light' : 'dark';
    try { localStorage.setItem(key, saved); } catch { /* Keep in-memory choice. */ }
    apply();
  });
  preference.addEventListener('change', () => { if (!saved) apply(); });
}
