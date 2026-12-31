/* Last visit, per Google account. Emails and calendars stay with that account. */
const CACHE = (function () {
  const PREFIX = "family-dashboard-cache:";
  let epoch = 0;
  let lastSyncAt = 0;
  let ticker = null;

  function email() {
    const profile = AUTH.getProfile();
    return profile && profile.email ? String(profile.email).toLowerCase() : "";
  }

  function storageKey() {
    const who = email();
    return who ? PREFIX + who : "";
  }

  function readBag() {
    const id = storageKey();
    if (!id) return null;
    try {
      const raw = localStorage.getItem(id);
      if (!raw) return {};
      const bag = JSON.parse(raw);
      return bag && typeof bag === "object" ? bag : {};
    } catch (err) {
      return {};
    }
  }

  function writeBag(bag) {
    const id = storageKey();
    if (!id) return;
    try {
      localStorage.setItem(id, JSON.stringify(bag));
    } catch (err) {
      /* private mode or a full disk */
    }
  }

  function get(name) {
    const bag = readBag();
    if (!bag || !Object.prototype.hasOwnProperty.call(bag, name)) return null;
    return bag[name];
  }

  function set(name, value) {
    const bag = readBag();
    if (!bag) return;
    bag[name] = value;
    writeBag(bag);
  }

  function clear() {
    const id = storageKey();
    if (!id) return;
    try { localStorage.removeItem(id); } catch (err) { /* ignore */ }
  }

  function setPill(text, state) {
    const pill = document.getElementById("sync-pill");
    if (!pill) return;
    const show = !!text;
    pill.hidden = !show;
    pill.classList.toggle("is-synced", state === "ok");
    pill.classList.toggle("is-updating", state === "updating");
    pill.classList.toggle("is-offline", state === "offline" || state === "local");
    if (text) {
      const label = text + " — click to refresh";
      pill.title = label;
      pill.setAttribute("aria-label", label);
    }
  }

  function paintAge() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setPill("Offline", "offline");
      return;
    }
    if (window.SYNC && SYNC.isEnabled && SYNC.isEnabled()) {
      const state = SYNC.status ? SYNC.status() : { state: "ok" };
      if (state.state === "updating") setPill("Syncing…", "updating");
      else if (state.state === "offline") setPill("Offline", "offline");
      else setPill("Cloud synced", "ok");
      return;
    }
    setPill("Local only", "local");
  }

  function updating() {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setPill("Offline", "offline");
      return;
    }
    setPill("Syncing…", "updating");
  }

  function updated() {
    lastSyncAt = Date.now();
    paintAge();
    if (!ticker) {
      ticker = setInterval(paintAge, 30000);
      window.addEventListener("online", paintAge);
      window.addEventListener("offline", paintAge);
    }
  }

  function hideNote() {
    lastSyncAt = 0;
    setPill("", "");
  }

  return {
    get: get,
    set: set,
    clear: clear,
    bump: function () { epoch += 1; },
    generation: function () { return epoch; },
    updating: updating,
    updated: updated,
    setPill: setPill,
    paintAge: paintAge,
    hideNote: hideNote
  };
})();
