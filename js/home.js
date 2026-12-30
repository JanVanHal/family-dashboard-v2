/* Today: Local and Amsterdam clocks, plus Google and local events. */
const HOME = (function () {
  let timer = null;
  let shownIso = "";

  function fill(id, emptyText, rows) {
    const list = document.getElementById(id);
    list.replaceChildren();
    if (!rows.length) {
      const item = document.createElement("li");
      item.className = "item-meta";
      item.textContent = emptyText;
      list.append(item);
      return;
    }
    rows.forEach(function (row) { list.append(row); });
  }

  function eventRow(event, showDate) {
    const colour = event.family ? event.colour : MEMBERS.colourFor(event.calendarId, event.colour);
    const item = document.createElement("li");
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = MEMBERS.softenColour ? MEMBERS.softenColour(colour) : colour;
    const body = document.createElement("div");
    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = event.title;
    const meta = document.createElement("div");
    meta.className = "item-meta";
    const prefix = showDate && event.iso ? TIME.dayLabel(event.iso) + " · " : "";
    const when = event.time ? event.time + " " + TIME.zoneLabel() : "All day";
    const member = event.memberId ? MEMBERS.byId(event.memberId) : null;
    if (member) {
      meta.append(document.createTextNode(prefix + when + " · "), MEMBERS.inlineTag(member));
    } else {
      const name = event.memberName || "";
      meta.textContent = prefix + (name ? when + " · " + name : when);
    }
    body.append(title, meta);
    item.append(swatch, body);
    if (event.family) {
      item.classList.add("is-clickable");
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      item.addEventListener("click", function () { EVENTS.edit(event.familyId); });
      item.addEventListener("keydown", function (keyEvent) {
        if (keyEvent.key === "Enter" || keyEvent.key === " ") {
          keyEvent.preventDefault();
          EVENTS.edit(event.familyId);
        }
      });
    }
    return item;
  }

  function setListError(id, message) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || "";
  }

  async function paintRange(startIso, endIso, showDate, listId, errorId, badgeId, emptyText, failText) {
    try {
      const result = endIso
        ? await CALENDAR.eventsForRange(startIso, endIso)
        : await CALENDAR.eventsForDay(startIso);
      let events = result && result.events ? result.events : [];
      const filterId = typeof UI !== "undefined" ? UI.getMemberFilter() : "";
      if (filterId) {
        events = events.filter(function (ev) { return !ev.memberId || ev.memberId === filterId; });
      }
      if (typeof UI !== "undefined" && badgeId) UI.setBadge(badgeId, events.length);
      fill(listId, emptyText, events.map(function (ev) { return eventRow(ev, showDate); }));
      setListError(errorId, result && result.error ? result.error + " Local events are still shown." : "");
      return false;
    } catch (err) {
      let local = endIso ? EVENTS.inRange(startIso, endIso) : EVENTS.onDay(startIso);
      const filterId = typeof UI !== "undefined" ? UI.getMemberFilter() : "";
      if (filterId) {
        local = local.filter(function (ev) { return !ev.memberId || ev.memberId === filterId; });
      }
      if (typeof UI !== "undefined" && badgeId) UI.setBadge(badgeId, local.length);
      fill(listId, local.length ? "" : emptyText, local.map(function (ev) { return eventRow(ev, showDate); }));
      setListError(errorId, err.message || failText);
      if (err.code === 401) {
        document.dispatchEvent(new CustomEvent("auth-expired"));
        return true;
      }
      return false;
    }
  }

  async function paintEvents(iso) {
    const expired = await paintRange(iso, "", false, "today-events", "today-events-error", "badge-today", "No events today.", "Could not load today's events.");
    if (expired) return;
    const next = TIME.addDays(iso, 1);
    const end = TIME.addDays(iso, 6);
    await paintRange(next, end, true, "tomorrow-events", "tomorrow-events-error", "badge-tomorrow", "No events in the next 5 days.", "Could not load upcoming events.");
  }

  function paintClock() {
    const faces = TIME.clocks(new Date());
    const zone = document.getElementById("clock-zone");
    if (zone) zone.textContent = TIME.zoneLabel();
    document.getElementById("clock-time").textContent = faces.local.time;
    document.getElementById("clock-date").textContent = faces.local.date;
    const secCard = document.getElementById("clock-amsterdam-card");
    const amTime = document.getElementById("clock-amsterdam");
    const amDate = document.getElementById("clock-amsterdam-date");
    if (secCard) {
      if (faces.secondaryZone && faces.secondary) {
        secCard.hidden = false;
        const h2 = secCard.querySelector("h2");
        const kicker = secCard.querySelector(".kicker");
        const city = (faces.secondaryZone.split("/").pop() || faces.secondaryZone).replace(/_/g, " ");
        if (h2) h2.textContent = city;
        if (kicker) kicker.textContent = faces.secondaryZone;
        if (amTime) amTime.textContent = faces.secondary.time;
        if (amDate) amDate.textContent = faces.secondary.date;
      } else {
        secCard.hidden = true;
      }
    }
    return faces.local.iso;
  }

  function paintSummaries() {
    SHOPPING.paintHome();
    CHORES.paintHome();
    TODOS.paintHome();
    MEALS.paintHome();
    MESSAGES.paintHome();
    GMAIL.paintHome();
  }

  async function refresh(iso) {
    paintSummaries();
    await paintEvents(iso);
  }

  function start() {
    stop();
    shownIso = paintClock();
    refresh(shownIso).catch(function (err) {
      fill("today-events", err.message, []);
      fill("tomorrow-events", err.message, []);
      if (err.code === 401) document.dispatchEvent(new CustomEvent("auth-expired"));
    });
    timer = setInterval(function () {
      const iso = paintClock();
      if (iso !== shownIso) {
        shownIso = iso;
        refresh(iso).catch(function (err) {
          setListError("today-events-error", err.message || "Could not refresh today.");
          setListError("tomorrow-events-error", err.message || "Could not refresh upcoming events.");
        });
      }
    }, 1000);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    shownIso = "";
  }

  function bind() {
    onAdd("home-add-shop", function () {
      openView("shopping");
      focusField("shop-text");
    });
    onAdd("home-add-chore", function () {
      openView("chores");
      focusField("chore-text");
    });
    onAdd("home-add-todo", function () {
      openView("todos");
      focusField("todo-text");
    });
    onAdd("home-add-message", function () {
      openView("messages");
      focusField("msg-text");
    });
    onAdd("home-add-meal", function () {
      const meals = document.getElementById("view-meals");
      const willLoad = !!(meals && meals.hidden);
      if (willLoad) MEALS.armFocus();
      openView("meals");
      MEALS.focusAdd();
    });
    document.querySelectorAll("[data-jump]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        openView(btn.getAttribute("data-jump"));
      });
    });
    document.addEventListener("member-filter-changed", function () {
      paintSummaries();
      if (shownIso && AUTH.getToken()) {
        paintEvents(shownIso).catch(function () {});
      }
    });
    document.addEventListener("family-data", function () {
      if (shownIso && AUTH.getToken()) {
        paintEvents(shownIso).catch(function (err) {
          setListError("today-events-error", err.message || "Could not load today's events.");
        });
      }
    });
    document.addEventListener("family-events", function () {
      if (!shownIso || !AUTH.getToken()) return;
      paintEvents(shownIso).catch(function (err) {
        setListError("today-events-error", err.message || "Could not load today's events.");
      });
    });
    document.addEventListener("calendars-changed", function () {
      if (shownIso && AUTH.getToken()) {
        paintEvents(shownIso).catch(function (err) {
          setListError("today-events-error", err.message || "Could not load today's events.");
        });
      }
    });
    document.addEventListener("calendar-ready", function () {
      if (shownIso && AUTH.getToken()) {
        paintEvents(shownIso).catch(function (err) {
          setListError("today-events-error", err.message || "Could not load today's events.");
        });
      }
    });
    document.addEventListener("place-changed", function (event) {
      if (event.detail && !event.detail.clock) return;
      const iso = paintClock();
      if (!AUTH.getToken()) return;
      shownIso = iso;
      refresh(iso).catch(function (err) {
        setListError("today-events-error", err.message || "Could not refresh today.");
        setListError("tomorrow-events-error", err.message || "Could not refresh upcoming events.");
      });
    });
  }

  function openView(name) {
    if (name === "shopping" || name === "chores" || name === "todos") {
      const listsBtn = document.querySelector('.nav-btn[data-view="lists"]');
      if (listsBtn) listsBtn.click();
      const tabBtn = document.querySelector('[data-list-tab="' + name + '"]');
      if (tabBtn) tabBtn.click();
      return;
    }
    const button = document.querySelector('.nav-btn[data-view="' + name + '"]');
    if (button) button.click();
  }

  function focusField(id) {
    const input = document.getElementById(id);
    if (!input) return;
    input.focus();
  }

  function onAdd(id, open) {
    const button = document.getElementById(id);
    if (!button) return;
    button.addEventListener("click", open);
  }

  return { bind: bind, start: start, stop: stop };
})();
