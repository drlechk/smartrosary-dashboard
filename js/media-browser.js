import {themeSample} from './theme-preview.js';
import {transfer} from './wifi-transport.js';
import {supportsAudioSettings} from './utils.js';
import {mediaWire} from './media-wire.js';
import {installer,prepare,transmit,voiceBytes,sendVoice} from './audio-transfer.js';

const labels={
  de:'Interner Speicher|Sprachpaket|Status- und Hinweistöne|Stimme installieren|Töne installieren|Das Sprachpaket ersetzt die interne Stimme und die Töne durch die Standardauswahl. Der Rosary startet neu. Halte die Verbindung bis zum Abschluss aufrecht.|Wähle bis zu drei Töne. Sie ersetzen die bisherigen internen Töne. Die Stimme bleibt erhalten.|Hochladen|Abbrechen|Keine|Für die genaue Anzeige und den Upload installiere Firmware 2.06 oder neuer.|Erneut versuchen|Übertragung nicht bestätigt. Prüfe die Verbindung und die installierten Dateien.|Installiert|Dateibrowser|Dateiübersicht nicht verfügbar.|Wird gelesen …|Unbekannte Stimme',
  en:'Internal storage|Voice pack|Notification sounds|Install voice|Install sounds|This pack replaces the internal voice and restores the default sounds. Your Rosary will restart. Stay connected until the transfer finishes.|Choose up to three sounds to replace the internal sounds. The voice stays installed.|Upload|Cancel|None|Install firmware 2.06 or later to view and upload internal audio.|Retry|Transfer not confirmed. Check the connection and the installed files.|Installed|File browser|File overview unavailable.|Reading …|Unknown voice',
  pl:'Pamięć wewnętrzna|Pakiet głosowy|Dźwięki powiadomień|Zainstaluj głos|Zainstaluj dźwięki|Pakiet zastąpi głos i przywróci domyślne dźwięki. Różaniec uruchomi się ponownie. Nie przerywaj połączenia do końca przesyłania.|Wybierz do trzech dźwięków zamiast dotychczasowych. Głos pozostanie bez zmian.|Prześlij|Anuluj|Brak|Aby sprawdzić i przesyłać dźwięki, zainstaluj oprogramowanie 2.06 lub nowsze.|Spróbuj ponownie|Nie potwierdzono przesłania. Sprawdź połączenie i pliki.|Zainstalowano|Przeglądarka plików|Widok plików jest niedostępny.|Odczytywanie …|Nieznany głos',
  es:'Memoria interna|Paquete de voz|Tonos de aviso|Instalar voz|Instalar tonos|El paquete sustituye la voz y restablece los tonos predeterminados. El rosario se reiniciará. Mantén la conexión hasta el final.|Elige hasta tres tonos para sustituir los actuales. Se conserva la voz.|Subir|Cancelar|Ninguno|Instala el firmware 2.06 o posterior para ver e instalar el audio interno.|Reintentar|Transferencia sin confirmar. Comprueba la conexión y los archivos.|Instalado|Explorador de archivos|Vista de archivos no disponible.|Leyendo …|Voz desconocida',
  fr:'Mémoire interne|Pack vocal|Sons de notification|Installer une voix|Installer les sons|Le pack remplace la voix et rétablit les sons par défaut. Le chapelet redémarrera. Restez connecté jusqu’à la fin du transfert.|Choisissez jusqu’à trois sons pour remplacer les sons actuels. La voix est conservée.|Envoyer|Annuler|Aucun|Installez le firmware 2.06 ou ultérieur pour afficher et installer les sons internes.|Réessayer|Transfert non confirmé. Vérifiez la connexion et les fichiers.|Installé|Explorateur de fichiers|Aperçu des fichiers indisponible.|Lecture …|Voix inconnue',
  pt:'Memória interna|Pacote de voz|Sons de aviso|Instalar voz|Instalar sons|O pacote substitui a voz e repõe os sons predefinidos. O terço vai reiniciar. Mantenha a ligação até terminar.|Escolha até três sons para substituir os atuais. A voz mantém-se.|Enviar|Cancelar|Nenhum|Instale o firmware 2.06 ou posterior para ver e instalar o áudio interno.|Tentar novamente|Transferência não confirmada. Verifique a ligação e os ficheiros.|Instalado|Explorador de ficheiros|Vista de ficheiros indisponível.|A ler …|Voz desconhecida'
};
const preparing={
  de:'Herunterladen und prüfen', en:'Downloading and verifying',
  es:'Descargando y verificando', fr:'Téléchargement et vérification',
  pl:'Pobieranie i sprawdzanie', pt:'A transferir e a verificar',
};

export async function prepareMedia(voice,items,lang,load,report) {
  let index=0;
  const fetchItem=path=>{
    report((preparing[lang]||preparing.en)+' … '+(++index)+'/'+items.length);
    return load(path);
  };
  return voice ? voiceBytes(items[0],fetchItem) : prepare(items,fetchItem);
}

function el(tag,text,cls) {
  const item=document.createElement(tag);
  if(text) item.textContent=text;
  if(cls) item.className=cls;
  if(tag==='button') item.type='button';
  return item;
}
async function download(path) {
  const response=await fetch(installer+path,{signal:AbortSignal.timeout(45000)});
  if(!response.ok)throw Error('download');
  return response;
}
export function audioFirmware(version) {
  const parts=/^v?(\d+)\.(\d{2})(?:\D|$)/.exec(version);
  return !!parts && (+parts[1]>2 || (+parts[1]===2 && +parts[2]>=6));
}
export function mediaBrowser(client,lang,actions) {
  const pane=document.getElementById('filesTitle'), library=document.getElementById('fileLibrary');
  let session, settings, inventory, visible=false, locked=false, generation=0, frame, dialog, dirty=false;
  const texts=()=> (labels[lang()]||labels.en).split('|');
  const paint=()=>{if(frame?.contentDocument) frame.contentDocument.documentElement.dataset.srTheme=document.documentElement.dataset.srTheme||'light';};
  new MutationObserver(changes=>{
    if(changes.some(x=>x.attributeName==='lang') && !locked && !dialog?.open) refresh();
    else paint();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang','data-sr-theme']});
  function lock(value) {
    locked=value;
    library.inert=value && !!dialog?.open;
    for(const node of pane.querySelectorAll('.retryFiles'))node.inert=value;
  }
  function reset(){
    ++generation;
    if(locked)actions.done(0);
    inventory=null;session=null;dialog?.close();dialog?.remove();frame=null;lock(false);
    dirty=false;
    for(const node of [pane,library]){node.replaceChildren();node.hidden=true;}
    if(visible)placeholder(texts()[15]);
  }
  // The legacy browser is a capability fallback, never a loading screen.
  function placeholder(message,button){
    const t=texts(),rail=el('aside'),content=el('div');
    rail.append(el('strong',t[0]));
    content.append(el('span',message));
    if(button)content.append(button);
    pane.replaceChildren(rail,content);
    pane.classList.add('filePlaceholder');
    pane.hidden=false;
  }
  function retry(){
    const t=texts(),button=el('button',t[11],'retryFiles');
    button.onclick=refresh;
    placeholder(t[15],button);
  }
  function picker(voice,inventory,alive){
    const t=texts(), title=t[voice?3:4];
    const modal=dialog=el('dialog',null,'mediaPicker');
    const heading=el('h2',title),list=el('div',null,'mediaChoices');
    const line=el('output',t[16]), send=el('button',t[7],'primary'),cancel=el('button',t[8]);
    const buttons=el('div',null,'mediaActions');
    buttons.append(cancel,send);
    modal.setAttribute('aria-label',title);
    modal.append(heading,el('p',t[voice?5:6]),list,line,buttons);
    send.disabled=true;
    document.body.append(modal);
    const stop=()=>list.querySelectorAll('audio').forEach(audio=>audio.pause());
    modal.oncancel=e=>{if(locked)e.preventDefault();};
    modal.onclose=()=>{stop();modal.remove();};
    cancel.onclick=()=>modal.close();
    modal.showModal();
    const chosen=new Set();
    function sync(){
      for(const check of list.querySelectorAll('input'))check.disabled=!check.checked && chosen.size>=3;
      line.textContent=voice?'':chosen.size+'/3';
      send.disabled=!chosen.size;
    }
    download('audio/manifest.json').then(r=>r.json()).then(data=>{
      if(!alive() || !modal.open)return;
      if(voice){
        const select=el('select');
        select.setAttribute('aria-label',t[1]);
        const voices=data.items;
        for(const entry of voices)select.add(new Option(entry.label,entry.id));
        select.value=(voices.find(x=>x.id===inventory.voice)||voices.find(x=>x.language===lang()&&x.backend==='omnivoice')||voices[0]).id;
        select.onchange=()=>{chosen.clear();chosen.add(voices[select.selectedIndex]);sync();};
        select.onchange();
        list.append(select);
      }else{
        for(const theme of data.themes){
          const row=el('div'), label=el('label'), check=el('input'), audio=el('audio');
          const name=theme.names[lang()]||theme.names.en;
          check.type='checkbox';
          check.checked=!!(inventory.tones & (1<<theme.id)) && chosen.size<3;
          if(check.checked)chosen.add(theme);
          check.onchange=()=>{if(check.checked)chosen.add(theme);else chosen.delete(theme);sync();};
          label.append(check,el('span',name));
          audio.controls=true;audio.preload='none';
          audio.src=themeSample(installer,theme.id);
          audio.setAttribute('aria-label',name);
          audio.onplay=()=>list.querySelectorAll('audio').forEach(other=>{if(other!==audio)other.pause();});
          row.append(label,audio);list.append(row);
        }
        sync();
      }
    }).catch(()=>{line.textContent=t[15];send.disabled=true;});
    send.onclick=async()=>{
      if(locked || !alive() || !chosen.size)return;
      stop(); lock(true);list.inert=true;send.disabled=cancel.disabled=true;
      const link={device:client.device,service:client.service,chCtrl:client.chCtrl,statusChar:client.statusChar};
      const progress=n=>{if(alive()){line.textContent=n+' %';actions.progress(title,n);}};
      const load=async path=>new Uint8Array(await (await download(path)).arrayBuffer());
      try{
        const data=await prepareMedia(voice,[...chosen],lang(),load,message=>{
          if(!alive())throw Error('session');
          line.textContent=message;
          actions.progress(message,0);
        });
        if(!alive())return;
        progress(0);
        await actions.wifi.run(title,async(send,show)=>{
          if(!alive())throw Error('session');
          const report=n=>{progress(n);show?.(n);};
          if(voice && send) {
            await transfer(send,{channel:5,header:new TextEncoder().encode('audio-rosary.bin'),bytes:data},report);
          } else if(voice) await sendVoice(link,data,report);
          else {
            const ctrl=send ? {writeValueWithResponse:bytes=>send(14,bytes)} : link.chCtrl;
            await transmit({device:link.device,ctrl,status:link.statusChar},data,report);
          }
        });
        if(!alive())return;
        actions.done(100);
        line.textContent=t[13];send.hidden=true;cancel.textContent='OK';list.hidden=true;
        if(!voice){
          const result=await client.requestUiCommand('media.get');
          if(alive()&&result.ok){inventory={info:result,alive};await actions.changed(!!result.files).catch(()=>{});}
        }
      }catch{
        if(alive()){line.textContent=t[12];actions.done(0);}
      }finally{
        if(alive()){lock(false);cancel.disabled=false;}
      }
    };
  }
  // Keep the transfer dialogs in the authenticated parent. Both browsers
  // expose them only in the internal storage navigation.
  function openAudio(voice){
    if(inventory && !locked && !dialog?.open && inventory.alive())
      picker(voice,inventory.info,inventory.alive);
  }
  function internalAudio(rail){
    if(!inventory)return;
    for(const voice of [true,false]){
      const button=el('button',texts()[voice?1:2]);
      button.onclick=()=>openAudio(voice);
      rail.append(button);
    }
  }
  async function mount(alive){
    const view=frame=el('iframe');
    view.title=texts()[14];
    view.src=new URL('../smartrosary-filemanager/?view=files&lang='+lang(),document.baseURI);
    const fail=()=>{
      if(!alive() || frame!==view)return;
      frame=null;library.hidden=true;view.remove();
      if(locked)actions.done(0);
      lock(false);retry();
    };
    const loaded=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('timeout')),18000);
      view.onload=()=>{clearTimeout(timer);resolve();};
    });
    library.replaceChildren(view);
    await loaded;
    if(!alive())return;
    paint();
    await view.contentWindow.mountRosaryFiles({
      wire:mediaWire(client,alive,()=>{dirty=true;}),
      failed:fail, openAudio:voice=>{if(alive() && view===frame)openAudio(voice);},
      progress:task=>{
        if(!alive() || view!==frame)return;
        if(task){lock(true);actions.progress(task.title,task.n);}
        else if(locked && !dialog?.open){
          lock(false);actions.done(100);
          if(dirty){dirty=false;void actions.changed(true).catch(()=>{});}
        }
      }
    });
    if(alive()&&frame===view)library.hidden=false;
  }
  async function refresh(){
    if(!visible || !session || locked || dialog?.open)return;
    const g=++generation, device=client.device, t=texts();
    const alive=()=>generation===g && device===client.device && !!device?.gatt?.connected;
    library.hidden=true;library.replaceChildren();frame=null;
    inventory=null;
    document.dispatchEvent(new Event('sr-audio-inventory'));
    pane.classList.remove('filePlaceholder');
    pane.hidden=!supportsAudioSettings(settings);
    if(pane.hidden)return;
    if(!audioFirmware(settings.fwVersion)){pane.replaceChildren(el('p',t[10]));return;}
    if(!alive()){retry();return;}
    placeholder(t[16]);
    lock(true);
    try{
      const data=await client.requestUiCommand('media.get');
      if(!alive())return;
      if(!data.ok || !Number.isInteger(data.tones))throw Error('media');
      inventory={info:data,alive};
      document.dispatchEvent(new Event('sr-audio-inventory'));
      if(data.files===1)await mount(alive);
      if(alive() && (data.files!==1 || !library.hidden)){
        pane.hidden=true;
        pane.replaceChildren();
      }
    }catch{
      if(alive()){library.hidden=true;library.replaceChildren();retry();}
    }finally{if(generation===g)lock(false);}
  }
  return {
    connect(token,config){
      if(session===token)return;
      reset();session=token;settings=config;
      visible=!pane.classList.contains('sr-inactive');refresh();
    },
    show(on){
      const enter=on&&!visible;
      visible=on;
      if(!enter)return;
      if(!session){placeholder(texts()[16]);return;}
      refresh();
    },
    internalAudio,reset,busy:()=>locked,
  };
}
