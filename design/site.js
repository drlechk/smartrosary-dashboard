// Generated from src/main.ts. Run npm run compile after editing.
"use strict";
(() => {
  // src/project-links.ts
  var projectLabels = {
    "en": [
      "Privacy",
      "About us"
    ],
    "de": [
      "Datenschutz",
      "\xDCber uns"
    ],
    "pl": [
      "Prywatno\u015B\u0107",
      "O nas"
    ],
    "fr": [
      "Confidentialit\xE9",
      "\xC0 propos"
    ],
    "es": [
      "Privacidad",
      "Sobre nosotros"
    ],
    "pt": [
      "Privacidade",
      "Sobre n\xF3s"
    ],
    "it": [
      "Privacy",
      "Chi siamo"
    ],
    "la": [
      "De notitiis privatis",
      "De nobis"
    ]
  };
  function projectLinks() {
    const language = document.documentElement.lang.toLowerCase().split("-")[0] || "en";
    const page = ["en", "pl", "de", "fr", "pt", "es"].includes(language) ? language : "en";
    const labels = projectLabels[language] ?? projectLabels.en;
    const base = "https://drlechk.github.io/smartrosary/";
    for (const group of document.querySelectorAll(".sr-project-links")) {
      const links = group.querySelectorAll("a");
      for (const [i, prefix] of ["", "privacy-", "about-"].entries()) {
        const link = links[i];
        if (!link) continue;
        link.textContent = ["Smart Rosary", ...labels][i];
        link.href = base + prefix + page + ".html";
        link.hreflang = page;
      }
    }
  }
  addEventListener("DOMContentLoaded", () => {
    projectLinks();
    new MutationObserver(projectLinks).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  });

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
  function enableTheme() {
    const root = document.documentElement;
    const previous = document.querySelector("#themeToggle");
    const button = document.querySelector("#sr-mode");
    if (!button) return;
    const preference = matchMedia("(prefers-color-scheme: dark)");
    const key = "dashboard-theme";
    let saved = null;
    try {
      saved = localStorage.getItem(key);
    } catch {
    }
    if (saved !== "light" && saved !== "dark") saved = null;
    let dark = false;
    function refreshLabel(lang) {
      if (!button) return;
      button.title = modes[lang][dark ? 0 : 1];
      button.setAttribute("aria-label", button.title);
      button.textContent = dark ? "\u2600" : "\u263E";
    }
    function apply() {
      dark = saved ? saved === "dark" : preference.matches;
      const mode = dark ? "dark" : "light";
      root.dataset.srTheme = mode;
      root.dataset.theme = mode;
      root.classList.toggle("theme-light", !dark);
      document.body.classList.toggle("theme-light", !dark);
      document.body.classList.toggle("dark", dark);
      refreshLabel(locale());
      document.dispatchEvent(new CustomEvent("sr-theme", { detail: mode }));
    }
    apply();
    previous?.setAttribute("hidden", "");
    button.hidden = false;
    translated(refreshLabel);
    button.addEventListener("click", () => {
      saved = dark ? "light" : "dark";
      try {
        localStorage.setItem(key, saved);
      } catch {
      }
      apply();
    });
    preference.addEventListener("change", () => {
      if (!saved) apply();
    });
  }

  // src/browser-hint.ts
  var hints = {
    "en": "Device connection needs Web Bluetooth. Try Chrome on a compatible device.",
    "de": "Die Ger\xE4teverbindung ben\xF6tigt Web Bluetooth. Verwende daf\xFCr zum Beispiel Chrome auf einem kompatiblen Ger\xE4t.",
    "fr": "La connexion \xE0 l\u2019appareil n\xE9cessite Web Bluetooth. Utilisez par exemple Chrome sur un appareil compatible.",
    "es": "La conexi\xF3n con el dispositivo requiere Web Bluetooth. Prueba Chrome en un dispositivo compatible.",
    "pt": "A liga\xE7\xE3o ao dispositivo requer Web Bluetooth. Experimente o Chrome num dispositivo compat\xEDvel.",
    "pl": "Po\u0142\u0105czenie z urz\u0105dzeniem wymaga Web Bluetooth. U\u017Cyj na przyk\u0142ad Chrome na zgodnym urz\u0105dzeniu.",
    "it": "Per collegare il dispositivo serve Web Bluetooth. Prova Chrome su un dispositivo compatibile."
  };
  window.addEventListener("DOMContentLoaded", () => {
    if ("bluetooth" in navigator && window.isSecureContext) return;
    const hint = document.createElement("p");
    hint.className = "sr-browser-hint";
    document.querySelector(".sr-messages")?.append(hint);
    translated((lang) => {
      hint.textContent = hints[lang] ?? hints.en;
    });
  });

  // src/language-links.ts
  function localizeLinks() {
    const root = document.documentElement;
    const lang = root.lang.split("-")[0];
    if (!lang || !/^(de|en|pl|es|fr|pt|it|la)$/.test(lang)) return;
    for (const anchor of document.querySelectorAll("a[href]:not([download])")) {
      if (anchor.getAttribute("href")?.startsWith("#")) continue;
      const url = new URL(anchor.href, location.href);
      const published = url.hostname === "drlechk.github.io" && /^\/smartrosary(?:-(?:dashboard|web-installer|howto|history-editor|intentions(?:-editor)?|audio))?\//.test(url.pathname);
      const local = root.dataset.site === "landing-page" && url.origin === location.origin;
      if (!(published || local) || !/(?:\/|\.html)$/.test(url.pathname)) continue;
      url.searchParams.set(url.pathname.includes("/smartrosary-audio/") ? "ui" : "lang", lang);
      if (anchor.href !== url.href) anchor.href = url.href;
    }
    const current = new URL(location.href);
    const parameter = root.dataset.site === "audio" ? "ui" : "lang";
    if (current.searchParams.has(parameter) && current.searchParams.get(parameter) !== lang) {
      current.searchParams.set(parameter, lang);
      try {
        history.replaceState(history.state, "", current);
      } catch {
      }
    }
  }
  window.addEventListener("DOMContentLoaded", () => setTimeout(() => {
    new MutationObserver(localizeLinks).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    localizeLinks();
  }, 0));
  window.addEventListener("pageshow", localizeLinks);

  // src/mobile-menu.ts
  function mobileMenu(nav, tools) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "sr-burger";
    button.innerHTML = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5h18M3 12h18M3 19h18"/></svg>';
    nav.id = "sr-navigation";
    nav.classList.add("sr-menu");
    button.setAttribute("aria-controls", nav.id);
    tools.append(button);
    function toggle(open) {
      button.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("sr-open", open);
    }
    toggle(false);
    translated((lang) => {
      button.setAttribute("aria-label", lang === "de" ? "Men\xFC" : lang === "es" ? "Men\xFA" : "Menu");
    });
    button.addEventListener("click", () => toggle(!nav.classList.contains("sr-open")));
    document.addEventListener("click", (e) => {
      if (!(e.target instanceof Element) || button.contains(e.target)) return;
      if (nav.contains(e.target) && e.target.closest("a")) button.focus({ preventScroll: true });
      toggle(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("sr-open")) {
        toggle(false);
        button.focus();
      }
    });
    document.addEventListener("focusin", (e) => {
      if (e.target instanceof Element && !nav.contains(e.target) && !button.contains(e.target)) toggle(false);
    });
  }
  function labelActions() {
    document.querySelectorAll(".toolbar-top button").forEach((button) => {
      const label = () => {
        button.title = button.textContent?.trim() ?? "";
      };
      new MutationObserver(label).observe(button, { childList: true, subtree: true, characterData: true });
      label();
    });
  }

  // src/main.ts
  var menu = {
    pl: ["Przegl\u0105d", "Historia", "Statystyki", "Intencje", "Tapeta", "Pliki", "Sterowanie", "Ustawienia"],
    en: ["Overview", "History", "Statistics", "Intentions", "Wallpaper", "File browser", "Remote", "Settings"],
    de: ["\xDCbersicht", "Verlauf", "Statistik", "Anliegen", "Hintergrund", "Dateibrowser", "Fernsteuerung", "Einstellungen"],
    fr: ["Aper\xE7u", "Historique", "Statistiques", "Intentions", "Fond d\u2019\xE9cran", "Fichiers", "T\xE9l\xE9commande", "R\xE9glages"],
    es: ["Resumen", "Historial", "Estad\xEDsticas", "Intenciones", "Fondo", "Archivos", "Control remoto", "Ajustes"],
    pt: ["Resumo", "Hist\xF3rico", "Estat\xEDsticas", "Inten\xE7\xF5es", "Fundo", "Ficheiros", "Controle remoto", "Configura\xE7\xF5es"],
    it: ["Panoramica", "Cronologia", "Statistiche", "Intenzioni", "Sfondo", "File", "Telecomando", "Impostazioni"],
    la: ["Conspectus", "Historia", "Numeri", "Intentiones", "Imago", "Fasciculi", "Moderamen", "Optiones"]
  };
  var readings = {
    de: "Akku, Ger\xE4tezeit und Signalst\xE4rke",
    en: "Battery, device time and signal strength",
    pl: "Bateria, czas urz\u0105dzenia i si\u0142a sygna\u0142u",
    fr: "Batterie, heure de l\u2019appareil et puissance du signal",
    es: "Bater\xEDa, hora del dispositivo e intensidad de la se\xF1al",
    pt: "Bateria, hora do dispositivo e intensidade do sinal"
  };
  var sections = ["overviewTitle", "historyTitle", "avgTitle", "intentionsTitle", "wpTitle", "filesTitle", "rcTitle", "settingsTitle"];
  function navigation() {
    const wrapper = document.querySelector(".wrap");
    if (!wrapper) return;
    const heading = document.getElementById("sectionTitle");
    const sectionItems = wrapper.querySelectorAll(
      ".grid > [data-section], .sr-messages > [data-section]"
    );
    const nav = document.createElement("nav");
    nav.className = "sr-tabs";
    const links = sections.map((id) => {
      const link = document.createElement("a");
      link.href = "#" + id;
      link.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, "", link.hash);
        showSection(id);
        window.scrollTo(0, 0);
      });
      nav.append(link);
      return link;
    });
    const help = document.createElement("a");
    const helpUrl = new URL("https://drlechk.github.io/smartrosary-howto/howto/dashboard.html");
    const helpLabels = {
      de: "Dashboard-Hilfe",
      en: "Dashboard help",
      pl: "Pomoc panelu",
      fr: "Aide du tableau de bord",
      es: "Ayuda del panel",
      pt: "Ajuda do painel",
      it: "Guida alla dashboard",
      la: "Auxilium tabulae"
    };
    help.className = "sr-help";
    help.target = "_blank";
    help.rel = "noopener";
    help.innerHTML = '<svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9.4"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.4Q12 12.3 12 13.6M12 16.8v.1"/></svg><span></span>';
    nav.append(help);
    document.addEventListener("sr-hardware", (event) => {
      const id = String(event.detail ?? "").trim().toLowerCase();
      const model = id === "esp32-c3" ? "esp32-c3-01" : id === "esp32-s3-touch-amoled-1-8" ? id + "-portrait" : id;
      if (/^esp32-(c3-01|s3-touch-amoled-1-(75|8-(portrait|landscape)))$/.test(model)) {
        helpUrl.searchParams.set("device", model);
      } else helpUrl.searchParams.delete("device");
      help.href = helpUrl.href;
    });
    function showSection(active) {
      helpUrl.hash = active;
      help.href = helpUrl.href;
      heading.textContent = links[sections.indexOf(active)].textContent;
      sectionItems.forEach((item) => item.classList.toggle("sr-inactive", item.dataset.section !== active));
      document.dispatchEvent(new CustomEvent("sr-section", { detail: active }));
      links.forEach((link, index) => {
        if (sections[index] === active) {
          link.setAttribute("aria-current", "page");
          const left = link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2;
          nav.scrollLeft = Math.max(0, left);
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }
    function fromLocation() {
      const target = document.getElementById(location.hash.slice(1));
      const editor = target?.closest("#historyEditor");
      if (editor && document.getElementById("connectBtn")?.dataset.connected === "true") editor.open = true;
      const section = target?.closest("[data-section]")?.dataset.section;
      showSection(sections.find((id) => id === section) ?? sections[0]);
    }
    const bar = document.querySelector(".sr-bar");
    const tools = bar?.querySelector(".header-controls");
    if (!bar || !tools) return;
    mobileMenu(nav, tools);
    bar.after(nav);
    const narrow = matchMedia("(max-width:930px)");
    function placeMenu() {
      if (narrow.matches) tools.after(nav);
      else bar.after(nav);
    }
    narrow.addEventListener("change", placeMenu);
    placeMenu();
    translated((lang) => {
      helpUrl.searchParams.set("lang", lang);
      help.title = helpLabels[lang];
      help.setAttribute("aria-label", help.title);
      help.querySelector("span").textContent = help.title;
      document.querySelector(".overview-status")?.setAttribute("aria-label", readings[lang] ?? readings.en);
      links.forEach((link, i) => {
        link.textContent = menu[lang][i] ?? "";
      });
      fromLocation();
    });
    addEventListener("popstate", fromLocation);
    addEventListener("hashchange", fromLocation);
    if (bar) new ResizeObserver(() => {
      document.documentElement.style.setProperty("--toolbar-height", bar.clientHeight + "px");
    }).observe(bar);
  }
  addEventListener("DOMContentLoaded", () => {
    enableTheme();
    labelActions();
    navigation();
  });
})();
