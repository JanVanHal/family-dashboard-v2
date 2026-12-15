/* Multi-device cloud sync via Cloudflare Worker + KV (no OAuth). */
const SYNC = (function () {
  const CODE_KEY = "family-dashboard-sync-code";
  const URL_KEY = "family-dashboard-sync-url";
  const META_KEY = "family-dashboard-sync-meta";
  const SHARE_BASE = "https://janvanhal.github.io/family-dashboard-v2/";
  const POLL_MS = 30000;
  const PUSH_DEBOUNCE_MS = 1200;

  let pushTimer = null;
  let pollTimer = null;
  let inFlight = false;
  let dirty = false;
  let forcePullFirst = false;
  let currentState = "ok";
  let pendingInviteServer = "";
  let inviteAlreadyConfiguredNotice = false;

  function isValidHttpsUrl(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      return u.protocol === "https:" && Boolean(u.hostname);
    } catch (err) {
      return false;
    }
  }

  function getCode() {
    try {
      return (localStorage.getItem(CODE_KEY) || "").trim();
    } catch (err) {
      return "";
    }
  }

  function setCode(code) {
    const clean = String(code || "").trim();
    try {
      if (clean) localStorage.setItem(CODE_KEY, clean);
      else localStorage.removeItem(CODE_KEY);
    } catch (err) { /* ignore */ }
  }

  function getUrl() {
    try {
      return (localStorage.getItem(URL_KEY) || "").trim().replace(/\/+$/, "");
    } catch (err) {
      return "";
    }
  }

  function setUrl(url) {
    const clean = String(url || "").trim().replace(/\/+$/, "");
    try {
      if (clean) localStorage.setItem(URL_KEY, clean);
      else localStorage.removeItem(URL_KEY);
    } catch (err) { /* ignore */ }
  }

  function readMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (!raw) return { revision: 0, updatedAt: 0, fieldTs: {} };
      const parsed = JSON.parse(raw);
      return {
        revision: Number(parsed && parsed.revision) || 0,
        updatedAt: Number(parsed && parsed.updatedAt) || 0,
        fieldTs: (parsed && parsed.fieldTs && typeof parsed.fieldTs === "object") ? parsed.fieldTs : {}
      };
    } catch (err) {
      return { revision: 0, updatedAt: 0, fieldTs: {} };
    }
  }

  function writeMeta(meta) {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (err) { /* ignore */ }
  }

  function isEnabled() {
    return getCode().length >= 6 && /^https?:\/\//i.test(getUrl());
  }

  function status() {
    return { enabled: isEnabled(), state: currentState, revision: readMeta().revision };
  }

  function updatePill(state) {
    currentState = state || "ok";
    if (typeof CACHE !== "undefined" && CACHE.paintAge) {
      CACHE.paintAge();
    }
  }

  function touchField(field) {
    const meta = readMeta();
    meta.fieldTs[field] = Date.now();
    writeMeta(meta);
    schedulePush();
  }

  function readLocalScalars() {
    let dashboardName = "";
    let place = null;
    let palette = "terracotta";
    let layout = null;
    let budgetCategories = [];
    try { dashboardName = localStorage.getItem("family-dashboard-name") || ""; } catch (e) {}
    try { place = JSON.parse(localStorage.getItem("family-dashboard-place") || "null"); } catch (e) {}
    try { palette = localStorage.getItem("family-dashboard-palette") || "terracotta"; } catch (e) {}
    try { layout = JSON.parse(localStorage.getItem("family-dashboard-home-layout") || "null"); } catch (e) {}
    try {
      const rawCats = JSON.parse(localStorage.getItem("family-dashboard-budget-categories") || "[]");
      if (Array.isArray(rawCats)) budgetCategories = rawCats;
    } catch (e) {}
    return {
      dashboardName: dashboardName,
      place: place,
      palette: palette,
      layout: layout,
      budgetCategories: budgetCategories
    };
  }

  function buildPayload() {
    const tables = typeof SHEETS !== "undefined" && SHEETS.exportSyncTables ? SHEETS.exportSyncTables() : {};
    const scalars = readLocalScalars();
    const meta = readMeta();
    const fieldTs = Object.assign({}, meta.fieldTs || {});
    delete fieldTs.theme;
    return Object.assign({}, tables, scalars, { _fieldTs: fieldTs });
  }

  function applyRemoteScalars(data, forceAccept) {
    if (!data || typeof data !== "object") return;
    const remoteTs = data._fieldTs && typeof data._fieldTs === "object" ? data._fieldTs : {};
    const meta = readMeta();
    const localTs = meta.fieldTs || {};

    const shouldTake = function (key) {
      const r = Number(remoteTs[key]) || 0;
      const l = Number(localTs[key]) || 0;
      if (forceAccept && r > 0) return true;
      return r > l;
    };

    if (typeof data.dashboardName === "string" && shouldTake("dashboardName")) {
      try {
        const clean = data.dashboardName.trim();
        if (clean) localStorage.setItem("family-dashboard-name", clean);
        else localStorage.removeItem("family-dashboard-name");
      } catch (e) {}
      if (typeof SETTINGS !== "undefined" && SETTINGS.applyDashboardName) {
        SETTINGS.applyDashboardName(data.dashboardName);
      }
      const inp = document.getElementById("dashboard-name-input");
      if (inp) inp.value = data.dashboardName.trim() === "Dashboard" ? "" : data.dashboardName.trim();
      localTs.dashboardName = Number(remoteTs.dashboardName) || Date.now();
    }

    if (data.place && typeof data.place === "object" && shouldTake("place")) {
      try { localStorage.setItem("family-dashboard-place", JSON.stringify(data.place)); } catch (e) {}
      localTs.place = Number(remoteTs.place) || Date.now();
    }

    if (typeof data.palette === "string" && shouldTake("palette")) {
      try { localStorage.setItem("family-dashboard-palette", data.palette); } catch (e) {}
      if (typeof THEME !== "undefined" && THEME.applyPalette) THEME.applyPalette(data.palette);
      localTs.palette = Number(remoteTs.palette) || Date.now();
    }

    if (Array.isArray(data.budgetCategories) && shouldTake("budgetCategories")) {
      const cleanCats = data.budgetCategories
        .map(function (c) { return String(c || "").trim().slice(0, 40); })
        .filter(Boolean);
      try { localStorage.setItem("family-dashboard-budget-categories", JSON.stringify(cleanCats)); } catch (e) {}
      if (typeof BUDGET !== "undefined" && BUDGET.fillCategories) BUDGET.fillCategories();
      localTs.budgetCategories = Number(remoteTs.budgetCategories) || Date.now();
    }

    if (data.layout && typeof data.layout === "object" && shouldTake("layout")) {
      try { localStorage.setItem("family-dashboard-home-layout", JSON.stringify(data.layout)); } catch (e) {}
      if (typeof LAYOUT !== "undefined" && LAYOUT.apply) LAYOUT.apply(data.layout);
      localTs.layout = Number(remoteTs.layout) || Date.now();
    }

    meta.fieldTs = localTs;
    writeMeta(meta);
  }

  function applyServerData(data, revision, updatedAt, forceAccept) {
    if (!data || typeof data !== "object") return;
    if (typeof SHEETS !== "undefined" && SHEETS.applySyncTables) {
      SHEETS.applySyncTables(data);
    }
    applyRemoteScalars(data, forceAccept);
    const meta = readMeta();
    if (revision != null) meta.revision = Number(revision) || meta.revision;
    if (updatedAt != null) meta.updatedAt = Number(updatedAt) || meta.updatedAt;
    writeMeta(meta);
    document.dispatchEvent(new CustomEvent("sync-applied"));
  }

  async function apiFetch(path, options) {
    const code = getCode();
    const url = getUrl();
    if (!/^https?:\/\//i.test(url)) throw new Error("Enter a valid Sync server URL first.");
    if (code.length < 6) throw new Error("Sync code must be at least 6 characters.");
    const headers = Object.assign({ "X-Sync-Key": code }, (options && options.headers) || {});
    const res = await fetch(url + path, Object.assign({}, options, { headers: headers }));
    const json = await res.json().catch(function () { return null; });
    if (!res.ok) {
      throw new Error((json && json.error) || "Sync failed (" + res.status + ").");
    }
    return json;
  }

  async function pushNow() {
    if (!isEnabled() || inFlight) {
      if (inFlight) dirty = true;
      return null;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      updatePill("offline");
      return null;
    }
    inFlight = true;
    dirty = false;
    updatePill("updating");
    try {
      const payload = buildPayload();
      const res = await apiFetch("/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: payload, clientUpdatedAt: Date.now() })
      });
      if (res && res.data) {
        applyServerData(res.data, res.revision, res.updatedAt, false);
      }
      updatePill("ok");
      paintSettingsStatus("Synced (rev " + (res && res.revision ? res.revision : readMeta().revision) + ").");
      return res;
    } catch (err) {
      updatePill("offline");
      paintSettingsStatus((err && err.message) || "Offline — changes saved locally.", true);
      return null;
    } finally {
      inFlight = false;
      if (dirty) schedulePush();
    }
  }

  async function syncNow() {
    if (!isEnabled()) {
      updatePill("ok");
      return null;
    }
    if (inFlight) return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      updatePill("offline");
      return null;
    }
    inFlight = true;
    updatePill("updating");
    try {
      const res = await apiFetch("/sync", { method: "GET" });
      const meta = readMeta();
      const wasFirstPull = forcePullFirst;
      forcePullFirst = false;

      if (res && res.exists && res.data) {
        const remoteRev = Number(res.revision) || 0;
        if (wasFirstPull || remoteRev > meta.revision) {
          applyServerData(res.data, remoteRev, res.updatedAt, wasFirstPull);
        }
        inFlight = false;
        if (dirty) return await pushNow();
        updatePill("ok");
        paintSettingsStatus("Cloud synced (rev " + remoteRev + ").");
        return res;
      } else {
        inFlight = false;
        return await pushNow();
      }
    } catch (err) {
      inFlight = false;
      updatePill("offline");
      paintSettingsStatus((err && err.message) || "Could not reach sync server.", true);
      return null;
    }
  }

  function schedulePush() {
    if (!isEnabled()) return;
    dirty = true;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      pushTimer = null;
      pushNow();
    }, PUSH_DEBOUNCE_MS);
  }

  function consumeUrlParam() {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = (params.get("sync") || "").trim();
      const server = (params.get("server") || "").trim().replace(/\/+$/, "");
      const syncServer = (params.get("syncServer") || "").trim().replace(/\/+$/, "");
      let changed = false;
      if (/^https?:\/\//i.test(server)) {
        setUrl(server);
        params.delete("server");
        changed = true;
      }
      if (code.length >= 6) {
        setCode(code);
        const meta = readMeta();
        meta.revision = 0;
        writeMeta(meta);
        forcePullFirst = true;
        params.delete("sync");
        changed = true;
      }
      if (params.has("syncServer")) {
        if (isValidHttpsUrl(syncServer)) {
          if (isEnabled()) {
            inviteAlreadyConfiguredNotice = true;
          } else {
            pendingInviteServer = syncServer;
          }
        }
        params.delete("syncServer");
        changed = true;
      }
      if (changed) {
        const cleanQuery = params.toString();
        const nextUrl = window.location.pathname + (cleanQuery ? "?" + cleanQuery : "") + window.location.hash;
        window.history.replaceState(null, "", nextUrl);
      }
    } catch (err) { /* ignore */ }
  }

  function generateCode() {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    const part = function (len) {
      let s = "";
      for (let i = 0; i < len; i += 1) {
        s += chars[Math.floor(Math.random() * chars.length)];
      }
      return s;
    };
    return "fam-" + part(4) + "-" + part(4);
  }

  function paintSettingsStatus(msg, isError) {
    const el = document.getElementById("sync-settings-status");
    if (!el) return;
    el.textContent = msg || "";
    el.className = isError ? "error" : "muted";
  }

  function paintSettings() {
    const codeInput = document.getElementById("sync-code-input");
    const urlInput = document.getElementById("sync-url-input");
    const discBtn = document.getElementById("sync-disconnect");
    const copyBtn = document.getElementById("sync-copy-link");
    const inviteBanner = document.getElementById("sync-invite-banner");
    const inviteAccept = document.getElementById("sync-invite-accept");
    const inviteDismiss = document.getElementById("sync-invite-dismiss");

    if (pendingInviteServer && !isEnabled()) {
      if (urlInput && !urlInput.value) urlInput.value = pendingInviteServer;
      if (inviteBanner) inviteBanner.hidden = false;
    } else if (inviteAlreadyConfiguredNotice) {
      paintSettingsStatus("Family Sync is already configured on this device. Your existing connection was kept.");
      inviteAlreadyConfiguredNotice = false;
    }

    if (inviteAccept) {
      inviteAccept.addEventListener("click", function () {
        if (!isValidHttpsUrl(pendingInviteServer) || isEnabled()) {
          if (inviteBanner) inviteBanner.hidden = true;
          pendingInviteServer = "";
          return;
        }
        const newCode = generateCode();
        setUrl(pendingInviteServer);
        setCode(newCode);
        const meta = readMeta();
        meta.revision = 0;
        writeMeta(meta);
        forcePullFirst = true;
        pendingInviteServer = "";
        if (inviteBanner) inviteBanner.hidden = true;
        paintSettings();
        syncNow().then(function (res) {
          if (res && typeof UI !== "undefined") UI.toast("Family sync connected.", "success");
        });
      });
    }

    if (inviteDismiss) {
      inviteDismiss.addEventListener("click", function () {
        pendingInviteServer = "";
        if (inviteBanner) inviteBanner.hidden = true;
      });
    }
    const code = getCode();
    if (codeInput) codeInput.value = code;
    if (urlInput) urlInput.value = getUrl();
    if (discBtn) discBtn.hidden = !isEnabled();
    if (copyBtn) copyBtn.disabled = !isEnabled();
  }

  function bind() {
    paintSettings();
    updatePill(isEnabled() ? "updating" : "ok");

    const form = document.getElementById("family-sync-form");
    const codeInput = document.getElementById("sync-code-input");
    const urlInput = document.getElementById("sync-url-input");
    const genBtn = document.getElementById("sync-generate");
    const discBtn = document.getElementById("sync-disconnect");
    const copyBtn = document.getElementById("sync-copy-link");
    const inviteBanner = document.getElementById("sync-invite-banner");
    const inviteAccept = document.getElementById("sync-invite-accept");
    const inviteDismiss = document.getElementById("sync-invite-dismiss");

    if (pendingInviteServer && !isEnabled()) {
      if (urlInput && !urlInput.value) urlInput.value = pendingInviteServer;
      if (inviteBanner) inviteBanner.hidden = false;
    } else if (inviteAlreadyConfiguredNotice) {
      paintSettingsStatus("Family Sync is already configured on this device. Your existing connection was kept.");
      inviteAlreadyConfiguredNotice = false;
    }

    if (inviteAccept) {
      inviteAccept.addEventListener("click", function () {
        if (!isValidHttpsUrl(pendingInviteServer) || isEnabled()) {
          if (inviteBanner) inviteBanner.hidden = true;
          pendingInviteServer = "";
          return;
        }
        const newCode = generateCode();
        setUrl(pendingInviteServer);
        setCode(newCode);
        const meta = readMeta();
        meta.revision = 0;
        writeMeta(meta);
        forcePullFirst = true;
        pendingInviteServer = "";
        if (inviteBanner) inviteBanner.hidden = true;
        paintSettings();
        syncNow().then(function (res) {
          if (res && typeof UI !== "undefined") UI.toast("Family sync connected.", "success");
        });
      });
    }

    if (inviteDismiss) {
      inviteDismiss.addEventListener("click", function () {
        pendingInviteServer = "";
        if (inviteBanner) inviteBanner.hidden = true;
      });
    }

    if (genBtn && codeInput) {
      genBtn.addEventListener("click", function () {
        codeInput.value = generateCode();
        codeInput.focus();
      });
    }

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const code = codeInput ? codeInput.value.trim() : "";
        const url = urlInput ? urlInput.value.trim().replace(/\/+$/, "") : "";
        if (!/^https?:\/\//i.test(url)) {
          paintSettingsStatus("Enter a valid Sync server URL (https://...).", true);
          return;
        }
        if (code.length < 6) {
          paintSettingsStatus("Sync code must be at least 6 characters.", true);
          return;
        }
        const prevCode = getCode();
        const prevUrl = getUrl();
        setCode(code);
        setUrl(url);
        if (code !== prevCode || url !== prevUrl) {
          const meta = readMeta();
          meta.revision = 0;
          writeMeta(meta);
          forcePullFirst = true;
        }
        paintSettings();
        syncNow().then(function (res) {
          if (res && typeof UI !== "undefined") UI.toast("Family sync connected.", "success");
        });
      });
    }

    if (discBtn) {
      discBtn.addEventListener("click", function () {
        setCode("");
        if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
        dirty = false;
        paintSettings();
        paintSettingsStatus("Disconnected. Using local browser storage only.");
        updatePill("ok");
        if (typeof UI !== "undefined") UI.toast("Disconnected from cloud sync.", "info");
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        const code = getCode();
        const url = getUrl();
        if (code.length < 6 || !/^https?:\/\//i.test(url)) return;
        const link = SHARE_BASE + "?sync=" + encodeURIComponent(code) + "&server=" + encodeURIComponent(url);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(function () {
            paintSettingsStatus("Copied: " + link);
            if (typeof UI !== "undefined") UI.toast("Family sync link copied.", "success");
          }).catch(function () {
            paintSettingsStatus("Link: " + link);
          });
        } else {
          paintSettingsStatus("Link: " + link);
        }
      });
    }

    if (!pollTimer) {
      pollTimer = setInterval(function () {
        if (isEnabled() && document.visibilityState !== "hidden") syncNow();
      }, POLL_MS);
    }

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && isEnabled()) {
        syncNow();
      }
    });

    window.addEventListener("online", function () {
      if (isEnabled()) syncNow();
      else updatePill("ok");
    });

    if (isEnabled()) {
      syncNow();
    }
  }

  async function clearRemote() {
    if (!isEnabled()) return { skipped: true, ok: true };
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    dirty = false;
    const res = await fetch(getUrl() + "/sync", {
      method: "DELETE",
      headers: { "X-Sync-Key": getCode() }
    });
    let payload = null;
    try { payload = await res.json(); } catch (err) { /* ignore */ }
    if (!res.ok) {
      throw new Error((payload && payload.error) || ("Cloud reset failed (" + res.status + ")"));
    }
    return payload || { ok: true, cleared: true };
  }

  return {
    consumeUrlParam: consumeUrlParam,
    bind: bind,
    syncNow: syncNow,
    pushNow: pushNow,
    schedulePush: schedulePush,
    clearRemote: clearRemote,
    touchField: touchField,
    isEnabled: isEnabled,
    status: status,
    paintSettings: paintSettings
  };
})();
window.SYNC = SYNC;
