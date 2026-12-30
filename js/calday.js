/* Day details under the week and month calendar. */
const CALDAY = (function () {
  let iso = "";

  function whoText(event) {
    if (event.family) {
      const member = event.memberId ? MEMBERS.byId(event.memberId) : null;
      return member ? MEMBERS.named(member) : (event.memberName || "");
    }
    const member = MEMBERS.byEmail(event.calendarId);
    if (member) return MEMBERS.named(member);
    return event.who || "";
  }

  function whenText(event) {
    if (event.time) return event.time;
    if (event.allDay === false) return "Continues";
    return "All day";
  }

  function detailLine(text, className) {
    const line = document.createElement("div");
    line.className = className || "item-meta";
    line.textContent = text;
    return line;
  }

  function detailRow(event) {
    const item = document.createElement("li");
    const colour = event.family ? event.colour : MEMBERS.colourFor(event.calendarId, event.colour);
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.background = MEMBERS.softenColour ? MEMBERS.softenColour(colour) : colour;
    const body = document.createElement("div");
    body.className = "day-detail";
    body.append(detailLine(event.title, "item-title"));
    body.append(detailLine(whenText(event)));
    const member = event.family
      ? (event.memberId ? MEMBERS.byId(event.memberId) : null)
      : MEMBERS.byEmail(event.calendarId);
    if (member && MEMBERS.inlineTag) {
      const whoEl = document.createElement("div");
      whoEl.className = "item-meta";
      whoEl.append(document.createTextNode("Who: "), MEMBERS.inlineTag(member));
      body.append(whoEl);
    } else {
      body.append(detailLine("Who: " + (whoText(event) || "—")));
    }
    body.append(detailLine(event.family ? "Local" : (event.calendarName || "Calendar")));
    if (!event.family && event.location) body.append(detailLine(event.location));
    if (!event.family && event.description) body.append(detailLine(event.description, "item-meta day-note"));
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

  function paint(events) {
    const panel = document.getElementById("cal-day");
    const title = document.getElementById("cal-day-title");
    const list = document.getElementById("cal-day-list");
    if (!panel || !title || !list) return;
    if (!iso) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    title.textContent = TIME.dayLabel(iso) + " " + iso.slice(0, 4);
    const rows = (events || []).filter(function (event) { return event.iso === iso; });
    list.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement("li");
      empty.className = "item-meta";
      empty.textContent = "No events this day.";
      list.append(empty);
      return;
    }
    rows.forEach(function (event) { list.append(detailRow(event)); });
  }

  function mark() {
    document.querySelectorAll("#cal-grid .day-cell").forEach(function (cell) {
      cell.classList.toggle("is-selected", !!iso && cell.dataset.iso === iso);
    });
  }

  function open(next, events) {
    iso = next || "";
    mark();
    paint(events);
    const panel = document.getElementById("cal-day");
    if (panel && !panel.hidden && typeof panel.scrollIntoView === "function") {
      panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function close() {
    iso = "";
    mark();
    paint([]);
  }

  function sync(visible, events) {
    if (iso && visible.indexOf(iso) === -1) iso = "";
    paint(events || []);
  }

  function selected() {
    return iso;
  }

  function bind() {
    const addBtn = document.getElementById("cal-day-add");
    if (addBtn) {
      addBtn.addEventListener("click", function () {
        if (window.EVENTS) EVENTS.add(iso || TIME.todayIso());
      });
    }
    const button = document.getElementById("cal-day-close");
    if (button) button.addEventListener("click", close);
  }

  return { open: open, close: close, sync: sync, selected: selected, bind: bind };
})();
