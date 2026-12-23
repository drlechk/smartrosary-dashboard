// Shared by Dashboard and the standalone editor. Slot numbers never follow the filter.
globalThis.IntentionExpiry = (() => {
  const messages = {
    "de": {
      "hide": "Abgelaufene Anliegen ausblenden",
      "end": "Enddatum",
      "clear": "Enddatum entfernen",
      "hint": "Ab diesem Tag (00:00 UTC) gilt das Anliegen als abgelaufen. Ohne Enddatum bleibt es sichtbar.",
      "upgrade": "Für Enddaten ist ein Firmware-Update erforderlich.",
      "invalid": "Das Ende muss nach dem Start liegen."
    },
    "en": {
      "hide": "Hide expired intentions",
      "end": "End date",
      "clear": "Clear end date",
      "hint": "An intention expires at 00:00 UTC on this date. Leave it blank to keep it visible.",
      "upgrade": "Update the firmware to use end dates.",
      "invalid": "The end must be after the start."
    },
    "pl": {
      "hide": "Ukryj wygasłe intencje",
      "end": "Data końcowa",
      "clear": "Usuń datę końcową",
      "hint": "Intencja wygasa tego dnia o 00:00 UTC. Bez daty końcowej pozostaje widoczna.",
      "upgrade": "Aby używać dat końcowych, zaktualizuj oprogramowanie urządzenia.",
      "invalid": "Koniec musi przypadać po początku."
    },
    "es": {
      "hide": "Ocultar intenciones vencidas",
      "end": "Fecha de fin",
      "clear": "Quitar fecha de fin",
      "hint": "La intención vence ese día a las 00:00 UTC. Sin fecha de fin seguirá visible.",
      "upgrade": "Actualiza el firmware para usar fechas de fin.",
      "invalid": "El fin debe ser posterior al inicio."
    },
    "fr": {
      "hide": "Masquer les intentions expirées",
      "end": "Date de fin",
      "clear": "Effacer la date de fin",
      "hint": "L’intention expire ce jour à 00:00 UTC. Sans date de fin, elle reste visible.",
      "upgrade": "Mettez à jour le micrologiciel pour utiliser les dates de fin.",
      "invalid": "La fin doit être postérieure au début."
    },
    "pt": {
      "hide": "Ocultar intenções expiradas",
      "end": "Data de fim",
      "clear": "Remover data de fim",
      "hint": "A intenção expira nesse dia às 00:00 UTC. Sem data de fim, permanece visível.",
      "upgrade": "Atualiza o firmware para usar datas de fim.",
      "invalid": "O fim deve ser posterior ao início."
    },
    "it": {
      "hide": "Nascondi le intenzioni scadute",
      "end": "Data di fine",
      "clear": "Rimuovi data di fine",
      "hint": "L’intenzione scade alle 00:00 UTC di questa data. Senza una data di fine rimane visibile.",
      "upgrade": "Aggiorna il firmware per usare le date di fine.",
      "invalid": "La fine deve essere successiva all’inizio."
    },
    "la": {
      "hide": "Intentiones exactas cela",
      "end": "Dies finis",
      "clear": "Diem finis dele",
      "hint": "Intentio eo die hora 00:00 UTC exspirat. Sine fine semper apparet.",
      "upgrade": "Renova firmware ut diem finis statuas.",
      "invalid": "Finis post initium sit."
    }
  };
  const text = lang => messages[lang] || messages.en;
  const valid = (start, end) => Number.isInteger(end) &&
    (end === 0 || (end >= 1577836800 && end <= 4102444800 && end > start));
  const expired = (end, hide, now = Date.now()) => !!hide && end > 0 && now >= end * 1000;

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
      for (const [row, {entry, detail}] of rows) {
        const hidden = valid(entry.start || 0, entry.end) && expired(entry.end, hide, now);
        row.classList.toggle('expired-hidden', hidden);
        detail?.classList.toggle('expired-hidden', hidden);
        if (hide && entry.end * 1000 > now) next = Math.min(next, entry.end * 1000);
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
    function attach(entry, row, detail, start, edit, display, changed) {
      if (!enabled) return;
      rows.set(row, {entry, detail});
      const t = text(lang());
      const label = document.createElement('label');
      label.className = 'expiry-label';
      label.textContent = t.end;
      const end = document.createElement('input');
      end.type = 'date';
      end.min = '2020-01-01';
      end.max = '2100-01-01';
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
        const value = end.valueAsNumber / 1000 || 0;
        const invalid = !valid(start.valueAsNumber / 1000 || 0, value);
        end.setCustomValidity(invalid ? t.invalid : '');
        if (invalid) end.reportValidity();
      }
      end.addEventListener('change', () => {
        entry.end = end.valueAsNumber / 1000 || 0;
        changed(entry.end, valid(entry.start, entry.end));
        update();
        filter();
      });
      start.addEventListener('change', update);
      clear.onclick = () => { end.value = ''; end.dispatchEvent(new Event('change')); };
      update();
    }
    return {sync, attach, reset() { rows.clear(); clearTimeout(timer); }, filter};
  }
  return {mount, valid, expired, text};
})();
