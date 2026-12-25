// The browser owns tool discovery. Never open a socket or pass the device client to an agent.
const labels = {
  de: {
    guide: 'ChatGPT, Claude und Gemini · Anleitung und Beispielfragen ↗',
    title: 'KI-Zugriff über WebMCP',
    share: 'Lesezugriff für diese Verbindung erlauben',
    scope: 'Dein Browser-Assistent kann Gerätestatus und Gebetszähler lesen und an seinen KI-Anbieter weitergeben. Über WebMCP kann er weder Intentionen noch Dateien lesen oder Änderungen vornehmen.',
    off: 'Aus. Die Freigabe endet beim Trennen oder Schließen der Seite.',
    on: 'Aktiv. Schalte den Zugriff hier jederzeit wieder aus.',
    unavailable: 'WebMCP ist in diesem Browser nicht verfügbar. Du brauchst einen kompatiblen Browser mit KI-Assistenten und eine sichere Seite.',
    error: 'WebMCP konnte nicht aktiviert werden. Bitte versuche es erneut.'
  },
  en: {
    guide: 'ChatGPT, Claude and Gemini · Guide and example prompts ↗',
    title: 'AI access via WebMCP',
    share: 'Allow read access for this connection',
    scope: 'Your browser assistant can read device status and prayer counts and share them with its AI provider. These tools cannot read intentions or files or make changes.',
    off: 'Off. Access ends when you disconnect or close the page.',
    on: 'On. You can turn access off here at any time.',
    unavailable: 'WebMCP is unavailable here. Use a compatible browser with an AI assistant on a secure page.',
    error: 'Could not enable WebMCP. Please try again.'
  },
  pl: {
    guide: 'ChatGPT, Claude i Gemini · Instrukcja i przykładowe pytania ↗',
    title: 'Dostęp AI przez WebMCP',
    share: 'Zezwól na odczyt na czas tego połączenia',
    scope: 'Asystent przeglądarki może odczytać stan urządzenia i liczniki modlitw oraz przekazać je dostawcy AI. Narzędzia WebMCP nie odczytują intencji ani plików i nie pozwalają na zmiany.',
    off: 'Wyłączono. Dostęp wygasa po rozłączeniu lub zamknięciu strony.',
    on: 'Włączono. W każdej chwili możesz tu wyłączyć dostęp.',
    unavailable: 'WebMCP jest tu niedostępne. Użyj zgodnej przeglądarki z asystentem AI na bezpiecznej stronie.',
    error: 'Nie udało się włączyć WebMCP. Spróbuj ponownie.'
  },
  fr: {
    guide: 'ChatGPT, Claude et Gemini · Guide et exemples de demandes ↗',
    title: 'Accès de l’IA via WebMCP',
    share: 'Autoriser la lecture pour cette connexion',
    scope: 'L’assistant du navigateur peut lire l’état de l’appareil et les compteurs de prières et les transmettre à son fournisseur d’IA. Ces outils ne permettent ni de lire les intentions ou les fichiers ni de faire des modifications.',
    off: 'Désactivé. L’accès prend fin à la déconnexion ou à la fermeture de la page.',
    on: 'Activé. Vous pouvez couper l’accès ici à tout moment.',
    unavailable: 'WebMCP est indisponible ici. Utilisez un navigateur compatible avec un assistant IA sur une page sécurisée.',
    error: 'Impossible d’activer WebMCP. Veuillez réessayer.'
  },
  es: {
    guide: 'ChatGPT, Claude y Gemini · Guía y ejemplos de preguntas ↗',
    title: 'Acceso de la IA mediante WebMCP',
    share: 'Permitir la lectura durante esta conexión',
    scope: 'El asistente del navegador puede leer el estado del dispositivo y los contadores de oraciones y compartirlos con su proveedor de IA. Estas herramientas no permiten leer intenciones ni archivos ni hacer cambios.',
    off: 'Desactivado. El acceso termina al desconectar o cerrar la página.',
    on: 'Activado. Puedes desactivar el acceso aquí en cualquier momento.',
    unavailable: 'WebMCP no está disponible aquí. Usa un navegador compatible con asistente de IA en una página segura.',
    error: 'No se pudo activar WebMCP. Inténtalo de nuevo.'
  },
  pt: {
    guide: 'ChatGPT, Claude e Gemini · Guia e exemplos de perguntas ↗',
    title: 'Acesso da IA por WebMCP',
    share: 'Permitir a leitura durante esta ligação',
    scope: 'O assistente do navegador pode ler o estado do dispositivo e os contadores de orações e partilhá-los com o fornecedor de IA. Estas ferramentas não permitem ler intenções ou ficheiros nem fazer alterações.',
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

export function initWebMCP({ lang, status, counts }) {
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
    document.getElementById('webmcp-state').textContent = !context ? t.unavailable : state === 'pending' ? 'WebMCP…' : t[state];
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
    async function register(name, description, read) {
      return context.registerTool({
        name, description,
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true },
        async execute(args = {}, options = {}) {
          if (signal.aborted || options?.signal?.aborted || state !== 'on' ||
              grant !== controller || !connected?.()) throw new Error('Access revoked');
          if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length)
            throw new Error('This tool takes no arguments');
          return read();
        }
      }, { signal });
    }
    try {
      await Promise.all([
        register('smartrosary_device_status',
          'Read the connected Smart Rosary model, firmware, connection, battery and SD readiness from the Dashboard. Null means unavailable.', status),
        register('smartrosary_prayer_counts',
          'Read cumulative prayer counts from the last Dashboard sync. Null means unavailable. No individual prayers or intentions.', counts)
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
