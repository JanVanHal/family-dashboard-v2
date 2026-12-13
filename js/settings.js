/* Browser-saved Google setup. localStorage wins; js/config.js is the fallback. */
const SETTINGS = (function () {
  const CLIENT_KEY = "family-dashboard-client-id";
  const SHEET_KEY = "family-dashboard-sheet-id";
  const SESSION_KEY = "family-dashboard-session";
  const SITE = "https://janvanhal.github.io/family-dashboard/";
  const FILE_CLIENT = CONFIG && CONFIG.CLIENT_ID ? String(CONFIG.CLIENT_ID).trim() : "";
  const FILE_SHEET = CONFIG && CONFIG.SHEET_ID ? String(CONFIG.SHEET_ID).trim() : "";

  let onChange = function () {};

  function readKey(key) {
    try {
      return localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function clientId() {
    const saved = readKey(CLIENT_KEY);
    if (saved !== null) return String(saved).trim();
    return FILE_CLIENT;
  }

  function sheetId() {
    const saved = readKey(SHEET_KEY);
    if (saved !== null) return String(saved).trim();
    return FILE_SHEET;
  }

  function apply() {
    CONFIG.CLIENT_ID = clientId();
    CONFIG.SHEET_ID = sheetId();
  }

  function dropSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (err) {
      /* private mode */
    }
  }

  function consumeLink() {
    let url;
    try {
      url = new URL(window.location.href);
    } catch (err) {
      apply();
      return;
    }
    const hasClient = url.searchParams.has("client_id");
    const hasSheet = url.searchParams.has("sheet_id");
    if (hasClient || hasSheet) {
      const client = String(url.searchParams.get("client_id") || "").trim();
      const sheet = String(url.searchParams.get("sheet_id") || "").trim();
      if (client && sheet) {
        const changed = client !== clientId() || sheet !== sheetId();
        try {
          localStorage.setItem(CLIENT_KEY, client);
          localStorage.setItem(SHEET_KEY, sheet);
        } catch (err) {
          /* keep going so the address bar is still cleaned */
        }
        if (changed) dropSession();
      }
      url.searchParams.delete("client_id");
      url.searchParams.delete("sheet_id");
      const search = url.searchParams.toString();
      const next = url.pathname + (search ? "?" + search : "") + url.hash;
      try {
        history.replaceState(null, "", next);
      } catch (err) {
        /* address bar can keep the params if the browser blocks it */
      }
    }
    apply();
  }

  function save(client, sheet) {
    const nextClient = String(client || "").trim();
    const nextSheet = String(sheet || "").trim();
    const changed = nextClient !== clientId() || nextSheet !== sheetId();
    localStorage.setItem(CLIENT_KEY, nextClient);
    localStorage.setItem(SHEET_KEY, nextSheet);
    apply();
    if (changed) dropSession();
    return { changed: changed };
  }

  function clearSaved() {
    const beforeClient = clientId();
    const beforeSheet = sheetId();
    localStorage.removeItem(CLIENT_KEY);
    localStorage.removeItem(SHEET_KEY);
    apply();
    const changed = beforeClient !== clientId() || beforeSheet !== sheetId();
    if (changed) dropSession();
    return { changed: changed };
  }

  function familyLink() {
    const url = new URL(SITE);
    url.searchParams.set("client_id", clientId());
    url.searchParams.set("sheet_id", sheetId());
    return url.toString();
  }

  function shorten(value) {
    const text = String(value || "");
    if (text.length <= 24) return text;
    return text.slice(0, 12) + "…" + text.slice(-6);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.focus();
      area.select();
      try {
        const ok = document.execCommand("copy");
        area.remove();
        if (ok) resolve();
        else reject(new Error("Could not copy the link."));
      } catch (err) {
        area.remove();
        reject(err);
      }
    });
  }

  function showCopyResult(id, ok) {
    const status = document.getElementById(id);
    if (!status) return;
    status.hidden = false;
    status.className = ok ? "muted" : "error";
    status.textContent = ok ? "Link copied" : "Could not copy the link.";
  }

  function copyFamilyLink(statusId) {
    if (!clientId() || !sheetId()) {
      const status = document.getElementById(statusId);
      if (status) {
        status.hidden = false;
        status.className = "error";
        status.textContent = "Save a Client ID and a Sheet ID first.";
      }
      return;
    }
    copyText(familyLink()).then(function () {
      showCopyResult(statusId, true);
    }).catch(function () {
      showCopyResult(statusId, false);
    });
  }

  function paintCard() {
    const box = document.getElementById("google-setup-status");
    if (!box) return;
    box.replaceChildren();
    const clientLine = document.createElement("p");
    const client = clientId();
    clientLine.textContent = client ? "Client ID: " + shorten(client) : "Client ID: not set";
    const sheetLine = document.createElement("p");
    sheetLine.textContent = sheetId() ? "Sheet ID: set" : "Sheet ID: not set";
    box.append(clientLine, sheetLine);
  }

  function prepareSetup(options) {
    const opts = options || {};
    const clientInput = document.getElementById("setup-client");
    const sheetInput = document.getElementById("setup-sheet");
    if (clientInput) clientInput.value = clientId();
    if (sheetInput) sheetInput.value = sheetId();
    const ready = !!(clientId() && sheetId());
    const after = document.getElementById("setup-after");
    const signIn = document.getElementById("setup-signin");
    if (after) after.hidden = !ready;
    if (signIn) signIn.hidden = !opts.signIn;
    if (typeof opts.announce === "string") {
      const status = document.getElementById("setup-status");
      if (status) status.textContent = opts.announce;
    }
    const copied = document.getElementById("setup-copy-status");
    if (copied && opts.announce === "") {
      copied.hidden = true;
      copied.textContent = "";
    }
    const error = document.getElementById("setup-error");
    if (error && opts.announce === "") error.hidden = true;
  }

  function bind() {
    document.getElementById("setup-form").addEventListener("submit", function (event) {
      event.preventDefault();
      const error = document.getElementById("setup-error");
      const client = document.getElementById("setup-client").value;
      const sheet = document.getElementById("setup-sheet").value;
      if (!String(client).trim() || !String(sheet).trim()) {
        error.hidden = false;
        error.textContent = "Enter both the Client ID and the Sheet ID.";
        return;
      }
      try {
        const result = save(client, sheet);
        error.hidden = true;
        document.getElementById("setup-status").textContent = "Saved on this browser.";
        document.getElementById("setup-after").hidden = false;
        const copied = document.getElementById("setup-copy-status");
        copied.hidden = true;
        copied.textContent = "";
        onChange({ type: "save", changed: result.changed });
      } catch (err) {
        error.hidden = false;
        error.textContent = "Could not save in this browser.";
      }
    });

    document.getElementById("setup-copy").addEventListener("click", function () {
      copyFamilyLink("setup-copy-status");
    });

    document.getElementById("setup-signin").addEventListener("click", function () {
      onChange({ type: "signin" });
    });

    document.getElementById("settings-change").addEventListener("click", function () {
      onChange({ type: "edit" });
    });

    document.getElementById("settings-copy").addEventListener("click", function () {
      copyFamilyLink("settings-copy-status");
    });

    document.getElementById("settings-clear").addEventListener("click", function () {
      const ok = window.confirm("Clear the Google Client ID and Sheet ID saved in this browser?");
      if (!ok) return;
      try {
        const result = clearSaved();
        const copied = document.getElementById("settings-copy-status");
        copied.hidden = true;
        copied.textContent = "";
        onChange({ type: "clear", changed: result.changed });
      } catch (err) {
        const copied = document.getElementById("settings-copy-status");
        copied.hidden = false;
        copied.className = "error";
        copied.textContent = "Could not clear the saved values in this browser.";
      }
    });
  }

  consumeLink();

  return {
    bind: bind,
    paintCard: paintCard,
    prepareSetup: prepareSetup,
    subscribe: function (fn) { onChange = fn; }
  };
})();
