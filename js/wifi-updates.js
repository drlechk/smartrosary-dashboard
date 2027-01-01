import {installer} from './audio-transfer.js';
import {usbFirmwareAvailable,transferUsb,available,authenticate,dashboardHotspot,hex,languages,prepareUpdate,transfer} from './wifi-transport.js';

const labels={
  de:'WLAN-Updates|Gerätesprache|Laden|Abbrechen|Verbinde dich in den WLAN-Einstellungen mit dem folgenden Netz. Lass Bluetooth eingeschaltet und erlaube den lokalen Netzwerkzugriff.|Passwort|Über WLAN installieren|Bestätigt|Übertragung nicht bestätigt. Prüfe den Gerätestand und die Netzwerkberechtigung.|Paket konnte nicht geladen oder geprüft werden.|Übertragung wählen|Das Paket ersetzt die installierte Version. Das Gerät startet neu.|WLAN vorbereiten|WLAN am Rosary aktiv|WLAN neu starten|Das WLAN ist aus. Starte es erneut und verbinde dich wieder.|WLAN nicht verfügbar. Schließe den Hotspot des Dateimanagers und prüfe Bluetooth.|Verbinde deinen Computer mit diesem WLAN ohne Passwort. Lass Bluetooth eingeschaltet und erlaube den lokalen Netzwerkzugriff.|Über WLAN verwalten|WLAN verbunden · Trennen|Mit WLAN verbinden|Passwort kopieren|Kopiert',
  en:'Wi-Fi updates|Device language|Download|Cancel|Join this network in Wi-Fi settings. Keep Bluetooth enabled and allow local network access.|Password|Install over Wi-Fi|Confirmed|Transfer not confirmed. Check your device and local network access.|Could not download or validate the package.|Choose a connection|This replaces the installed version and restarts the device.|Prepare Wi-Fi|Rosary Wi-Fi is on|Restart Wi-Fi|Wi-Fi is off. Restart it and rejoin the network.|Wi-Fi unavailable. Close the File Manager hotspot and check Bluetooth.|Join this network without a password. Keep Bluetooth on and allow local network access.|Manage over Wi-Fi|Wi-Fi connected · Disconnect|Connect over Wi-Fi|Copy password|Copied',
  pl:'Aktualizacje Wi-Fi|Język urządzenia|Pobierz|Anuluj|Połącz się z tą siecią w ustawieniach Wi-Fi. Pozostaw Bluetooth włączony i zezwól na dostęp do sieci lokalnej.|Hasło|Zainstaluj przez Wi-Fi|Potwierdzono|Nie potwierdzono przesłania. Sprawdź urządzenie i dostęp do sieci lokalnej.|Nie udało się pobrać lub sprawdzić pakietu.|Wybierz połączenie|Pakiet zastąpi obecną wersję i urządzenie uruchomi się ponownie.|Przygotuj Wi-Fi|Wi-Fi różańca jest włączone|Uruchom Wi-Fi ponownie|Wi-Fi jest wyłączone. Uruchom je ponownie i połącz się z siecią.|Wi-Fi niedostępne. Wyłącz hotspot menedżera plików i sprawdź Bluetooth.|Połącz komputer z tą siecią bez hasła. Pozostaw Bluetooth włączony i zezwól na dostęp do sieci lokalnej.|Zarządzaj przez Wi-Fi|Połączono przez Wi-Fi · Rozłącz|Połącz przez Wi-Fi|Kopiuj hasło|Skopiowano',
  fr:'Mises à jour Wi-Fi|Langue de l’appareil|Télécharger|Annuler|Rejoignez ce réseau dans les réglages Wi-Fi. Laissez le Bluetooth activé et autorisez l’accès au réseau local.|Mot de passe|Installer en Wi-Fi|Confirmé|Transfert non confirmé. Vérifiez l’appareil et l’accès au réseau local.|Téléchargement ou vérification du paquet impossible.|Choisir la connexion|Cette opération remplace la version installée et redémarre l’appareil.|Préparer le Wi-Fi|Wi-Fi du chapelet actif|Relancer le Wi-Fi|Le Wi-Fi est désactivé. Relancez-le et reconnectez-vous.|Wi-Fi indisponible. Fermez le point d’accès du gestionnaire de fichiers et vérifiez le Bluetooth.|Rejoignez ce réseau sans mot de passe. Gardez le Bluetooth activé et autorisez l’accès au réseau local.|Gérer en Wi-Fi|Wi-Fi connecté · Déconnecter|Se connecter en Wi-Fi|Copier le mot de passe|Copié',
  es:'Actualizaciones por Wi-Fi|Idioma del dispositivo|Descargar|Cancelar|Conéctate a esta red en los ajustes de Wi-Fi. Mantén Bluetooth activo y permite el acceso a la red local.|Contraseña|Instalar por Wi-Fi|Confirmado|Transferencia sin confirmar. Revisa el dispositivo y el acceso a la red local.|No se pudo descargar o verificar el paquete.|Elegir conexión|Se sustituirá la versión instalada y el dispositivo se reiniciará.|Preparar Wi-Fi|Wi-Fi del rosario activo|Reiniciar Wi-Fi|El Wi-Fi está apagado. Reinícialo y vuelve a conectarte.|Wi-Fi no disponible. Cierra el punto de acceso del gestor de archivos y comprueba el Bluetooth.|Conecta el ordenador a esta red sin contraseña. Mantén Bluetooth activo y permite el acceso a la red local.|Gestionar por Wi-Fi|Wi-Fi conectado · Desconectar|Conectar por Wi-Fi|Copiar contraseña|Copiada',
  pt:'Atualizações por Wi-Fi|Idioma do dispositivo|Transferir|Cancelar|Ligue-se a esta rede nas definições de Wi-Fi. Mantenha o Bluetooth ligado e permita o acesso à rede local.|Palavra-passe|Instalar por Wi-Fi|Confirmado|Transferência não confirmada. Verifique o dispositivo e o acesso à rede local.|Não foi possível transferir ou verificar o pacote.|Escolher ligação|O pacote substitui a versão instalada e o dispositivo reinicia.|Preparar Wi-Fi|Wi-Fi do rosário ativo|Reiniciar Wi-Fi|O Wi-Fi está desligado. Reinicie-o e volte a ligar-se.|Wi-Fi indisponível. Desligue o ponto de acesso do gestor de ficheiros e verifique o Bluetooth.|Ligue o computador a esta rede sem palavra-passe. Mantenha o Bluetooth ligado e permita o acesso à rede local.|Gerir por Wi-Fi|Wi-Fi ligado · Desligar|Ligar por Wi-Fi|Copiar palavra-passe|Copiada'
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
  const manage=document.getElementById('wifiManage');
  let current=null,active=null;
  const cableCopy=()=>({
    de:['Firmware über USB','Installation nicht bestätigt. Prüfe Kabel und Firmware-Version am Rosary.'],
    en:['Firmware via USB','Installation not confirmed. Check the cable and firmware version on the Rosary.'],
    pl:['Firmware przez USB','Nie potwierdzono instalacji. Sprawdź kabel i wersję oprogramowania na urządzeniu.'],
    fr:['Firmware par USB','Installation non confirmée. Vérifiez le câble et la version du micrologiciel.'],
    es:['Firmware por USB','Instalación sin confirmar. Comprueba el cable y la versión del firmware.'],
    pt:['Firmware por USB','Instalação não confirmada. Verifique o cabo e a versão do firmware.']
  }[lang()] || ['Firmware via USB','Installation not confirmed. Check the cable and firmware version on the Rosary.']);
  const translate=()=>{
    button.textContent=current?.usb?cableCopy()[0]:strings()[0];
    manage.textContent=strings()[client.server?.wifi?19:18];
  };
  new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  translate();
  function reset(){
    current=null;
    manage.hidden=button.hidden=true;
    active?.abort();
  }
  function connect(settings,status) {
    if(usbFirmwareAvailable(client,settings,status)){
      current={device:client.device,settings,usb:true};
      button.hidden=false;
      manage.hidden=true;
      translate();
      return;
    }
    if(!available(client,settings,status) || !window.WebSocket || !window.isSecureContext) return reset();
    current={device:client.device,settings,encrypted:status.wifiGcm===1,shared:status.wifiShared===1};
    button.hidden=false;
    manage.hidden=status.wifiManage!==1 || !current.encrypted || !client.server?.manage;
    translate();
  }

  // Existing editors keep their selection, replacement warnings and validation.
  async function run(title,write,managing=false) {
    if (active) throw Error('Busy');
    if (!current || (write && (current.usb || client.server?.wifi))) return write(null);
    const {device,settings,encrypted,shared,usb}=current;
    let cableStarted=false;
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
    let control,socket,hotspot;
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
          if(text===primary) action.className='primary';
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
      } else if(!managing) {
        const select=element('select');
        select.setAttribute('aria-label',title);
        select.add(new Option('Firmware',''));
        if(!usb) for(const [code,name] of Object.entries(languages))
          select.add(new Option(t[1]+' · '+name,code));
        if(usb) content.append(element("strong", settings.hardwareId));
        else content.append(select);
        await choose(t[2]);
        select.disabled=true;
        line.textContent=t[2]+' …';
        packet=await prepareUpdate(settings,select.value,download,bytes=>window.JSZip.loadAsync(bytes));
        valid();
        heading.textContent=packet.label;
        content.replaceChildren(element('strong',settings.hardwareId),element('p',t[11]));
        line.textContent='';
        if(usb) {
          await choose(cableCopy()[0]);
          valid();
          progress(0);
          cableStarted=true;
          await transferUsb(device.gatt,packet,progress,valid);
          line.textContent=t[7];
          await new Promise(resolve=>setTimeout(resolve,1200));
          return;
        }
        if(client.server?.wifi) {
          await choose(t[6]);
          valid();
          progress(0);
          await transfer(client.server.wifi.upload,packet,progress);
          line.textContent=t[7];
          await new Promise(resolve=>setTimeout(resolve,1200));
          return;
        }
        await choose(t[12]);
      }
      valid();
      line.textContent=t[12]+' …';
      control=await client.service.getCharacteristic(controlId);
      valid();
      hotspot=dashboardHotspot(control,valid,{mode:managing?4:encrypted?3:2,shared});
      const password=element('input');
      password.readOnly=true;
      password.setAttribute('aria-label',t[5]);
      if(!encrypted) password.value=hex(secret.slice(0,16));
      password.onclick=()=>password.select();
      // Poll only while joining. Finish any in-flight GATT read before
      // restarting, cancelling or opening the socket. Never retry a transfer.
      for(;;) {
        line.textContent=t[12]+' …';
        const network=await hotspot.start(secret);
        valid();
        content.replaceChildren(element('p',t[encrypted?17:4]),element('strong',network));
        if(!encrypted) {
          const copy=element('button',t[21]);
          copy.onclick=async()=>{
            try {await navigator.clipboard.writeText(password.value);copy.textContent=t[22];}
            catch {password.select();}
          };
          content.append(element('p',t[5]),password,copy);
        }
        line.textContent=t[13];
        let timer, pending, expired=false;
        const install=choose(t[managing?20:6],t[14]);
        const primary=actions.lastElementChild;
        const check=async()=>{
          if(!await hotspot.ready()){
            expired=true;
            primary.disabled=true;
            line.textContent=t[15];
          }
        };
        const watch=()=>{
          timer=setTimeout(()=>{
            pending=check().catch(()=>{
              expired=true;
              primary.disabled=true;
              line.textContent=t[16];
            }).then(()=>{if(!expired && timer) watch();});
          },2000);
        };
        watch();
        let proceed;
        try { proceed=await install; }
        finally { clearTimeout(timer); timer=null; await pending; }
        valid();
        if(proceed && !expired && await hotspot.ready()) break;
        // A restart always returns to the join step for fresh confirmation.
        content.replaceChildren();
        crypto.getRandomValues(encrypted?secret:secret.subarray(16));
      }
      password.value='';
      valid();
      content.replaceChildren();
      progress(0);
      socket=new WebSocket('ws://192.168.4.1:8766/updates');
      abort.signal.addEventListener('abort',()=>socket?.close(),{once:true});
      if(managing){
        await client.server.manage(socket,secret);
        valid();
        // Ownership passes to the connection until the user disconnects.
        socket=null;
        control=null;
        translate();
        return;
      }
      const send=await authenticate(socket,secret,encrypted);
      secret.fill(0);
      const checkedSend=(id,bytes)=>{valid();return send(id,bytes);};
      if(packet) await transfer(checkedSend,packet,progress);
      else await write(checkedSend,progress);
      line.textContent=t[7];
      if(packet) await new Promise(resolve=>setTimeout(resolve,1200));
    } catch(error) {
      if(cableStarted) {
        // Keep the warning visible even if unplugging also reset the client.
        content.replaceChildren();
        line.textContent=cableCopy()[1];
        const ok=element('button','OK');
        actions.replaceChildren(ok);
        await new Promise(resolve=>{
          ok.onclick=dialog.oncancel=resolve;
          ok.focus();
        });
      } else if(!abort.signal.aborted && error.message!=='cancel') {
        content.replaceChildren();
        line.textContent=t[socket || (packet && client.server?.wifi)?8:hotspot||control||managing?16:9];
        try {await choose('OK');} catch {}
      }
      if(write) throw error;
    } finally {
      secret.fill(0);
      socket?.close();
      if(control && client.device===device && device.gatt.connected) {
        try {await hotspot?.stop();} catch {}
      }
      dialog.close();
      dialog.remove();
      active=null;
    }
  }
  manage.onclick=()=>{
    if(blocked() || active || !current || manage.hidden)return;
    if(client.server?.wifi)client.server.wifi.close();
    else void run(strings()[18],null,true);
  };
  button.onclick=()=>{if(!blocked() && !active && current) void run(button.textContent);};
  return {connect,reset,run,busy:()=>!!active};
}
