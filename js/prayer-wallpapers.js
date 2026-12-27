import { installedPreset } from './live-view.js';
import {intentionLabel} from './intentions-messages.js';
import {wallpaperGallery,normalizeSearch} from '../design/gallery.js';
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
    "Barmherzigkeitskorone",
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
const packHints = {
  de: 'Bilder mit „microSD“ kommen aus dem aktiven Paket. Tippe auf ein Bild, um die Zuordnung für Gebete ohne Paket zu ändern.',
  en: 'The active SD pack supplies the available pictures. Tap a picture to edit the assignment used without the pack.',
  pl: 'Dostępne obrazy pochodzą z aktywnego pakietu na karcie SD. Dotknij obrazu, aby zmienić przypisanie używane bez pakietu.',
  fr: 'Les images disponibles proviennent du pack SD actif. Touchez une image pour modifier le choix utilisé sans le pack.',
  es: 'El paquete activo de la tarjeta SD proporciona las imágenes disponibles. Toca una imagen para cambiar la asignación que se usa sin el paquete.',
  pt: 'O pacote ativo no cartão SD fornece as imagens disponíveis. Toque numa imagem para alterar a atribuição usada sem o pacote.'
};
const intentionText = {
  "de": [
    "Intentionen",
    "Automatisch",
    "Ohne eigenes Bild gilt das Bild des Geheimnisses, danach das Gruppen- oder Standardbild."
  ],
  "en": [
    "Intentions",
    "Automatic",
    "Without a separate picture, the mystery image is used, then the group or default image."
  ],
  "pl": [
    "Intencje",
    "Automatycznie",
    "Bez własnego obrazu używany jest obraz tajemnicy, a następnie grupy lub domyślny."
  ],
  "fr": [
    "Intentions",
    "Automatique",
    "Sans image dédiée, l’image du mystère est utilisée, puis celle du groupe ou l’image par défaut."
  ],
  "es": [
    "Intenciones",
    "Automático",
    "Si no hay imagen propia, se usa la del misterio y después la del grupo o la predeterminada."
  ],
  "pt": [
    "Intenções",
    "Automático",
    "Sem imagem própria, usa-se a do mistério e depois a do grupo ou a predefinida."
  ]
};
const pathOf = name => name.startsWith('/') || name.startsWith('sd:') ? name : '/' + name;
function title(path) {
  const name = path.slice(1).replace(/\.bin$/i, '');
  const key = name.replace(/^\d+_/, "" );
  const info=wallpaperGallery.describe({id:key,label:name});
  return info.name + (info.style===7?' · '+wallpaperGallery.labels()[7]:'');
}

export function intentionPages(count) {
  if (count === undefined) return 0;
  if (!Number.isInteger(count) || count < 0 || count > 32) throw Error('Invalid intention count');
  return Math.ceil(count / 4);
}

export function checkedPage(response, page, count) {
  if (page === 0) intentionPages(response?.intentionCount);
  if (page >= 5) {
    const size = Math.min(4, count - (page - 5) * 4);
    if (!Number.isInteger(size) || size < 1 || page >= 5 + intentionPages(count) ||
        !Array.isArray(response?.titles) || response.titles.length !== size ||
        !response.titles.every(title => typeof title === 'string') ||
        !Array.isArray(response.tokens) || response.tokens.length !== size ||
        !response.tokens.every(token => typeof token === 'string' && /^[a-f0-9]{0,8}$/.test(token))) {
      throw Error('Incomplete intention settings');
    }
  }
  if (response?.ok !== true || response.page !== page || typeof response.enabled !== 'boolean' ||
      !Array.isArray(response.files) || response.files.length !== (page >= 5 ? response.titles.length : page ? 5 : 7) ||
      !response.files.every(file => typeof file === 'string')) throw Error('Incomplete wallpaper settings');
  return response;
}

// Only skip reads when firmware explicitly confirms inheritance. Older
// versions do not return a mask and must be queried for each group.
export function inheritsPage(mask, page) {
  return Number.isInteger(mask) && mask >= 0 && mask <= 15 && !(mask & (1 << (page - 1)));
}

export function scheduledWallpaper(pages, set, part, pack) {
  return (set >= 1 && set <= 4 && part >= 1 && part <= 5 && pages[set]?.files[part-1])
    || pack?.files[set+'-'+part] || pages[0]?.files[set] || '';
}

export function initPrayerWallpapers(client, catalog, liveCatalog) {
  const root = document.getElementById('prayerWallpapers');
  let pages = [], epoch = 0, pending = false;
  let pack = null;
  function setPack(next) {
    if (next === pack || (next && pack && next.style === pack.style && next.card === pack.card &&
        Object.keys(next.files).length === Object.keys(pack.files).length &&
        Object.keys(next.files).every(slot => next.files[slot] === pack.files[slot]))) return;
    pack = next;
    cardFiles = null;
    if (!pages[0] || pending) return;
    // Enabling a pack can also enable automatic switching on the device.
    if (next && !pages[0].enabled) void load();
    else render();
  }
  const intent = () => intentionText[lang()] || intentionText.en;
  const caption = (page, i) => ((page-5)*4+i+1) + '. ' + pages[page].titles[i];
  let cardFiles = null, loadingCard = false;
  const lang = () => document.documentElement.lang;
  const text = () => copy[lang()] || copy.en;
  const groups = () => {
    const sets = (i18n[lang()] || i18n.en).sets;
    return [text()[6],sets[1],sets[4],sets[2],sets[3],text()[7],text()[8]];
  };

  let drawSchedule, lastAssignment, reportPlanner;
  const feedback = new Map();
  const slotFor = change => (change.page-5)*4+change.index-1;
  const tr = key => intentionLabel(lang(),key);
  function canRepeat() {
    if (!lastAssignment || !pages[0]?.enabled || !client.consentOk || pending) return false;
    const {page,index,token} = lastAssignment;
    return !!token && pages[page]?.tokens[index-1]===token;
  }
  async function repeat() {
    if (!canRepeat()) return;
    const target=document.querySelector('.schedule-wallpaper[data-intention="'+slotFor(lastAssignment)+'"]');
    if (target) await save({...lastAssignment},target,true);
  }
  function schedule(cell) {
    cell.replaceChildren();
    drawSchedule?.(cell);
  }
  function refreshSchedule() {
    document.querySelectorAll('#intentionsTable .schedule-wallpaper').forEach(schedule);
  }

  let dialog;
  function dismiss() {
    dialog?.close();
    dialog?.remove();
    dialog = null;
  }

  function reset() {
    dismiss();
    lastAssignment=null;
    feedback.clear();
    incomplete = unavailable = false;
    lock(false);
    epoch++;
    pending = false;
    pages = [];
    pack = null;
    cardFiles = null;
    loadingCard = false;
    drawSchedule = null;
    refreshSchedule();
    root.hidden = true;
    root.replaceChildren();
  }

  let incomplete = false;
  const labels = () => ({
    de:['Gebet zuordnen …','Erneut lesen','Einige Zuordnungen konnten nicht gelesen werden.','Aktiviere den Wechsel in den Einstellungen.','Zuordnungen werden gelesen …','Gespeichert','Die Firmware unterstützt keine Gebetshintergründe.'],
    en:['Assign a prayer …','Read again','Some assignments could not be read.','Turn on switching in Settings.','Reading assignments …','Saved','This firmware does not support prayer wallpapers.'],
    pl:['Przypisz modlitwę …','Odczytaj ponownie','Nie udało się odczytać części przypisań.','Włącz zmianę tapet w ustawieniach.','Odczytywanie przypisań …','Zapisano','Oprogramowanie nie obsługuje tapet modlitw.'],
    fr:['Associer une prière …','Relire','Certaines associations sont indisponibles.','Activez le changement dans les réglages.','Lecture des associations …','Enregistré','Ce micrologiciel ne prend pas en charge les fonds de prière.'],
    es:['Asignar una oración …','Volver a leer','No se han podido leer algunas asignaciones.','Activa el cambio en Ajustes.','Leyendo asignaciones …','Guardado','Este firmware no admite fondos de oración.'],
    pt:['Atribuir oração …','Ler novamente','Não foi possível ler algumas associações.','Ativa a mudança nas definições.','A ler associações …','Guardado','Este firmware não suporta fundos de oração.']
  }[lang()] || ['Assign a prayer …','Retry','Could not read assignments.','Enable switching in Settings.','Loading …','Saved','Unsupported firmware.']);
  let unavailable = false;
  function message(target, value, retry = false) {
    target.textContent = value;
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = labels()[1];
      button.onclick = load;
      target.append(' ', button);
    }
  }

  async function read(page, session) {
    for (let attempt=0; attempt<3; attempt++) {
      if (epoch !== session || !client.consentOk) return;
      try {
        const value = await client.requestUiCommand('wall.get', {page});
        if (value?.error === 'invalid_command') {
          if (epoch === session) unavailable = true;
          return;
        }
        return checkedPage(value, page, pages[0]?.intentionCount);
      } catch (error) {
        if (attempt === 2) console.warn('wall.get', page, error);
        else await new Promise(resolve => setTimeout(resolve, 180 * (attempt+1)));
      }
    }
  }

  function lock(value) {
    root.inert = value;
    reportPlanner?.();
    document.querySelectorAll('.schedule-wallpaper').forEach(el => el.inert = value);
    root.setAttribute('aria-busy', String(value));
    document.querySelectorAll('#wpFiles [data-prayer-file], #wpAssignments, #wpPicturePrayer, #wpPictureStatus, #wpPictureActions').forEach(el => el.inert = value);
  }

  async function load() {
    if (!client.consentOk || pending) return;
    const session = ++epoch;
    lastAssignment=null;
    feedback.clear();
    pending = true;
    unavailable = false;
    lock(true);
    if (!pages[0]) {
      root.hidden = false;
      message(root, labels()[4]);
    }
    try {
      const first = client.chUi && await read(0, session);
      if (session !== epoch) return;
      pages = first ? [first] : [];
      incomplete = !first;
      if (!first) return;
      cardFiles = null;
      loadingCard = false;
      const count = intentionPages(first.intentionCount);
      for (let page = 1; page <= 4 + count; page++) {
        const value = page <= 4 && inheritsPage(first.overridePages, page)
          ? {page, enabled:first.enabled, files:Array(5).fill('')}
          : await read(page, session);
        if (session !== epoch) return;
        pages[page] = value;
        if (!value) incomplete = true;
      }
    } finally {
      if (session === epoch) {
        pending = false;
        lock(false);
        render();
      }
    }
  }

  function fileControls() {
    const dialog = document.getElementById('wpPicture');
    const words = labels();
    const column = document.getElementById('wpPrayerColumn');
    if (column) column.textContent = words[0].replace(/\s*…$/, '');
    const status = unavailable ? words[6] : incomplete ? words[2] :
      !pages[0] ? words[4] : !pages[0].enabled ? words[3] : '';
    message(document.getElementById('wpAssignments'), status, incomplete && !unavailable);
    if (dialog.open) message(document.getElementById('wpPictureStatus'), status, incomplete && !unavailable);
    const names = groups();
    for (const cell of document.querySelectorAll('#wpFiles [data-prayer-file], #wpPicture[open] [data-prayer-file]')) {
      cell.replaceChildren();
      if (!pages[0]) continue;
      const file = cell.dataset.prayerFile;
      const select = document.createElement('select');
      select.setAttribute('aria-label', words[0] + ' ' + file.slice(1));
      const prompt = new Option(words[0], '');
      prompt.disabled = true;
      select.add(prompt);
      const current = [];
      pages.forEach((value, page) => {
        if (!value) return;
        const group = document.createElement('optgroup');
        group.label = page >= 5 ? intent()[0] : page ? names[page] : text()[0];
        value.files.forEach((path, i) => {
          const index = page ? i+1 : i;
          if (page >= 5 && !value.tokens[i]) return;
          const name = page >= 5 ? caption(page,i) : page ? names[page]+' '+['I','II','III','IV','V'][i] : names[i];
          const match = path && pathOf(path) === file;
          const option = new Option((match ? '✓ ' : '') + name, page+'-'+index);
          if (match) {
            option.disabled = true;
            current.push(option);
          }
          group.append(option);
        });
        select.append(group);
      });
      // Each existing slot stays checked in the list. Never remove other
      // assignments when adding one more prayer to the same picture.
      if (current.length) {
        current[0].selected = true;
        select.title = current.map(option => option.text.slice(2)).join(' · ');
        if (current.length > 1) current[0].text += ' (+' + (current.length - 1) + ')';
      } else {
        prompt.selected = true;
      }
      select.disabled = !pages[0].enabled;
      select.onchange = () => {
        if (!select.value) return;
        const [page,index] = select.value.split('-').map(Number);
        void save({page,index,file}, cell);
      };
      cell.append(select);
    }
  }

  async function save(change, focus, repeating=false) {
    if (pending || !client.consentOk) return;
    const session = epoch;
    pending = true;
    lock(true);
    let failed = false;
    try {
      if (change.page >= 5) {
        if (repeating) {
          const fresh=await read(change.page,session);
          if (session!==epoch || !client.consentOk) return;
          const file=fresh?.files[change.index-1];
          if (!fresh || fresh.tokens[change.index-1]!==change.token ||
              (file ? pathOf(file) : '')!==change.file) throw Error('Stale assignment');
        } else change.token = pages[change.page].tokens[change.index-1];
      }
      const response = await client.requestUiCommand('wall.set', change);
      if (session !== epoch) return;
      const confirmed=checkedPage(response, change.page, pages[0]?.intentionCount);
      if (change.page===0 && change.enabled===false) lastAssignment=null;
      if (change.page>=5) {
        const file=confirmed.files[change.index-1];
        if (!change.token || confirmed.tokens[change.index-1]!==change.token ||
            (file ? pathOf(file) : '')!==change.file) throw Error('Unconfirmed assignment');
        lastAssignment={...change};
        feedback.set(slotFor(change),true);
      }
      pages[change.page] = confirmed;
    } catch {
      failed = true;
    } finally {
      if (session === epoch) {
        if (failed && change.page>=5) {
          lastAssignment=null;
          feedback.set(slotFor(change),false);
        }
        pending = false;
        lock(false);
        render(failed);
        if (focus?.classList?.contains('schedule-wallpaper')) {
          focus.querySelector('button')?.focus({preventScroll:true});
        } else if (typeof focus === 'string') {
          root.querySelector('[data-slot="'+focus+'"]')?.focus({preventScroll:true});
        } else {
          const modal = focus.id === 'wpPicturePrayer';
          if (focus.dataset.prayerFile !== change.file || (modal && !document.getElementById('wpPicture').open)) return;
          focus.querySelector('select')?.focus({preventScroll:true});
          if (!incomplete) message(document.getElementById(modal ? 'wpPictureStatus' : 'wpAssignments'), failed ? text()[9] : labels()[5]);
        }
      }
    }
  }

  // Share the lazy card inventory between the schedule and the settings gallery.
  function readCard() {
    if (loadingCard) return loadingCard;
    const session = epoch;
    loadingCard = (async () => {
      const info = await client.requestUiCommand('sd.get', {});
      if (session !== epoch) return;
      const ids = [];
      if (!info.ok || (info.ready && (!Number.isInteger(info.pictures) ||
          info.pictures < 0 || info.pictures > 640))) throw Error('Invalid card status');
      if (info.ready) {
        for (let page = 0; ids.length < info.pictures; page++) {
          const reply = await client.requestUiCommand('sd.pictures',{page});
          if (session !== epoch) return;
          if (!reply.ok || reply.page !== page || !Array.isArray(reply.ids) ||
              reply.ids.length !== Math.min(10,info.pictures-ids.length) ||
              !reply.ids.every(id => typeof id === 'string' && /^[a-z0-9_-]{1,32}$/.test(id)))
            throw Error('Incomplete card catalog');
          ids.push(...reply.ids.map(id => 'sd:'+id));
        }
      }
      cardFiles = ids;
    })().finally(() => { if (session === epoch) loadingCard = false; });
    return loadingCard;
  }

  function render(failed = false) {
    drawSchedule = null;
    refreshSchedule();
    if (!pages.length && !incomplete) return;
    dismiss();
    const [heading,toggle,hint,individual,inherit,factory] = text();
    const intentOpen = root.querySelector('#prayerIntentions')?.open;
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
    fileControls();
    if (incomplete) message(add(root,'p'), labels()[unavailable ? 6 : 2], !unavailable);
    if (!pages[0]) return;
    const label = add(root, 'label', toggle);
    const enabled = add(label, 'input');
    enabled.type = 'checkbox';
    enabled.dataset.slot = 'switch';
    enabled.checked = pages[0].enabled;
    enabled.onchange = () => save({page:0,enabled:enabled.checked}, 'switch');
    if (!pack || !enabled.checked) add(root, 'p', hint).className = 'desc';
    if (failed) add(root, 'p', text()[9]).role = 'alert';
    if (!enabled.checked) return;
    const packHint = packHints[lang()] || packHints.en;
    if (pack) {
      const note = add(root, 'p');
      note.className = 'desc';
      add(note, 'strong', 'microSD · '+wallpaperGallery.labels()[pack.style === 'graphic' ? 7 : 6]);
      note.append(' — '+packHint);
      const packTitle = document.querySelector('#mysteryMedia h3')?.textContent;
      if (packTitle) {
        note.append(' ');
        add(note, 'a', packTitle+' →').href = '#mysteryMedia';
      }
    }
    const files = catalog().map(f => pathOf(f.name));
    const {presets} = liveCatalog();
    const shape = document.getElementById('wpFilesPanel').dataset.shape || 'round';
    function tile(parent, file, fallback, fromPack = false) {
      const button = add(parent, 'button');
      button.type = 'button';
      button.className = 'prayer-tile';
      button.dataset.shape = shape;
      const sd = file.startsWith('sd:');
      const preset = installedPreset(sd ? file.slice(3)+'.bin' : file, presets);
      if (preset?.fullUrl) {
        const image = add(button, 'img');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.src = preset.fullUrl;
        image.onerror = () => image.remove();
      } else {
        add(button, 'span', file ? '▧' : '↺').setAttribute('aria-hidden', 'true');
      }
      const name = fromPack && preset ? wallpaperGallery.describe(preset).name : null;
      add(button, 'span', !file ? fallback : sd ? 'microSD · '+(name || file.slice(3)) : preset ? title(file) : file.slice(1));
      return button;
    }
    function choice(parent, page, index, caption, intro = false) {
      const inSchedule = parent.classList.contains('schedule-wallpaper');
      const row = inSchedule ? parent : add(parent, 'div');
      if (!inSchedule) {
        row.className = 'prayer-choice';
        add(row, 'span', caption);
      }
      const current = pages[page].files[page ? index-1 : index];
      const selectedFile = current ? pathOf(current) : '';
      const fallback = page >= 5 ? intent()[1] : page ? inherit : factory;
      // A normal prayer follows the pack. With an intention, firmware first
      // checks its own image and any explicit decade override.
      const fromPack = page < 5 && pack?.files[page ? page+'-'+index : index+'-0'];
      const inherited = inSchedule && !selectedFile
        ? scheduledWallpaper(pages, Number(parent.dataset.set), Number(parent.dataset.part), pack) : '';
      const picker = tile(row, fromPack || selectedFile || inherited, fallback, !!fromPack);
      if (inherited) picker.lastChild.textContent = fallback+' · '+picker.lastChild.textContent;
      if (inSchedule) {
        picker.title = heading;
      }
      if (page>=5) {
        const saved=feedback.get((page-5)*4+index-1);
        if (saved!==undefined) {
          const notice=add(row,'small',saved ? '✓ '+tr('imageStored') : text()[9]);
          notice.setAttribute('role',saved ? 'status' : 'alert');
        }
      }
      picker.dataset.slot = intro ? 'intro-' + index : page + '-' + index;
      picker.setAttribute('aria-haspopup', 'dialog');
      const prayer = intro ? names[index] + ' · ' + caption : page >= 5 ? caption : page ? names[page] + ' · ' + caption : caption;
      picker.setAttribute('aria-label', prayer + ' · ' + picker.lastChild.textContent);
      if (inSchedule) picker.title=picker.getAttribute('aria-label');
      picker.onclick = async () => {
        if (pending) return;
        const modal = dialog = add(document.body, 'dialog');
        modal.className = 'prayer-gallery';
        modal.setAttribute('aria-labelledby', 'prayer-gallery-title');
        const head = add(modal, 'div');
        add(head, 'h3', prayer).id = 'prayer-gallery-title';
        const close = add(head, 'button', '×');
        close.setAttribute('aria-label', wallpaperGallery.labels()[10]);
        close.onclick = dismiss;
        modal.onclose = () => { if (dialog === modal) dismiss(); };
        if (fromPack) add(modal, 'p', packHint).className = 'desc';
        const search=add(head,'input');
        search.type='search';
        search.maxLength=120;
        search.setAttribute('aria-label',tr('searchImage'));
        search.placeholder=tr('searchImage');
        const empty=add(modal,'p',tr('noImage'));
        empty.setAttribute('role','status');
        empty.hidden=true;
        const items = add(modal, 'div');
        const choices=[];
        search.oninput=()=>{
          const terms=normalizeSearch(search.value).trim().split(/\s+/).filter(Boolean);
          let found=0;
          for (const {option,keys} of choices) {
            option.hidden=!terms.every(word=>keys.includes(word));
            if (!option.hidden) found++;
          }
          empty.hidden=found>0;
        };
        if (page >= 5 && pages[0].intentionSD && !cardFiles) {
          const note = add(head,'small','microSD · '+labels()[4]);
          modal.showModal();
          try { await readCard(); note.remove(); }
          catch { note.textContent = 'microSD · '+labels()[2]; }
          if (dialog !== modal || !modal.open) return;
        }
        const extra = page >= 5 ? cardFiles || [] : [];
        for (const file of new Set(['', ...files, ...extra, selectedFile])) {
          const option = tile(items, file, fallback);
          option.setAttribute('aria-pressed', String(file === selectedFile));
          const preset=installedPreset(file.startsWith('sd:') ? file.slice(3)+'.bin' : file,presets);
          const keys=normalizeSearch([option.textContent,file,preset?.id,preset?.label,...Object.values(preset?.names || {})].join(' '));
          choices.push({option,keys});
          option.onclick = () => {
            dismiss();
            if (file !== selectedFile) void save({page,index,file}, inSchedule ? parent : picker.dataset.slot);
          };
        }
        search.oninput();
        if (!modal.open) modal.showModal();
        if (!search.value) search.focus({preventScroll:true});
      };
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
      // Firmware uses the group's image for the opening beads and as
      // fallback for unassigned decades. Keep both views in sync on save.
      const intro = {pl:'Wstęp',fr:'Début',es:'Inicio',pt:'Início'}[lang()] || 'Intro';
      choice(parts,0,Number(group.value),intro,true);
      if (!pages[Number(group.value)]) return;
      ['I','II','III','IV','V'].forEach((n,i)=>choice(parts,Number(group.value),i+1,n));
    };
    group.onchange();
    if (!pages[0].intentionCount) return;
    const intentions = add(root,'details');
    intentions.id = 'prayerIntentions';
    add(intentions,'summary',intent()[0]);
    add(intentions,'p',intent()[2]).className = 'desc';
    const rows = add(intentions,'div');
    rows.className = 'prayer-grid';
    for (let page = 5; page < pages.length; ++page) {
      pages[page]?.tokens.forEach((token,i) => {
        if (token) choice(rows,page,i+1,caption(page,i));
      });
    }
    drawSchedule = cell => {
      const slot = Number(cell.dataset.intention);
      const page = 5 + Math.floor(slot / 4), i = slot % 4;
      if (pages[page]?.tokens[i]) choice(cell,page,i+1,caption(page,i));
    };
    refreshSchedule();
    intentions.open = !!intentOpen;
  }
  document.addEventListener('sr-wallpaper-dialog', fileControls);
  document.addEventListener('sr-files-rendered', () => {
    if (pages.length) render();
  });
  new MutationObserver(()=>render()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  return {load,reset,schedule,setPack,canRepeat,repeat,onPlannerState:fn=>{reportPlanner=fn;},busy:()=>pending || !!loadingCard};
}
