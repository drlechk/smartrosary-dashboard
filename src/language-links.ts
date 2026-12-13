// Only change page links. Downloads, third-party links and audio filters retain their URLs.
function localizeLinks() {
  const root = document.documentElement;
  const lang = root.lang.split('-')[0];
  if (!lang || !/^(de|en|pl|es|fr|pt|it|la)$/.test(lang)) return;
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href]:not([download])')) {
    if (anchor.getAttribute('href')?.startsWith('#')) continue;
    const url = new URL(anchor.href, location.href);
    const published = url.hostname === 'drlechk.github.io' &&
      /^\/smartrosary(?:-(?:dashboard|web-installer|howto|history-editor|intentions(?:-editor)?|audio))?\//.test(url.pathname);
    const local = root.dataset.site === 'landing-page' && url.origin === location.origin;
    if (!(published || local) || !/(?:\/|\.html)$/.test(url.pathname)) continue;
    url.searchParams.set(url.pathname.includes('/smartrosary-audio/') ? 'ui' : 'lang',lang);
    if (anchor.href !== url.href) anchor.href = url.href;
  }
  const current = new URL(location.href);
  const parameter = root.dataset.site === 'audio' ? 'ui' : 'lang';
  if (current.searchParams.has(parameter) && current.searchParams.get(parameter) !== lang) {
    current.searchParams.set(parameter,lang);
    try { history.replaceState(history.state,'',current); } catch { /* Local file preview. */ }
  }
}

// Let each page initialize its picker before updating incoming query parameters.
window.addEventListener('DOMContentLoaded',() => setTimeout(() => {
  new MutationObserver(localizeLinks).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  localizeLinks();
},0));
window.addEventListener('pageshow',localizeLinks);
export {};
