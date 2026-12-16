// Keep the legal pages directly reachable without contacting another host on page load.
const projectLabels:Record<string,readonly [string,string]> = {
  "en": [
    "Privacy",
    "About us"
  ],
  "de": [
    "Datenschutz",
    "Über uns"
  ],
  "pl": [
    "Prywatność",
    "O nas"
  ],
  "fr": [
    "Confidentialité",
    "À propos"
  ],
  "es": [
    "Privacidad",
    "Sobre nosotros"
  ],
  "pt": [
    "Privacidade",
    "Sobre nós"
  ],
  "it": [
    "Privacy",
    "Chi siamo"
  ],
  "la": [
    "De notitiis privatis",
    "De nobis"
  ]
};
function projectLinks() {
  const language = document.documentElement.lang.toLowerCase().split('-')[0] || 'en';
  const page = ['en','pl','de','fr','pt','es'].includes(language) ? language : 'en';
  const labels = projectLabels[language] ?? projectLabels.en!;
  const base = 'https://drlechk.github.io/smartrosary/';
  for (const group of document.querySelectorAll<HTMLElement>('.sr-project-links')) {
    const links = group.querySelectorAll('a');
    for (const [i, prefix] of ['', 'privacy-', 'about-'].entries()) {
      const link = links[i];
      if (!link) continue;
      link.textContent = ['Smart Rosary', ...labels][i]!;
      link.href = base+prefix+page+'.html';
      link.hreflang = page;
    }
  }
}
addEventListener('DOMContentLoaded', () => {
  projectLinks();
  new MutationObserver(projectLinks).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
});
