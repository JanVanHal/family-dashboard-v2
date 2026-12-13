/* Local calendar tab: dashboard events only. Week grid plus an upcoming list. */
const LOCALCAL = (function () {
  let anchor = TIME.todayIso();

  function setStatus(message, isError) {
    const el = document.getElementById("local-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function ink(hex) {
    const raw = String(hex || "").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return "#1d140f";
    const tone = (parseInt(raw.slice(0, 2), 16) * 299 + parseInt(raw.slice(2, 4), 16) * 587 + parseInt(raw.slice(4, 6), 16) * 114) / 1000;
    return tone > 160 ? "#1d140f" : "#fffaf4";
  }

  function focusIso() {
    const days = TIME.weekDates(anchor);
    const today = TIME.todayIso();
    if (days.indexOf(today) >= 0) return today;
    return days[0];
  }

  function rowFor(event) {
    const item = document.createElement("li");
    item.classList.add("is-clickable");
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = event.colour;
    const body = document.createElement("div");
    body.className = "grow";
    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = event.title;
    const meta = document.createElement("div");
    meta.className = "item-meta";
    const when = event.time ? event.time + " " + TIME.zoneLabel() : "All day";
    const who = event.memberName ? " · " + event.memberName : "";
    meta.textContent = TIME.dayLabel(event.iso) + " · " + when + who;
    body.append(title, meta);
    item.append(swatch, body);
    function open() { EVENTS.edit(event.familyId); }
    item.addEventListener("click", open);
    item.addEventListener("keydown", function (keyEvent) {
      if (keyEvent.key === "Enter" || keyEvent.key === " ") {
        keyEvent.preventDefault();
        open();
      }
    });
    return item;
  }

  function paintUpcoming() {
    const list = document.getElementById("local-upcoming");
    if (!list || !window.EVENTS) return;
    const rows = EVENTS.upcoming(TIME.todayIso());
    list.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("li");
      empty.className = "item-meta";
      empty.textContent = "No upcoming local events.";
      list.append(empty);
      return;
    }
    rows.forEach(function (event) { list.append(rowFor(event)); });
  }

  function paintWeek() {
    const grid = document.getElementById("local-grid");
    const title = document.getElementById("local-title");
    if (!grid || !title || !window.EVENTS) return;
    const days = TIME.weekDates(anchor);
    const today = TIME.todayIso();
    const events = EVENTS.inRange(days[0], TIME.addDays(days[6], 1));
    title.textContent = TIME.weekTitle(anchor);
    grid.replaceChildren();
    TIME.WEEKDAYS.forEach(function (name) {
      const head = document.createElement("div");
      head.className = "cal-head";
      head.textContent = name;
      grid.append(head);
    });
    days.forEach(function (iso) {
      const cell = document.createElement("div");
      cell.className = "day-cell" + (iso === today ? " is-today" : "");
      cell.dataset.label = TIME.dayLabel(iso);
      const num = document.createElement("div");
      num.className = "day-num";
      num.textContent = String(Number(iso.slice(8)));
      cell.append(num);
      events.filter(function (event) { return event.iso === iso; }).forEach(function (event) {
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "event-pill is-family";
        pill.style.background = event.colour;
        pill.style.color = ink(event.colour);
        const detail = [event.time, event.memberName].filter(Boolean).join(" · ");
        if (detail) {
          const when = document.createElement("small");
          when.textContent = detail;
          pill.append(when);
        }
        pill.append(document.createTextNode(event.title));
        pill.addEventListener("click", function () { EVENTS.edit(event.familyId); });
        cell.append(pill);
      });
      grid.append(cell);
    });
    if (!events.length) setStatus("Nothing on the local calendar this week.");
    else setStatus("");
  }

  function render() {
    anchor = anchor || TIME.todayIso();
    paintUpcoming();
    paintWeek();
  }

  function move(days) {
    anchor = TIME.addDays(TIME.startOfWeek(anchor), days);
    render();
  }

  function bind() {
    const prev = document.getElementById("local-prev");
    const next = document.getElementById("local-next");
    const today = document.getElementById("local-today");
    if (!prev || !next || !today) return;
    prev.addEventListener("click", function () { move(-7); });
    next.addEventListener("click", function () { move(7); });
    today.addEventListener("click", function () {
      anchor = TIME.todayIso();
      render();
    });
    document.addEventListener("family-events", render);
    document.addEventListener("family-data", function () {
      if (AUTH.getToken()) render();
    });
    document.addEventListener("place-changed", function (event) {
      if (event.detail && !event.detail.clock) return;
      render();
    });
    render();
  }

  return { bind: bind, render: render, focusIso: focusIso };
})();
window.LOCALCAL = LOCALCAL;
