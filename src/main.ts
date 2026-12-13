import { enableTheme, translated, type Locale } from './theme';

const menu = {
  pl: ['Przegląd','Historia','Statystyki','Intencje','Tapeta','Sterowanie','Ustawienia'],
  en: ['Overview','History','Statistics','Intentions','Wallpaper','Remote','Settings'],
  de: ['Übersicht','Verlauf','Statistik','Anliegen','Hintergrund','Fernsteuerung','Einstellungen'],
  fr: ['Aperçu','Historique','Statistiques','Intentions','Fond d’écran','Télécommande','Réglages'],
  es: ['Resumen','Historial','Estadísticas','Intenciones','Fondo','Control remoto','Ajustes'],
  pt: ['Resumo','Histórico','Estatísticas','Intenções','Fundo','Controle remoto','Configurações'],
  it: ['Panoramica','Cronologia','Statistiche','Intenzioni','Sfondo','Telecomando','Impostazioni'],
  la: ['Conspectus','Historia','Numeri','Intentiones','Imago','Moderamen','Optiones']
} satisfies Record<Locale, [string,string,string,string,string,string,string]>;

function navigation() {
  const targets = ['overviewTitle','historyTitle','avgTitle','intentionsTitle','wpTitle','rcTitle','settingsTitle'];
  const nav = document.createElement('nav');
  nav.className = 'sr-tabs';
  const links = targets.map(id => {
    const link = document.createElement('a');
    link.href = '#' + id;
    nav.append(link);
    return link;
  });
  const mark = () => links.forEach(link => {
    if (link.hash === (location.hash || '#overviewTitle')) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
  translated(lang => links.forEach((link,i) => { link.textContent = menu[lang][i] ?? ''; }));
  document.querySelector('.wrap')?.before(nav);
  addEventListener('hashchange', mark);
  mark();
  const bar = document.querySelector('.toolbar-wrap');
  if (bar) new ResizeObserver(() => {
    document.documentElement.style.scrollPaddingTop = (bar.clientHeight + 20) + 'px';
  }).observe(bar);
}
addEventListener('DOMContentLoaded', () => { enableTheme(); navigation(); });
