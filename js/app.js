/* Wires panels, theme, setup, and sign-in. New panels: add a nav button, a section, and a js file. */
(function () {
  const VIEWS = [
    "view-setup", "view-signin", "view-home", "view-calendar", "view-lists", "view-members",
    "view-mail", "view-messages", "view-meals", "view-info", "view-settings"
  ];
  let view = "home";
  let activeListTab = "shopping";
  let suppressPaint = false;

  function showOnly(id) {
    VIEWS.forEach(function (name) {
      const el = document.getElementById(name);
      if (el) el.hidden = name !== id;
    });
  }

  function markNav(name) {
    document.querySelectorAll(".nav-btn").forEach(function (button) {
      button.classList.toggle("is-active", button.getAttribute("data-view") === name);
    });
  }

  function paintWho() {
    const profile = AUTH.getProfile();
    const who = document.getElementById("who");
    if (!profile || !who) return;
    const member = MEMBERS.byEmail(profile.email);
    const person = member ? MEMBERS.named(member) : (profile.name && profile.name !== profile.email ? profile.name : "");
    who.textContent = person ? person + " · " + profile.email : profile.email;
  }

  function friendlySheet(err) {
    const message = (err && err.message) || "Could not open the family sheet.";
    if (/permission|forbidden|not found|404|403/i.test(message)) {
      return "This Google account cannot edit the family sheet. In the sheet, use Share → Editor for this person, and check the Sheet ID in Settings or js/config.js. " + message;
    }
    return message;
  }

  function setupScreen() {
    CACHE.hideNote();
    document.getElementById("nav").hidden = true;
    const sb = document.getElementById("sidebar");
    if (sb) sb.hidden = true;
    const qa = document.getElementById("quick-add-btn");
    if (qa) qa.hidden = true;
    const mf = document.getElementById("member-filter-bar");
    if (mf) mf.hidden = true;
    document.getElementById("sign-out").hidden = true;
    document.getElementById("who").hidden = true;
    HOME.stop();
    SETTINGS.prepareSetup({ signIn: false, announce: "" });
    showOnly("view-setup");
  }

  function leaveSession() {
    suppressPaint = true;
    CALENDAR.reset();
    GMAIL.clear();
    HOME.stop();
    AUTH.signOut();
    if (window.CALPREFS) CALPREFS.clear();
    if (window.MAILFILTERS) MAILFILTERS.clearActive();
    suppressPaint = false;
    document.getElementById("sign-out").hidden = true;
    document.getElementById("who").hidden = true;
  }

  function editSetup() {
    document.getElementById("nav").hidden = !AUTH.getProfile();
    SETTINGS.prepareSetup({ signIn: false, announce: "" });
    showOnly("view-setup");
  }

  function onSettings(event) {
    if (event.type === "edit") {
      editSetup();
      return;
    }
    if (event.type === "signin") {
      const messageBox = document.getElementById("setup-error");
      messageBox.hidden = true;
      suppressPaint = true;
      AUTH.init().then(function () {
        suppressPaint = false;
        if (AUTH.getProfile()) {
          paint();
          return;
        }
        return AUTH.signIn();
      }).catch(function (err) {
        suppressPaint = false;
        const text = err.message || "Sign-in did not finish.";
        messageBox.hidden = false;
        messageBox.textContent = text;
        const authError = document.getElementById("auth-error");
        authError.hidden = false;
        authError.textContent = text;
      });
      return;
    }
    if (event.type === "save") {
      if (event.changed && AUTH.getToken()) leaveSession();
      if (!AUTH.getProfile()) {
        document.getElementById("nav").hidden = true;
        document.getElementById("sign-out").hidden = true;
        document.getElementById("who").hidden = true;
        HOME.stop();
        SETTINGS.prepareSetup({
          signIn: !AUTH.missingConfig().length,
          announce: "Saved on this browser."
        });
        showOnly("view-setup");
        return;
      }
      document.getElementById("nav").hidden = false;
      SETTINGS.prepareSetup({ signIn: false, announce: "Saved on this browser." });
      SETTINGS.paintCard();
      showOnly("view-setup");
      return;
    }
    if (event.type === "clear") {
      if (event.changed && AUTH.getToken()) leaveSession();
      if (AUTH.missingConfig().length) {
        setupScreen();
        return;
      }
      if (!AUTH.getProfile()) {
        signedOut();
        AUTH.init().catch(function (err) {
          const error = document.getElementById("auth-error");
          error.hidden = false;
          error.textContent = err.message;
        });
        return;
      }
      SETTINGS.paintCard();
      markNav(view);
      showOnly("view-" + view);
    }
  }

  function signedOut() {
    CACHE.hideNote();
    document.getElementById("nav").hidden = true;
    const sb = document.getElementById("sidebar");
    if (sb) sb.hidden = true;
    const qa = document.getElementById("quick-add-btn");
    if (qa) qa.hidden = true;
    const mf = document.getElementById("member-filter-bar");
    if (mf) mf.hidden = true;
    document.getElementById("sign-out").hidden = true;
    document.getElementById("who").hidden = true;
    HOME.stop();
    showOnly("view-signin");
  }

  function sheetPanels() {
    return [
      [MEMBERS, "members"],
      [SCHEDULES, "schedules"],
      [FAVOURITES, "favourites"],
      [SHOPPING, "shopping"],
      [CHORES, "chores"],
      [TODOS, "todos"],
      [MESSAGES, "messages"],
      [MEALS, "meals"],
      [INFO, "info"],
      [EVENTS, "events"]
    ];
  }

  function showCachedData() {
    sheetPanels().forEach(function (pair) { pair[0].showCached(); });
    GMAIL.showCached();
    CALENDAR.showCached();
    LOCALCAL.render();
  }

  function refreshQuiet() {
    CACHE.updating();
    const generation = CACHE.generation();
    let expired = false;
    function sameAccount() {
      return CACHE.generation() === generation && !!AUTH.getProfile();
    }
    function expire(err) {
      if (!sameAccount() || !err || err.code !== 401 || expired) return;
      expired = true;
      document.dispatchEvent(new CustomEvent("auth-expired"));
    }
    const sheets = SHEETS.readAll().then(function (book) {
      if (!sameAccount()) return;
      sheetPanels().forEach(function (pair) {
        try {
          pair[0].applyRows(book[pair[1]] || []);
        } catch (err) {
          if (pair[0].failLoad) pair[0].failLoad(err);
        }
      });
    }).catch(function (err) {
      if (!sameAccount()) return;
      expire(err);
      if (err && err.code === 401) return;
      const wrapped = { message: friendlySheet(err), code: err && err.code };
      sheetPanels().forEach(function (pair) {
        if (pair[0].failLoad) pair[0].failLoad(wrapped);
      });
    });
    const mail = GMAIL.load().catch(expire);
    const cal = CALENDAR.warm().catch(expire);
    Promise.all([sheets, mail, cal]).then(function () {
      if (!expired && sameAccount()) CACHE.updated();
    });
  }

  function signedIn() {
    showCachedData();
    const who = document.getElementById("who");
    who.hidden = false;
    paintWho();
    document.getElementById("sign-out").hidden = false;
    document.getElementById("nav").hidden = false;
    const sb = document.getElementById("sidebar");
    if (sb) sb.hidden = false;
    const qa = document.getElementById("quick-add-btn");
    if (qa) qa.hidden = false;
    if (typeof UI !== "undefined") UI.paintMemberFilter();
    document.getElementById("auth-error").hidden = true;
    MAILFILTERS.paintChips();
    markNav(view);
    showOnly("view-" + view);
    if (view === "settings") {
      SETTINGS.paintCard();
      PLACE.paintForm();
      CALPREFS.paint();
      MAILFILTERS.paintSettings();
    }
    refreshQuiet();
    HOME.start();
  }

  function paint() {
    if (suppressPaint) return;
    const missing = AUTH.missingConfig();
    if (missing.length) {
      setupScreen();
      return;
    }
    if (!AUTH.getProfile()) signedOut();
    else signedIn();
  }

  function selectListTab(tab) {
    activeListTab = tab;
    document.querySelectorAll("[data-list-tab]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-list-tab") === tab);
    });
    ["shopping", "chores", "todos"].forEach(function (name) {
      const panel = document.getElementById("panel-" + name);
      if (panel) panel.hidden = name !== tab;
    });
  }

  function boot() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    }
    THEME.bind();
    if (typeof UI !== "undefined") UI.bind();
    WEATHER.start();
    MEMBERS.bind();
    SCHEDULES.bind();
    CALENDAR.bind();
    EVENTS.bind();
    LOCALCAL.bind();
    CALPREFS.bind();
    MAILFILTERS.bind();
    GMAIL.bind();
    SHOPPING.bind();
    CHORES.bind();
    TODOS.bind();
    MESSAGES.bind();
    MEALS.bind();
    INFO.bind();
    HOME.bind();
    LAYOUT.bind();
    SETTINGS.bind();
    PLACE.bind();
    SETTINGS.subscribe(onSettings);
    const syncPill = document.getElementById("sync-pill");
    if (syncPill) {
      syncPill.addEventListener("click", function () {
        if (AUTH.getProfile()) refreshQuiet();
      });
    }
    document.querySelectorAll("[data-list-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const tab = btn.getAttribute("data-list-tab");
        selectListTab(tab);
        const mod = tab === "shopping" ? SHOPPING : tab === "chores" ? CHORES : TODOS;
        mod.load().catch(function (err) {
          if (err && err.code === 401) document.dispatchEvent(new CustomEvent("auth-expired"));
        });
      });
    });
    document.querySelectorAll(".nav-btn").forEach(function (button) {
      button.addEventListener("click", function () {
        const next = button.getAttribute("data-view");
        if (!next) return;
        const moreDialog = document.getElementById("more-dialog");
        if (moreDialog && moreDialog.open) moreDialog.close();
        const changed = next !== view;
        view = next;
        markNav(view);
        showOnly("view-" + view);
        if (view === "lists") {
          selectListTab(activeListTab);
        }
        if (view === "settings") {
          SETTINGS.paintCard();
          PLACE.paintForm();
          CALPREFS.paint();
          MAILFILTERS.paintSettings();
        }
        if (view === "calendar") {
          CALENDAR.refresh().catch(function (err) {
            if (err && err.code === 401) document.dispatchEvent(new CustomEvent("auth-expired"));
          });
        }
        const openers = {
          mail: GMAIL,
          lists: activeListTab === "chores" ? CHORES : activeListTab === "todos" ? TODOS : SHOPPING,
          messages: MESSAGES,
          meals: MEALS,
          info: INFO
        };
        if (changed && openers[view]) {
          openers[view].load().catch(function (err) {
            if (err && err.code === 401) document.dispatchEvent(new CustomEvent("auth-expired"));
          });
        }
      });
    });
    document.getElementById("sign-in").addEventListener("click", function () {
      const error = document.getElementById("auth-error");
      error.hidden = true;
      AUTH.signIn().catch(function (err) {
        error.hidden = false;
        error.textContent = err.message || "Sign-in did not finish.";
      });
    });
    document.getElementById("sign-out").addEventListener("click", function () {
      view = "home";
      markNav(view);
      CALENDAR.reset();
      GMAIL.clear();
      HOME.stop();
      AUTH.signOut();
      CALPREFS.clear();
      MAILFILTERS.clearActive();
    });
    document.addEventListener("auth-expired", function () {
      view = "home";
      markNav(view);
      CALENDAR.reset();
      GMAIL.clear();
      HOME.stop();
      AUTH.signOut();
      CALPREFS.clear();
      MAILFILTERS.clearActive();
      const error = document.getElementById("auth-error");
      error.hidden = false;
      error.textContent = "Google sign-in expired. Sign in again.";
    });
    document.addEventListener("family-data", paintWho);
    AUTH.subscribe(paint);
    if (AUTH.missingConfig().length) {
      setupScreen();
      return;
    }
    signedOut();
    AUTH.init().catch(function (err) {
      const error = document.getElementById("auth-error");
      error.hidden = false;
      error.textContent = err.message;
    });
  }

  boot();
})();
