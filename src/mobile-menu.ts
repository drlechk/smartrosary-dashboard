import { translated } from './theme';

// Reuse the actual links so keyboard navigation and deep links work on phones.
export function mobileMenu(nav: HTMLElement, tools: HTMLElement) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sr-burger';
  button.innerHTML = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5h18M3 12h18M3 19h18"/></svg>';
  nav.id = 'sr-navigation';
  nav.classList.add('sr-menu');
  button.setAttribute('aria-controls', nav.id);
  tools.append(button);
  function toggle(open: boolean) {
    button.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('sr-open', open);
  }
  toggle(false);
  translated(lang => {
    button.setAttribute('aria-label', lang === 'de' ? 'Menü' : lang === 'es' ? 'Menú' : 'Menu');
  });
  button.addEventListener('click', () => toggle(!nav.classList.contains('sr-open')));
  document.addEventListener('click', e => {
    if (!(e.target instanceof Element) || button.contains(e.target)) return;
    if (nav.contains(e.target) && e.target.closest('a')) button.focus({preventScroll:true});
    toggle(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('sr-open')) {
      toggle(false);
      button.focus();
    }
  });
  document.addEventListener('focusin', e => {
    if (e.target instanceof Element && !nav.contains(e.target) && !button.contains(e.target)) toggle(false);
  });
}

export function headerMenu(ids: string[]) {
  const tools = document.querySelector<HTMLElement>('.header-controls');
  if (!tools) return;
  const nav = document.createElement('nav');
  nav.className = 'sr-jump';
  for (const id of ids) {
    const target = document.getElementById(id);
    if (!target) continue;
    const link = document.createElement('a');
    link.href = '#' + id;
    translated(() => { link.textContent = target.textContent; });
    nav.append(link);
  }
  mobileMenu(nav,tools);
  tools.after(nav);
}

export function labelActions() {
  document.querySelectorAll<HTMLButtonElement>('.toolbar-top button').forEach(button => {
    const label = () => { button.title = button.textContent?.trim() ?? ''; };
    new MutationObserver(label).observe(button, { childList: true, subtree: true, characterData: true });
    label();
  });
}
