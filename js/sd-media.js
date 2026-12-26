import {globalProgressStart, globalProgressSet, globalProgressDone} from './utils.js';
import {browserLabels, cardFiles, showFiles, openManager} from './sd-browser.js';
import {wallpaperGallery} from '../design/gallery.js';
import {catalog, archive} from './sd-package.js';

const labels={
  de:'SD-Karte|Bereit|Nicht bereit · Interner Speicher aktiv|Einige Dateien sind nicht lesbar|Auswahl begrenzt|Stimmen|Hintergründe|Hinweistöne|Aktualisieren|Interne Stimme|Gebetszuordnung verwenden|SD-Paket erstellen|ZIP herunterladen|ZIP entpacken und den Ordner Rosary mit einem Kartenleser auf die FAT32-Karte kopieren. Zum Ergänzen die Ordner zusammenführen. Zum Entfernen einzelne Mediendateien auf der Karte löschen. Karte sicher auswerfen, einlegen und aktualisieren.|Nicht möglich. Bitte Verbindung und Dateien prüfen.|Auswahl laden|Ein gewähltes SD-Bild bleibt bis zum manuellen Wechsel aktiv.|Wird geladen…',
  en:'SD card|Ready|Not ready · Using internal storage|Some files are unreadable|List limited|Voices|Wallpapers|Sound themes|Refresh|Internal voice|Use prayer assignments|Create SD package|Download ZIP|Unzip and copy the Rosary folder to a FAT32 card using a card reader. Merge folders to add files. Remove individual media files on the card to delete them. Eject safely, insert and refresh.|Check the connection and files, then retry.|Load choices|A selected SD picture stays active until you switch manually.|Loading…',
  pl:'Karta SD|Gotowa|Niegotowa · Pamięć wewnętrzna|Nie można odczytać niektórych plików|Lista ograniczona|Głosy|Tapety|Motywy dźwiękowe|Odśwież|Głos wewnętrzny|Użyj przypisań do modlitw|Utwórz pakiet SD|Pobierz ZIP|Rozpakuj ZIP i skopiuj folder Rosary na kartę FAT32 za pomocą czytnika. Scal foldery, aby dodać pliki. Poszczególne pliki możesz usunąć z karty. Wysuń ją bezpiecznie, włóż do urządzenia i odśwież.|Sprawdź połączenie i pliki. Spróbuj ponownie.|Wczytaj listę|Wybrana tapeta SD pozostaje aktywna do ręcznej zmiany.|Wczytywanie…',
  es:'Tarjeta SD|Lista|No disponible · Memoria interna|Algunos archivos no se pueden leer|Lista limitada|Voces|Fondos|Temas de sonido|Actualizar|Voz interna|Usar asignaciones de oración|Crear paquete SD|Descargar ZIP|Descomprime el ZIP y copia la carpeta Rosary a la tarjeta FAT32 con un lector. Combina las carpetas para añadir archivos. Puedes borrar archivos individuales de la tarjeta. Expúlsala de forma segura, insértala y actualiza.|Comprueba la conexión y los archivos.|Cargar opciones|El fondo SD se mantiene hasta que lo cambies manualmente.|Cargando…',
  fr:'Carte SD|Prête|Indisponible · Mémoire interne|Certains fichiers sont illisibles|Liste limitée|Voix|Fonds|Thèmes sonores|Actualiser|Voix interne|Utiliser les associations de prière|Créer un paquet SD|Télécharger le ZIP|Décompressez le ZIP et copiez le dossier Rosary sur la carte FAT32 avec un lecteur. Fusionnez les dossiers pour ajouter des fichiers. Supprimez les fichiers individuellement sur la carte. Éjectez-la, insérez-la et actualisez.|Vérifiez la connexion et les fichiers.|Charger les options|Le fond SD reste actif jusqu’au prochain changement manuel.|Chargement…',
  pt:'Cartão SD|Pronto|Indisponível · Memória interna|Alguns ficheiros estão ilegíveis|Lista limitada|Vozes|Fundos|Temas sonoros|Atualizar|Voz interna|Usar associações de oração|Criar pacote SD|Descarregar ZIP|Extraia o ZIP e copie a pasta Rosary para o cartão FAT32 com um leitor. Una as pastas para adicionar ficheiros. Elimine os ficheiros individualmente no cartão. Ejete em segurança, insira e atualize.|Verifique a ligação e os ficheiros.|Carregar opções|O fundo SD permanece ativo até ser alterado manualmente.|A carregar…'
};
function voiceName(id, locale) {
  const [code, speaker, backend] = id.split('-');
  if(!/^[a-z]{2}$/.test(code) || !speaker) return id;
  const language = new Intl.DisplayNames([locale], {type:'language'}).of(code);
  const title = speaker[0].toUpperCase()+speaker.slice(1);
  return [language,title,backend==='omnivoice'?'OmniVoice':'Chatterbox'].join(' · ');
}

const mediaPanel = {
  "de": [
    "SD-Karte · Medien auswählen und ZIP erstellen",
    "Wähle eine Stimme und ein Hintergrundbild von der SD-Karte für deinen Rosary aus. Du kannst auch Bilder, Stimmen und Hinweistöne als ZIP herunterladen. Entpacke die Datei und kopiere den Ordner „Rosary“ mit einem Kartenleser auf die SD-Karte."
  ],
  "en": [
    "SD card · Choose media and create a ZIP",
    "Choose the voice and wallpaper your Rosary uses from the SD card. You can also download pictures, voices and sounds as a ZIP and copy the extracted files to the card using a card reader."
  ],
  "pl": [
    "Karta SD · Wybór multimediów i tworzenie pliku ZIP",
    "Wybierz głos i tapetę z karty SD dla swojego różańca. Możesz też pobrać obrazy, głosy i dźwięki jako plik ZIP, rozpakować go i skopiować pliki na kartę za pomocą czytnika."
  ],
  "es": [
    "Tarjeta SD · Elegir contenido y crear un ZIP",
    "Elige la voz y el fondo de la tarjeta SD que usará tu rosario. También puedes descargar imágenes, voces y sonidos en un ZIP, descomprimirlo y copiar los archivos a la tarjeta con un lector."
  ],
  "fr": [
    "Carte SD · Choisir les médias et créer un ZIP",
    "Choisissez la voix et le fond d’écran de la carte SD pour votre chapelet. Vous pouvez aussi télécharger des images, des voix et des sons au format ZIP, puis copier les fichiers extraits sur la carte à l’aide d’un lecteur."
  ],
  "pt": [
    "Cartão SD · Escolher conteúdos e criar um ZIP",
    "Escolhe a voz e o fundo do cartão SD para o teu terço. Também podes descarregar imagens, vozes e sons num ZIP e copiar os ficheiros extraídos para o cartão com um leitor."
  ]
};

const packLabels = {
  "en": [
    "20 Rosary mysteries",
    "Wi-Fi transfers are much faster than Bluetooth.",
    "Turn pack off",
    "Pack active",
    "Install in Companion over Wi-Fi or in File Manager via USB. Once all 20 pictures are active, select the style here.",
    "Painted",
    "Graphic",
    "The four additional pictures appear on the opening beads of each group. The first decade replaces the opening automatically."
  ],
  "de": [
    "20 Rosenkranzgeheimnisse",
    "Über WLAN geht die Übertragung deutlich schneller als über Bluetooth.",
    "Paket ausschalten",
    "Paket aktiv",
    "Installiere die Bilder in der App per WLAN oder im File Manager per USB. Sobald alle 20 Bilder aktiv sind, kannst du den Stil hier auswählen.",
    "Malerisch",
    "Grafisch",
    "Die vier zusätzlichen Bilder erscheinen bei den ersten Perlen der jeweiligen Gruppe. Mit dem ersten Gesätz wechselt das Bild automatisch."
  ],
  "pl": [
    "20 tajemnic różańca",
    "Przesyłanie przez Wi-Fi jest znacznie szybsze niż przez Bluetooth.",
    "Wyłącz pakiet",
    "Pakiet aktywny",
    "Zainstaluj obrazy w aplikacji przez Wi-Fi lub w menedżerze plików przez USB. Gdy wszystkie 20 obrazów będzie aktywnych, możesz tutaj wybrać styl.",
    "Malarskie",
    "Graficzne",
    "Cztery dodatkowe obrazy pojawiają się przy pierwszych paciorkach każdej części różańca. Przy pierwszej dziesiątce obraz zmienia się automatycznie."
  ],
  "fr": [
    "20 mystères du rosaire",
    "Le transfert est bien plus rapide en Wi-Fi qu’en Bluetooth.",
    "Désactiver le pack",
    "Pack actif",
    "Installez les images dans l’application en Wi-Fi ou dans le gestionnaire de fichiers en USB. Une fois les 20 images actives, choisissez le style ici.",
    "Peinture",
    "Graphique",
    "Les quatre images supplémentaires apparaissent sur les premiers grains de chaque série. L’image change automatiquement à la première dizaine."
  ],
  "es": [
    "20 misterios del rosario",
    "La transferencia por Wi-Fi es mucho más rápida que por Bluetooth.",
    "Desactivar paquete",
    "Paquete activo",
    "Instala las imágenes en la app por Wi-Fi o en el gestor de archivos por USB. Cuando las 20 imágenes estén activas, elige el estilo aquí.",
    "Pictórico",
    "Gráfico",
    "Las cuatro imágenes adicionales aparecen en las primeras cuentas de cada grupo. La imagen cambia automáticamente al empezar la primera decena."
  ],
  "pt": [
    "20 mistérios do rosário",
    "A transferência por Wi-Fi é muito mais rápida do que por Bluetooth.",
    "Desativar pacote",
    "Pacote ativo",
    "Instala as imagens na aplicação por Wi-Fi ou no gestor de ficheiros por USB. Quando as 20 imagens estiverem ativas, escolhe aqui o estilo.",
    "Pintura",
    "Gráfico",
    "As quatro imagens adicionais aparecem nas primeiras contas de cada grupo. A imagem muda automaticamente na primeira dezena."
  ]
};

// The twenty decade images work on legacy firmware. New packs include part zero.
function mysteryIds(style, openings) {
  const parts = openings ? [0,1,2,3,4,5] : [1,2,3,4,5];
  return ['joy','lum','sor','glo'].flatMap(prefix =>
    parts.map(part => prefix + part + (style === 'graphic' ? '-graphic' : '')));
}

export function mysteryPictures(items, style) {
  if (!['painted','graphic'].includes(style)) throw Error('Unknown style');
  const catalog = new Map(items.map(item => [item.id, item]));
  return mysteryIds(style, true).map(id => {
    const item = catalog.get(id);
    if (!item?.fullUrl) throw Error('Incomplete mystery pack');
    return item;
  });
}

function supportsPacks(state) {
  return !!state?.ready && !state.error && !state.limited && Number.isInteger(state.card) &&
    [368,448].includes(state.width) && [0,1,2].includes(state.pack);
}

// A pack is a runtime SD selection, independent of stored wall.get overrides.
export function activeMysteryPack(state, pictures) {
  if (!supportsPacks(state) || !state.pack || !pictures) return null;
  const style = state.pack === 1 ? 'painted' : 'graphic';
  const installed = new Set(pictures);
  const files = {};
  mysteryIds(style, true).forEach((id, i) => {
    const group = 1 + Math.floor(i / 6), part = i % 6;
    if (installed.has(id) && (part || state.packIntro === 1)) files[group+'-'+part] = 'sd:'+id;
  });
  return Object.keys(files).length ? {style, card:state.card, files} : null;
}

export function availablePacks(state, pictures=[]) {
  if (!supportsPacks(state)) return null;
  const ids=new Set(pictures);
  return ['painted','graphic'].filter(style =>
    mysteryIds(style, false).every(id => ids.has(id)));
}

export async function listIds(request, type, count) {
  if (!Number.isInteger(count) || count<0 || count>(type==='voices'?64:640)) throw Error('Count');
  const ids=[];
  for(let page=0; ids.length<count; page++){
    const reply=await request('sd.'+type,{page});
    if(!reply?.ok || reply.page!==page || !Array.isArray(reply.ids) ||
        reply.ids.length!==Math.min(10,count-ids.length) ||
        !reply.ids.every(id=>/^[a-z0-9_-]{1,32}$/.test(id))) throw Error('Invalid SD page');
    ids.push(...reply.ids);
  }
  return ids;
}

// The flash token is available even when the slot is empty. The card
// token and usbFiles are only present after a successful card mount.
export function canManageFiles(state) {
  return !!(state?.ready && state.usbFiles) ||
    (Number.isSafeInteger(state?.flashToken) && state.flashToken>=0);
}

export function sdPanel(client, lang, library, updateTheme, saveTheme, internalAudio, showPack = () => {}) {
  const panel=document.getElementById('sdMedia');
  const filesPanel=document.getElementById('fileBrowser');
  const packPanel=document.getElementById('mysteryMedia');
  const panels=[panel,filesPanel,packPanel];
  let category='', supportsCard=false;
  const icon=document.getElementById('liveSD');
  let browsing=false, query="", manager=null;
  let session, state, selection, assets, busy=false, revision=0;
  let packPictures = null;
  let pictures=[], voices=new Set(), themes=new Set(), expanded=false;
  const words=()=>(labels[lang()]||labels.en).split('|');
  function add(parent,tag,text) {
    const node=document.createElement(tag);
    if(text!==undefined) node.textContent=text;
    parent.append(node);
    return node;
  }
  function button(parent,title,action){
    const b=add(parent,'button',title);
    b.type='button';
    b.onclick=()=>run(action);
    return b;
  }
  function reset(){
    revision++;
    browsing=false;
    query='';
    manager?.close();
    manager=null;
    panel.removeAttribute("aria-busy");
    session=state=selection=null;
    packPictures = null;
    showPack(null);
    pictures=[]; voices.clear(); themes.clear(); expanded=busy=false;
    for(const node of panels){
      node.replaceChildren();
      node.hidden=true;
      node.removeAttribute('aria-busy');
    }
    supportsCard=false;
    panel.open=false;
    category='';
    icon.setAttribute('hidden','');
    document.dispatchEvent(new Event('sr-wallpaper'));
  }
  async function run(action) {
    if(busy || !session) return;
    const token=revision;
    busy=true;
    for (const panel of panels) {
    panel.setAttribute('aria-busy','true');
    panel.querySelectorAll('input,button,select').forEach(el=>{el.disabled=true;});
    const status=panel.querySelector('[role=status]');
    if(status) status.textContent=words()[17];
    }
    try{
      await action(token);
      if(token===revision) render();
    }catch{
      if(token===revision) {
        render();
        for(const message of panels.flatMap(x=>[...x.querySelectorAll('[role=status]')]))message.textContent=words()[14];
      }
    }finally{
      if(token===revision) {
        busy=false;
        for(const node of panels)node.removeAttribute('aria-busy');
        showPack(activeMysteryPack(state, packPictures));
      }
    }
  }
  async function request(cmd,args) {
    const token=revision;
    const reply=await client.requestUiCommand(cmd,args);
    if(token!==revision || !reply?.ok) throw Error(cmd);
    return reply;
  }
  async function refresh(_token, passive = false) {
    const reply=await request('sd.get');
    if(!reply.ready && browsing) await library().refresh?.();
    if(![368,448].includes(reply.width)) throw Error('Width');
    if (!canManageFiles(reply) || state?.card !== reply.card || state?.flashToken!==reply.flashToken) manager?.close();
    if (!!state?.ready !== !!reply.ready || state?.card !== reply.card) { browsing=false; query=''; category=''; }
    // A prayer change bumps sdRev. Reuse an inventory only for the same card
    // on passive updates. Explicit refresh and pack changes always recheck it.
    const reuse = passive && state?.card === reply.card && state?.pictures === reply.pictures &&
      state?.pack === reply.pack && state?.ready === reply.ready;
    if (!reuse) packPictures = null;
    state=reply;
    updateTheme(reply.soundTheme,reply.soundMask);
    selection=null;
    if(reply.ready && (browsing || reply.voices + reply.pictures <= 20)) await readList();
    else if (reply.pack && supportsPacks(reply) && !packPictures) {
      // New packs exceed the normal lazy-list threshold. Read only image IDs.
      const images = await listIds(request, 'pictures', reply.pictures);
      if (state === reply) packPictures = images;
    }
  }
  async function readList(){
    const available=await listIds(request,'voices',state.voices);
    const images=await listIds(request,'pictures',state.pictures);
    selection={voice:available,picture:images};
    packPictures = images;
  }
  function picker(kind,label,internal) {
    const row=add(panel,'label',label);
    const s=add(row,'select');
    s.add(new Option(internal,''));
    const items=library().presets;
    const ids=selection?.[kind] || (state[kind]?[state[kind]]:[]);
    for(const id of ids){
      const item=items?.find(i=>i.id===id);
      const name=kind==='voice'?voiceName(id,lang()):item?wallpaperGallery.describe(item).name:id;
      s.add(new Option(name.replaceAll('-',' '),id));
    }
    s.value=state[kind];
    if(kind==='picture' && s.value) {
      const current=items.find(item=>item.id===s.value);
      if(current?.fullUrl) {
        const image=add(row,'img');
        image.className='sdPreview';
        image.src=current.fullUrl;
        image.alt='';
      }
    }
    s.disabled=!selection;
    s.onchange=()=>run(async()=>{
      const reply=await request('sd.select',{kind,id:s.value});
      if(reply[kind]!==s.value) throw Error('Selection');
      Object.assign(state,reply);
    });
  }
  function checks(parent,title,items,chosen,name){
    const group=add(parent,'details');
    const summary=add(group,'summary');
    function update(){summary.textContent=title+' ('+chosen.size+' / '+items.length+')';}
    update();
    const grid=add(group,'div');
    grid.className='sdOptions';
    for (const item of items) {
      const row=add(grid,'label'), c=add(row,'input');
      c.type='checkbox'; c.checked=chosen.has(item.id);
      c.onchange=()=>{ if(c.checked)chosen.add(item.id); else chosen.delete(item.id); update(); };
      add(row,'span',name(item));
    }
  }
  async function download(token, style) {
    if (style && !library().presets?.length) await library().reload();
    if (token !== revision) return;
    const chosen=style ? {
      voices:[], themes:[], pictures:mysteryPictures(library().presets || [],style), width:state.width
    } : {
      voices:(assets?.voices || []).filter(x=>voices.has(x.id)),
      themes:(assets?.themes || []).filter(x=>themes.has(x.id)),
      pictures,width:state.width
    };
    if (!chosen.voices.length&&!chosen.themes.length&&!chosen.pictures.length) return;
    const bar=add(panel,'progress');
    let blob;
    globalProgressStart('microSD · ZIP',1);
    try {
      blob=await archive(chosen,n=>{
        if(token!==revision) throw Error('Disconnected');
        bar.value=n;
        globalProgressSet(n);
      });
    } finally { globalProgressDone(); }
    if(token!==revision)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='SmartRosary-SD-'+state.width+(style ? '-'+style : '')+'.zip';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function refreshBrowser(){
    if(session && !browsing && !busy) browser(words());
  }
  document.addEventListener('sr-files-rendered',refreshBrowser);
  document.addEventListener('sr-audio-inventory',refreshBrowser);
  function browser(t){
    const labels=browserLabels(lang());
    filesPanel.replaceChildren();
    filesPanel.hidden=false;
    const sidebar=add(filesPanel,'aside');
    sidebar.className='fileRail';
    sidebar.setAttribute('aria-label',labels[0]);
    const section=add(filesPanel,'div');
    section.className='sdBrowser';
    section.dataset.shape=library().shape || (state?.width===448?'landscape':'portrait');
    add(section,'span').setAttribute('role','status');
    const storage=({en:'Internal storage',de:'Interner Speicher',pl:'Pamięć wewnętrzna',fr:'Mémoire interne',es:'Memoria interna',pt:'Memória interna',it:'Memoria interna',la:'Memoria interna'})[lang()] || 'Internal storage';
    for (const card of state?.ready ? [false,true] : [false]) {
      const btn=button(sidebar,card?t[0]:storage,async token=>{
        if(card && !selection)await readList();
        if(!card && !library().internal)await library().refresh?.();
        if(token===revision){browsing=card;query='';category='';}
      });
      btn.setAttribute('aria-pressed',String(card===browsing));
    }
    const items=browsing && state?.ready && selection ? cardFiles(state,selection,lang(),(kind,id,item)=>
      kind==='voice'?voiceName(id,lang()):item?wallpaperGallery.describe(item).name:id,library().presets||[]) : library().internal;
    const filters=add(sidebar,'div');
    filters.className='fileKinds';
    for(const [kind,index] of [['picture',6],['voice',5],['tone',7]]){
      const count=items?.filter(file=>file.kind===kind).length;
      if(!count)continue;
      const btn=button(filters,t[index]+' ('+count+')',()=>{category=category===kind?'':kind;});
      btn.setAttribute('aria-pressed',String(category===kind));
    }
    if(!browsing)internalAudio?.(filters);
    const list=category?items?.filter(item=>item.kind===category):items;
    section.setAttribute('aria-label',browsing?t[0]:storage);
    button(section,t[8],browsing?refresh:async()=>library().refresh?.());
    if(canManageFiles(state) && client.device?.transport!=='usb'){
      const usb=add(sidebar,'button',labels[4]);
      usb.type='button';
      usb.onclick=()=>{
        if(manager||!canManageFiles(state)||busy)return;
        const token=revision;
        manager=openManager(lang(),add,()=>{
          if(token!==revision)return;
          manager=null;
          void run(refresh);
        });
      };
      add(sidebar,'small',labels[5]);
    }
    // On small displays use a single native selector for the same actions.
    const options=[...sidebar.querySelectorAll('button')];
    const menu=add(sidebar,'select');
    menu.setAttribute('aria-label',labels[0]);
    options.forEach((action,index)=>{
      const option=add(menu,'option',action.textContent);
      option.value=String(index);
      if(action.getAttribute('aria-pressed')==='true')option.selected=true;
    });
    menu.onchange=()=>{
      const action=options[menu.selectedIndex];
      menu.selectedIndex=options.findLastIndex(b=>b.getAttribute('aria-pressed')==='true');
      action.click();
    };
    if(!browsing || !selection){
      if(!list) add(section,'p',t[17]);
      else showFiles(section,add,labels,t,list,query,value=>{query=value;},
        (_,name)=>library().open(name),section.dataset.shape==='landscape');
      return;
    }
    showFiles(section,add,labels,t,list,query,value=>{query=value;},(kind,id)=>run(async token=>{
      if(kind==='tone'){
        if(!await saveTheme(id))throw Error('Theme');
        if(token===revision)await refresh();
      }else{
        const reply=await request('sd.select',{kind,id});
        if(reply[kind]!==id)throw Error('Selection');
        Object.assign(state,reply);
      }
    }),state.width===448);
  }
  function mysteryPack(t){
    const styles=availablePacks(state,selection?.picture);
    if(styles){
      const [title,speed,off,active,help,painted,graphic,openings]=packLabels[lang()] || packLabels.en;
      packPanel.hidden=false;
      const area=add(packPanel,'div');
      area.className='sdPack';
      add(area,'h3',title);
      add(area,'span').setAttribute('role','status');
      if(!selection && state.pictures)button(area,t[15],readList);
      add(area,'p',help+' '+speed);
      if (state.packIntro === 1) {
        add(area,'p',openings);
        const downloads=add(area,'div');
        for (const [style,label] of [['painted',painted],['graphic',graphic]]) {
          button(downloads,t[12]+' · '+label+' (20 + 4)',token=>download(token,style));
        }
        add(area,'small',t[13]);
      }
      const link=add(area,'a','Smart Rosary Companion ↗');
      link.href=new URL('../smartrosary/app.html?lang='+lang(),document.baseURI).href;
      link.target='_blank';
      link.rel='noopener';
      if(state.pack) add(area,'p',active+' · '+(state.pack===1?painted:graphic));
      const ids=['off','painted','graphic'];
      const options=add(area,'div');
      for(const id of [...styles,...(state.pack?['off']:[])]){
        const index=ids.indexOf(id);
        const choice=button(options,[off,painted,graphic][index],async token=>{
          const card=state.card;
          await request('sd.select',{kind:'pack',id,card:String(card)});
          if(token!==revision)return;
          await refresh();
          if(state.card!==card || state.pack!==index)throw Error('SD pack');
        });
        if(index)choice.setAttribute('aria-pressed',String(index===state.pack));
      }
    }
  }
  function render(){
    if(!session)return;
    panel.replaceChildren();
    packPanel.replaceChildren();
    packPanel.hidden=true;
    const t=words();
    browser(t);
    panel.hidden=!supportsCard;
    if(!supportsCard)return;
    mysteryPack(t);
    const [title,help]=mediaPanel[lang()] || mediaPanel.en;
    const head=add(panel,'summary',title);
    add(panel,'p',help);
    button(panel,t[8],refresh);
    const note=add(panel,'span','');
    note.setAttribute('role','status');
    if(!state)return;
    icon.toggleAttribute('hidden',!state.ready||!!state.error);
    document.dispatchEvent(new Event('sr-wallpaper'));
    const summary=[state.ready?t[1]:t[2]];
    if(state.ready && state.bytes)summary.push((state.bytes/1e9).toLocaleString(lang(),{maximumFractionDigits:1})+' GB');
    if(state.error)summary.push(t[3]);
    if(state.limited)summary.push(t[4]);
    head.append(' · '+summary.join(' · '));

    if(state.ready){
      const count=[state.voices,state.pictures,state.tones.toString(2).split('1').length-1];
      add(panel,'p',count.map((n,i)=>t[i+5]+' ('+n+')').join(' · '));
      if(state.voices)picker('voice',t[5],t[9]);
      if(state.pictures)picker('picture',t[6],t[10]);
      if(state.pictures && !state.pack)add(panel,'small',t[16]);
      if(!selection && (state.voices||state.pictures)) button(panel,t[15],readList);
    }
    const build=add(panel,'details');
    build.open=expanded;
    add(build,'summary',t[11]);
    build.ontoggle=()=>{
      if(!build.isConnected)return;
      expanded=build.open;
    };
    add(build,'p',t[13]);
    const gallery=wallpaperGallery.labels();
    const images=add(build,'div');
    images.className='sdImages';
    const choose=button(images,gallery[0]+' · '+t[6]+' ('+pictures.length+')',async token=>{
      if(!library().presets?.length) await library().reload();
      if(token!==revision)return;
      const {presets:items,categories}=library();
      if(!items?.length)throw Error('Missing gallery');
      wallpaperGallery.show({items,categories,round:false,limit:Math.min(100,items.length),
        initial:pictures.map(x=>x.id),error:t[14],apply:async list=>{
          if(token!==revision)throw Error('Disconnected');
          pictures=list; render();
          panel.querySelector('.sdImages button')?.focus({preventScroll:true});
        }});
    });
    choose.setAttribute('aria-haspopup','dialog');
    if(pictures.length) {
      const clear=add(images,'button',gallery[9]+' ×');
      clear.type='button';
      clear.onclick=()=>{pictures=[];render();};
      const tray=add(images,'div');
      tray.className='sdThumbs';
      for(const item of pictures){
        const name=wallpaperGallery.describe(item).name;
        const remove=add(tray,'button');
        remove.type='button';
        remove.title=name+' ×';
        remove.setAttribute('aria-label',remove.title);
        const image=add(remove,'img');
        image.src=item.fullUrl;
        image.alt=name;
        add(remove,'span','×');
        remove.onclick=()=>{pictures=pictures.filter(pic=>pic.id!==item.id);render();};
      }
    }
    // A picture-only ZIP works independently of both audio servers.
    if(assets){
      checks(build,t[5],assets.voices,voices,x=>voiceName(x.id,lang()));
      checks(build,t[7],assets.themes,themes,x=>x.names[lang()]||x.names.en);
    }else{
      button(build,t[5]+' + '+t[7]+' · '+t[15],async token=>{
        const loaded=await catalog();
        if(token===revision)assets=loaded;
      });
    }
    const save=button(build,t[12],download);
    function canSave(){ save.disabled=!voices.size&&!themes.size&&!pictures.length; }
    build.onchange=canSave;
    canSave();
  }
  return {reset, render, picture:()=>state?.picture,
    sdReady: () => supportsCard && !state?.error && [0,1,true,false].includes(state?.ready)
      ? Boolean(state.ready) : null,
    themeChanged(id) {
      if(!state || !Number.isInteger(id) || state.soundTheme===id)return;
      state.soundTheme=id;
      if(browsing && !busy)render();
    },
    changed(version) {
      if(state && version!==undefined && state.version!==version) void run(token => refresh(token, true));
    },
    async load(current,enabled){
    if(!current){ if(session)reset();return;}
    if(session!==current || supportsCard!==enabled){
      reset(); session=current; supportsCard=enabled; render();
    }
    if(!enabled)return;
    return run(refresh);
  }};
}
