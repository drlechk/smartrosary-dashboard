// Physical partition sizes in partitions-esp32{,c3}.csv and partitions-esp32s3-16mb.csv.
// New board layouts must be checked before adding their hardware IDs here.
const historySizes = new Map([
  ['esp32-01', 0x24000],
  ['esp32-c3-01', 0x24000],
  ['esp32-s3-touch-amoled-1-75', 0x40000],
  ['esp32-s3-touch-amoled-1-8', 0x40000],
  ['esp32-s3-touch-amoled-1-8-landscape', 0x40000],
  ['esp32-s3-touch-amoled-1-8-portrait', 0x40000],
]);

type Area = 'history' | 'intentions';
const labels: Record<string, Record<Area, [string, string]>> = {
  de: {
    history: ['Verlauf', 'Größe von history.bin im Verhältnis zur Verlaufspartition'],
    intentions: ['Anliegen', 'Geschätzter Speicherbedarf der gespeicherten Gebetsanliegen (NVS)'],
  },
  en: {
    history: ['History', 'Size of history.bin relative to the history partition'],
    intentions: ['Intentions', 'Estimated storage used by saved intentions (NVS)'],
  },
  pl: {
    history: ['Historia', 'Rozmiar history.bin względem partycji historii'],
    intentions: ['Intencje', 'Szacowane miejsce zajęte przez zapisane intencje (NVS)'],
  },
  es: {
    history: ['Historial', 'Tamaño de history.bin respecto a la partición del historial'],
    intentions: ['Intenciones', 'Espacio estimado de las intenciones guardadas (NVS)'],
  },
  fr: {
    history: ['Historique', 'Taille de history.bin par rapport à la partition de l’historique'],
    intentions: ['Intentions', 'Espace estimé des intentions enregistrées (NVS)'],
  },
  pt: {
    history: ['Histórico', 'Tamanho de history.bin em relação à partição do histórico'],
    intentions: ['Intenções', 'Espaço estimado das intenções salvas (NVS)'],
  },
};

export function storageReading(area: Area, bytes: number | null, hardware: string, language: string) {
  const locale = Object.hasOwn(labels, language) ? language : 'en';
  const [name, hint] = labels[locale]![area];
  const size = historySizes.get(hardware.trim().toLowerCase());
  const total = area === 'intentions' && size ? 0x5000 : size;
  const format = (n: number) => n.toLocaleString(locale) + ' B';
  const title = total ? hint + ' (' + format(total) + ')' : hint;
  if (bytes === null || !Number.isSafeInteger(bytes) || bytes < 0) return { name, title, value: '—' };
  let value = (area === 'intentions' && bytes > 0 ? '≈ ' : '') + format(bytes);
  if (total && bytes <= total) {
    const ratio = bytes / total;
    const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
    const text = ratio > 0 && ratio < 0.001 ? '<' + percent.format(0.001)
      : ratio < 1 && ratio > 0.999 ? '>' + percent.format(0.999) : percent.format(ratio);
    value += ' · ' + text;
  }
  return { name, title, value };
}

// Keep only counts, never intention text. Late reads belong to their original connection.
class DeviceStorage {
  private hardware = '';
  private bytes: Record<Area, number | null> = { history: null, intentions: null };

  constructor(private language: string) {}

  get historyCapacity() {
    return historySizes.get(this.hardware.trim().toLowerCase());
  }

  setHardware(id: string) {
    if (typeof id !== 'string' || id === this.hardware) return;
    this.hardware = id;
    this.render();
  }

  setLanguage(language: string) {
    this.language = language;
    this.render();
  }

  set(area: Area, bytes: number | null) {
    this.bytes[area] = bytes;
    this.render();
  }

  render() {
    if (deviceStorage !== this) return;
    for (const area of ['history', 'intentions'] as const) {
      const reading = storageReading(area, this.bytes[area], this.hardware, this.language);
      for (const el of document.querySelectorAll<HTMLElement>(`[data-storage="${area}"]`)) {
        el.title = reading.title;
        el.textContent = reading.name + ': ' + reading.value;
        el.setAttribute('aria-label', reading.title + ': ' + reading.value);
        el.hidden = false;
      }
    }
  }
}

export let deviceStorage: DeviceStorage | null = null;

export function startStorage(language: string) {
  deviceStorage = new DeviceStorage(language);
  deviceStorage.render();
}

export function stopStorage() {
  deviceStorage = null;
  document.dispatchEvent(new CustomEvent('sr-hardware', { detail: '' }));
  for (const el of document.querySelectorAll<HTMLElement>('[data-storage]')) {
    el.hidden = true;
    el.textContent = '';
    el.removeAttribute('aria-label');
    el.removeAttribute('title');
  }
}
