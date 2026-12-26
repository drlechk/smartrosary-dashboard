// Generated from smartrosary-mcp. Run npm run compile to refresh.
// The browser owns tool discovery. Only explicitly paired local clients may request the five tools.
const chromeFlag = 'chrome://flags/#enable-webmcp-testing';
const labels = {
  de: {
    chrome: `Kopiere in Chrome ${chromeFlag} in die Adressleiste. Falls die Option erscheint, wähle „Enabled“, starte Chrome neu und verbinde den Rosenkranz erneut.`,
    guide: 'ChatGPT, Claude und Gemini · Anleitung und Beispielfragen ↗',
    title: 'KI-Zugriff über WebMCP',
    share: 'Zugriff für diese Verbindung erlauben',
    scope: 'Dein Assistent kann Gerätestatus, Gebetszähler und die Anzahl der Gesätze je Geheimnis im laufenden Jahr an seinen KI-Anbieter weitergeben. Nach Bestätigung kann er Pakete hinzufügen oder für ein einzelnes Anliegen Zeitraum und Geheimnis festlegen. Persönliche Texte und Dateien bleiben für diese Werkzeuge gesperrt.',
    plan: "Ein Anliegen über WebMCP planen",
    request: "Auftrag deines Assistenten als JSON",
    review: "Auftrag prüfen",
    verified: "Gespeichert und geprüft.",
    cancelled: "Abgebrochen.",
    failed: "Nicht bestätigt. Prüfe den Auftrag und die Verbindung. Lies den Plan vor einem neuen Versuch erneut ein.",
    off: 'Aus. Die Freigabe endet beim Trennen oder Schließen der Seite.',
    on: 'Aktiv. Schalte den Zugriff hier jederzeit wieder aus.',
    unavailable: 'WebMCP ist in diesem Browser nicht verfügbar. Du brauchst einen kompatiblen Browser mit KI-Assistenten und eine sichere Seite.',
    error: 'WebMCP konnte nicht aktiviert werden. Bitte versuche es erneut.'
  },
  en: {
    chrome: `In Chrome, paste ${chromeFlag} into the address bar. If listed, select Enabled, restart Chrome and reconnect the Rosary.`,
    guide: 'ChatGPT, Claude and Gemini · Guide and example prompts ↗',
    title: 'AI access via WebMCP',
    share: 'Allow access for this connection',
    scope: 'Your assistant may share device status, prayer counts and yearly counts by mystery with its AI provider. After confirmation it can add a package or set dates and a mystery for one intention. These tools cannot read private texts or files.',
    plan: "Schedule an intention via WebMCP",
    request: "Assistant request in JSON",
    review: "Review request",
    verified: "Saved and verified.",
    cancelled: "Cancelled.",
    failed: "Not verified. Check the request and connection. Reload the schedule before trying again.",
    off: 'Off. Access ends when you disconnect or close the page.',
    on: 'On. You can turn access off here at any time.',
    unavailable: 'WebMCP is unavailable here. Use a compatible browser with an AI assistant on a secure page.',
    error: 'Could not enable WebMCP. Please try again.'
  },
  pl: {
    chrome: `W Chrome wklej ${chromeFlag} w pasek adresu. Jeśli opcja jest dostępna, wybierz „Enabled”, uruchom Chrome ponownie i połącz różaniec jeszcze raz.`,
    guide: 'ChatGPT, Claude i Gemini · Instrukcja i przykładowe pytania ↗',
    title: 'Dostęp AI przez WebMCP',
    share: 'Zezwól na dostęp na czas tego połączenia',
    scope: 'Asystent może przekazać dostawcy AI stan urządzenia, liczniki modlitw i roczne wyniki dla każdej tajemnicy. Po potwierdzeniu może dodać pakiet lub ustawić daty i tajemnicę dla jednej intencji. Narzędzia nie odczytują prywatnych tekstów ani plików.',
    plan: "Zaplanuj intencję przez WebMCP",
    request: "Polecenie asystenta w formacie JSON",
    review: "Sprawdź polecenie",
    verified: "Zapisano i sprawdzono.",
    cancelled: "Anulowano.",
    failed: "Brak potwierdzenia. Sprawdź polecenie i połączenie. Przed kolejną próbą odśwież harmonogram.",
    off: 'Wyłączono. Dostęp wygasa po rozłączeniu lub zamknięciu strony.',
    on: 'Włączono. W każdej chwili możesz tu wyłączyć dostęp.',
    unavailable: 'WebMCP jest tu niedostępne. Użyj zgodnej przeglądarki z asystentem AI na bezpiecznej stronie.',
    error: 'Nie udało się włączyć WebMCP. Spróbuj ponownie.'
  },
  fr: {
    chrome: `Dans Chrome, collez ${chromeFlag} dans la barre d’adresse. Si l’option apparaît, choisissez « Enabled », relancez Chrome et reconnectez le chapelet.`,
    guide: 'ChatGPT, Claude et Gemini · Guide et exemples de demandes ↗',
    title: 'Accès de l’IA via WebMCP',
    share: 'Autoriser l’accès pour cette connexion',
    scope: 'L’assistant peut transmettre à son fournisseur d’IA l’état de l’appareil, les compteurs de prières et les totaux annuels par mystère. Après confirmation, il peut ajouter un pack ou fixer les dates et le mystère d’une intention. Les outils ne lisent ni textes privés ni fichiers.',
    plan: "Planifier une intention via WebMCP",
    request: "Demande de l’assistant au format JSON",
    review: "Vérifier la demande",
    verified: "Enregistré et vérifié.",
    cancelled: "Annulé.",
    failed: "Sans confirmation. Vérifiez la demande et la connexion. Actualisez le calendrier avant de réessayer.",
    off: 'Désactivé. L’accès prend fin à la déconnexion ou à la fermeture de la page.',
    on: 'Activé. Vous pouvez couper l’accès ici à tout moment.',
    unavailable: 'WebMCP est indisponible ici. Utilisez un navigateur compatible avec un assistant IA sur une page sécurisée.',
    error: 'Impossible d’activer WebMCP. Veuillez réessayer.'
  },
  es: {
    chrome: `En Chrome, pega ${chromeFlag} en la barra de direcciones. Si aparece la opción, elige «Enabled», reinicia Chrome y vuelve a conectar el rosario.`,
    guide: 'ChatGPT, Claude y Gemini · Guía y ejemplos de preguntas ↗',
    title: 'Acceso de la IA mediante WebMCP',
    share: 'Permitir el acceso durante esta conexión',
    scope: 'El asistente puede compartir el estado del dispositivo, los contadores de oraciones y las cifras anuales por misterio con su proveedor de IA. Tras tu confirmación, puede añadir un paquete o asignar fechas y un misterio a una intención. Las herramientas no leen textos privados ni archivos.',
    plan: "Programar una intención con WebMCP",
    request: "Solicitud del asistente en JSON",
    review: "Revisar solicitud",
    verified: "Guardado y verificado.",
    cancelled: "Cancelado.",
    failed: "Sin confirmar. Comprueba la solicitud y la conexión. Actualiza el calendario antes de volver a intentarlo.",
    off: 'Desactivado. El acceso termina al desconectar o cerrar la página.',
    on: 'Activado. Puedes desactivar el acceso aquí en cualquier momento.',
    unavailable: 'WebMCP no está disponible aquí. Usa un navegador compatible con asistente de IA en una página segura.',
    error: 'No se pudo activar WebMCP. Inténtalo de nuevo.'
  },
  pt: {
    chrome: `No Chrome, cole ${chromeFlag} na barra de endereços. Se a opção aparecer, escolha «Enabled», reinicie o Chrome e volte a ligar o terço.`,
    guide: 'ChatGPT, Claude e Gemini · Guia e exemplos de perguntas ↗',
    title: 'Acesso da IA por WebMCP',
    share: 'Permitir o acesso durante esta ligação',
    scope: 'O assistente pode partilhar o estado do dispositivo, os contadores de orações e os totais anuais por mistério com o fornecedor de IA. Após confirmação, pode adicionar um pacote ou atribuir datas e um mistério a uma intenção. As ferramentas não leem textos privados ou ficheiros.',
    plan: "Agendar uma intenção pelo WebMCP",
    request: "Pedido do assistente em JSON",
    review: "Verificar pedido",
    verified: "Guardado e verificado.",
    cancelled: "Cancelado.",
    failed: "Sem confirmação. Verifique o pedido e a ligação. Atualize o calendário antes de tentar novamente.",
    off: 'Desativado. O acesso termina ao desligar ou fechar a página.',
    on: 'Ativado. Pode desativar o acesso aqui a qualquer momento.',
    unavailable: 'WebMCP indisponível. Use um navegador compatível com assistente de IA numa página segura.',
    error: 'Não foi possível ativar o WebMCP. Tente novamente.'
  }
};

function browserContext() {
  try {
    if (!window.isSecureContext || window.top !== window) return null;
    const context = document.modelContext ?? navigator.modelContext;
    return typeof context?.registerTool === 'function' ? context : null;
  } catch {
    return null;
  }
}

// Explicit projections only. Do not spread settings, statistics or SD replies into results.
export function deviceStatus(settings, transport, battery, sdReady) {
  const hardware = settings?.hardwareId || settings?.hwType || settings?.hardware || settings?.hw;
  const firmware = settings?.fwVersion;
  return {
    hardware: typeof hardware === 'string' && /^esp32[-a-z0-9._]{0,48}$/i.test(hardware) ? hardware : null,
    firmware: typeof firmware === 'string' && /^v?\d+(?:\.\d+){1,3}(?:[-+][\w.-]+)?$/i.test(firmware) ? firmware : null,
    connection: transport === 'usb' ? 'usb' : 'bluetooth',
    batteryPercent: Number.isInteger(battery) && battery >= 0 && battery <= 100 ? battery : null,
    sdReady: typeof sdReady === 'boolean' ? sdReady : null
  };
}

export function prayerCounts(totals) {
  const result = {};
  for (const key of ['beads', 'decades', 'rosaries', 'chaplets', 'peaceRosaries']) {
    const value = totals?.[key];
    result[key] = Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  return result;
}

const scheduleName = 'smartrosary_schedule_intention';
const mysteries = ['joyful', 'luminous', 'sorrowful', 'glorious'];
const dateRule = { type: 'string', pattern: '^20[2-9][0-9]-[0-9]{2}-[0-9]{2}$' };
const fields = {
  title: { type: 'string', minLength: 1, maxLength: 128, description: 'Full title supplied by the user' },
  slot: { type: 'integer', minimum: 1, maximum: 32, description: 'Optional one-based planner number to disambiguate duplicate titles' },
  startDate: dateRule, endDate: dateRule,
  mystery: { type: 'string', enum: mysteries },
  part: { type: 'integer', minimum: 1, maximum: 5 }
};
const scheduleSchema = {
  properties: fields, required: ['title', 'startDate', 'endDate', 'mystery', 'part']
};

export function scheduleInput(args) {
  function day(text) {
    if (typeof text !== 'string' || !new RegExp(dateRule.pattern).test(text)) return null;
    const ms = Date.parse(text + 'T00:00:00Z');
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === text ? ms / 1000 : null;
  }
  if (!args || typeof args !== 'object' || Array.isArray(args) ||
      !scheduleSchema.required.every(k => Object.hasOwn(args,k)) ||
      Object.keys(args).some(k => !Object.hasOwn(fields,k))) throw Error('Invalid schedule');
  const {title,slot,startDate,endDate,mystery,part} = args;
  const start = day(startDate), last = day(endDate);
  if (typeof title !== 'string' || !title.trim() || title.length > 128 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(title) ||
      ('slot' in args && (!Number.isInteger(slot) || slot < 1 || slot > 32)) ||
      !start || !last || start > last || !mysteries.includes(mystery) ||
      !Number.isInteger(part) || part < 1 || part > 5) throw Error('Invalid schedule');
  return { title, slot, start, end: last + 86399, set: mysteries.indexOf(mystery) + 1, part };
}

const packageSchema = {
  properties: { packageId: { type: 'string', description: 'Exact ID returned by smartrosary_list_intention_packages' } },
  required: ['packageId']
};

const definitions = [
  ['smartrosary_device_status',
    'Read the connected Smart Rosary model, firmware, connection, battery and SD readiness from the Dashboard. Null means unavailable.'],
  ['smartrosary_prayer_counts',
    'Read cumulative counts and yearToDate decades from available dated history. Each group has a total and five part counts in order I–V. Null means no usable data. Do not infer missing history.'],
  ['smartrosary_list_intention_packages',
    'List bundled intention packages by ID, label, language, count and optional YYYY-MM months. Never substitute a different year, publisher or language.'],
  ['smartrosary_install_intention_package',
    'Only on explicit request, ask the user to confirm appending one listed package. Existing slots are retained. The user chooses whether to import calendar months. The Rosary restarts. Verify after reconnecting. Never retry automatically.', packageSchema],
  ['smartrosary_schedule_intention',
    'Only on explicit request, schedule one existing intention by its user-supplied title and optional planner number. Use YYYY-MM-DD dates inclusive in UTC, a mystery group and part 1–5. Requires confirmation. Never guess a title, probe the list or retry automatically. Does not change automatic selection or visibility.', scheduleSchema],
];
export const browserTools = definitions.map(([name,description,schema]) => ({
  name, description,
  inputSchema:{type:'object', additionalProperties:false, ...(schema ?? {properties:{}})},
  annotations:{readOnlyHint:!schema, consequentialHint:!!schema}
}));

export function validateRequest(name,args) {
  const definition=definitions.find(([id])=>id===name);
  if (!definition || !args || typeof args!=='object' || Array.isArray(args)) throw Error('Invalid request');
  const schema=definition[2];
  if (schema===scheduleSchema) return scheduleInput(args);
  if (schema===packageSchema) {
    if (Object.keys(args).length!==1 || !Object.hasOwn(args,'packageId') ||
        typeof args.packageId!=='string' || !args.packageId || args.packageId.length>256) throw Error('Expected only packageId');
    return args.packageId;
  }
  if (Object.keys(args).length) throw Error('This tool takes no arguments');
}

// An optional loopback client for a separately started desktop MCP process.
// No endpoint is contacted until the user supplies a fresh code and clicks Connect.
const pairingText = {
  de:['Lokale MCP-Brücke','Nur deinen eigenen Einmalcode aus Codex eingeben','Verbinden','Trennen','Verbunden','Verbindung fehlgeschlagen oder beendet. Fordere einen neuen Code an.'],
  en:['Local MCP bridge','Only enter your own one-time code from Codex','Connect','Disconnect','Connected','Connection failed or closed. Request a new code.'],
  pl:['Lokalny most MCP','Wpisz tylko swój kod jednorazowy z Codex','Połącz','Rozłącz','Połączono','Brak połączenia. Poproś o nowy kod.'],
  fr:['Passerelle MCP locale','Saisissez uniquement votre propre code de Codex','Connecter','Déconnecter','Connecté','Connexion impossible ou interrompue. Demandez un nouveau code.'],
  es:['Puente MCP local','Introduce solo tu propio código de Codex','Conectar','Desconectar','Conectado','Conexión fallida o cerrada. Solicita un nuevo código.'],
  pt:['Ponte MCP local','Introduz apenas o teu próprio código do Codex','Ligar','Desligar','Ligado','Falha ou fim da ligação. Pede um novo código.']
};
function localBridge(panel,context,lang,active) {
  const section=document.createElement('details');
  section.id='webmcpBridge';
  const summary=document.createElement('summary');
  const label=document.createElement('label');
  const code=document.createElement('input');
  code.type='password';
  code.autocomplete='off';
  code.placeholder='12345-12345678';
  code.maxLength=14;
  code.spellcheck=false;
  const button=document.createElement('button');
  button.type='button';
  const status=document.createElement('span');
  status.setAttribute('role','status');
  section.append(summary,label,code,button,status);
  code.id=label.htmlFor='webmcpCode';
  panel.after(section);
  let socket=null;
  let paired=false;
  let failed=false;
  function render() {
    const text=Object.hasOwn(pairingText,lang())?pairingText[lang()]:pairingText.en;
    section.hidden=panel.hidden || location.origin!=='https://drlechk.github.io' ||
      !/^\/smartrosary-dashboard\/(?:index\.html)?$/.test(location.pathname);
    summary.textContent=text[0];
    label.textContent=text[1];
    code.hidden=label.hidden=!!socket;
    button.textContent=socket?text[3]:text[2];
    status.textContent=paired?text[4]:failed?text[5]:socket?'…':'';
  }
  function stop(error=false) {
    const old=socket;
    socket=null;
    paired=false;
    failed=error;
    code.value='';
    old?.close();
    if (!error) section.open=false;
    render();
  }
  button.addEventListener('click',event=>{
    if (!event.isTrusted || section.hidden || !active()) return;
    if (socket) return stop();
    const match=/^([1-9]\d{3,4})-(\d{8})$/.exec(code.value);
    code.value='';
    if (!match || +match[1]<1024 || +match[1]>65535) return stop(true);
    let ws;
    try { ws=new WebSocket('ws://127.0.0.1:'+match[1]+'/smartrosary'); }
    catch { return stop(true); }
    socket=ws;
    failed=false;
    render();
    let busy=false;
    const valid=()=>ws===socket && active() && ws.readyState===WebSocket.OPEN;
    const timer=setTimeout(()=>{if (ws===socket && !paired)stop(true);},20000);
    ws.onopen=()=>{if(valid())ws.send(JSON.stringify({pin:match[2]}));};
    ws.onclose=ws.onerror=()=>{clearTimeout(timer);if(ws===socket)stop(true);};
    ws.onmessage=async event=>{
      if (!valid()) return;
      let request;
      try { request=JSON.parse(event.data); } catch { return stop(true); }
      if (!paired && request?.paired===true) {
        clearTimeout(timer);
        paired=true;
        return render();
      }
      if (!paired || busy || typeof request?.id!=='string') return stop(true);
      busy=true;
      const {id,name,args}=request;
      try {
        validateRequest(name,args);
        const tools=await context.getTools();
        const matches=tools.filter(tool=>tool.name===name && (tool.source??tool.window)===window &&
          tool.origin===location.origin);
        if (!valid() || matches.length!==1) throw Error();
        const raw=await context.executeTool(matches[0],args);
        const value=typeof raw==='string'?JSON.parse(raw):raw;
        if(valid())ws.send(JSON.stringify({id,ok:true,value}));
      } catch {
        if(valid())ws.send(JSON.stringify({id,ok:false}));
      } finally {busy=false;}
    };
  });
  return {render,stop};
}

export function initWebMCP({ lang, status, counts, packages, install, schedule }) {
  const toggle = document.getElementById('webmcpAccess');
  const context = browserContext();
  const panel = document.getElementById('webmcpPlan');
  const input = document.getElementById('webmcpRequest');
  const review = document.getElementById('webmcpReview');
  const result = document.getElementById('webmcpResult');
  let connected = null;
  let grant = null;
  let state = 'off';
  const bridge=localBridge(panel,context,lang,()=>state==='on' && !!grant && connected?.());

  function render() {
    const locale = Object.hasOwn(labels, lang()) ? lang() : 'en';
    const t = labels[locale];
    const guide = document.getElementById('webmcp-guide');
    guide.textContent = t.guide;
    guide.href = 'https://drlechk.github.io/smartrosary-howto/howto/dashboard-' + locale + '.html#webmcp';
    for (const key of ['title', 'scope', 'share']) {
      document.getElementById('webmcp-' + key).textContent = t[key];
    }
    panel.hidden = state !== 'on' || !context?.getTools || !context?.executeTool;
    bridge.render();
    panel.querySelector('summary').textContent = t.plan;
    panel.querySelector('label').textContent = t.request;
    review.textContent = t.review;
    toggle.checked = !!grant;
    toggle.disabled = !context || !connected?.();
    const statusText = document.getElementById('webmcp-state');
    statusText.textContent = !context ? t.unavailable : state === 'pending' ? 'WebMCP…' : t[state];
    if (!context && window.isSecureContext && window.top === window) {
      statusText.append(' ' + t.chrome);
    }
  }

  function revoke(next = 'off') {
    const previous = grant;
    grant = null;
    state = next;
    previous?.abort();
    bridge.stop();
    panel.open = false;
    input.value = '';
    result.textContent = '';
    review.disabled = false;
    render();
  }

  async function enable() {
    const controller = new AbortController();
    grant = controller;
    state = 'pending';
    render();
    const { signal } = controller;
    const handlers = {smartrosary_device_status:status, smartrosary_prayer_counts:counts,
      smartrosary_list_intention_packages:packages, smartrosary_install_intention_package:install,
      [scheduleName]:schedule};
    async function register(tool) {
      const run=handlers[tool.name];
      return context.registerTool({
        ...tool,
        async execute(args = {}, options = {}) {
          const allowed = () => !signal.aborted && !options?.signal?.aborted && state === 'on' &&
            grant === controller && connected?.();
          if (!allowed()) throw new Error('Access revoked');
          const input=validateRequest(tool.name,args);
          if (!tool.annotations.readOnlyHint) return run(input,allowed);
          const result = await run();
          if (!allowed()) throw new Error('Access revoked');
          return result;
        }
      }, { signal });
    }
    try {
      await Promise.all(browserTools.map(register));
      if (signal.aborted) return;
      if (!connected?.()) return revoke();
      state = 'on';
      render();
    } catch {
      if (!signal.aborted) revoke('error');
    }
  }

  // For assistants that supply JSON but cannot invoke tools in this tab.
  // Use only the browser's own WebMCP tool for this document. Never dispatch
  // arbitrary tool names, forward requests to frames or replay a write.
  review.addEventListener('click', async event => {
    const current = grant;
    if (!event.isTrusted || !current || panel.hidden || review.disabled) return;
    review.disabled = true;
    result.textContent = '';
    let outcome = 'failed';
    try {
      const args = JSON.parse(input.value);
      scheduleInput(args);
      const tools = await context.getTools();
      const matches = tools.filter(tool => tool.name === scheduleName &&
        (tool.source ?? tool.window) === window && tool.origin === location.origin);
      if (current !== grant || state !== 'on' || !connected?.() || matches.length !== 1) return;
      const response = await context.executeTool(matches[0], args);
      const value = typeof response === 'string' ? JSON.parse(response) : response;
      if (value?.status === 'verified' || value?.status === 'cancelled') outcome = value.status;
    } catch {
      // Invalid JSON and private device errors are never echoed into the page.
    } finally {
      if (current === grant) {
        result.textContent = (labels[lang()] || labels.en)[outcome];
        if (outcome === 'verified') input.value = '';
        review.disabled = false;
      }
    }
  });

  // A scripted click can produce a trusted checkbox change. Reject it before the default action.
  toggle.addEventListener('click', event => {
    if (!event.isTrusted && toggle.checked) event.preventDefault();
  });
  toggle.addEventListener('change', event => {
    if (!toggle.checked) return revoke();
    if (!event.isTrusted || grant || !context || !connected?.()) return render();
    void enable();
  });
  window.addEventListener('pagehide', () => revoke());
  window.addEventListener('pageshow', render);
  render();
  return {
    render,
    connect(isCurrent) { connected = isCurrent; revoke(); },
    disconnect() { connected = null; revoke(); }
  };
}
