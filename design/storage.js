// Generated from src/storage.ts. Run npm run compile after editing.

// src/storage.ts
var historySizes = /* @__PURE__ */ new Map([
  ["esp32-01", 147456],
  ["esp32-c3-01", 147456],
  ["esp32-s3-touch-amoled-1-75", 262144],
  ["esp32-s3-touch-amoled-1-8", 262144],
  ["esp32-s3-touch-amoled-1-8-landscape", 262144],
  ["esp32-s3-touch-amoled-1-8-portrait", 262144]
]);
var labels = {
  de: {
    history: ["Verlauf", "Gr\xF6\xDFe von history.bin im Verh\xE4ltnis zur Verlaufspartition"],
    intentions: ["Anliegen", "Gesch\xE4tzter Speicherbedarf der gespeicherten Gebetsanliegen (NVS)"]
  },
  en: {
    history: ["History", "Size of history.bin relative to the history partition"],
    intentions: ["Intentions", "Estimated storage used by saved intentions (NVS)"]
  },
  pl: {
    history: ["Historia", "Rozmiar history.bin wzgl\u0119dem partycji historii"],
    intentions: ["Intencje", "Szacowane miejsce zaj\u0119te przez zapisane intencje (NVS)"]
  },
  es: {
    history: ["Historial", "Tama\xF1o de history.bin respecto a la partici\xF3n del historial"],
    intentions: ["Intenciones", "Espacio estimado de las intenciones guardadas (NVS)"]
  },
  fr: {
    history: ["Historique", "Taille de history.bin par rapport \xE0 la partition de l\u2019historique"],
    intentions: ["Intentions", "Espace estim\xE9 des intentions enregistr\xE9es (NVS)"]
  },
  pt: {
    history: ["Hist\xF3rico", "Tamanho de history.bin em rela\xE7\xE3o \xE0 parti\xE7\xE3o do hist\xF3rico"],
    intentions: ["Inten\xE7\xF5es", "Espa\xE7o estimado das inten\xE7\xF5es salvas (NVS)"]
  }
};
function storageReading(area, bytes, hardware, language) {
  const locale = Object.hasOwn(labels, language) ? language : "en";
  const [name, hint] = labels[locale][area];
  const size = historySizes.get(hardware.trim().toLowerCase());
  const total = area === "intentions" && size ? 20480 : size;
  const format = (n) => n.toLocaleString(locale) + " B";
  const title = total ? hint + " (" + format(total) + ")" : hint;
  if (bytes === null || !Number.isSafeInteger(bytes) || bytes < 0) return { name, title, value: "\u2014" };
  let value = (area === "intentions" && bytes > 0 ? "\u2248 " : "") + format(bytes);
  if (total && bytes <= total) {
    const ratio = bytes / total;
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
    const text = ratio > 0 && ratio < 1e-3 ? "<" + percent.format(1e-3) : ratio < 1 && ratio > 0.999 ? ">" + percent.format(0.999) : percent.format(ratio);
    value += " \xB7 " + text;
  }
  return { name, title, value };
}
var DeviceStorage = class {
  constructor(language) {
    this.language = language;
  }
  hardware = "";
  bytes = { history: null, intentions: null };
  get historyCapacity() {
    return historySizes.get(this.hardware.trim().toLowerCase());
  }
  setHardware(id) {
    if (typeof id !== "string" || id === this.hardware) return;
    this.hardware = id;
    this.render();
  }
  setLanguage(language) {
    this.language = language;
    this.render();
  }
  set(area, bytes) {
    this.bytes[area] = bytes;
    this.render();
  }
  render() {
    if (deviceStorage !== this) return;
    for (const area of ["history", "intentions"]) {
      const reading = storageReading(area, this.bytes[area], this.hardware, this.language);
      for (const el of document.querySelectorAll(`[data-storage="${area}"]`)) {
        el.title = reading.title;
        el.textContent = reading.name + ": " + reading.value;
        el.setAttribute("aria-label", reading.title + ": " + reading.value);
        el.hidden = false;
      }
    }
  }
};
var deviceStorage = null;
function startStorage(language) {
  deviceStorage = new DeviceStorage(language);
  deviceStorage.render();
}
function stopStorage() {
  deviceStorage = null;
  document.dispatchEvent(new CustomEvent("sr-hardware", { detail: "" }));
  for (const el of document.querySelectorAll("[data-storage]")) {
    el.hidden = true;
    el.textContent = "";
    el.removeAttribute("aria-label");
    el.removeAttribute("title");
  }
}
export {
  deviceStorage,
  startStorage,
  stopStorage,
  storageReading
};
