// Generated from src/history-editor.ts. Run npm run compile after editing.

// src/history-upload.ts
function initHistoryConfirmation(dialog, actions) {
  const title = dialog.querySelector("#heUploadTitle");
  const warning = dialog.querySelector("#heUploadWarning");
  const save = dialog.querySelector("#heBackup");
  const cancel = dialog.querySelector("#heAbortUpload");
  const confirmButton = dialog.querySelector("#heConfirmUpload");
  const status = dialog.querySelector("#heBackupStatus");
  let operation = "upload";
  let version = 0;
  let backup = null;
  let reading = false;
  let requested = false;
  let message = "";
  let tr = (key) => key;
  function render() {
    const clearing = operation === "clear";
    title.textContent = tr(clearing ? "Delete device history?" : "Replace device history?");
    warning.textContent = tr(clearing ? "All entries on your Smart Rosary will be permanently deleted, including hidden ones. We recommend saving a backup first." : "Uploading replaces all entries on your Smart Rosary. You can save the current device history first.");
    status.textContent = tr(message);
    save.disabled = reading || !backup?.size;
    confirmButton.disabled = reading || clearing && backup?.size === 0;
    if (clearing) {
      confirmButton.textContent = tr(requested || backup?.size === 0 ? "Delete all entries" : "Delete without backup");
    } else {
      confirmButton.textContent = tr(requested || backup?.size === 0 ? "Upload now" : "Upload without backup");
    }
  }
  function close() {
    version++;
    backup = null;
    dialog.close();
  }
  async function open(action) {
    if (dialog.open) return;
    operation = action;
    dialog.dataset.operation = action;
    const current = ++version;
    backup = null;
    requested = false;
    reading = true;
    message = "Reading device history\u2026";
    render();
    dialog.showModal();
    try {
      const file = await actions.readDevice();
      if (current !== version || !dialog.open) return;
      backup = file;
      message = file.size ? "" : "The device history is empty.";
    } catch {
      if (current !== version || !dialog.open) return;
      message = "Cannot read the device history. Cancel and try again to make a backup.";
    }
    reading = false;
    render();
  }
  cancel.onclick = close;
  dialog.oncancel = close;
  save.onclick = () => {
    if (!dialog.open || !backup?.size || reading) return;
    const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
    try {
      requested = actions.download(backup, "history-backup-" + stamp + ".bin");
    } catch {
      requested = false;
    }
    message = !requested ? "Could not start the download." : operation === "clear" ? "Check that the backup was saved before deleting." : "Check that the backup was saved before uploading.";
    render();
  };
  confirmButton.onclick = () => {
    if (!dialog.open || confirmButton.disabled) return;
    close();
    actions.confirm(operation);
  };
  return { open, close, translate(fn) {
    tr = fn;
    render();
  } };
}

// src/history-colors.ts
var plotShades = {
  none: ["#c5ced8", "#adbaca", "#91a2b6", "#74899f", "#596e85"],
  joyful: ["#b2d8fa", "#88bded", "#609fdb", "#417fbd", "#305f96"],
  sorrowful: ["#f5c2c2", "#ec9f9e", "#d8797d", "#bc5864", "#994251"],
  glorious: ["#acdfcb", "#84c8ac", "#5aaf90", "#398e76", "#266d60"],
  luminous: ["#f9e7ac", "#f4d683", "#eac05b", "#d6a13d", "#b57d2e"]
};
var shades = {
  ...plotShades,
  chaplet: "#ae8065",
  peace: "#ffffff",
  peaceBorder: "#99adc1"
};
var byKind = [
  shades.none,
  shades.joyful,
  shades.luminous,
  shades.sorrowful,
  shades.glorious
];
function colorFor(kind, part) {
  if (kind === 6) return shades.peace;
  if (kind === 5) return shades.chaplet;
  const index = Math.min(5, Math.max(1, part)) - 1;
  return byKind[kind]?.[index] ?? "#666";
}
var other = ["#d9b3ff", "#c180ff", "#b266ff", "#8f4ee6", "#6e38c9"];
function entryColor(kind, part) {
  if (kind === 5 || kind === 6) return colorFor(kind, part);
  const palette = kind === 7 ? other : byKind[kind] ?? shades.none;
  if (part > 0) return palette[Math.min(part, 5) - 1];
  const rgb = palette[4].slice(1).replace(/../g, (channel) => Math.round(parseInt(channel, 16) * 0.55).toString(16).padStart(2, "0"));
  return `#${rgb}`;
}

// src/history-records.ts
function dated(row) {
  return !row.noDate && row.ts >= 1577836800 && row.ts < 4102444800;
}
function decodeHistory(bytes) {
  if (bytes.length % 5) throw Error("Expected complete five-byte history records.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rows = [];
  for (let i = 0; i < bytes.length; i += 5) {
    const flags = view.getUint8(i + 4);
    rows.push({
      ts: view.getUint32(i, true),
      pk: flags >> 5,
      dec: flags >> 2 & 7,
      intent: !!(flags & 1),
      noDate: !!(flags & 2)
    });
  }
  return rows;
}
function encodeHistory(rows) {
  const bytes = new Uint8Array(rows.length * 5);
  const view = new DataView(bytes.buffer);
  rows.forEach(({ ts, pk, dec, intent, noDate }, i) => {
    view.setUint32(i * 5, ts, true);
    bytes[i * 5 + 4] = pk << 5 | dec << 2 | Number(noDate) << 1 | Number(intent);
  });
  return bytes;
}
function localTime(row) {
  if (!dated(row)) return "";
  const d = new Date(row.ts * 1e3);
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19);
}
function withTime(row, value) {
  if (value.length === 16) value += ":00";
  if (value === localTime(row)) return row;
  const result = { ...row, ts: Date.parse(value) / 1e3, noDate: false };
  if (!dated(result) || localTime(result) !== value) throw Error("Choose a valid date between 2020 and 2099.");
  return result;
}
var clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  second: "2-digit"
});
function deviceWall(date) {
  const t = Object.fromEntries(clock.formatToParts(date).map((p) => [p.type, Number(p.value)]));
  return new Date(Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second));
}
function sortedIndices(rows, field, descending, indices) {
  const value = (r) => field === "ts" && !dated(r) ? -1 : Number(r[field]);
  const order = indices ? [...indices] : rows.map((_, i) => i);
  return order.sort((a, b) => (value(rows[a]) - value(rows[b])) * (descending ? -1 : 1));
}
function newPrayer(row, full) {
  if (row.pk === 5 || row.pk === 6) return [{ ...row, dec: 0 }];
  if (full && row.pk >= 1 && row.pk <= 4) return [1, 2, 3, 4, 5].map((dec) => ({ ...row, dec }));
  if (row.dec < 1 || row.dec > 5) throw Error("Invalid part");
  return [row];
}

// src/history-filters.ts
var codes = [0, 1, 2, 3, 4, 5, 6, 7];
function allHistory() {
  return { kinds: [...codes], parts: [...codes], intents: [true, false], period: "all", from: "", to: "" };
}
function localDay(now, shift = 0) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + shift);
}
function dateValue(day) {
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}
function filteredIndices(rows, filter, now = /* @__PURE__ */ new Date()) {
  const { kinds, parts: parts2, intents, period, from, to } = filter;
  const days = period === "today" ? 1 : period === "last7" ? 7 : period === "last30" ? 30 : 0;
  let start = -Infinity, end = Infinity;
  if (days) {
    start = localDay(now, 1 - days).getTime() / 1e3;
    end = localDay(now, 1).getTime() / 1e3;
  } else if (period === "custom") {
    start = Date.parse(from + "T00:00:00") / 1e3;
    end = localDay(/* @__PURE__ */ new Date(to + "T00:00:00"), 1).getTime() / 1e3;
    if (!(start < end)) return [];
  }
  const visible = [];
  rows.forEach((row, index) => {
    if (!kinds.includes(row.pk) || !parts2.includes(row.dec) || !intents.includes(row.intent)) return;
    if (period === "undated" && dated(row)) return;
    if (period !== "all" && period !== "undated" && (!dated(row) || row.ts < start || row.ts >= end)) return;
    visible.push(index);
  });
  return visible;
}
function anchorMenu(trigger, menu) {
  trigger.popoverTargetElement = menu;
  function place() {
    const rect = trigger.getBoundingClientRect();
    const above = rect.top - 76;
    const below = window.innerHeight - rect.bottom - 12;
    const up = below < menu.scrollHeight && above > below;
    menu.style.maxHeight = Math.max(100, up ? above : below) + "px";
    menu.style.left = Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - menu.offsetWidth - 8)) + "px";
    menu.style.top = (up ? rect.top - menu.offsetHeight - 4 : rect.bottom + 4) + "px";
  }
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") {
      requestAnimationFrame(place);
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place);
    } else {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    }
  });
  menu.addEventListener("focusout", (event) => {
    if (event.relatedTarget instanceof Node && !menu.contains(event.relatedTarget) && event.relatedTarget !== trigger) {
      menu.hidePopover();
    }
  });
}
function initHistoryFilters(prayers2, parts2, changed) {
  const el = (id) => document.getElementById("he" + id);
  const period = el("Period");
  const from = el("From");
  const to = el("To");
  let filter = allHistory();
  let tr = (key) => key;
  function selector(id, title, names, options, get, set) {
    const button = el(id);
    const menu = el(id + "Menu");
    const label = document.createElement("span");
    const count = document.createElement("span");
    button.append(label, count);
    anchorMenu(button, menu);
    const switches = ["All", ...names].map((name, i) => {
      const row = document.createElement("label");
      const text = document.createElement("span");
      text.dataset.he = name;
      const input = document.createElement("input");
      input.type = "checkbox";
      input.role = "switch";
      input.onchange = () => {
        set(i === 0 ? input.checked ? [...options] : [] : options.filter((_, k) => switches[k + 1].checked));
        changed();
      };
      if (id === "Kinds" && i) {
        const dot = document.createElement("i");
        dot.style.backgroundColor = entryColor(i - 1, 3);
        row.append(dot);
      }
      row.append(text, input);
      menu.append(row);
      return input;
    });
    return () => {
      const selected = get();
      const all = selected.length === options.length;
      switches[0].checked = all;
      options.forEach((v, i) => switches[i + 1].checked = selected.includes(v));
      button.classList.toggle("he-selected", !all);
      const singleIntent = id === "Intents" && selected.length === 1;
      label.textContent = tr(singleIntent ? names[options.indexOf(selected[0])] : title);
      count.textContent = all || singleIntent ? "" : selected.length + "/" + options.length;
      button.title = all ? tr("All") : names.filter((_, i) => switches[i + 1].checked).map(tr).join(", ") || tr("No matching entries");
      return !all;
    };
  }
  const selectors = [
    selector("Kinds", "Prayer types", prayers2, codes, () => filter.kinds, (v) => filter.kinds = v),
    selector("Parts", "Parts", parts2, codes, () => filter.parts, (v) => filter.parts = v),
    selector("Intents", "Intention", ["With intention", "Without intention"], [true, false], () => filter.intents, (v) => filter.intents = v)
  ];
  period.onchange = () => {
    filter.period = period.value;
    if (filter.period === "custom" && !filter.from && !filter.to) {
      const now = /* @__PURE__ */ new Date();
      filter.from = from.value = dateValue(localDay(now, -6));
      filter.to = to.value = dateValue(now);
    }
    changed();
  };
  from.onchange = to.onchange = () => {
    filter.from = from.value;
    filter.to = to.value;
    changed();
  };
  el("ResetFilters").onclick = () => {
    filter = allHistory();
    period.value = filter.period;
    from.value = to.value = "";
    changed();
  };
  return {
    translate(fn) {
      tr = fn;
    },
    project(rows) {
      const visible = filteredIndices(rows, filter);
      const active = selectors.map((update) => update()).some(Boolean) || filter.period !== "all";
      const custom = filter.period === "custom";
      const invalid = custom && (!from.value || !to.value || from.value > to.value);
      period.classList.toggle("he-selected", filter.period !== "all");
      el("DateFields").hidden = !custom;
      el("RangeError").hidden = !invalid;
      el("FilterNote").hidden = !active;
      el("ResetFilters").hidden = !active;
      el("NoMatches").hidden = !rows.length || !!visible.length || invalid;
      return { visible, active };
    }
  };
}

// src/theme.ts
var modes = {
  en: ["Light mode", "Dark mode"],
  pl: ["Tryb jasny", "Tryb ciemny"],
  de: ["Heller Modus", "Dunkler Modus"],
  fr: ["Mode clair", "Mode sombre"],
  es: ["Modo claro", "Modo oscuro"],
  pt: ["Modo claro", "Modo escuro"],
  it: ["Modalit\xE0 chiara", "Modalit\xE0 scura"],
  la: ["Modus clarus", "Modus obscurus"]
};
function locale() {
  const language = document.documentElement.lang.split("-")[0] ?? "";
  return Object.hasOwn(modes, language) ? language : "en";
}
function translated(render) {
  render(locale());
  new MutationObserver(() => render(locale())).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["lang"]
  });
}

// src/history-messages.ts
var languages = ["de", "pl", "fr", "es", "pt"];
var messages = {
  "Add prayer": ["Gebet nachtragen", "Dodaj modlitw\u0119", "Ajouter une pri\xE8re", "A\xF1adir oraci\xF3n", "Adicionar ora\xE7\xE3o"],
  "All five parts (I\u2013V)": ["Alle f\xFCnf Teile (I\u2013V)", "Wszystkie pi\u0119\u0107 cz\u0119\u015Bci (I\u2013V)", "Les cinq dizaines (I\u2013V)", "Las cinco decenas (I\u2013V)", "As cinco dezenas (I\u2013V)"],
  "Legend": ["Legende", "Legenda", "L\xE9gende", "Leyenda", "Legenda"],
  "Parts": ["Teile", "Cz\u0119\u015Bci", "Parties", "Partes", "Partes"],
  "With intention": ["Mit Anliegen", "Z intencj\u0105", "Avec intention", "Con intenci\xF3n", "Com inten\xE7\xE3o"],
  "Without intention": ["Ohne Anliegen", "Bez intencji", "Sans intention", "Sin intenci\xF3n", "Sem inten\xE7\xE3o"],
  "Prayer types": ["Gebetsarten", "Rodzaje modlitwy", "Types de pri\xE8re", "Tipos de oraci\xF3n", "Tipos de ora\xE7\xE3o"],
  "Today": ["Heute", "Dzisiaj", "Aujourd\u2019hui", "Hoy", "Hoje"],
  "Last 7 days": ["Letzte 7 Tage", "Ostatnie 7 dni", "7 derniers jours", "\xDAltimos 7 d\xEDas", "\xDAltimos 7 dias"],
  "Last 30 days": ["Letzte 30 Tage", "Ostatnie 30 dni", "30 derniers jours", "\xDAltimos 30 d\xEDas", "\xDAltimos 30 dias"],
  "Dated only": ["Nur mit Datum", "Tylko z dat\u0105", "Avec date uniquement", "Solo con fecha", "Apenas com data"],
  "All dates": ["Alle Zeitr\xE4ume", "Ca\u0142y okres", "Toutes les dates", "Todas las fechas", "Todas as datas"],
  "Custom range": ["Eigener Zeitraum", "W\u0142asny zakres", "P\xE9riode personnalis\xE9e", "Per\xEDodo personalizado", "Per\xEDodo personalizado"],
  "All": ["Alle", "Wszystkie", "Tous", "Todos", "Todos"],
  "Reset": ["Zur\xFCcksetzen", "Resetuj", "R\xE9initialiser", "Restablecer", "Repor"],
  "Filter history": ["Verlauf filtern", "Filtruj histori\u0119", "Filtrer l\u2019historique", "Filtrar historial", "Filtrar hist\xF3rico"],
  "Date range": ["Zeitraum", "Zakres dat", "P\xE9riode", "Intervalo de fechas", "Intervalo de datas"],
  "Undated only": ["Nur ohne Datum", "Tylko bez daty", "Sans date uniquement", "Solo sin fecha", "Apenas sem data"],
  "No matching entries": ["Keine passenden Eintr\xE4ge", "Brak pasuj\u0105cych wpis\xF3w", "Aucune entr\xE9e correspondante", "No hay entradas que coincidan", "Nenhum registo correspondente"],
  "From": ["Von", "Od", "Du", "Desde", "De"],
  "To": ["Bis", "Do", "Au", "Hasta", "At\xE9"],
  "Downloads and uploads include hidden entries.": ["Downloads und \xDCbertragungen enthalten auch ausgeblendete Eintr\xE4ge.", "Pobieranie i przesy\u0142anie obejmuje te\u017C ukryte wpisy.", "Les t\xE9l\xE9chargements et les transferts incluent aussi les entr\xE9es masqu\xE9es.", "Las descargas y transferencias incluyen tambi\xE9n las entradas ocultas.", "Os ficheiros descarregados e enviados incluem tamb\xE9m os registos ocultos."],
  "The end date must be on or after the start date.": ["Das Enddatum darf nicht vor dem Anfangsdatum liegen.", "Data ko\u0144cowa nie mo\u017Ce by\u0107 wcze\u015Bniejsza ni\u017C pocz\u0105tkowa.", "La date de fin ne peut pas pr\xE9c\xE9der la date de d\xE9but.", "La fecha final no puede ser anterior a la inicial.", "A data final n\xE3o pode ser anterior \xE0 inicial."],
  "Entries per page": ["Eintr\xE4ge pro Seite", "Wpisy na stron\u0119", "Entr\xE9es par page", "Entradas por p\xE1gina", "Entradas por p\xE1gina"],
  "History Editor": ["Verlaufseditor", "Edytor historii", "\xC9diteur d\u2019historique", "Editor del historial", "Editor de hist\xF3rico"],
  "Received": ["Empfangen", "Odebrano", "Re\xE7u", "Recibido", "Recebido"],
  "Refresh history": ["Verlauf aktualisieren", "Od\u015Bwie\u017C histori\u0119", "Actualiser l\u2019historique", "Actualizar historial", "Atualizar hist\xF3rico"],
  "Show device history": ["Ger\xE4teverlauf anzeigen", "Poka\u017C histori\u0119 urz\u0105dzenia", "Afficher l\u2019historique de l\u2019appareil", "Mostrar historial del dispositivo", "Mostrar hist\xF3rico do dispositivo"],
  "History refreshed.": ["Ger\xE4teverlauf aktualisiert.", "Od\u015Bwie\u017Cono histori\u0119 urz\u0105dzenia.", "Historique de l\u2019appareil actualis\xE9.", "Historial del dispositivo actualizado.", "Hist\xF3rico do dispositivo atualizado."],
  "Device history refreshed. The local draft is still open.": ["Der Ger\xE4teverlauf ist aktuell. Der lokale Entwurf bleibt ge\xF6ffnet.", "Od\u015Bwie\u017Cono histori\u0119 urz\u0105dzenia. Lokalna wersja robocza pozostaje otwarta.", "L\u2019historique de l\u2019appareil est \xE0 jour. Le brouillon local reste ouvert.", "Se ha actualizado el historial del dispositivo. El borrador local sigue abierto.", "O hist\xF3rico do dispositivo foi atualizado. O rascunho local continua aberto."],
  "Delete device history?": ["Ger\xE4teverlauf l\xF6schen?", "Usun\u0105\u0107 histori\u0119 urz\u0105dzenia?", "Supprimer l\u2019historique de l\u2019appareil ?", "\xBFBorrar el historial del dispositivo?", "Apagar o hist\xF3rico do dispositivo?"],
  "All entries on your Smart Rosary will be permanently deleted, including hidden ones. We recommend saving a backup first.": ["Alle Eintr\xE4ge auf deinem Smart Rosary werden unwiderruflich gel\xF6scht, auch die ausgeblendeten. Wir empfehlen, vorher eine Sicherheitskopie zu speichern.", "Wszystkie wpisy w Smart Rosary, r\xF3wnie\u017C ukryte, zostan\u0105 trwale usuni\u0119te. Zalecamy wcze\u015Bniejsze zapisanie kopii zapasowej.", "Toutes les entr\xE9es de votre Smart Rosary seront d\xE9finitivement supprim\xE9es, y compris les entr\xE9es masqu\xE9es. Nous vous recommandons de faire une sauvegarde au pr\xE9alable.", "Se borrar\xE1n permanentemente todas las entradas de tu Smart Rosary, incluidas las ocultas. Recomendamos guardar antes una copia de seguridad.", "Todos os registos do Smart Rosary ser\xE3o apagados definitivamente, incluindo os ocultos. Recomendamos que guarde primeiro uma c\xF3pia de seguran\xE7a."],
  "Delete without backup": ["Ohne Sicherung l\xF6schen", "Usu\u0144 bez kopii zapasowej", "Supprimer sans sauvegarde", "Borrar sin copia de seguridad", "Apagar sem c\xF3pia de seguran\xE7a"],
  "Delete all entries": ["Alle Eintr\xE4ge l\xF6schen", "Usu\u0144 wszystkie wpisy", "Supprimer toutes les entr\xE9es", "Borrar todas las entradas", "Apagar todos os registos"],
  "Check that the backup was saved before deleting.": ["Pr\xFCfe vor dem L\xF6schen, ob die Sicherheitskopie gespeichert wurde.", "Przed usuni\u0119ciem upewnij si\u0119, \u017Ce kopia zapasowa zosta\u0142a zapisana.", "Avant de supprimer, v\xE9rifiez que la sauvegarde a bien \xE9t\xE9 enregistr\xE9e.", "Antes de borrar, comprueba que la copia de seguridad se haya guardado.", "Antes de apagar, confirme que a c\xF3pia de seguran\xE7a foi guardada."],
  "Device history deleted.": ["Ger\xE4teverlauf gel\xF6scht.", "Usuni\u0119to histori\u0119 urz\u0105dzenia.", "Historique de l\u2019appareil supprim\xE9.", "Historial del dispositivo borrado.", "Hist\xF3rico do dispositivo apagado."],
  "Sync clock": ["Uhr stellen", "Ustaw zegar", "R\xE9gler l\u2019heure", "Ajustar reloj", "Ajustar rel\xF3gio"],
  "Download Raw": ["Original sichern", "Pobierz orygina\u0142", "Sauvegarder l\u2019original", "Guardar original", "Guardar original"],
  "Delete Log": ["Verlauf l\xF6schen", "Usu\u0144 histori\u0119", "Effacer l\u2019historique", "Borrar historial", "Apagar hist\xF3rico"],
  "Open local file": ["Datei \xF6ffnen", "Otw\xF3rz plik", "Ouvrir un fichier", "Abrir archivo", "Abrir ficheiro"],
  "\u25C0 Prev": ["\u25C0 Zur\xFCck", "\u25C0 Wstecz", "\u25C0 Avant", "\u25C0 Anterior", "\u25C0 Anterior"],
  "Next \u25B6": ["Weiter \u25B6", "Dalej \u25B6", "Apr\xE8s \u25B6", "Siguiente \u25B6", "Seguinte \u25B6"],
  "Entries": ["Eintr\xE4ge", "Wpisy", "Entr\xE9es", "Registros", "Registos"],
  "Download Edited": ["\xC4nderungen herunterladen", "Pobierz zmiany", "T\xE9l\xE9charger la copie", "Descargar copia", "Transferir c\xF3pia"],
  "Upload Edited": ["Auf Ger\xE4t \xFCbertragen", "Wy\u015Blij na urz\u0105dzenie", "Envoyer \xE0 l\u2019appareil", "Enviar al dispositivo", "Enviar para o dispositivo"],
  "edited": ["bearbeitet", "zmieniono", "modifi\xE9", "modificado", "alterado"],
  "Entries use local time.": ["Eintr\xE4ge in Ortszeit.", "Wpisy wed\u0142ug czasu lokalnego.", "Entr\xE9es en heure locale.", "Registros en hora local.", "Registos na hora local."],
  "Edit entry": ["Eintrag bearbeiten", "Edytuj wpis", "Modifier l\u2019entr\xE9e", "Editar registro", "Editar registo"],
  "Date": ["Datum", "Data", "Date", "Fecha", "Data"],
  "Time": ["Uhrzeit", "Godzina", "Heure", "Hora", "Hora"],
  "Date/Time": ["Datum/Zeit", "Data i czas", "Date/heure", "Fecha/hora", "Data/hora"],
  "Prayer": ["Gebet", "Modlitwa", "Pri\xE8re", "Oraci\xF3n", "Ora\xE7\xE3o"],
  "Part": ["Teil", "Cz\u0119\u015B\u0107", "Partie", "Parte", "Parte"],
  "Intent": ["Anliegen", "Intencja", "Intention", "Intenci\xF3n", "Inten\xE7\xE3o"],
  "Intention": ["Anliegen", "Intencja", "Intention", "Intenci\xF3n", "Inten\xE7\xE3o"],
  "Actions": ["Aktionen", "Opcje", "Actions", "Acciones", "A\xE7\xF5es"],
  "Cancel": ["Abbrechen", "Anuluj", "Annuler", "Cancelar", "Cancelar"],
  "Save": ["Speichern", "Zapisz", "Enregistrer", "Guardar", "Guardar"],
  "Edit": ["Bearbeiten", "Edytuj", "Modifier", "Editar", "Editar"],
  "Delete": ["L\xF6schen", "Usu\u0144", "Supprimer", "Borrar", "Apagar"],
  "None": ["Keine", "Brak", "Aucun", "Ninguno", "Nenhum"],
  "Joyful": ["Freudenreiche", "Radosne", "Joyeux", "Gozosos", "Gozosos"],
  "Sorrowful": ["Schmerzhafte", "Bolesne", "Douloureux", "Dolorosos", "Dolorosos"],
  "Glorious": ["Glorreiche", "Chwalebne", "Glorieux", "Gloriosos", "Gloriosos"],
  "Luminous": ["Lichtreiche", "\u015Awiat\u0142a", "Lumineux", "Luminosos", "Luminosos"],
  "Divine Mercy": ["G\xF6ttliche Barmherzigkeit", "Mi\u0142osierdzie Bo\u017Ce", "Mis\xE9ricorde divine", "Divina Misericordia", "Divina Miseric\xF3rdia"],
  "Chaplet of Peace": ["Friedenskrone", "Koronka pokoju", "Chapelet de la paix", "Coronilla de la paz", "Ter\xE7o da paz"],
  "Other": ["Sonstige", "Inne", "Autres", "Otros", "Outros"],
  "Complete": ["Vollst\xE4ndig", "Ca\u0142o\u015B\u0107", "Complet", "Completo", "Completo"],
  "Date unavailable": ["Ohne Datum", "Brak daty", "Sans date", "Sin fecha", "Sem data"],
  "device time was not set": ["Uhr nicht gestellt", "Nie ustawiono zegara", "Heure non r\xE9gl\xE9e", "Reloj sin ajustar", "Rel\xF3gio por ajustar"],
  "invalid timestamp": ["Ung\xFCltige Zeit", "B\u0142\u0119dny czas", "Heure invalide", "Hora no v\xE1lida", "Hora inv\xE1lida"],
  "Delete this entry?": ["Eintrag l\xF6schen?", "Usun\u0105\u0107 wpis?", "Supprimer cette entr\xE9e ?", "\xBFBorrar este registro?", "Apagar este registo?"],
  "Discard local changes?": ["Lokale \xC4nderungen verwerfen?", "Odrzuci\u0107 zmiany lokalne?", "Abandonner les modifications locales ?", "\xBFDescartar cambios locales?", "Descartar altera\xE7\xF5es locais?"],
  "Replace device history?": ["Ger\xE4teverlauf ersetzen?", "Zast\u0105pi\u0107 histori\u0119 urz\u0105dzenia?", "Remplacer l\u2019historique de l\u2019appareil ?", "\xBFReemplazar el historial del dispositivo?", "Substituir o hist\xF3rico do dispositivo?"],
  "Uploading replaces all entries on your Smart Rosary. You can save the current device history first.": ["Die \xDCbertragung ersetzt alle Eintr\xE4ge auf deinem Smart Rosary. Du kannst vorher den aktuellen Ger\xE4teverlauf sichern.", "Przes\u0142anie zast\u0105pi wszystkie wpisy w Smart Rosary. Mo\u017Cesz najpierw zapisa\u0107 kopi\u0119 bie\u017C\u0105cej historii urz\u0105dzenia.", "Le transfert remplacera toutes les entr\xE9es de votre Smart Rosary. Vous pouvez d\u2019abord sauvegarder l\u2019historique actuel de l\u2019appareil.", "La transferencia reemplazar\xE1 todas las entradas de tu Smart Rosary. Antes puedes guardar una copia del historial actual del dispositivo.", "A transfer\xEAncia substituir\xE1 todos os registos do seu Smart Rosary. Pode guardar primeiro uma c\xF3pia do hist\xF3rico atual do dispositivo."],
  "Reading device history\u2026": ["Ger\xE4teverlauf wird gelesen \u2026", "Odczytywanie historii urz\u0105dzenia\u2026", "Lecture de l\u2019historique de l\u2019appareil\u2026", "Leyendo el historial del dispositivo\u2026", "A ler o hist\xF3rico do dispositivo\u2026"],
  "Download backup": ["Sicherung herunterladen", "Pobierz kopi\u0119 zapasow\u0105", "T\xE9l\xE9charger la sauvegarde", "Descargar copia de seguridad", "Descarregar c\xF3pia de seguran\xE7a"],
  "Upload without backup": ["Ohne Sicherung \xFCbertragen", "Prze\u015Blij bez kopii zapasowej", "Transf\xE9rer sans sauvegarde", "Transferir sin copia de seguridad", "Transferir sem c\xF3pia de seguran\xE7a"],
  "Upload now": ["Jetzt \xFCbertragen", "Prze\u015Blij teraz", "Transf\xE9rer maintenant", "Transferir ahora", "Transferir agora"],
  "Check that the backup was saved before uploading.": ["Pr\xFCfe vor der \xDCbertragung, ob die Sicherungsdatei gespeichert wurde.", "Przed przes\u0142aniem upewnij si\u0119, \u017Ce kopia zosta\u0142a zapisana.", "Avant le transfert, v\xE9rifiez que la sauvegarde a bien \xE9t\xE9 enregistr\xE9e.", "Comprueba que se haya guardado la copia antes de transferir.", "Antes de transferir, confirme que a c\xF3pia foi guardada."],
  "Could not start the download.": ["Der Download konnte nicht gestartet werden.", "Nie uda\u0142o si\u0119 rozpocz\u0105\u0107 pobierania.", "Impossible de lancer le t\xE9l\xE9chargement.", "No se pudo iniciar la descarga.", "N\xE3o foi poss\xEDvel iniciar a transfer\xEAncia do ficheiro."],
  "The device history is empty.": ["Der Ger\xE4teverlauf ist leer.", "Historia urz\u0105dzenia jest pusta.", "L\u2019historique de l\u2019appareil est vide.", "El historial del dispositivo est\xE1 vac\xEDo.", "O hist\xF3rico do dispositivo est\xE1 vazio."],
  "Cannot read the device history. Cancel and try again to make a backup.": ["Der Ger\xE4teverlauf konnte nicht gelesen werden. Brich ab und versuche es erneut, um eine Sicherung zu erstellen.", "Nie uda\u0142o si\u0119 odczyta\u0107 historii urz\u0105dzenia. Anuluj i spr\xF3buj ponownie, aby utworzy\u0107 kopi\u0119 zapasow\u0105.", "Impossible de lire l\u2019historique de l\u2019appareil. Annulez et r\xE9essayez pour cr\xE9er une sauvegarde.", "No se pudo leer el historial del dispositivo. Cancela y vuelve a intentarlo para crear una copia.", "N\xE3o foi poss\xEDvel ler o hist\xF3rico do dispositivo. Cancele e tente novamente para criar uma c\xF3pia."],
  "Choose a complete history.bin file.": ["Bitte eine vollst\xE4ndige history.bin ausw\xE4hlen.", "Wybierz pe\u0142ny plik history.bin.", "S\xE9lectionnez un fichier history.bin complet.", "Selecciona un archivo history.bin completo.", "Selecione um ficheiro history.bin completo."],
  "Device disconnected.": ["Ger\xE4t getrennt.", "Roz\u0142\u0105czono urz\u0105dzenie.", "Appareil d\xE9connect\xE9.", "Dispositivo desconectado.", "Dispositivo desligado."],
  "No data yet. Open a local file or refresh the device first.": ["\xD6ffne zuerst eine Datei oder aktualisiere den Ger\xE4teverlauf.", "Otw\xF3rz plik lub od\u015Bwie\u017C histori\u0119 urz\u0105dzenia.", "Ouvrez un fichier ou actualisez l\u2019appareil.", "Abre un archivo o actualiza el dispositivo.", "Abra um ficheiro ou atualize o dispositivo."],
  "History transfer timed out.": ["Zeit\xFCberschreitung bei der \xDCbertragung.", "Przekroczono czas przesy\u0142ania.", "D\xE9lai de transfert d\xE9pass\xE9.", "Se agot\xF3 el tiempo de transferencia.", "Tempo de transfer\xEAncia esgotado."],
  "Expected complete five-byte history records.": ["Es sind vollst\xE4ndige 5-Byte-Eintr\xE4ge erforderlich.", "Wymagane s\u0105 pe\u0142ne wpisy po 5 bajt\xF3w.", "Entr\xE9es compl\xE8tes de 5 octets requises.", "Se requieren registros completos de 5 bytes.", "S\xE3o necess\xE1rios registos completos de 5 bytes."],
  "Device reported an incorrect history size.": ["Das Ger\xE4t meldet eine falsche Dateigr\xF6\xDFe.", "Urz\u0105dzenie zg\u0142osi\u0142o nieprawid\u0142owy rozmiar.", "Taille de fichier incorrecte sur l\u2019appareil.", "El dispositivo indica un tama\xF1o incorrecto.", "O dispositivo indicou um tamanho incorreto."],
  "Device confirmed": ["Vom Ger\xE4t best\xE4tigt", "Potwierdzono", "Confirm\xE9 par l\u2019appareil", "Confirmado por el dispositivo", "Confirmado pelo dispositivo"],
  "Choose a valid date between 2020 and 2099.": ["Bitte ein g\xFCltiges Datum zwischen 2020 und 2099 w\xE4hlen.", "Wybierz prawid\u0142ow\u0105 dat\u0119 od 2020 do 2099.", "Choisissez une date entre 2020 et 2099.", "Elige una fecha entre 2020 y 2099.", "Selecione uma data entre 2020 e 2099."],
  "Transfer failed": ["\xDCbertragung fehlgeschlagen", "B\u0142\u0105d przesy\u0142ania", "\xC9chec du transfert", "Error de transferencia", "Erro de transfer\xEAncia"],
  "History download rejected": ["Download abgelehnt", "Odrzucono pobieranie", "T\xE9l\xE9chargement refus\xE9", "Descarga rechazada", "Transfer\xEAncia recusada"],
  "Another transfer is in progress.": ["Eine \xDCbertragung l\xE4uft bereits.", "Trwa przesy\u0142anie.", "Un transfert est en cours.", "Hay una transferencia en curso.", "Transfer\xEAncia em curso."],
  "BLE packet size too small.": ["BLE-Paket zu klein.", "Za ma\u0142y pakiet BLE.", "Paquet BLE trop petit.", "Paquete BLE demasiado peque\xF1o.", "Pacote BLE demasiado pequeno."],
  "Device is not ready.": ["Ger\xE4t nicht bereit.", "Urz\u0105dzenie nie jest gotowe.", "Appareil indisponible.", "Dispositivo no disponible.", "Dispositivo indispon\xEDvel."],
  "Device": ["Ger\xE4t", "Urz\u0105dzenie", "Appareil", "Dispositivo", "Dispositivo"],
  "History file is too large.": ["Verlaufsdatei zu gro\xDF.", "Plik historii jest za du\u017Cy.", "Fichier d\u2019historique trop volumineux.", "El archivo de historial es demasiado grande.", "O ficheiro de hist\xF3rico \xE9 demasiado grande."]
};
function translate(lang, key) {
  return messages[key]?.[languages.indexOf(lang)] ?? key;
}

// src/history-transport.ts
var DATA = -1;
var SIZE_ERROR = "Device reported an incorrect history size.";
function crc32(bytes) {
  let crc = 4294967295;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ 3988292384 & -(crc & 1);
  }
  return ~crc >>> 0;
}
var HistoryTransport = class {
  constructor(write, timeout = 1e4) {
    this.write = write;
    this.timeout = timeout;
  }
  pending;
  closed = false;
  close() {
    this.closed = true;
    this.pending?.reject(Error("Device disconnected."));
  }
  status(view) {
    const wait = this.pending;
    if (!wait || view.byteLength < 5) return;
    const code = view.getUint8(0);
    if (code === wait.expected) wait.resolve(view.getUint32(1, true));
    else if (code === 195 || code >= 224 || code === 209) wait.reject(Error("Transfer failed"));
  }
  data(view) {
    if (this.pending?.expected === DATA && view.byteLength)
      this.pending.resolve(new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice());
  }
  async request(packet, expected) {
    if (this.closed) throw Error("Device disconnected.");
    if (this.pending) throw Error("Another transfer is in progress.");
    let timer;
    try {
      const ack = new Promise((resolve, reject) => {
        this.pending = { expected, resolve, reject };
      });
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("History transfer timed out.")), this.timeout);
      });
      const [reply] = await Promise.race([Promise.all([ack, this.write(packet)]), timeout]);
      return reply;
    } finally {
      clearTimeout(timer);
      this.pending = void 0;
    }
  }
  async confirm(packet) {
    return await this.request(packet, 0);
  }
  async read(maximum, bluefy, progress) {
    const name = new TextEncoder().encode("history.bin");
    const size = await this.request(Uint8Array.of(113, name.length, ...name), 208);
    try {
      if (size > maximum || size % 5) throw Error(SIZE_ERROR);
      const bytes = new Uint8Array(size);
      const next = Uint8Array.of(114, bluefy ? 128 : 0, 0);
      progress(0, size);
      for (let offset = 0; offset < size; ) {
        const chunk = await this.request(next, DATA);
        if (offset + chunk.length > size) throw Error(SIZE_ERROR);
        bytes.set(chunk, offset);
        offset += chunk.length;
        progress(offset, size);
      }
      return bytes;
    } finally {
      if (!this.closed) await this.request(Uint8Array.of(115), 210);
    }
  }
  async restore(bytes, maximum, packetSize, progress) {
    if (!bytes.length || bytes.length % 5) throw Error("Expected complete five-byte history records.");
    if (bytes.length > maximum) throw Error("History file is too large.");
    const chunk = Math.min(160, packetSize - 5);
    if (!Number.isInteger(chunk) || chunk <= 0) throw Error("BLE packet size too small.");
    const begin = Uint8Array.of(119, 0, 0, 0, 0);
    new DataView(begin.buffer).setUint32(1, bytes.length, true);
    await this.request(begin, 1);
    for (let offset = 0; offset < bytes.length; ) {
      const block = bytes.subarray(offset, offset + chunk);
      const packet = new Uint8Array(block.length + 5);
      packet[0] = 120;
      packet.set(block, 1);
      new DataView(packet.buffer).setUint32(1 + block.length, crc32(block), true);
      await this.request(packet, 1);
      offset += block.length;
      progress(offset, bytes.length);
    }
    const stored = await this.confirm(Uint8Array.of(121));
    if (stored !== bytes.length) throw Error(SIZE_ERROR);
  }
};

// src/history-editor.ts
var prayers = ["None", "Joyful", "Luminous", "Sorrowful", "Glorious", "Divine Mercy", "Chaplet of Peace", "Other"];
var parts = ["Complete", "I", "II", "III", "IV", "V", "VI", "VII"];
function initHistoryEditor(actions) {
  const root = document.getElementById("historyEditor");
  const el = (id) => document.getElementById("he" + id);
  const dialog = el("Dialog");
  const file = el("File");
  const time = el("Time");
  const kind = el("Kind");
  const part = el("Part");
  const intent = el("Intent");
  const body = root.querySelector("tbody");
  const sorts = root.querySelectorAll("[data-sort]");
  let rows = [];
  let original = null;
  let device = null;
  let local = "";
  let dirty = false;
  let ready = false;
  let busy = false;
  let pending = false;
  let visible = [];
  const filters = initHistoryFilters(prayers, parts, () => {
    page = 0;
    render();
  });
  let selected = -1;
  const sizeSelect = el("PageSize");
  let pageSize = Number(sizeSelect.value);
  let page = 0;
  let field = "ts";
  let descending = true;
  let message = "";
  let tr = (key) => key;
  let formatter;
  function report(key) {
    message = key;
    el("Status").textContent = tr(key);
  }
  function controls() {
    const locked = busy || pending;
    const offline = !ready || locked;
    el("Connected").hidden = !ready;
    el("Open").disabled = locked;
    el("Add").disabled = locked || !original;
    el("Raw").disabled = !original;
    el("Save").disabled = !rows.length;
    el("Revert").hidden = !device || !(dirty || local);
    el("Revert").disabled = locked || el("Revert").hidden;
    el("Upload").disabled = offline || !rows.length || !(dirty || local);
    for (const id of ["Clock", "Refresh", "Clear"]) el(id).disabled = offline;
    body.querySelectorAll("button").forEach((button) => button.disabled = locked);
  }
  function showPage() {
    const pages = Math.ceil(visible.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    el("Pages").hidden = pages === 0;
    el("PageNav").hidden = pages <= 1;
    el("Page").textContent = page + 1 + " / " + pages;
    el("Prev").disabled = page === 0;
    el("Next").disabled = page >= pages - 1;
    for (const button of sorts) {
      button.parentElement.setAttribute("aria-sort", button.dataset.sort !== field ? "none" : descending ? "descending" : "ascending");
    }
    const indices = sortedIndices(rows, field, descending, visible).slice(page * pageSize, (page + 1) * pageSize);
    body.replaceChildren();
    for (const index of indices) {
      const row = rows[index];
      const line = body.insertRow();
      const color = entryColor(row.pk, row.dec);
      line.style.setProperty("--prayer", color);
      const date = line.insertCell();
      date.textContent = dated(row) ? formatter.format(row.ts * 1e3) : tr("Date unavailable");
      if (!dated(row)) date.title = tr(row.noDate ? "device time was not set" : "invalid timestamp");
      line.insertCell().textContent = tr(prayers[row.pk]);
      line.insertCell().textContent = tr(parts[row.dec]);
      line.insertCell().textContent = row.intent ? "\u2713" : "\u2014";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.textContent = tr("Edit");
      edit.setAttribute("aria-label", tr("Edit entry") + " " + (index + 1));
      edit.onclick = () => {
        selected = index;
        el("EditTitle").textContent = tr("Edit entry");
        el("Delete").hidden = false;
        time.value = localTime(row);
        time.required = !!time.value;
        kind.selectedIndex = row.pk;
        part.selectedIndex = row.dec;
        intent.checked = row.intent;
        el("Error").textContent = "";
        newOptions();
        dialog.showModal();
      };
      line.insertCell().append(edit);
    }
    controls();
  }
  function render() {
    const projection = filters.project(rows);
    visible = projection.visible;
    const count = projection.active ? visible.length + " / " + rows.length : rows.length;
    el("Count").textContent = count + " \xB7 " + rows.length * 5 + " B";
    el("Source").textContent = [local || (original ? tr("Device") : ""), dirty ? tr("edited") : ""].filter(Boolean).join(" \xB7 ");
    el("Empty").hidden = !!original;
    el("Table").hidden = !visible.length;
    showPage();
  }
  function load(bytes, name = "") {
    const decoded = bytes ? decodeHistory(bytes) : [];
    dialog.close();
    original = bytes;
    local = name;
    rows = decoded;
    dirty = false;
    page = 0;
    report("");
    render();
  }
  function receive(bytes) {
    device = bytes;
    if (!dirty && !local && !dialog.open) load(device);
    else {
      if (!local) local = "history.bin";
      render();
    }
  }
  function commitEdit() {
    dirty = true;
    dialog.close();
    report("");
    render();
  }
  const full = el("Full");
  function newOptions() {
    const adding = selected < 0;
    const k = kind.selectedIndex;
    el("FullLabel").hidden = !adding || k < 1 || k > 4;
    const hide = adding && (!el("FullLabel").hidden && full.checked || k === 5 || k === 6);
    part.parentElement.hidden = hide;
    for (const option of part.options) option.hidden = adding && (option.index === 0 || option.index > 5);
  }
  full.onchange = kind.onchange = newOptions;
  el("Add").onclick = () => {
    if (!original || busy || pending) return;
    selected = -1;
    el("EditTitle").textContent = tr("Add prayer");
    el("Delete").hidden = true;
    time.required = true;
    time.value = localTime({ ts: Math.floor(Date.now() / 1e3), pk: 1, dec: 1, intent: false, noDate: false });
    kind.selectedIndex = part.selectedIndex = 1;
    full.checked = true;
    intent.checked = false;
    el("Error").textContent = "";
    newOptions();
    dialog.showModal();
  };
  el("Cancel").onclick = () => dialog.close();
  el("Delete").onclick = () => {
    if (selected < 0 || !confirm(tr("Delete this entry?"))) return;
    rows.splice(selected, 1);
    commitEdit();
  };
  el("Form").onsubmit = (event) => {
    event.preventDefault();
    try {
      const pk = kind.selectedIndex;
      const row = withTime(selected < 0 ? { ts: 0, pk, dec: 1, intent: false, noDate: true } : rows[selected], time.value);
      const entry = { ...row, pk, dec: part.selectedIndex, intent: intent.checked };
      if (selected < 0) {
        rows.push(...newPrayer(entry, full.checked));
        page = 0;
      } else rows[selected] = entry;
      commitEdit();
    } catch (e) {
      el("Error").textContent = tr(e.message);
    }
  };
  for (const button of sorts) button.onclick = () => {
    const next = button.dataset.sort;
    descending = next === field ? !descending : next === "ts";
    field = next;
    page = 0;
    showPage();
  };
  sizeSelect.onchange = () => {
    const first = page * pageSize;
    pageSize = Number(sizeSelect.value);
    page = Math.floor(first / pageSize);
    showPage();
  };
  el("Next").onclick = () => {
    page++;
    showPage();
  };
  el("Prev").onclick = () => {
    page--;
    showPage();
  };
  async function run(task) {
    if (pending || busy) return;
    pending = true;
    controls();
    report("");
    try {
      await task();
    } catch (e) {
      report(e instanceof Error && e.name === "Error" ? e.message : "Transfer failed");
    } finally {
      pending = false;
      controls();
    }
  }
  const discard = () => !dirty || confirm(tr("Discard local changes?"));
  el("Revert").onclick = () => {
    if (discard()) load(device);
  };
  el("Open").onclick = () => file.click();
  file.onchange = () => {
    const source = file.files?.[0];
    file.value = "";
    if (!source || !discard()) return;
    void run(async () => {
      if (!source.size || source.size % 5) throw Error("Choose a complete history.bin file.");
      if (source.size > 262144) throw Error("History file is too large.");
      load(new Uint8Array(await source.arrayBuffer()), source.name);
    });
  };
  el("Raw").onclick = () => {
    if (original) actions.download(new Blob([original.slice()]), "history.bin");
  };
  el("Save").onclick = () => actions.download(new Blob([encodeHistory(rows)]), "history-edited.bin");
  const prompt = initHistoryConfirmation(el("UploadDialog"), {
    readDevice: actions.readDevice,
    download: actions.download,
    confirm: (operation) => {
      if (!ready) return;
      void run(async () => {
        if (operation === "clear") {
          await actions.clear();
          report("Device history deleted.");
          return;
        }
        const bytes = encodeHistory(rows);
        await actions.restore(bytes);
        load(bytes);
        report("Device confirmed");
      });
    }
  });
  el("Upload").onclick = () => {
    if (ready && !busy && !pending) void prompt.open("upload");
  };
  el("Clear").onclick = () => {
    if (ready && !busy && !pending) void prompt.open("clear");
  };
  document.addEventListener("sr-section", (event) => {
    if (event.detail !== root.dataset.section) prompt.close();
  });
  el("Refresh").onclick = () => void run(async () => {
    await actions.refresh();
    report(dirty || local ? "Device history refreshed. The local draft is still open." : "History refreshed.");
  });
  el("Clock").onclick = () => void run(async () => {
    await actions.clock();
    report("Device confirmed");
  });
  window.addEventListener("beforeunload", (event) => {
    if (!dirty && !pending && !dialog.open) return;
    event.preventDefault();
    event.returnValue = true;
  });
  translated((lang) => {
    tr = (key) => translate(lang, key);
    prompt.translate(tr);
    filters.translate(tr);
    formatter = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "medium" });
    root.querySelectorAll("[data-he]").forEach((node) => node.textContent = tr(node.dataset.he));
    for (const [select, names] of [[kind, prayers], [part, parts]]) {
      const previous = select.selectedIndex;
      select.replaceChildren(...names.map((name) => new Option(tr(name))));
      select.selectedIndex = Math.max(0, previous);
    }
    report(message);
    render();
  });
  return {
    receive,
    report,
    setReady(value) {
      ready = value;
      if (!ready) prompt.close();
      controls();
    },
    setBusy(value) {
      busy = value;
      controls();
    }
  };
}
export {
  HistoryTransport,
  allHistory,
  dated,
  decodeHistory,
  deviceWall,
  encodeHistory,
  filteredIndices,
  initHistoryConfirmation,
  initHistoryEditor,
  localTime,
  newPrayer,
  sortedIndices,
  withTime
};
