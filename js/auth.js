/* Google Identity Services token flow. Access token stays in the browser only. */
const AUTH = (function () {
  const SCOPES = [
    "https://www.googleapis.com/auth/calendar.readonly",
    "https://www.googleapis.com/auth/gmail.readonly",
    "https://www.googleapis.com/auth/spreadsheets"
  ].join(" ");
  const STORAGE_KEY = "family-dashboard-session";

  let client = null;
  let token = "";
  let profile = null;
  let onChange = function () {};
  let pendingResolve = null;
  let pendingReject = null;

  function missingConfig() {
    const missing = [];
    const clientId = CONFIG && CONFIG.CLIENT_ID ? String(CONFIG.CLIENT_ID).trim() : "";
    const sheetId = CONFIG && CONFIG.SHEET_ID ? String(CONFIG.SHEET_ID).trim() : "";
    if (!clientId) missing.push("CLIENT_ID");
    if (!sheetId) missing.push("SHEET_ID");
    return missing;
  }

  function gisReady() {
    return !!(window.google && google.accounts && google.accounts.oauth2);
  }

  function waitForGis() {
    return new Promise(function (resolve, reject) {
      const started = Date.now();
      (function poll() {
        if (gisReady()) {
          resolve();
          return;
        }
        if (Date.now() - started > 10000) {
          reject(new Error("Google sign-in did not load. Check the network and refresh."));
          return;
        }
        setTimeout(poll, 40);
      })();
    });
  }

  function applySession(accessToken) {
    token = accessToken;
    sessionStorage.setItem(STORAGE_KEY, accessToken);
    SHEETS.configure(accessToken, String(CONFIG.SHEET_ID).trim());
  }

  function clearSession() {
    token = "";
    profile = null;
    sessionStorage.removeItem(STORAGE_KEY);
    const sheetId = CONFIG && CONFIG.SHEET_ID ? String(CONFIG.SHEET_ID).trim() : "";
    SHEETS.configure("", sheetId);
  }

  async function loadProfile(accessToken) {
    const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary", {
      headers: { Authorization: "Bearer " + accessToken }
    });
    if (res.status === 401) {
      const err = new Error("Google sign-in expired. Sign in again.");
      err.code = 401;
      throw err;
    }
    if (!res.ok) throw new Error("Could not read the signed-in Google account.");
    const cal = await res.json();
    const email = String(cal.id || "").toLowerCase();
    profile = {
      email: email,
      name: cal.summary && cal.summary !== email ? cal.summary : email
    };
  }

  async function finishToken(resp) {
    const ok = pendingResolve;
    const fail = pendingReject;
    pendingResolve = null;
    pendingReject = null;
    if (!resp || resp.error) {
      const err = new Error((resp && resp.error_description) || (resp && resp.error) || "Sign-in was cancelled.");
      if (fail) fail(err);
      return;
    }
    try {
      applySession(resp.access_token);
      await loadProfile(resp.access_token);
      if (ok) ok(profile);
    } catch (err) {
      clearSession();
      if (fail) fail(err);
    }
    onChange();
  }

  async function init() {
    if (missingConfig().length) return;
    await waitForGis();
    client = google.accounts.oauth2.initTokenClient({
      client_id: String(CONFIG.CLIENT_ID).trim(),
      scope: SCOPES,
      callback: function (resp) { finishToken(resp); }
    });
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (!saved) {
      onChange();
      return;
    }
    try {
      applySession(saved);
      await loadProfile(saved);
    } catch (err) {
      clearSession();
    }
    onChange();
  }

  function signIn() {
    if (!client) return Promise.reject(new Error("Sign-in is not ready yet."));
    return new Promise(function (resolve, reject) {
      pendingResolve = resolve;
      pendingReject = reject;
      client.requestAccessToken({ prompt: "select_account" });
    });
  }

  function signOut() {
    const current = token;
    CACHE.bump();
    CACHE.clear();
    CACHE.hideNote();
    clearSession();
    if (current && gisReady()) {
      google.accounts.oauth2.revoke(current, function () {});
    }
    onChange();
  }

  return {
    missingConfig: missingConfig,
    init: init,
    signIn: signIn,
    signOut: signOut,
    getToken: function () { return token; },
    getProfile: function () { return profile; },
    subscribe: function (fn) { onChange = fn; }
  };
})();
