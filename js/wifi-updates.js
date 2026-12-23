import {installer} from './audio-transfer.js';
import {available,authenticate,hex,languages,prepareUpdate,transfer} from './wifi-transport.js';

const labels={
  de:'WLAN-Updates|Gerätesprache|Laden|Abbrechen|Verbinde dich in den WLAN-Einstellungen mit dem folgenden Netz. Lass Bluetooth eingeschaltet und erlaube den lokalen Netzwerkzugriff.|Passwort|Über WLAN installieren|Bestätigt|Übertragung nicht bestätigt. Prüfe den Gerätestand und die Netzwerkberechtigung.|Paket konnte nicht geladen oder geprüft werden.|Übertragung wählen|Das Paket ersetzt die installierte Version. Das Gerät startet neu.|WLAN vorbereiten',
  en:'Wi-Fi updates|Device language|Download|Cancel|Join this network in Wi-Fi settings. Keep Bluetooth enabled and allow local network access.|Password|Install over Wi-Fi|Confirmed|Transfer not confirmed. Check your device and local network access.|Could not download or validate the package.|Choose a connection|This replaces the installed version and restarts the device.|Prepare Wi-Fi',
  pl:'Aktualizacje Wi-Fi|Język urządzenia|Pobierz|Anuluj|Połącz się z tą siecią w ustawieniach Wi-Fi. Pozostaw Bluetooth włączony i zezwól na dostęp do sieci lokalnej.|Hasło|Zainstaluj przez Wi-Fi|Potwierdzono|Nie potwierdzono przesłania. Sprawdź urządzenie i dostęp do sieci lokalnej.|Nie udało się pobrać lub sprawdzić pakietu.|Wybierz połączenie|Pakiet zastąpi obecną wersję i urządzenie uruchomi się ponownie.|Przygotuj Wi-Fi',
  fr:'Mises à jour Wi-Fi|Langue de l’appareil|Télécharger|Annuler|Rejoignez ce réseau dans les réglages Wi-Fi. Laissez le Bluetooth activé et autorisez l’accès au réseau local.|Mot de passe|Installer en Wi-Fi|Confirmé|Transfert non confirmé. Vérifiez l’appareil et l’accès au réseau local.|Téléchargement ou vérification du paquet impossible.|Choisir la connexion|Cette opération remplace la version installée et redémarre l’appareil.|Préparer le Wi-Fi',
  es:'Actualizaciones por Wi-Fi|Idioma del dispositivo|Descargar|Cancelar|Conéctate a esta red en los ajustes de Wi-Fi. Mantén Bluetooth activo y permite el acceso a la red local.|Contraseña|Instalar por Wi-Fi|Confirmado|Transferencia sin confirmar. Revisa el dispositivo y el acceso a la red local.|No se pudo descargar o verificar el paquete.|Elegir conexión|Se sustituirá la versión instalada y el dispositivo se reiniciará.|Preparar Wi-Fi',
  pt:'Atualizações por Wi-Fi|Idioma do dispositivo|Transferir|Cancelar|Ligue-se a esta rede nas definições de Wi-Fi. Mantenha o Bluetooth ligado e permita o acesso à rede local.|Palavra-passe|Instalar por Wi-Fi|Confirmado|Transferência não confirmada. Verifique o dispositivo e o acesso à rede local.|Não foi possível transferir ou verificar o pacote.|Escolher ligação|O pacote substitui a versão instalada e o dispositivo reinicia.|Preparar Wi-Fi'
};
const controlId='b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e1030';
function element(tag,text='') {
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
async function download(path) {
  const r=await fetch(installer+path,{cache:'no-store',signal:AbortSignal.timeout(60000)});
  if (!r.ok) throw Error('download');
  return new Uint8Array(await r.arrayBuffer());
}

export function wifiUpdates(client,lang,blocked) {
  const button=document.getElementById('wifiUpdates');
  const strings=()=> (labels[lang()]||labels.en).split('|');
  const translate=()=>{button.textContent=strings()[0];};
  new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  translate();
  let current=null,active=null;
  function reset(){
    current=null;
    button.hidden=true;
    active?.abort();
  }
  function connect(settings,status) {
    if(!available(client,settings,status) || !window.WebSocket || !window.isSecureContext) return reset();
    current={device:client.device,settings};
    button.hidden=false;
  }

  // Existing editors keep their selection, replacement warnings and validation.
  async function run(title,write) {
    if (active) throw Error('Busy');
    if (!current) return write(null);
    const {device,settings}=current;
    const t=strings(), dialog=element('dialog'), heading=element('h2',title);
    const content=element('div'),line=element('output'),actions=element('div');
    dialog.className='mediaPicker wifiUpdate';
    actions.className='mediaActions';
    dialog.setAttribute('aria-label',title);
    dialog.append(heading,content,line,actions);
    document.body.append(dialog);
    dialog.showModal();
    const abort=active=new AbortController();
    const secret=crypto.getRandomValues(new Uint8Array(48));
    let control,socket;
    const valid=()=>{
      if(abort.signal.aborted || current?.device!==device || client.device!==device ||
          !device.gatt.connected || !client.consentOk || current.settings.hardwareId!==settings.hardwareId ||
          current.settings.fwVersion!==settings.fwVersion) throw Error('session');
    };
    dialog.oncancel=e=>e.preventDefault();
    function choose(primary,other) {
      valid();
      return new Promise((resolve,reject)=>{
        const cancel=element('button',t[3]);
        const stop=()=>reject(Error('cancel'));
        abort.signal.addEventListener('abort',stop,{once:true});
        cancel.onclick=stop;
        actions.replaceChildren(cancel);
        for(const text of [other,primary].filter(Boolean)){
          const action=element('button',text);
          action.onclick=()=>{
            abort.signal.removeEventListener('abort',stop);
            actions.replaceChildren();
            resolve(text===primary);
          };
          actions.append(action);
        }
      });
    }
    const progress=n=>{line.textContent=n+' %';};
    try {
      let packet;
      if(write) {
        content.textContent=t[10];
        const wifi=await choose('Wi-Fi','Bluetooth');
        valid();
        if(!wifi) return await write(null);
      } else {
        const select=element('select');
        select.setAttribute('aria-label',title);
        select.add(new Option('Firmware',''));
        for(const [code,name] of Object.entries(languages))
          select.add(new Option(t[1]+' · '+name,code));
        content.append(select);
        await choose(t[2]);
        select.disabled=true;
        line.textContent=t[2]+' …';
        packet=await prepareUpdate(settings,select.value,download,bytes=>window.JSZip.loadAsync(bytes));
        valid();
        heading.textContent=packet.label;
        content.replaceChildren(element('strong',settings.hardwareId),element('p',t[11]));
        line.textContent='';
        await choose(t[12]);
      }
      valid();
      line.textContent=t[12]+' …';
      control=await client.service.getCharacteristic(controlId);
      valid();
      await control.writeValueWithResponse(Uint8Array.of(2,...secret));
      let suffix;
      for(let i=0;i<35;i++) {
        await new Promise(resolve=>setTimeout(resolve,200));
        valid();
        const state=await control.readValue();
        if(state.byteLength!==3 || state.getUint8(0)>2) throw Error('hotspot');
        if(state.getUint8(0)===2){suffix=state.getUint16(1).toString(16).padStart(4,'0');break;}
      }
      if(!suffix) throw Error('timeout');
      const password=element('input');
      password.readOnly=true;
      password.setAttribute('aria-label',t[5]);
      password.value=hex(secret.slice(0,16));
      password.onclick=()=>password.select();
      content.replaceChildren(element('p',t[4]),element('strong','rosary-app-'+suffix),element('p',t[5]),password);
      line.textContent='';
      await choose(t[6]);
      valid();
      content.replaceChildren();
      progress(0);
      socket=new WebSocket('ws://192.168.4.1:8766/updates');
      abort.signal.addEventListener('abort',()=>socket.close(),{once:true});
      const send=await authenticate(socket,secret);
      secret.fill(0);
      const checkedSend=(id,bytes)=>{valid();return send(id,bytes);};
      if(packet) await transfer(checkedSend,packet,progress);
      else await write(checkedSend,progress);
      line.textContent=t[7];
      if(packet) await new Promise(resolve=>setTimeout(resolve,1200));
    } catch(error) {
      if(!abort.signal.aborted && error.message!=='cancel') {
        content.replaceChildren();
        line.textContent=t[control?8:9];
        try {await choose('OK');} catch {}
      }
      if(write) throw error;
    } finally {
      secret.fill(0);
      socket?.close();
      if(control && client.device===device && device.gatt.connected) {
        try {await control.writeValueWithResponse(Uint8Array.of(0));} catch {}
      }
      dialog.close();
      dialog.remove();
      active=null;
    }
  }
  button.onclick=()=>{if(!blocked() && !active && current) void run(strings()[0]);};
  return {connect,reset,run,busy:()=>!!active};
}
