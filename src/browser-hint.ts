import { translated } from './theme';

const hints: Record<string,string> = {
  "en": "Device connection needs Web Bluetooth. Try Chrome on a compatible device.",
  "de": "Die Geräteverbindung benötigt Web Bluetooth. Verwende dafür zum Beispiel Chrome auf einem kompatiblen Gerät.",
  "fr": "La connexion à l’appareil nécessite Web Bluetooth. Utilisez par exemple Chrome sur un appareil compatible.",
  "es": "La conexión con el dispositivo requiere Web Bluetooth. Prueba Chrome en un dispositivo compatible.",
  "pt": "A ligação ao dispositivo requer Web Bluetooth. Experimente o Chrome num dispositivo compatível.",
  "pl": "Połączenie z urządzeniem wymaga Web Bluetooth. Użyj na przykład Chrome na zgodnym urządzeniu.",
  "it": "Per collegare il dispositivo serve Web Bluetooth. Prova Chrome su un dispositivo compatibile."
};

window.addEventListener('DOMContentLoaded', () => {
  if ('bluetooth' in navigator && window.isSecureContext) return;
  const hint = document.createElement('p');
  hint.className = 'sr-browser-hint';
  document.querySelector('.sr-messages')?.append(hint);
  translated(lang => { hint.textContent = hints[lang] ?? hints.en!; });
});
