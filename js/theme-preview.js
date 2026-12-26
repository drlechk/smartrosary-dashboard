// The same short recordings are used by the installer and the file browser.
export function themeSample(base,id) {
  if(!Number.isInteger(id) || id<0 || id>=32) throw RangeError('theme');
  return base+'audio/themes/tone'+String(id).padStart(2,'0')+'.wav';
}

const labels={
  de:['Anhören','Wiedergabe stoppen','Vorschau nicht verfügbar. Prüfe die Internetverbindung.'],
  en:['Play preview','Stop preview','Preview unavailable. Check your internet connection.'],
  pl:['Odsłuchaj','Zatrzymaj','Nie można odtworzyć dźwięku. Sprawdź połączenie z internetem.'],
  fr:['Écouter','Arrêter','Extrait indisponible. Vérifiez votre connexion internet.'],
  es:['Escuchar','Detener','Vista previa no disponible. Comprueba tu conexión a internet.'],
  pt:['Ouvir','Parar','Pré-visualização indisponível. Verifique a ligação à internet.']
};

export function themePreview(base,language) {
  const button=document.getElementById('soundPreview');
  const select=document.getElementById('soundTheme');
  const message=document.getElementById('soundPreviewMessage');
  let current=null, audio=null;
  const strings=()=>labels[language()]||labels.en;
  function paint() {
    button.disabled=select.disabled || current===null;
    button.dataset.playing=String(!!audio);
    const name=select.selectedOptions[0]?.textContent;
    button.title=strings()[audio?1:0]+(name?' · '+name:'');
    button.setAttribute('aria-label',button.title);
  }
  function stop() {
    const old=audio;
    audio=null;
    if(old){
      old.onended=old.onerror=null;
      old.pause();
      old.removeAttribute('src');
      old.load();
    }
    message.textContent='';
    paint();
  }
  button.addEventListener('click',()=>{
    if(audio)return stop();
    if(button.disabled || current!==Number(select.value))return;
    message.textContent='';
    const sample=audio=new Audio(themeSample(base,current));
    sample.onended=stop;
    const fail=()=>{
      if(audio!==sample)return;
      stop();
      message.textContent=strings()[2];
    };
    sample.onerror=fail;
    paint();
    sample.play().catch(fail);
  });
  select.addEventListener('change',stop);
  document.addEventListener('sr-section',event=>{if(event.detail!=='settingsTitle')stop();});
  window.addEventListener('pagehide',stop);
  return id=>{
    if(current!==id || select.disabled)stop();
    current=id;
    paint();
  };
}
