/* Light or dark, plus a colour set. Both are saved on this browser.
   index.html applies the saved values before the stylesheet loads. */
const THEME = (function () {
  const MODE_KEY = "family-dashboard-theme";
  const PALETTE_KEY = "family-dashboard-palette";
  const PALETTES = ["terracotta", "ocean", "forest", "lavender"];

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (err) {
      /* private mode */
    }
  }

  function applyMode(mode) {
    const theme = mode === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", theme);
    const button = document.getElementById("theme-toggle");
    if (!button) return;
    const dark = theme === "dark";
    button.textContent = dark ? "Light" : "Dark";
    button.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  }

  function paletteName(value) {
    return PALETTES.indexOf(value) >= 0 ? value : "terracotta";
  }

  function applyPalette(name) {
    const next = paletteName(name);
    document.documentElement.setAttribute("data-palette", next);
    document.querySelectorAll("[data-palette-choice]").forEach(function (button) {
      const on = button.getAttribute("data-palette-choice") === next;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function bind() {
    const savedMode = read(MODE_KEY);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyMode(savedMode || (prefersDark ? "dark" : "light"));
    applyPalette(read(PALETTE_KEY));
    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
      toggle.addEventListener("click", function () {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        write(MODE_KEY, next);
        applyMode(next);
        if (window.SYNC) SYNC.touchField("theme");
      });
    }
    document.querySelectorAll("[data-palette-choice]").forEach(function (button) {
      button.addEventListener("click", function () {
        const next = paletteName(button.getAttribute("data-palette-choice"));
        write(PALETTE_KEY, next);
        applyPalette(next);
        if (window.SYNC) SYNC.touchField("palette");
      });
    });
  }

  return {
    bind: bind,
    applyMode: applyMode,
    applyPalette: applyPalette
  };
})();
