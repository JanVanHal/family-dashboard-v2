/* Dashboard name, local backup, import, reset, and clear controls in Settings. */
const SETTINGS = (function () {
  const NAME_KEY = "family-dashboard-name";
  const DEFAULT_NAME = "Dashboard";

  function getDashboardName() {
    try {
      const saved = localStorage.getItem(NAME_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch (err) { /* ignore */ }
    return DEFAULT_NAME;
  }

  function applyDashboardName(name) {
    const label = (name && name.trim()) ? name.trim() : DEFAULT_NAME;
    const brandTitle = document.getElementById("brand-title");
    const sidebarTitle = document.getElementById("sidebar-brand-title");
    if (brandTitle) brandTitle.textContent = label;
    if (sidebarTitle) sidebarTitle.textContent = label;
    document.title = label;
  }

  function saveDashboardName(raw, announce) {
    const clean = String(raw || "").trim();
    try {
      if (clean) localStorage.setItem(NAME_KEY, clean);
      else localStorage.removeItem(NAME_KEY);
    } catch (err) { /* ignore */ }
    applyDashboardName(clean);
    if (window.SYNC) SYNC.touchField("dashboardName");
    if (announce && typeof UI !== "undefined") {
      UI.toast(clean ? "Dashboard name saved." : "Dashboard name reset.", "success");
    }
  }

  function setStatus(msg, isError) {
    const el = document.getElementById("local-data-status");
    if (el) {
      el.textContent = msg || "";
      el.className = isError ? "error" : "muted";
    }
    if (msg && typeof UI !== "undefined") UI.toast(msg, isError ? "error" : "success");
  }

  function exportJson() {
    try {
      const json = SHEETS.exportData();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "family-dashboard-backup-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      setStatus("Exported local backup JSON.");
    } catch (err) {
      setStatus((err && err.message) || "Could not export backup.", true);
    }
  }

  function importJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        SHEETS.importData(String(reader.result || ""));
        setStatus("Imported backup JSON. Reloading…");
        setTimeout(function () { window.location.reload(); }, 400);
      } catch (err) {
        setStatus((err && err.message) || "Invalid JSON backup file.", true);
      }
    };
    reader.readAsText(file);
  }

  function resetDemo() {
    if (!window.confirm("Replace current local data with starter demo data?")) return;
    SHEETS.clearAll(true);
    setStatus("Demo data restored. Reloading…");
    setTimeout(function () { window.location.reload(); }, 300);
  }

  function clearAll() {
    if (!window.confirm("Clear ALL local family data (events, lists, meals, board, members)?")) return;
    SHEETS.clearAll(false);
    setStatus("All local data cleared. Reloading…");
    setTimeout(function () { window.location.reload(); }, 300);
  }

  function clearAllStorageKeys() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.indexOf("family-dashboard") === 0) keys.push(key);
      }
      keys.forEach(function (key) { localStorage.removeItem(key); });
    } catch (err) { /* ignore */ }
  }

  async function resetFactoryDefault() {
    if (!window.confirm("Reset to factory defaults? This will erase all local events, lists, budget, notes, and custom settings.")) return;
    if (!window.confirm("Final confirmation: this will also wipe your synced Cloudflare cloud data for this sync code so it cannot be recovered. Continue?")) return;

    const btn = document.getElementById("factory-reset");
    if (btn) btn.disabled = true;

    if (window.SYNC && SYNC.isEnabled()) {
      try {
        await SYNC.clearRemote();
      } catch (err) {
        const msg = (err && err.message) || "Could not reach sync server.";
        setStatus("Warning: Could not clear Cloudflare cloud data (" + msg + ").", true);
        if (!window.confirm("Warning: Could not clear Cloudflare cloud data (" + msg + ").\n\nReset this browser's local data anyway?")) {
          if (btn) btn.disabled = false;
          return;
        }
      }
    }

    clearAllStorageKeys();
    SHEETS.clearAll(true);
    applyDashboardName("");
    const nameInput = document.getElementById("dashboard-name-input");
    if (nameInput) nameInput.value = "";
    if (window.SYNC && SYNC.paintSettings) SYNC.paintSettings();
    setStatus("Factory defaults restored. Reloading…");
    setTimeout(function () { window.location.reload(); }, 500);
  }

  function bind() {
    const currentName = getDashboardName();
    applyDashboardName(currentName);

    const nameForm = document.getElementById("dashboard-name-form");
    const nameInput = document.getElementById("dashboard-name-input");
    const nameReset = document.getElementById("dashboard-name-reset");
    if (nameInput) {
      nameInput.value = currentName === DEFAULT_NAME ? "" : currentName;
      nameInput.addEventListener("input", function () {
        saveDashboardName(nameInput.value, false);
      });
    }
    if (nameForm) {
      nameForm.addEventListener("submit", function (event) {
        event.preventDefault();
        saveDashboardName(nameInput ? nameInput.value : "", true);
      });
    }
    if (nameReset) {
      nameReset.addEventListener("click", function () {
        if (nameInput) nameInput.value = "";
        saveDashboardName("", true);
      });
    }

    const exp = document.getElementById("local-export");
    const imp = document.getElementById("local-import");
    const reseed = document.getElementById("local-reseed");
    const clr = document.getElementById("local-clear");
    const factory = document.getElementById("factory-reset");
    if (exp) exp.addEventListener("click", exportJson);
    if (imp) {
      imp.addEventListener("change", function () {
        if (imp.files && imp.files[0]) importJson(imp.files[0]);
        imp.value = "";
      });
    }
    if (reseed) reseed.addEventListener("click", resetDemo);
    if (clr) clr.addEventListener("click", clearAll);
    if (factory) factory.addEventListener("click", resetFactoryDefault);
  }

  return {
    bind: bind,
    applyDashboardName: applyDashboardName,
    consumeLink: function () {},
    paintCard: function () {},
    prepareSetup: function () {},
    subscribe: function () {}
  };
})();
