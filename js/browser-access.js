// A user gesture is required for an app handoff. Never navigate on page load.
const messages = {
  de: ['Dieser Browser bietet hier kein Web Bluetooth. Möchtest du das Dashboard in %s öffnen?', 'In %s öffnen', 'Link kopieren', 'Link kopiert', 'Falls der Wechsel nicht klappt, öffne den Link in einem Browser mit Web Bluetooth.'],
  en: ['Web Bluetooth is unavailable here. Open the dashboard in %s?', 'Open in %s', 'Copy link', 'Link copied', 'If the switch fails, open the link in a browser with Web Bluetooth.'],
  fr: ['Web Bluetooth est indisponible ici. Ouvrir le tableau de bord dans %s ?', 'Ouvrir dans %s', 'Copier le lien', 'Lien copié', 'Si le changement échoue, ouvrez le lien dans un navigateur compatible Web Bluetooth.'],
  es: ['Web Bluetooth no está disponible aquí. ¿Quieres abrir el panel en %s?', 'Abrir en %s', 'Copiar enlace', 'Enlace copiado', 'Si no se abre, usa el enlace en un navegador compatible con Web Bluetooth.'],
  pt: ['O Web Bluetooth não está disponível aqui. Abrir o painel no %s?', 'Abrir no %s', 'Copiar ligação', 'Ligação copiada', 'Se não abrir, use a ligação num navegador com Web Bluetooth.'],
  pl: ['Web Bluetooth jest tutaj niedostępny. Otworzyć panel w przeglądarce %s?', 'Otwórz w %s', 'Kopiuj link', 'Skopiowano link', 'Jeśli się nie uda, otwórz link w przeglądarce obsługującej Web Bluetooth.']
};

export function mobileBrowser(nav) {
  const agent = nav.userAgent || '';
  if (/iPad|iPhone|iPod|Bluefy/i.test(agent) ||
      (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)) return 'Bluefy';
  if (/Android|HarmonyOS|HUAWEI|MiuiBrowser/i.test(agent) ||
      nav.userAgentData?.platform === 'Android') return 'Chrome';
  return null;
}

export function destinations(browser, page, lang) {
  // Pass only the dashboard address, chosen language and section. Do not copy
  // arbitrary query parameters into a native intent or an external browser.
  const target = new URL(page.pathname, page.origin);
  if (Object.hasOwn(messages,lang)) target.searchParams.set('lang',lang);
  if (/^#[a-zA-Z0-9_-]+$/.test(page.hash)) target.hash = page.hash;
  const url = target.href;
  if (browser === 'Bluefy') {
    return {url, store:'App Store', download:'https://apps.apple.com/app/id1492822055',
      open:'bluefy://open?url=' + encodeURIComponent(url)};
  }
  const download = 'https://play.google.com/store/apps/details?id=com.android.chrome';
  return {url, store:'Google Play', download,
    open:'intent://' + target.host + target.pathname + target.search + target.hash +
      '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' +
      encodeURIComponent(download) + ';end'};
}

export function showBrowserAccess(status, supported) {
  const panel = document.getElementById('browserAccess');
  if (!panel) return;
  const browser = !supported && mobileBrowser(navigator);
  panel.hidden = !browser;
  if (!browser) return;
  const lang = document.documentElement.lang;
  const [question,open,copy,copied,help] = messages[lang] || messages.en;
  const links = destinations(browser,location,lang);
  status.textContent = question.replace('%s',browser);
  const launch = panel.querySelector('.browser-open');
  launch.textContent = open.replace('%s',browser);
  launch.href = links.open;
  const store = panel.querySelector('.browser-store');
  store.href = links.download;
  store.textContent = browser + ' · ' + links.store + ' ↗';
  const field = panel.querySelector('input');
  field.value = links.url;
  field.hidden = true;
  field.setAttribute('aria-label',copy);
  const button = panel.querySelector('button');
  button.textContent = copy;
  button.onclick = async () => {
    try {
      await navigator.clipboard.writeText(links.url);
      button.textContent = copied;
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
    }
  };
  panel.querySelector('small').textContent = help;
}
