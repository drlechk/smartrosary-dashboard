import {wallpaperGallery} from '../design/gallery.js';
import { i18n } from './i18n.js';

const copy = {
  "en": [
    "Prayer wallpapers",
    "Switch with the prayer",
    "A manual choice stays with the current prayer. Turn switching off to keep one picture everywhere.",
    "Individual mysteries",
    "Use group image",
    "Factory default",
    "No mystery",
    "Divine Mercy",
    "Rosary of Peace",
    "Could not save this wallpaper. Refresh and try again."
  ],
  "de": [
    "Gebetshintergründe",
    "Mit dem Gebet wechseln",
    "Eine manuelle Auswahl bleibt für das aktuelle Gebet gespeichert. Schalte den Wechsel aus, um überall dasselbe Bild zu behalten.",
    "Einzelne Geheimnisse",
    "Gruppenbild übernehmen",
    "Werkseinstellung",
    "Ohne Geheimnis",
    "Barmherzigkeitskrone",
    "Friedensrosenkranz",
    "Das Bild konnte nicht gespeichert werden. Bitte aktualisieren und erneut versuchen."
  ],
  "pl": [
    "Tapety modlitw",
    "Zmieniaj wraz z modlitwą",
    "Ręcznie wybrana tapeta zostaje przypisana do bieżącej modlitwy. Wyłącz zmianę, aby zachować jedno zdjęcie.",
    "Poszczególne tajemnice",
    "Tapeta grupy",
    "Domyślnie",
    "Bez tajemnicy",
    "Koronka do Miłosierdzia Bożego",
    "Różaniec Pokoju",
    "Nie udało się zapisać tapety. Odśwież i spróbuj ponownie."
  ],
  "fr": [
    "Fonds de prière",
    "Changer selon la prière",
    "Le choix manuel reste associé à la prière en cours. Désactivez cette option pour conserver la même image partout.",
    "Mystères individuels",
    "Image du groupe",
    "Par défaut",
    "Sans mystère",
    "Divine Miséricorde",
    "Chapelet de la paix",
    "Échec de l’enregistrement. Actualisez et réessayez."
  ],
  "es": [
    "Fondos de oración",
    "Cambiar según la oración",
    "La selección manual se guarda para la oración actual. Desactiva el cambio para conservar la misma imagen.",
    "Misterios individuales",
    "Imagen del grupo",
    "Predeterminado",
    "Sin misterio",
    "Divina Misericordia",
    "Rosario de la Paz",
    "No se pudo guardar la imagen. Actualiza e inténtalo de nuevo."
  ],
  "pt": [
    "Fundos de oração",
    "Mudar com a oração",
    "A seleção manual fica guardada para a oração atual. Desative a mudança para manter a mesma imagem.",
    "Mistérios individuais",
    "Imagem do grupo",
    "Predefinição",
    "Sem mistério",
    "Divina Misericórdia",
    "Terço da Paz",
    "Não foi possível guardar a imagem. Atualize e tente novamente."
  ]
};
const pathOf = name => name.startsWith('/') ? name : '/' + name;
function title(path) {
  const name = path.slice(1).replace(/\.bin$/i, '');
  const key = name.replace(/^\d+_/, "" );
  const info=wallpaperGallery.describe({id:key,label:name});
  return info.name + (info.style===7?' · '+wallpaperGallery.labels()[7]:'');
}

export function checkedPage(response, page) {
  if (response?.ok !== true || response.page !== page || typeof response.enabled !== 'boolean' ||
      !Array.isArray(response.files) || response.files.length !== (page ? 5 : 7) ||
      !response.files.every(file => typeof file === 'string')) throw Error('Incomplete wallpaper settings');
  return response;
}

export function initPrayerWallpapers(client, catalog) {
  const root = document.getElementById('prayerWallpapers');
  let pages = [], epoch = 0, pending = false;
  const lang = () => document.documentElement.lang;
  const text = () => copy[lang()] || copy.en;
  const groups = () => {
    const sets = (i18n[lang()] || i18n.en).sets;
    return [text()[6],sets[1],sets[4],sets[2],sets[3],text()[7],text()[8]];
  };

  function reset() {
    epoch++;
    pending = false;
    pages = [];
    root.hidden = true;
    root.replaceChildren();
  }

  async function load() {
    if (!client.chUi || !client.consentOk || pending) return;
    const session = ++epoch;
    pending = true;
    root.inert = true;
    try {
      const result = [];
      for (let page = 0; page <= 4; page++) {
        const response = await client.requestUiCommand('wall.get', {page});
        if (session !== epoch) return;
        if (!page && response?.error === 'invalid_command') return reset();
        result.push(checkedPage(response, page));
      }
      pages = result;
      render();
    } catch (error) {
      // Older firmware can lack this optional UI command.
      if (session === epoch) reset();
      console.warn('Prayer wallpaper settings unavailable', error);
    } finally {
      if (session === epoch) pending = false;
      if (!pending) root.inert = false;
    }
  }

  async function save(change, focus) {
    if (pending || !client.consentOk) return;
    const session = epoch;
    pending = true;
    root.inert = true;
    let failed = false;
    try {
      const response = await client.requestUiCommand('wall.set', change);
      if (session !== epoch) return;
      pages[change.page] = checkedPage(response, change.page);
    } catch {
      failed = true;
    } finally {
      if (session === epoch) {
        pending = false;
        root.inert = false;
        render(failed);
        root.querySelector('[data-slot="'+focus+'"]')?.focus({preventScroll:true});
      }
    }
  }

  function render(failed = false) {
    if (!pages.length) return;
    const [heading,toggle,hint,individual,inherit,factory] = text();
    const open = root.querySelector('details')?.open;
    const selected = Number(root.querySelector('#prayerGroup')?.value || 1);
    root.replaceChildren();
    root.hidden = false;
    const add = (parent, tag, label = '') => {
      const el = document.createElement(tag);
      el.textContent = label;
      parent.append(el);
      return el;
    };
    add(root, 'h3', heading);
    const label = add(root, 'label', toggle);
    const enabled = add(label, 'input');
    enabled.type = 'checkbox';
    enabled.dataset.slot = 'switch';
    enabled.checked = pages[0].enabled;
    enabled.onchange = () => save({page:0,enabled:enabled.checked}, 'switch');
    add(root, 'p', hint).className = 'desc';
    if (failed) add(root, 'p', text()[9]).role = 'alert';
    if (!enabled.checked) return;
    const files = catalog().map(f => pathOf(f.name));
    function choice(parent, page, index, caption) {
      const picker = add(add(parent, 'label', caption), 'select');
      const current = pages[page].files[page ? index-1 : index];
      picker.dataset.slot = page + '-' + index;
      picker.add(new Option(page ? inherit : factory, ''));
      for (const file of files) picker.add(new Option(title(file),file));
      picker.value = files.includes(current) ? current : '';
      picker.onchange = () => save({page,index,file:picker.value}, picker.dataset.slot);
    }
    const names = groups();
    const grid = add(root,'div');
    grid.className = 'prayer-grid';
    names.forEach((name, i) => choice(grid,0,i,name));
    const details = add(root,'details');
    details.open = !!open;
    add(details,'summary',individual);
    const group = add(details,'select');
    group.id = 'prayerGroup';
    group.setAttribute('aria-label',individual);
    names.slice(1,5).forEach((name,i)=>group.add(new Option(name,String(i+1))));
    group.value = String(selected);
    const parts = add(details,'div');
    parts.className = 'prayer-grid';
    group.onchange = () => {
      parts.replaceChildren();
      ['I','II','III','IV','V'].forEach((n,i)=>choice(parts,Number(group.value),i+1,n));
    };
    group.onchange();
  }
  new MutationObserver(()=>render()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  return {load,reset,busy:()=>pending};
}
