// Shared by Dashboard and the standalone editor. Slot numbers never follow the filter.
globalThis.IntentionExpiry = (() => {
  const messages = {
    "de": {
      "hide": "Abgelaufene Anliegen auf dem Rosenkranz ausblenden",
      "end": "Enddatum",
      "clear": "Enddatum entfernen",
      "hint": "Das Anliegen bleibt am Enddatum bis 23:59:59 UTC sichtbar. Ohne Enddatum bleibt es dauerhaft sichtbar.",
      "upgrade": "Für Enddaten ist ein Firmware-Update erforderlich.",
      "invalid": "Das Enddatum darf nicht vor dem Startdatum liegen.",
      "tag": "Abgelaufen"
    },
    "en": {
      "hide": "Hide expired intentions on the rosary",
      "end": "End date",
      "clear": "Clear end date",
      "hint": "The intention remains visible through 23:59:59 UTC on the end date. Leave it blank to keep it visible indefinitely.",
      "upgrade": "Update the firmware to use end dates.",
      "invalid": "The end date cannot be before the start date.",
      "tag": "Expired"
    },
    "pl": {
      "hide": "Ukryj wygasłe intencje na różańcu",
      "end": "Data końcowa",
      "clear": "Usuń datę końcową",
      "hint": "Intencja jest widoczna do 23:59:59 UTC w ostatnim dniu. Bez daty końcowej pozostaje zawsze widoczna.",
      "upgrade": "Aby używać dat końcowych, zaktualizuj oprogramowanie urządzenia.",
      "invalid": "Data końcowa nie może być wcześniejsza niż początkowa.",
      "tag": "Wygasła"
    },
    "es": {
      "hide": "Ocultar las intenciones vencidas en el rosario",
      "end": "Fecha de fin",
      "clear": "Quitar fecha de fin",
      "hint": "La intención sigue visible hasta las 23:59:59 UTC del último día. Sin fecha de fin, siempre estará visible.",
      "upgrade": "Actualiza el firmware para usar fechas de fin.",
      "invalid": "La fecha de fin no puede ser anterior a la de inicio.",
      "tag": "Vencida"
    },
    "fr": {
      "hide": "Masquer les intentions expirées sur le chapelet",
      "end": "Date de fin",
      "clear": "Effacer la date de fin",
      "hint": "L’intention reste visible jusqu’à 23:59:59 UTC le dernier jour. Sans date de fin, elle reste toujours visible.",
      "upgrade": "Mettez à jour le micrologiciel pour utiliser les dates de fin.",
      "invalid": "La date de fin ne peut pas précéder la date de début.",
      "tag": "Expirée"
    },
    "pt": {
      "hide": "Ocultar intenções expiradas no rosário",
      "end": "Data de fim",
      "clear": "Remover data de fim",
      "hint": "A intenção fica visível até às 23:59:59 UTC do último dia. Sem data de fim, fica sempre visível.",
      "upgrade": "Atualiza o firmware para usar datas de fim.",
      "invalid": "A data de fim não pode ser anterior à de início.",
      "tag": "Expirada"
    },
    "it": {
      "hide": "Nascondi le intenzioni scadute sul rosario",
      "end": "Data di fine",
      "clear": "Rimuovi data di fine",
      "hint": "L’intenzione rimane visibile fino alle 23:59:59 UTC del giorno finale. Senza data di fine rimane sempre visibile.",
      "upgrade": "Aggiorna il firmware per usare le date di fine.",
      "invalid": "La data di fine non può precedere quella di inizio.",
      "tag": "Scaduta"
    },
    "la": {
      "hide": "Intentiones exactas in rosario cela",
      "end": "Dies finis",
      "clear": "Diem finis dele",
      "hint": "Intentio usque ad horam 23:59:59 UTC diei ultimi apparet. Sine fine semper apparet.",
      "upgrade": "Renova firmware ut diem finis statuas.",
      "invalid": "Dies finis diem initii ne antecedat.",
      "tag": "Exacta"
    }
  };
  const text = lang => messages[lang] || messages.en;
  const valid = (start, end) => Number.isInteger(end) &&
    (end === 0 || (end >= 1577836800 && end <= 4102444800 && end > start));
  const endOfDay = ms => Number.isFinite(ms) ? ms / 1000 + 86399 : 0;
  const cutoff = end => (end % 86400 === 86399 ? end + 1 : end) * 1000;
  const expired = (end, hide, now = Date.now()) => !!hide && end > 0 && now >= cutoff(end);

  function mount(lang, change, refreshList) {
    const switches = [...document.querySelectorAll('[data-hide-expired]')];
    const hint = document.getElementById('expiryHint');
    const rows = new Map();
    let enabled = false;
    let hide = false;
    let timer;
    function filter() {
      clearTimeout(timer);
      const now = Date.now();
      let next = Infinity;
      for (const {entry, badge} of rows.values()) {
        badge.textContent = text(lang()).tag;
        badge.hidden = !valid(entry.start || 0, entry.end) || !expired(entry.end, true, now);
        if (cutoff(entry.end) > now) next = Math.min(next, cutoff(entry.end));
      }
      refreshList?.(hide, now);
      if (Number.isFinite(next)) timer = setTimeout(filter, Math.min(next - now, 2147483647));
    }
    function sync(value, disabled) {
      enabled = typeof value === 'boolean';
      hide = enabled && value;
      for (const input of switches) {
        input.closest('[data-expiry-control]').hidden = !enabled;
        input.disabled = disabled || !enabled;
        input.checked = hide;
        input.closest('[data-expiry-control]').querySelector('[data-expiry-label]').textContent = text(lang()).hide;
      }
      hint.hidden = value == null && disabled;
      hint.textContent = enabled ? text(lang()).hint : text(lang()).upgrade;
      filter();
    }
    switches.forEach(input => input.addEventListener('change', () => change(input.checked)));
    document.addEventListener('visibilitychange', filter);
    function attach(entry, row, start, edit, display, changed) {
      if (!enabled) return;
      const badge = document.createElement('span');
      badge.className = 'expiry-tag';
      row.querySelector('.intentions-title-cell').append(badge);
      rows.set(row, {entry, badge});
      const t = text(lang());
      const label = document.createElement('label');
      label.className = 'expiry-label';
      label.textContent = t.end;
      const end = document.createElement('input');
      end.type = 'date';
      end.min = '2020-01-01';
      end.max = '2099-12-31';
      end.value = entry.end ? new Date(entry.end * 1000).toISOString().slice(0, 10) : '';
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.textContent = '×';
      clear.title = t.clear;
      clear.setAttribute('aria-label', t.clear);
      label.append(end);
      const group = document.createElement('div');
      group.className = 'expiry-date';
      group.append(label, clear);
      edit.append(group);
      function update() {
        clear.hidden = !end.value;
        display.textContent = end.value ? t.end + ' · ' + end.value : '';
        const value = endOfDay(end.valueAsNumber);
        const invalid = !valid(start.valueAsNumber / 1000 || 0, value);
        end.setCustomValidity(invalid ? t.invalid : '');
        if (invalid) end.reportValidity();
      }
      end.addEventListener('change', () => {
        entry.end = endOfDay(end.valueAsNumber);
        changed(entry.end, valid(entry.start, entry.end));
        update();
        filter();
      });
      start.addEventListener('change', update);
      clear.onclick = () => { end.value = ''; end.dispatchEvent(new Event('change')); };
      update();
      badge.textContent = t.tag;
      badge.hidden = !valid(entry.start || 0, entry.end) || !expired(entry.end, true);
    }
    return {sync, attach, reset() { rows.clear(); clearTimeout(timer); }, filter};
  }
  return {mount, valid, expired, text, endOfDay};
})();
