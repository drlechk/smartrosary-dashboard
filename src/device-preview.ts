// Render the paired device beside the project emblem, only for a recognized board.
const link = document.querySelector<HTMLAnchorElement>('.sr-connected');
const screen = link?.querySelector('img');
document.addEventListener('sr-hardware', event => {
  if (!link || !screen) return;
  const id = String((event as CustomEvent).detail ?? '').trim().toLowerCase();
  const view = /^esp32-s3-touch-amoled-1-8-(portrait|landscape)$/.exec(id)?.[1];
  link.hidden = !view;
  if (!view) {
    delete link.dataset.view;
    screen.removeAttribute('src');
    link.href = 'https://drlechk.github.io/smartrosary-howto/howto/guide.html';
    return;
  }
  link.dataset.view = view;
  screen.src = 'design/rosary-' + view + '.webp';
  const url = new URL(link.href);
  url.searchParams.set('device',id);
  url.searchParams.set('lang', document.documentElement.lang);
  link.href = url.href;
});
export {};
