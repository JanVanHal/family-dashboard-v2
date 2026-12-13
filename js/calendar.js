/* Merges every Google calendar on the signed-in account. Times shown in Bangkok. */
const CALENDAR = (function () {
  let mode = "week";
  let anchor = TIME.todayIso();
  let viewEvents = [];
  let googleView = [];
  let viewStart = "";
  let viewEnd = "";
  let dayCache = null;
  let otherCache = null;
  let listEpoch = 0;
  let refreshEpoch = 0;
  let warming = null;

  function setStatus(message, isError) {
    const el = document.getElementById("cal-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function ink(hex) {
    const raw = String(hex || "").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return "#1d140f";
    const y = (parseInt(raw.slice(0, 2), 16) * 299 + parseInt(raw.slice(2, 4), 16) * 587 + parseInt(raw.slice(4, 6), 16) * 114) / 1000;
    return y > 160 ? "#1d140f" : "#fffaf4";
  }

  function bkkDate(date) {
    const bag = {};
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME.BANGKOK,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date).forEach(function (part) {
      if (part.type !== "literal") bag[part.type] = part.value;
    });
    return bag.year + "-" + bag.month + "-" + bag.day;
  }

  async function paged(url) {
    const items = [];
    let pageToken = "";
    do {
      const join = url.indexOf("?") >= 0 ? "&" : "?";
      const full = pageToken ? url + join + "pageToken=" + encodeURIComponent(pageToken) : url;
      const res = await fetch(full, {
        headers: { Authorization: "Bearer " + AUTH.getToken() }
      });
      if (res.status === 401) {
        const err = new Error("Google sign-in expired. Sign in again.");
        err.code = 401;
        throw err;
      }
      if (!res.ok) {
        let message = "Could not read Google Calendar.";
        try {
          const body = await res.json();
          if (body.error && body.error.message) message = body.error.message;
        } catch (err) { /* keep the short message */ }
        const error = new Error(message);
        error.code = res.status;
        throw error;
      }
      const body = await res.json();
      (body.items || []).forEach(function (item) { items.push(item); });
      pageToken = body.nextPageToken || "";
    } while (pageToken);
    return items;
  }

  function plain(value) {
    return String(value || "")
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\s*\/\s*p\s*>/gi, "\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, "\"")
      .replace(/&#39;/g, "'")
      .trim();
  }

  function googleWho(item) {
    const people = [];
    (item.attendees || []).forEach(function (person) {
      if (person.resource || person.responseStatus === "declined") return;
      const name = person.displayName || person.email || "";
      if (name && people.indexOf(name) === -1) people.push(name);
    });
    if (people.length) return people.join(", ");
    if (item.organizer) return item.organizer.displayName || item.organizer.email || "";
    return "";
  }

  function pushSpan(out, item, cal, startIso, endIso, fromIso, untilIso, timeFor) {
    let iso = fromIso;
    let guard = 0;
    const allDay = Boolean(item.start && item.start.date);
    while (iso < untilIso && iso < endIso && guard < 120) {
      if (iso >= startIso) {
        out.push({
          iso: iso,
          title: item.summary || "(No title)",
          time: timeFor(iso),
          allDay: allDay,
          calendarId: cal.id,
          calendarName: cal.summary || cal.id || "Calendar",
          colour: cal.backgroundColor || "#e7b089",
          location: plain(item.location),
          description: plain(item.description),
          who: googleWho(item)
        });
      }
      iso = TIME.addDays(iso, 1);
      guard += 1;
    }
  }

  function expand(item, cal, startIso, endIso) {
    const out = [];
    if (!item.start || item.status === "cancelled") return out;
    if (item.start.date) {
      const until = (item.end && item.end.date) || TIME.addDays(item.start.date, 1);
      pushSpan(out, item, cal, startIso, endIso, item.start.date, until, function () { return ""; });
      return out;
    }
    if (!item.start.dateTime) return out;
    const startAt = new Date(item.start.dateTime);
    const endAt = new Date((item.end && item.end.dateTime) || item.start.dateTime);
    if (Number.isNaN(startAt.getTime())) return out;
    const first = bkkDate(startAt);
    const lastInstant = new Date(Math.max(startAt.getTime(), endAt.getTime() - 1));
    const until = TIME.addDays(bkkDate(lastInstant), 1);
    pushSpan(out, item, cal, startIso, endIso, first, until, function (iso) {
      return iso === first ? TIME.hmInZone(startAt, TIME.BANGKOK) : "";
    });
    return out;
  }

  async function fetchRange(startIso, endIso) {
    const calendars = await paged("https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250");
    const timeMin = TIME.wallToDate(startIso, "00:00", TIME.BANGKOK).toISOString();
    const timeMax = TIME.wallToDate(endIso, "00:00", TIME.BANGKOK).toISOString();
    const events = [];
    const problems = [];
    await Promise.all(calendars.map(async function (cal) {
      if (window.CALPREFS && !CALPREFS.isShown(cal.id)) return;
      const url = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(cal.id) +
        "/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=" +
        encodeURIComponent(timeMin) + "&timeMax=" + encodeURIComponent(timeMax);
      try {
        const items = await paged(url);
        items.forEach(function (item) {
          expand(item, cal, startIso, endIso).forEach(function (event) { events.push(event); });
        });
      } catch (err) {
        if (err.code === 401) throw err;
        problems.push(cal.summary || cal.id);
      }
    }));
    events.sort(function (a, b) {
      const rank = function (event) { return event.time ? "1" + event.time : "0"; };
      return rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title);
    });
    return { events: events, problems: problems };
  }

  function withFamily(googleEvents, startIso, endIso) {
    const family = window.EVENTS ? EVENTS.inRange(startIso, endIso) : [];
    const events = googleEvents.filter(function (event) { return !event.family; }).concat(family);
    events.sort(function (a, b) {
      const rank = function (event) { return event.time ? "1" + event.time : "0"; };
      return rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title);
    });
    return events;
  }

  function rangeForView() {
    if (mode === "month") {
      const cells = TIME.monthCells(anchor);
      return { start: cells[0].iso, end: TIME.addDays(cells[cells.length - 1].iso, 1), cells: cells };
    }
    const days = TIME.weekDates(anchor);
    return {
      start: days[0],
      end: TIME.addDays(days[6], 1),
      cells: days.map(function (iso) { return { iso: iso, inMonth: true }; })
    };
  }

  function shiftMonth(iso, delta) {
    const bits = iso.split("-").map(Number);
    const next = new Date(Date.UTC(bits[0], bits[1] - 1 + delta, 1));
    return next.getUTCFullYear() + "-" + String(next.getUTCMonth() + 1).padStart(2, "0") + "-01";
  }

  function render() {
    const grid = document.getElementById("cal-grid");
    const title = document.getElementById("cal-title");
    if (!grid || !title) return;
    const today = TIME.todayIso();
    const spec = rangeForView();
    const visible = spec.cells.map(function (cell) { return cell.iso; });
    CALDAY.sync(visible, viewEvents);
    const openIso = CALDAY.selected();
    title.textContent = mode === "month" ? TIME.monthTitle(anchor) : TIME.weekTitle(anchor);
    grid.replaceChildren();
    TIME.WEEKDAYS.forEach(function (name) {
      const head = document.createElement("div");
      head.className = "cal-head";
      head.textContent = name;
      grid.append(head);
    });
    spec.cells.forEach(function (cell) {
      const el = document.createElement("div");
      const out = mode === "month" && !cell.inMonth;
      el.className = "day-cell" + (cell.iso === today ? " is-today" : "") + (cell.iso === openIso ? " is-selected" : "") + (out ? " is-out" : "");
      el.dataset.iso = cell.iso;
      el.dataset.label = TIME.dayLabel(cell.iso);
      el.addEventListener("click", function () { CALDAY.open(cell.iso, viewEvents); });
      const num = document.createElement("div");
      num.className = "day-num";
      num.textContent = String(Number(cell.iso.slice(8)));
      el.append(num);
      viewEvents.filter(function (event) { return event.iso === cell.iso; }).forEach(function (event) {
        const colour = event.family ? event.colour : MEMBERS.colourFor(event.calendarId, event.colour);
        const pill = document.createElement(event.family ? "button" : "div");
        if (event.family) pill.type = "button";
        pill.className = "event-pill" + (event.family ? " is-family" : "");
        pill.style.background = colour;
        pill.style.color = ink(colour);
        const member = event.family ? MEMBERS.byId(event.memberId) : null;
        const detail = event.family
          ? [event.time, member ? MEMBERS.named(member) : ""].filter(Boolean).join(" · ")
          : event.time;
        if (detail) {
          const when = document.createElement("small");
          when.textContent = detail;
          pill.append(when);
        }
        pill.append(document.createTextNode(event.title));
        if (event.family) {
          pill.addEventListener("click", function (clickEvent) {
            clickEvent.stopPropagation();
            EVENTS.edit(event.familyId);
          });
        }
        el.append(pill);
      });
      grid.append(el);
    });
  }

  function applyView(spec, googleEvents) {
    googleView = googleEvents;
    viewStart = spec.start;
    viewEnd = spec.end;
    viewEvents = withFamily(googleView, viewStart, viewEnd);
    render();
  }

  function storeCache() {
    const today = TIME.todayIso();
    const prev = CACHE.get("calendar") || {};
    const todayHit = !!(dayCache && dayCache.iso === today);
    CACHE.set("calendar", {
      todayIso: todayHit ? today : (prev.todayIso || ""),
      todayEvents: todayHit ? (dayCache.google || []) : (prev.todayEvents || []),
      todayError: todayHit ? (dayCache.error || "") : (prev.todayError || ""),
      view: viewStart ? {
        mode: mode,
        anchor: anchor,
        start: viewStart,
        end: viewEnd,
        events: googleView
      } : (prev.view || null)
    });
  }

  function showCached() {
    const cached = CACHE.get("calendar");
    dayCache = null;
    otherCache = null;
    googleView = [];
    viewEvents = [];
    viewStart = "";
    viewEnd = "";
    const today = TIME.todayIso();
    if (cached && cached.todayIso === today && Array.isArray(cached.todayEvents)) {
      dayCache = { iso: today, google: cached.todayEvents, error: cached.todayError || "" };
    }
    const view = cached && cached.view;
    if (view && view.mode === mode && view.anchor === anchor && view.start && view.end) {
      googleView = Array.isArray(view.events) ? view.events : [];
      viewStart = view.start;
      viewEnd = view.end;
      viewEvents = withFamily(googleView, viewStart, viewEnd);
    }
    render();
  }

  function noteToday(google, start, end, problem) {
    const today = TIME.todayIso();
    if (today < start || today >= end) return;
    dayCache = {
      iso: today,
      google: (google || []).filter(function (event) { return event.iso === today; }),
      error: problem || ""
    };
  }

  function finishWarm(epoch, spec, google, problem, failed) {
    if (epoch !== refreshEpoch) return;
    if (failed) {
      const today = TIME.todayIso();
      const kept = dayCache && dayCache.iso === today ? dayCache.google : [];
      dayCache = { iso: today, google: kept, error: failed };
      setStatus(failed + " Local events are still shown.", true);
      document.dispatchEvent(new CustomEvent("calendar-ready"));
      return;
    }
    applyView(spec, (google || []).filter(function (event) {
      return event.iso >= spec.start && event.iso < spec.end;
    }));
    const todayEnd = TIME.addDays(TIME.todayIso(), 1);
    const start = spec.start < TIME.todayIso() ? spec.start : TIME.todayIso();
    const end = spec.end > todayEnd ? spec.end : todayEnd;
    noteToday(google, start, end, problem);
    if (problem) setStatus(problem + " Local events are still shown.", true);
    else setStatus(viewEvents.length ? "" : "Nothing on the calendar for this " + mode + ".");
    storeCache();
    document.dispatchEvent(new CustomEvent("calendar-ready"));
  }

  function warm() {
    if (warming) return warming;
    const epoch = ++refreshEpoch;
    const generation = CACHE.generation();
    const had = dayCache && dayCache.iso === TIME.todayIso();
    const run = (async function () {
      if (!had) setStatus("Loading calendars…");
      const today = TIME.todayIso();
      const spec = rangeForView();
      const todayEnd = TIME.addDays(today, 1);
      const start = spec.start < today ? spec.start : today;
      const end = spec.end > todayEnd ? spec.end : todayEnd;
      let result = { events: [], problems: [] };
      let failed = "";
      try {
        result = await fetchRange(start, end);
      } catch (err) {
        if (epoch !== refreshEpoch || CACHE.generation() !== generation) return;
        if (err.code === 401) throw err;
        failed = err.message || "Could not read Google Calendar.";
      }
      if (epoch !== refreshEpoch || CACHE.generation() !== generation) return;
      const problem = failed || (result.problems.length ? "Some calendars could not be read: " + result.problems.join(", ") : "");
      finishWarm(epoch, spec, result.events || [], problem, failed);
    })();
    warming = run.finally(function () { warming = null; });
    return warming;
  }

  async function refresh() {
    const epoch = ++refreshEpoch;
    const generation = CACHE.generation();
    setStatus("Loading calendars…");
    const spec = rangeForView();
    let result = { events: [], problems: [] };
    let failed = "";
    try {
      result = await fetchRange(spec.start, spec.end);
    } catch (err) {
      if (epoch !== refreshEpoch || CACHE.generation() !== generation) return;
      if (err.code === 401) throw err;
      failed = err.message || "Could not read Google Calendar.";
    }
    if (epoch !== refreshEpoch || CACHE.generation() !== generation) return;
    applyView(spec, result.events || []);
    const problem = failed || (result.problems.length ? "Some calendars could not be read: " + result.problems.join(", ") : "");
    if (failed) {
      setStatus(failed + " Local events are still shown.", true);
    } else {
      noteToday(result.events || [], spec.start, spec.end, problem);
      if (result.problems.length) setStatus(problem + " Local events are still shown.", true);
      else setStatus(viewEvents.length ? "" : "Nothing on the calendar for this " + mode + ".");
      storeCache();
    }
    document.dispatchEvent(new CustomEvent("calendar-ready"));
  }

  function readDay(iso) {
    if (dayCache && dayCache.iso === iso) return dayCache;
    if (otherCache && otherCache.iso === iso) return otherCache;
    return null;
  }

  function dayResult(iso, hit) {
    const end = TIME.addDays(iso, 1);
    return { events: withFamily(hit.google, iso, end), error: hit.error || "" };
  }

  async function eventsForDay(iso) {
    const end = TIME.addDays(iso, 1);
    const generation = CACHE.generation();
    const first = readDay(iso);
    if (first) return dayResult(iso, first);
    if (warming) {
      try { await warming; } catch (err) {
        if (CACHE.generation() !== generation) return { events: withFamily([], iso, end), error: "" };
        if (err && err.code === 401) throw err;
      }
      const warmed = readDay(iso);
      if (warmed) return dayResult(iso, warmed);
    }
    const epoch = listEpoch;
    let result = { events: [], problems: [] };
    let failed = "";
    try {
      result = await fetchRange(iso, end);
    } catch (err) {
      if (CACHE.generation() !== generation) return { events: withFamily([], iso, end), error: "" };
      if (err.code === 401) throw err;
      failed = err.message || "Could not read Google Calendar.";
      return { events: withFamily([], iso, end), error: failed };
    }
    if (CACHE.generation() !== generation) return { events: withFamily([], iso, end), error: "" };
    if (epoch !== listEpoch) {
      const raced = readDay(iso);
      if (raced) return dayResult(iso, raced);
      return eventsForDay(iso);
    }
    const problem = result.problems.length ? "Some calendars could not be read: " + result.problems.join(", ") : "";
    const saved = { iso: iso, google: result.events, error: problem };
    if (iso === TIME.todayIso()) {
      dayCache = saved;
      storeCache();
    } else {
      otherCache = saved;
    }
    return { events: withFamily(result.events, iso, end), error: problem };
  }

  function reset() {
    viewEvents = [];
    googleView = [];
    viewStart = "";
    viewEnd = "";
    dayCache = null;
    otherCache = null;
    anchor = TIME.todayIso();
    mode = "week";
    refreshEpoch += 1;
    CALDAY.close();
  }

  function remixFamily() {
    if (!viewStart || !AUTH.getToken()) return;
    viewEvents = withFamily(googleView, viewStart, viewEnd);
    render();
    const status = document.getElementById("cal-status");
    if (status && !status.classList.contains("error")) {
      setStatus(viewEvents.length ? "" : "Nothing on the calendar for this " + mode + ".");
    }
  }

  function refreshIfOpen() {
    dayCache = null;
    otherCache = null;
    listEpoch += 1;
    const section = document.getElementById("view-calendar");
    if (!AUTH.getToken() || !section || section.hidden) return;
    refresh().catch(function (err) { setStatus(err.message, true); });
  }

  function bind() {
    document.querySelectorAll("[data-cal-mode]").forEach(function (button) {
      button.addEventListener("click", function () {
        mode = button.getAttribute("data-cal-mode");
        document.querySelectorAll("[data-cal-mode]").forEach(function (other) {
          other.classList.toggle("is-active", other === button);
        });
        refresh().catch(function (err) { setStatus(err.message, true); });
      });
    });
    document.getElementById("cal-prev").addEventListener("click", function () {
      anchor = mode === "month" ? shiftMonth(anchor, -1) : TIME.addDays(anchor, -7);
      refresh().catch(function (err) { setStatus(err.message, true); });
    });
    document.getElementById("cal-next").addEventListener("click", function () {
      anchor = mode === "month" ? shiftMonth(anchor, 1) : TIME.addDays(anchor, 7);
      refresh().catch(function (err) { setStatus(err.message, true); });
    });
    document.getElementById("cal-today").addEventListener("click", function () {
      anchor = TIME.todayIso();
      refresh().catch(function (err) { setStatus(err.message, true); });
    });
    CALDAY.bind();
    document.addEventListener("family-data", function () {
      if (AUTH.getToken()) render();
    });
    document.addEventListener("family-events", remixFamily);
    document.addEventListener("calendars-changed", refreshIfOpen);
    document.addEventListener("place-changed", function (event) {
      if (event.detail && !event.detail.clock) return;
      dayCache = null;
      otherCache = null;
      listEpoch += 1;
      render();
      refreshIfOpen();
    });
  }

  return {
    bind: bind,
    refresh: refresh,
    warm: warm,
    showCached: showCached,
    eventsForDay: eventsForDay,
    reset: reset,
    focusIso: function () { return anchor; }
  };
})();
