// Dashboard-owned interaction surface. Never accept selectors, URLs, paths,
// script or raw device packets from the client. A ref names one reviewed node.
export const sections = {
  overview:'overviewTitle', settings:'settingsTitle', statistics:'avgTitle',
  history:'historyTitle', intentions:'intentionsTitle', wallpapers:'wpTitle',
  files:'filesTitle', remote:'rcTitle'
};
const messages = {
  de:['Diese Daten mit dem KI-Anbieter teilen?', 'Diese Aktion im Dashboard ausführen?', 'Abbrechen','Ausführen','Anliegen mit Text','Anliegen ohne Text','Gebetsverlauf','Statistik','Live-Ansicht','Fernbedienung'],
  en:['Share these data with the AI provider?', 'Perform this Dashboard action?', 'Cancel','Run','Intentions with text','Intentions without text','Prayer history','Statistics','Live view','Remote control'],
  pl:['Udostępnić te dane dostawcy AI?', 'Wykonać tę czynność w panelu?', 'Anuluj','Wykonaj','Intencje z tekstem','Intencje bez tekstu','Historia modlitw','Statystyki','Podgląd na żywo','Sterowanie'],
  fr:['Partager ces données avec le fournisseur d’IA ?', 'Effectuer cette action dans le tableau de bord ?', 'Annuler','Exécuter','Intentions avec texte','Intentions sans texte','Historique des prières','Statistiques','Vue en direct','Télécommande'],
  es:['¿Compartir estos datos con el proveedor de IA?', '¿Realizar esta acción en el panel?', 'Cancelar','Ejecutar','Intenciones con texto','Intenciones sin texto','Historial de oraciones','Estadísticas','Vista en vivo','Control remoto'],
  pt:['Partilhar estes dados com o fornecedor de IA?', 'Executar esta ação no painel?', 'Cancelar','Executar','Intenções com texto','Intenções sem texto','Histórico de orações','Estatísticas','Vista ao vivo','Controlo remoto']
};
const controls = 'button,summary,select,textarea,input,audio[controls],[role="button"]';
const unavailable = {status:'unavailable'};
const clean = s => (s || '').replace(/\s+/g,' ').trim().slice(0,200);
const visible = el => !!el?.isConnected && !el.closest('[hidden],[inert],.sr-inactive,#webmcpCard,#debugPanel') &&
  el.checkVisibility({visibilityProperty:true}) && el.getClientRects().length>0;
const nav = section => Object.hasOwn(sections,section) && document.querySelector('.sr-tabs a[href="#'+sections[section]+'"]');

function library() {
  const frame=document.querySelector('#fileLibrary iframe');
  if (!visible(frame)) return null;
  const doc=frame.contentDocument;
  if (!doc || doc.location.origin!==location.origin || doc.location.pathname!=='/smartrosary-filemanager/' ||
      new URL(doc.URL).searchParams.get('view')!=='files') return null;
  return doc;
}

function modal() {
  return [...document.querySelectorAll('dialog[open]')].at(-1) ||
    library()?.querySelector('dialog[open]');
}

function roots(section) {
  const dialog=modal();
  if (dialog) return section==='dialog' && !dialog.matches('#dashboardSplash,#mcpReview') ? [dialog] : [];
  if (section==='toolbar') return Array.from(document.querySelectorAll('.header-controls,.toolbar-top'));
  if (!Object.hasOwn(sections,section)) return [];
  const cards=[...document.querySelectorAll('.grid > [data-section="'+sections[section]+'"]:not(#webmcpCard)')];
  if(section==='files' && library()) cards.push(library().body);
  return cards;
}

function accessible(el) {
  if (!visible(el) || el.closest('[data-mcp-exclude],.pinForm') || el.matches('input[type=file],input[type=password],input[type=hidden],input[readonly],textarea[readonly],:disabled,[aria-disabled=true],#connectBtn,[id^=webmcp],#btnUp,#btnLeft,#btnCenter,#btnRight,#btnDown')) return false;
  if (el.closest('.wifiUpdate') && !el.matches('select,.mediaActions button')) return false;
  return true;
}

function describe(el) {
  const action=el.matches('button,summary,audio,[role=button]');
  const check=el.matches('[type=checkbox],[type=radio]');
  const label=clean(el.getAttribute('aria-label') || el.title || (action && el.innerText) ||
    el.labels?.[0]?.innerText || el.closest('.setting')?.querySelector('.title')?.innerText ||
    el.querySelector('img')?.alt || el.placeholder || el.id || el.className);
  const row=el.closest('tr,li,.prayer-choice,.setting,.file-item,article,.paired-app-row');
  const context=clean(row?.querySelector('.intentions-title')?.innerText || row?.innerText ||
    el.closest('dialog')?.querySelector('h2,h3,strong')?.innerText);
  const info={id:el.id || undefined,label,context,kind:action?'button':el.type};
  if (action) {
    if (el.matches('.prayer-gallery .prayer-tile[aria-pressed=false]')) info.effect='save_image';
    if (el.matches('#intentionsSaveBtn[data-repeat-image]')) info.effect='repeat_image';
    if (el.matches('audio')) info.playing=!el.paused;
    if (el.matches('summary')) info.open=el.parentElement.open;
    info.pressed=el.getAttribute('aria-pressed') ?? undefined;
    info.current=el.getAttribute('aria-current') ?? undefined;
    info.expanded=el.getAttribute('aria-expanded') ?? undefined;
  } else {
    info.value=check?String(el.checked):el.value.slice(0,8192);
    for(const k of ['min','max','step']) if(el[k]) info[k]=el[k];
    if (el.options) info.options=Array.from(el.options).filter(o=>!o.matches(':disabled')).map(o=>[o.value,clean(o.label)]);
  }
  return info;
}

function prepare(el,value) {
  if (el.matches('audio')) return value===undefined ? ()=>el.paused?el.play():el.pause() : null;
  if (el.matches('button,summary,[role=button]')) return value===undefined ? ()=>el.click() : null;
  if (typeof value!=='string') return null;
  if (el.matches('[type=checkbox],[type=radio]')) {
    if (!['true','false'].includes(value) || (el.type==='radio' && value==='false')) return null;
    return ()=>{ if (el.checked!==(value==='true')) el.click(); };
  }
  if (el.options && !Array.from(el.options).some(o=>!o.matches(':disabled') && o.value===value)) return null;
  const probe=el.cloneNode(true);
  probe.value=value;
  if (probe.value!==value || !probe.validity.valid || (el.maxLength>=0 && value.length>el.maxLength)) return null;
  return ()=>{
    // Embedded React controls track the JS setter independently of native input.
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value);
    for(const type of ['input','change']) el.dispatchEvent(new Event(type,{bubbles:true}));
  };
}

// A real user gesture also lets the existing browser file chooser run.
// Keep credentials, pairing and browser permission prompts outside this surface.
function review(t,text,allowed) {
  return new Promise(resolve=>{
    const d=document.createElement('dialog');
    d.id='mcpReview';
    const title=document.createElement('h3'), detail=document.createElement('p');
    title.textContent='WebMCP · '+t[1];
    detail.textContent=text;
    const cancel=document.createElement('button'), run=document.createElement('button');
    cancel.textContent=t[2]; run.textContent=t[3];
    d.append(title,detail,cancel,run);
    document.body.append(d);
    const stop=ok=>{clearInterval(timer); d.close(); d.remove(); resolve(ok);};
    const until=Date.now()+45000;
    const timer=setInterval(()=>{if(!allowed() || Date.now()>until) stop(false);},200);
    d.oncancel=cancel.onclick=()=>stop(false);
    run.onclick=e=>{if(e.isTrusted) stop(allowed() && Date.now()<=until);};
    d.showModal();
  });
}

export function dashboardTools({lang,client,remote,live,planner,history,statistics,busy}) {
  const refs=new Map();
  const clear=()=>refs.clear();
  function inspect(section,page) {
    clear();
    if (modal() && section!=='dialog') return {status:'dialog_open'};
    if (sections[section] && !nav(section)?.hasAttribute('aria-current')) {
      if(busy()) return {status:'busy'};
      nav(section)?.click();
    }
    const areas=roots(section);
    if (!areas.length) return unavailable;
    const nodes=areas.flatMap(root=>Array.from(root.querySelectorAll(controls))).filter(accessible);
    const list=[];
    let size=0;
    const start=page*30;
    for(const el of nodes.slice(start,start+30)) {
      const info=describe(el);
      const ref=crypto.randomUUID();
      const entry={...info,ref};
      size+=new TextEncoder().encode(JSON.stringify(entry)).length+1;
      if (size>120000) return {status:'too_large'};
      list.push(entry);
      refs.set(ref,{el,section,info,expires:Date.now()+120000});
    }
    const summary=areas.flatMap(root=>Array.from(root.querySelectorAll(
      'h2,h3,[role=status],[role=alert],.pill,.kpi,.mediaPicker p,dialog > p,.mediaPicker strong,.fileKinds,.notice,dialog code')))
      .filter(visible).map(el=>clean(el.innerText)).filter(Boolean).slice(0,35);
    return {section,page,summary,controls:list,total:nodes.length,
      next:start+30<nodes.length?page+1:null,dialog:!!modal(),busy:busy()};
  }

  async function execute(name,input,allowed) {
    const t=messages[lang()] || messages.en;
    if (!allowed()) return unavailable;
    if (name==='smartrosary_capabilities') return {
      sections:[...Object.keys(sections),'toolbar','dialog'],keys:!!client.keysChar,touch:!!client.touchChar,
      wifi:!!client.server?.wifi,dialog:!!modal(),busy:busy()
    };
    if (name==='smartrosary_dashboard_action') {
      const entry=refs.get(input.ref);
      clear();
      if (!entry) return {status:'stale'};
      const {el,section,info,expires}=entry;
      const valid=()=>allowed() && (!busy() || section==='dialog') && Date.now()<expires && roots(section).some(r=>r.contains(el)) &&
        accessible(el) && JSON.stringify(describe(el))===JSON.stringify(info);
      if (!valid()) return {status:'stale'};
      const apply=prepare(el,input.value);
      if (!apply) return {status:'invalid_value'};
      el.scrollIntoView({block:'center'});
      const choice=info.options?.find(([key])=>key===input.value);
      const text=[nav(section)?.textContent || section,info.context,info.label,info.effect,info.id,choice?.[1],
        input.value===undefined?'':('→ '+input.value)].filter(Boolean).join('\n');
      // A modal moves focus and would dismiss the history filter popover.
      const approved=el.closest('[popover]') ? confirm('WebMCP · '+t[1]+'\n'+text) : await review(t,text,allowed);
      if (!approved) return {status:'cancelled'};
      if (!valid()) return {status:'stale'};
      try { await apply(); } catch { return {status:'interrupted_do_not_retry'}; }
      return {status:'dispatched',dialog:!!modal()};
    }
    if (name==='smartrosary_remote_key' || name==='smartrosary_remote_touch') {
      if (busy() || modal() || !(input.key?client.keysChar:client.touchChar)) return unavailable;
      if (!await review(t,t[9]+' · '+(input.key || [input.x,input.y,input.endX,input.endY].filter(Number.isInteger).join(', ')),allowed)) return {status:'cancelled'};
      if (!allowed() || busy() || modal()) return unavailable;
      return remote.command(input,allowed);
    }
    const page=input.page ?? 0;
    const label={
      smartrosary_dashboard_view:nav(input.section)?.textContent || input.section,
      smartrosary_list_intentions:input.includeText?t[4]:t[5],
      smartrosary_history:t[6],smartrosary_statistics:t[7],smartrosary_live_view:t[8]
    }[name];
    if (!label) return unavailable;
    if (!confirm('WebMCP · '+t[0]+'\n'+label)) return {status:'cancelled'};
    if (!allowed()) return unavailable;
    switch(name) {
      case 'smartrosary_dashboard_view': return inspect(input.section,page);
      case 'smartrosary_list_intentions': return planner(page,input.includeText) ?? unavailable;
      case 'smartrosary_history': return history(page) ?? unavailable;
      case 'smartrosary_statistics': return statistics() ?? unavailable;
      case 'smartrosary_live_view': return live() ?? unavailable;
    }
  }
  return {execute,clear};
}
