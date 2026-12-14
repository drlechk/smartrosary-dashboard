import './device-preview';
import './browser-hint';
import './language-links';
import { mobileMenu, labelActions } from './mobile-menu';
import { enableTheme, translated, type Locale } from './theme';

const menu = {
  pl: ['Przegląd','Historia','Edytor historii','Statystyki','Intencje','Tapeta','Sterowanie','Ustawienia'],
  en: ['Overview','History','History Editor','Statistics','Intentions','Wallpaper','Remote','Settings'],
  de: ['Übersicht','Verlauf','Verlaufseditor','Statistik','Anliegen','Hintergrund','Fernsteuerung','Einstellungen'],
  fr: ['Aperçu','Historique','Éditeur d’historique','Statistiques','Intentions','Fond d’écran','Télécommande','Réglages'],
  es: ['Resumen','Historial','Editor del historial','Estadísticas','Intenciones','Fondo','Control remoto','Ajustes'],
  pt: ['Resumo','Histórico','Editor de histórico','Estatísticas','Intenções','Fundo','Controle remoto','Configurações'],
  it: ['Panoramica','Cronologia','Editor cronologia','Statistiche','Intenzioni','Sfondo','Telecomando','Impostazioni'],
  la: ['Conspectus','Historia','Editor historiae','Numeri','Intentiones','Imago','Moderamen','Optiones']
} satisfies Record<Locale, [string,string,string,string,string,string,string,string]>;

const readings: Partial<Record<Locale,string>> = {
  de: 'Akku, Gerätezeit und Signalstärke', en: 'Battery, device time and signal strength',
  pl: 'Bateria, czas urządzenia i siła sygnału', fr: 'Batterie, heure de l’appareil et puissance du signal',
  es: 'Batería, hora del dispositivo e intensidad de la señal', pt: 'Bateria, hora do dispositivo e intensidade do sinal'
};

const sections = ['overviewTitle','historyTitle','historyEditorTitle','avgTitle','intentionsTitle','wpTitle','rcTitle','settingsTitle'] as const;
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

  function showSection(active: Section) {
    heading.textContent = links[sections.indexOf(active)]!.textContent;
    // Keep device-managed visibility (e.g. paired apps) independent of navigation.
    sectionItems.forEach(item => item.classList.toggle('sr-inactive', item.dataset.section !== active && item.dataset.shared !== active));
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
