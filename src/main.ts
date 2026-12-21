import './project-links';
import './browser-hint';
import './language-links';
import { mobileMenu, labelActions } from './mobile-menu';
import { enableTheme, translated, type Locale } from './theme';

const menu = {
  pl: ['Przegląd','Historia','Statystyki','Intencje','Tapeta','Pliki','Sterowanie','Ustawienia'],
  en: ['Overview','History','Statistics','Intentions','Wallpaper','File browser','Remote','Settings'],
  de: ['Übersicht','Verlauf','Statistik','Anliegen','Hintergrund','Dateibrowser','Fernsteuerung','Einstellungen'],
  fr: ['Aperçu','Historique','Statistiques','Intentions','Fond d’écran','Fichiers','Télécommande','Réglages'],
  es: ['Resumen','Historial','Estadísticas','Intenciones','Fondo','Archivos','Control remoto','Ajustes'],
  pt: ['Resumo','Histórico','Estatísticas','Intenções','Fundo','Ficheiros','Controle remoto','Configurações'],
  it: ['Panoramica','Cronologia','Statistiche','Intenzioni','Sfondo','File','Telecomando','Impostazioni'],
  la: ['Conspectus','Historia','Numeri','Intentiones','Imago','Fasciculi','Moderamen','Optiones']
} satisfies Record<Locale, [string,string,string,string,string,string,string,string]>;

const readings: Partial<Record<Locale,string>> = {
  de: 'Akku, Gerätezeit und Signalstärke', en: 'Battery, device time and signal strength',
  pl: 'Bateria, czas urządzenia i siła sygnału', fr: 'Batterie, heure de l’appareil et puissance du signal',
  es: 'Batería, hora del dispositivo e intensidad de la señal', pt: 'Bateria, hora do dispositivo e intensidade do sinal'
};

const sections = ['overviewTitle','historyTitle','avgTitle','intentionsTitle','wpTitle','filesTitle','rcTitle','settingsTitle'] as const;
type Section = typeof sections[number];

function navigation() {
  const wrapper = document.querySelector('.wrap');
  if (!wrapper) return;
  const heading = document.getElementById('sectionTitle')!;
  const sectionItems = wrapper.querySelectorAll<HTMLElement>(
    '.grid > [data-section], .sr-messages > [data-section]'
  );
  const nav = document.createElement('nav');
  nav.className = 'sr-tabs';
  const links = sections.map(id => {
    const link = document.createElement('a');
    link.href = '#' + id;
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      showSection(id);
      window.scrollTo(0, 0);
    });
    nav.append(link);
    return link;
  });

  const help = document.createElement('a');
  const helpUrl = new URL('https://drlechk.github.io/smartrosary-howto/howto/dashboard.html');
  const helpLabels = {
    de:'Dashboard-Hilfe', en:'Dashboard help', pl:'Pomoc panelu', fr:'Aide du tableau de bord',
    es:'Ayuda del panel', pt:'Ajuda do painel', it:'Guida alla dashboard', la:'Auxilium tabulae'
  };
  help.className = 'sr-help';
  help.target = '_blank';
  help.rel = 'noopener';
  help.innerHTML = '<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9.4"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.4Q12 12.3 12 13.6M12 16.8v.1"/></svg><span></span>';
  nav.append(help);
  document.addEventListener('sr-hardware', event => {
    const id = String((event as CustomEvent).detail ?? '').trim().toLowerCase();
    const model = id === 'esp32-c3' ? 'esp32-c3-01' :
      id === 'esp32-s3-touch-amoled-1-8' ? id + '-portrait' : id;
    if (/^esp32-(c3-01|s3-touch-amoled-1-(75|8-(portrait|landscape)))$/.test(model)) {
      helpUrl.searchParams.set('device',model);
    } else helpUrl.searchParams.delete('device');
    help.href = helpUrl.href;
  });

  function showSection(active: Section) {
    helpUrl.hash = active;
    help.href = helpUrl.href;
    heading.textContent = links[sections.indexOf(active)]!.textContent;
    // Keep device-managed visibility (e.g. paired apps) independent of navigation.
    sectionItems.forEach(item => item.classList.toggle('sr-inactive', item.dataset.section !== active));
    document.dispatchEvent(new CustomEvent('sr-section', {detail:active}));
    links.forEach((link, index) => {
      if (sections[index] === active) {
        link.setAttribute('aria-current', 'page');
        const left = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
        nav.scrollLeft = Math.max(0, left);
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function fromLocation() {
    // Keep existing bookmarks to individual cards and controls working.
    const target = document.getElementById(location.hash.slice(1));
    const editor = target?.closest<HTMLDetailsElement>('#historyEditor');
    if (editor && document.getElementById('connectBtn')?.dataset.connected === 'true') editor.open = true;
    const section = target?.closest<HTMLElement>('[data-section]')?.dataset.section;
    showSection(sections.find(id => id === section) ?? sections[0]);
  }

  const bar = document.querySelector<HTMLElement>(".sr-bar");
  const tools = bar?.querySelector<HTMLElement>(".header-controls");
  if (!bar || !tools) return;
  mobileMenu(nav,tools);
  bar.after(nav);
  const narrow = matchMedia("(max-width:930px)");
  function placeMenu() { if (narrow.matches) tools!.after(nav); else bar!.after(nav); }
  narrow.addEventListener("change", placeMenu);
  placeMenu();
  translated(lang => {
    helpUrl.searchParams.set('lang',lang);
    help.title = helpLabels[lang];
    help.setAttribute('aria-label',help.title);
    help.querySelector('span')!.textContent = help.title;
    document.querySelector('.overview-status')?.setAttribute('aria-label',readings[lang] ?? readings.en!);
    links.forEach((link, i) => { link.textContent = menu[lang][i] ?? ''; });
    fromLocation();
  });
  addEventListener('popstate', fromLocation);
  addEventListener('hashchange', fromLocation);
  if (bar) new ResizeObserver(() => {
    document.documentElement.style.setProperty('--toolbar-height', bar.clientHeight + 'px');
  }).observe(bar);
}
addEventListener('DOMContentLoaded', () => { enableTheme(); labelActions(); navigation(); });
