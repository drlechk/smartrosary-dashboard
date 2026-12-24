import { i18n } from './i18n.js';

const messages = {
  de: 'Dateibrowser|Aktive Dateien durchsuchen|In Verwendung|Keine Treffer|Dateien über USB verwalten|Für Uploads, Archiv und Löschen verbinde denselben Rosary zusätzlich per USB. Wähle im File Manager den passenden Anschluss.|Im eigenen Tab öffnen|Schließen',
  en: 'File browser|Search enabled files|In use|No matches|Manage files via USB|For uploads, archiving and deletion, also connect the same Rosary by USB. Choose its port in File Manager.|Open in new tab|Close',
  pl: 'Przeglądarka plików|Szukaj aktywnych plików|W użyciu|Brak wyników|Zarządzaj plikami przez USB|Aby przesyłać, archiwizować i usuwać pliki, podłącz ten sam różaniec również przez USB. W menedżerze plików wybierz jego port.|Otwórz w nowej karcie|Zamknij',
  fr: 'Explorateur de fichiers|Rechercher les fichiers activés|En cours|Aucun résultat|Gérer les fichiers par USB|Pour transférer, archiver et supprimer des fichiers, branchez aussi le même chapelet par USB et choisissez son port dans le gestionnaire.|Ouvrir dans un autre onglet|Fermer',
  es: 'Explorador de archivos|Buscar archivos activos|En uso|Sin resultados|Gestionar por USB|Para enviar, archivar o eliminar, conecta también el mismo rosario por USB y elige su puerto en el gestor de archivos.|Abrir en otra pestaña|Cerrar',
  pt: 'Explorador de ficheiros|Pesquisar ficheiros ativos|Em uso|Sem resultados|Gerir por USB|Para enviar, arquivar e eliminar, ligue também o mesmo terço por USB. Escolha a porta no gestor de ficheiros.|Abrir noutro separador|Fechar'
};
export const browserLabels = lang => (messages[lang] || messages.en).split('|');
const normalize = s => s.normalize('NFD').replace(/\p{Mark}/gu,'').toLowerCase().replaceAll('ł','l');

export function cardFiles(state, selection, lang, name, presets) {
  const known = new Map(presets.map(item => [item.id, item]));
  const files = [];
  for (const kind of ['picture','voice']) {
    for (const id of selection[kind]) {
      const item = kind === 'picture' ? known.get(id) : null;
      files.push({kind,id,label:name(kind,id,item),image:item?.fullUrl,current:state[kind]===id});
    }
  }
  (i18n[lang] || i18n.en).soundThemes.slice(1).forEach((label,id) => {
    if (state.tones & (1 << id)) files.push({kind:'tone',id,label,current:state.soundTheme===id});
  });
  return files;
}

export function showFiles(panel, add, labels, t, files, query, onSearch, choose, landscape) {
  const search = add(panel,'input');
  search.type = 'search';
  search.className = 'sdFilter';
  search.placeholder = labels[1];
  search.setAttribute('aria-label',labels[1]);
  search.value = query;
  const results = add(panel,'div');
  results.className = 'fileResults';
  results.tabIndex = 0;
  function filter() {
    const term = normalize(search.value.trim());
    onSearch(search.value);
    results.replaceChildren();
    for (const [kind,index] of [['picture',6],['voice',5],['tone',7]]) {
      const matches = files.filter(f => f.kind === kind && normalize(f.label+' '+f.id).includes(term));
      if (!matches.length) continue;
      add(results,'h4',t[index]+' ('+matches.length+')');
      const grid = add(results,'div');
      grid.className = 'sdFiles';
      for (const file of matches) {
        const card = add(grid,'button');
        card.type = 'button';
        if(file.current!==undefined)card.setAttribute('aria-pressed',String(file.current));
        else card.setAttribute('aria-haspopup','dialog');
        if (file.image) {
          const preview = add(card,'img');
          preview.alt = '';
          preview.loading = 'lazy';
          preview.className = landscape ? 'wide' : '';
          preview.onerror = () => preview.remove();
          preview.src = file.image;
        }
        const line = add(card,'span',file.label);
        if (file.current) add(line,'small','✓ '+labels[2]);
        card.onclick = () => { if (!file.current) choose(kind,file.id); };
      }
    }
    if (!results.childElementCount) add(results,'p',labels[3]);
  }
  search.oninput = filter;
  filter();
}

// The serial chooser stays inside the same-origin File Manager and always
// requires a separate user gesture. Never pass a device ID or credentials.
export function openManager(lang, add, onClose) {
  const labels = browserLabels(lang);
  const url = new URL('../smartrosary-filemanager/', document.baseURI);
  url.searchParams.set('lang',lang);
  const dialog = add(document.body,'dialog');
  dialog.className = 'sdManager';
  dialog.setAttribute('aria-label', labels[4]);
  const tools = add(dialog,'div');
  const link = add(tools,'a',labels[6]);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const close = add(tools,'button',labels[7]);
  close.type = 'button';
  close.onclick = () => dialog.close();
  const frame = add(dialog,'iframe');
  frame.title = labels[4];
  url.searchParams.set('transport','usb');
  link.href = url.href;
  frame.allow = 'serial';
  frame.src = url.href;
  dialog.onclose = () => { dialog.remove(); onClose(); };
  dialog.showModal();
  return dialog;
}
