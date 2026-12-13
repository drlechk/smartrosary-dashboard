// Generated from src/main.ts. Run npm run compile after editing.
"use strict";
(() => {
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

  // src/main.ts
  var menu = {
    pl: ["Przegl\u0105d", "Historia", "Statystyki", "Intencje", "Tapeta", "Sterowanie", "Ustawienia"],
    en: ["Overview", "History", "Statistics", "Intentions", "Wallpaper", "Remote", "Settings"],
    de: ["\xDCbersicht", "Verlauf", "Statistik", "Anliegen", "Hintergrund", "Fernsteuerung", "Einstellungen"],
    fr: ["Aper\xE7u", "Historique", "Statistiques", "Intentions", "Fond d\u2019\xE9cran", "T\xE9l\xE9commande", "R\xE9glages"],
    es: ["Resumen", "Historial", "Estad\xEDsticas", "Intenciones", "Fondo", "Control remoto", "Ajustes"],
    pt: ["Resumo", "Hist\xF3rico", "Estat\xEDsticas", "Inten\xE7\xF5es", "Fundo", "Controle remoto", "Configura\xE7\xF5es"],
    it: ["Panoramica", "Cronologia", "Statistiche", "Intenzioni", "Sfondo", "Telecomando", "Impostazioni"],
    la: ["Conspectus", "Historia", "Numeri", "Intentiones", "Imago", "Moderamen", "Optiones"]
  };
  function navigation() {
    const targets = ["overviewTitle", "historyTitle", "avgTitle", "intentionsTitle", "wpTitle", "rcTitle", "settingsTitle"];
    const nav = document.createElement("nav");
    nav.className = "sr-tabs";
    const links = targets.map((id) => {
      const link = document.createElement("a");
      link.href = "#" + id;
      nav.append(link);
      return link;
    });
    const mark = () => links.forEach((link) => {
      if (link.hash === (location.hash || "#overviewTitle")) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    translated((lang) => links.forEach((link, i) => {
      link.textContent = menu[lang][i] ?? "";
    }));
    document.querySelector(".wrap")?.before(nav);
    addEventListener("hashchange", mark);
    mark();
    const bar = document.querySelector(".toolbar-wrap");
    if (bar) new ResizeObserver(() => {
      document.documentElement.style.scrollPaddingTop = bar.clientHeight + 20 + "px";
    }).observe(bar);
  }
  addEventListener("DOMContentLoaded", () => {
    enableTheme();
    navigation();
  });
})();
