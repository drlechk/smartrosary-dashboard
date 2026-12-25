// The browser owns tool discovery. Never open a socket or pass the device client to an agent.
const chromeFlag = 'chrome://flags/#enable-webmcp-testing';
const labels = {
  de: {
    chrome: `Kopiere in Chrome ${chromeFlag} in die Adressleiste. Falls die Option erscheint, wähle „Enabled“, starte Chrome neu und verbinde den Rosenkranz erneut.`,
    guide: 'ChatGPT, Claude und Gemini · Anleitung und Beispielfragen ↗',
    title: 'KI-Zugriff über WebMCP',
    share: 'Zugriff für diese Verbindung erlauben',
    scope: 'Dein Assistent kann Gerätestatus, Gebetszähler und die Anzahl der Gesätze je Geheimnis im laufenden Jahr an seinen KI-Anbieter weitergeben. Er kann Pakete vorschlagen. Erst deine Bestätigung ersetzt die gesamte Anliegenliste. Persönliche Texte und Dateien bleiben für diese Werkzeuge gesperrt.',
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
    scope: 'Your assistant may share device status, prayer counts and yearly counts by mystery with its AI provider. It can suggest packages. Replacing the entire intention list requires your confirmation. These tools cannot read private texts or files.',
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
    scope: 'Asystent może przekazać dostawcy AI stan urządzenia, liczniki modlitw i roczne wyniki dla każdej tajemnicy. Może zaproponować pakiet. Zastąpienie całej listy intencji wymaga Twojego potwierdzenia. Narzędzia nie odczytują prywatnych tekstów ani plików.',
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
    scope: 'L’assistant peut transmettre à son fournisseur d’IA l’état de l’appareil, les compteurs de prières et les totaux annuels par mystère. Il peut proposer des packs. Vous devez confirmer le remplacement de toute la liste des intentions. Les outils ne lisent ni textes privés ni fichiers.',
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
    scope: 'El asistente puede compartir el estado del dispositivo, los contadores de oraciones y las cifras anuales por misterio con su proveedor de IA. Puede proponer paquetes. Reemplazar toda la lista de intenciones requiere tu confirmación. Las herramientas no leen textos privados ni archivos.',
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
    scope: 'O assistente pode partilhar o estado do dispositivo, os contadores de orações e os totais anuais por mistério com o fornecedor de IA. Pode sugerir pacotes. A substituição da lista completa de intenções exige a sua confirmação. As ferramentas não leem textos privados ou ficheiros.',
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

export function initWebMCP({ lang, status, counts, packages, install }) {
  const toggle = document.getElementById('webmcpAccess');
  const context = browserContext();
  let connected = null;
  let grant = null;
  let state = 'off';

  function render() {
    const locale = Object.hasOwn(labels, lang()) ? lang() : 'en';
    const t = labels[locale];
    const guide = document.getElementById('webmcp-guide');
    guide.textContent = t.guide;
    guide.href = 'https://drlechk.github.io/smartrosary-howto/howto/dashboard-' + locale + '.html#webmcp';
    for (const key of ['title', 'scope', 'share']) {
      document.getElementById('webmcp-' + key).textContent = t[key];
    }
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
    render();
  }

  async function enable() {
    const controller = new AbortController();
    grant = controller;
    state = 'pending';
    render();
    const { signal } = controller;
    async function register(name, description, run, writes = false) {
      return context.registerTool({
        name, description,
        inputSchema: {
          type: 'object', additionalProperties: false,
          ...(writes ? {
            properties: { packageId: { type: 'string', description: 'Exact ID returned by smartrosary_list_intention_packages' } },
            required: ['packageId']
          } : { properties: {} })
        },
        annotations: { readOnlyHint: !writes, consequentialHint: writes },
        async execute(args = {}, options = {}) {
          const allowed = () => !signal.aborted && !options?.signal?.aborted && state === 'on' &&
            grant === controller && connected?.();
          if (!allowed()) throw new Error('Access revoked');
          if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid arguments');
          if (writes) {
            if (Object.keys(args).length !== 1 || !Object.hasOwn(args, 'packageId') ||
                typeof args.packageId !== 'string' || !args.packageId) throw new Error('Expected only packageId');
            return run(args.packageId, allowed);
          }
          if (Object.keys(args).length) throw new Error('This tool takes no arguments');
          const result = await run();
          if (!allowed()) throw new Error('Access revoked');
          return result;
        }
      }, { signal });
    }
    try {
      await Promise.all([
        register('smartrosary_device_status',
          'Read the connected Smart Rosary model, firmware, connection, battery and SD readiness from the Dashboard. Null means unavailable.', status),
        register('smartrosary_prayer_counts',
          'Read cumulative counts and yearToDate decades from available dated history. Each group has a total and five part counts in order I–V. Null means no usable data. Do not infer missing history.', counts),
        register('smartrosary_list_intention_packages',
          'List bundled intention packages by ID, label, language and count. Never substitute a different year, publisher or language.', packages),
        register('smartrosary_install_intention_package',
          'Only on explicit request, ask the user to confirm replacing ALL intentions with one listed package. Dates stay with slots. The Rosary restarts. Verify after reconnecting. Never retry automatically.', install, true)
      ]);
      if (signal.aborted) return;
      if (!connected?.()) return revoke();
      state = 'on';
      render();
    } catch {
      if (!signal.aborted) revoke('error');
    }
  }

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
