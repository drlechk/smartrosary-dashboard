// Dashboard schedule controls. Slot numbers never follow the device filter.
globalThis.IntentionExpiry = (() => {
  const messages = {
    "de": {
      "duration": "Dauer ab heute",
      "today": "Heute",
      "thisWeek": "Diese Woche",
      "thisMonth": "Diesen Monat",
      "oneWeek": "Eine Woche",
      "oneMonth": "Einen Monat",
      "hide": "Abgelaufene Anliegen auf dem Rosenkranz ausblenden",
      "end": "Enddatum",
      "clear": "Enddatum entfernen",
      "hint": "Das Anliegen bleibt am Enddatum bis 23:59:59 UTC sichtbar. Ohne Enddatum bleibt es dauerhaft sichtbar.",
      "upgrade": "Für Enddaten ist ein Firmware-Update erforderlich.",
      "invalid": "Das Enddatum darf nicht vor dem Startdatum liegen.",
      "tag": "Abgelaufen"
    },
    "en": {
      "duration": "Duration from today",
      "today": "Today",
      "thisWeek": "This week",
      "thisMonth": "This month",
      "oneWeek": "One week",
      "oneMonth": "One month",
      "hide": "Hide expired intentions on the rosary",
      "end": "End date",
      "clear": "Clear end date",
      "hint": "The intention remains visible through 23:59:59 UTC on the end date. Leave it blank to keep it visible indefinitely.",
      "upgrade": "Update the firmware to use end dates.",
      "invalid": "The end date cannot be before the start date.",
      "tag": "Expired"
    },
    "pl": {
      "duration": "Okres od dziś",
      "today": "Dzisiaj",
      "thisWeek": "Ten tydzień",
      "thisMonth": "Ten miesiąc",
      "oneWeek": "Jeden tydzień",
      "oneMonth": "Jeden miesiąc",
      "hide": "Ukryj wygasłe intencje na różańcu",
      "end": "Data końcowa",
      "clear": "Usuń datę końcową",
      "hint": "Intencja jest widoczna do 23:59:59 UTC w ostatnim dniu. Bez daty końcowej pozostaje zawsze widoczna.",
      "upgrade": "Aby używać dat końcowych, zaktualizuj oprogramowanie urządzenia.",
      "invalid": "Data końcowa nie może być wcześniejsza niż początkowa.",
      "tag": "Wygasła"
    },
    "es": {
      "duration": "Desde hoy",
      "today": "Hoy",
      "thisWeek": "Esta semana",
      "thisMonth": "Este mes",
      "oneWeek": "Una semana",
      "oneMonth": "Un mes",
      "hide": "Ocultar las intenciones vencidas en el rosario",
      "end": "Fecha de fin",
      "clear": "Quitar fecha de fin",
      "hint": "La intención sigue visible hasta las 23:59:59 UTC del último día. Sin fecha de fin, siempre estará visible.",
      "upgrade": "Actualiza el firmware para usar fechas de fin.",
      "invalid": "La fecha de fin no puede ser anterior a la de inicio.",
      "tag": "Vencida"
    },
    "fr": {
      "duration": "Dès aujourd’hui",
      "today": "Aujourd’hui",
      "thisWeek": "Cette semaine",
      "thisMonth": "Ce mois-ci",
      "oneWeek": "Une semaine",
      "oneMonth": "Un mois",
      "hide": "Masquer les intentions expirées sur le chapelet",
      "end": "Date de fin",
      "clear": "Effacer la date de fin",
      "hint": "L’intention reste visible jusqu’à 23:59:59 UTC le dernier jour. Sans date de fin, elle reste toujours visible.",
      "upgrade": "Mettez à jour le micrologiciel pour utiliser les dates de fin.",
      "invalid": "La date de fin ne peut pas précéder la date de début.",
      "tag": "Expirée"
    },
    "pt": {
      "duration": "A partir de hoje",
      "today": "Hoje",
      "thisWeek": "Esta semana",
      "thisMonth": "Este mês",
      "oneWeek": "Uma semana",
      "oneMonth": "Um mês",
      "hide": "Ocultar intenções expiradas no rosário",
      "end": "Data de fim",
      "clear": "Remover data de fim",
      "hint": "A intenção fica visível até às 23:59:59 UTC do último dia. Sem data de fim, fica sempre visível.",
      "upgrade": "Atualiza o firmware para usar datas de fim.",
      "invalid": "A data de fim não pode ser anterior à de início.",
      "tag": "Expirada"
    },
    "it": {
      "duration": "Durata da oggi",
      "today": "Oggi",
      "thisWeek": "Questa settimana",
      "thisMonth": "Questo mese",
      "oneWeek": "Una settimana",
      "oneMonth": "Un mese",
      "hide": "Nascondi le intenzioni scadute sul rosario",
      "end": "Data di fine",
      "clear": "Rimuovi data di fine",
      "hint": "L’intenzione rimane visibile fino alle 23:59:59 UTC del giorno finale. Senza data di fine rimane sempre visibile.",
      "upgrade": "Aggiorna il firmware per usare le date di fine.",
      "invalid": "La data di fine non può precedere quella di inizio.",
      "tag": "Scaduta"
    },
    "la": {
      "duration": "Tempus ab hodierno die",
      "today": "Hodie",
      "thisWeek": "Hac hebdomada",
      "thisMonth": "Hoc mense",
      "oneWeek": "Una hebdomada",
      "oneMonth": "Unus mensis",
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

  // Use UTC throughout so daylight saving cannot shift either date.
  function periodDates(period, now = new Date()) {
    const year = now.getUTCFullYear(), month = now.getUTCMonth(), day = now.getUTCDate();
    const start = Date.UTC(year, month, day);
    if (!Number.isFinite(start)) return null;
    let until;
    switch (period) {
      case 'today': until = Date.UTC(year, month, day + 1); break;
      case 'thisWeek': until = Date.UTC(year, month, day + 1 + (7 - now.getUTCDay()) % 7); break;
      case 'thisMonth': until = Date.UTC(year, month + 1, 1); break;
      case 'oneWeek': until = Date.UTC(year, month, day + 7); break;
      case 'oneMonth':
        // Include the last day if the corresponding date would overflow February etc.
        until = Math.min(Date.UTC(year, month + 1, day), Date.UTC(year, month + 2, 1));
        break;
      default: return null;
    }
    if (year < 2020 || until > Date.UTC(2100, 0, 1)) return null;
    return {start, end: until - 86400000};
  }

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
      const duration = document.createElement('select');
      duration.className = 'expiry-duration';
      duration.setAttribute('aria-label', t.duration);
      duration.add(new Option(t.duration, ''));
      duration.options[0].disabled = true;
      duration.value = '';
      for (const key of ['today', 'thisWeek', 'thisMonth', 'oneWeek', 'oneMonth']) {
        const option = new Option(t[key], key);
        option.disabled = !periodDates(key);
        duration.add(option);
      }
      duration.addEventListener('change', () => {
        const dates = periodDates(duration.value);
        duration.value = '';
        if (!dates) return;
        start.valueAsNumber = dates.start;
        end.valueAsNumber = dates.end;
        start.dispatchEvent(new Event('change'));
        end.dispatchEvent(new Event('change'));
      });
      edit.append(group, duration);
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
  return {mount, valid, expired, text, endOfDay, periodDates};
})();
