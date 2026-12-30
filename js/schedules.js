/* Weekly work shifts on the "schedules" tab. Times are Bangkok wall time. */
const SCHEDULES = (function () {
  let shifts = [];
  let anchor = TIME.todayIso();
  let editing = null;
  let edits = 0;

  function pillInk(hex) {
    const raw = String(hex || "").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(raw)) return "#1d140f";
    const tone = (parseInt(raw.slice(0, 2), 16) * 299 + parseInt(raw.slice(2, 4), 16) * 587 + parseInt(raw.slice(4, 6), 16) * 114) / 1000;
    return tone > 160 ? "#1d140f" : "#fffaf4";
  }

  function setStatus(message, isError) {
    const el = document.getElementById("sch-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function hm(value) {
    const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})/);
    if (!match) return "";
    return String(match[1]).padStart(2, "0") + ":" + match[2];
  }

  function mapRow(row) {
    const date = TIME.sheetDay(row.date) || String(row.date || "").trim();
    return {
      id: String(row.id || "").trim(),
      memberId: String(row.memberId || "").trim(),
      date: date,
      start: TIME.sheetClock(row.start) || hm(row.start),
      end: TIME.sheetClock(row.end) || hm(row.end),
      repeat: row.repeat === "yes" || row.repeat === true,
      _row: row._row
    };
  }

  function copyShift(shift) {
    return {
      id: shift.id,
      memberId: shift.memberId,
      date: shift.date,
      start: shift.start,
      end: shift.end,
      repeat: shift.repeat,
      _row: shift._row
    };
  }

  function remember() {
    CACHE.set("schedules", shifts.map(copyShift));
  }

  function showCached() {
    const cached = CACHE.get("schedules");
    shifts = [];
    edits = 0;
    if (Array.isArray(cached)) {
      cached.forEach(function (row) {
        if (!row || !row.id) return;
        shifts.push({
          id: String(row.id),
          memberId: String(row.memberId || ""),
          date: String(row.date || ""),
          start: hm(row.start),
          end: hm(row.end),
          repeat: row.repeat === true || row.repeat === "yes",
          _row: Number(row._row) || 0
        });
      });
    }
    render();
  }

  function applyRows(rows) {
    if (edits) return;
    shifts = (rows || []).map(mapRow).filter(function (shift) { return shift.id; });
    remember();
    render();
    document.dispatchEvent(new CustomEvent("shifts-changed"));
  }

  function failLoad(err) {
    setStatus((err && err.message) || "Could not load shifts.", true);
  }

  function occursOn(shift, iso) {
    if (!shift.date || !shift.start || !shift.end) return false;
    if (shift.date === iso) return true;
    if (!shift.repeat || iso < shift.date) return false;
    return TIME.weekdayIndex(iso) === TIME.weekdayIndex(shift.date);
  }

  function shiftsOn(iso) {
    return shifts.filter(function (shift) { return occursOn(shift, iso); })
      .sort(function (a, b) { return TIME.minutes(a.start) - TIME.minutes(b.start); });
  }

  function fillMembers(selectedId) {
    const select = document.getElementById("shift-member");
    select.replaceChildren();
    MEMBERS.list().forEach(function (member) {
      const option = document.createElement("option");
      option.value = member.id;
      option.textContent = MEMBERS.named(member);
      select.append(option);
    });
    if (selectedId && !MEMBERS.byId(selectedId)) {
      const option = document.createElement("option");
      option.value = selectedId;
      option.textContent = "Former member";
      select.append(option);
    }
    if (selectedId) select.value = selectedId;
  }

  function deleteButton() {
    let button = document.getElementById("shift-delete");
    if (button) return button;
    button = document.createElement("button");
    button.type = "button";
    button.id = "shift-delete";
    button.className = "btn danger";
    button.textContent = "Delete";
    button.addEventListener("click", function () {
      removeEditing().catch(function (err) { setStatus(err.message, true); });
    });
    document.querySelector("#shift-form .dialog-actions").prepend(button);
    return button;
  }

  function openDialog(shift) {
    if (!MEMBERS.list().length && !shift) {
      setStatus("Add a family member on the Family page first.", true);
      return;
    }
    editing = shift;
    const days = TIME.weekDates(anchor);
    const today = TIME.todayIso();
    const defaultDate = days.indexOf(today) >= 0 ? today : days[0];
    document.getElementById("shift-dialog-title").textContent = shift ? "Edit shift" : "Add shift";
    fillMembers(shift ? shift.memberId : (MEMBERS.list()[0] && MEMBERS.list()[0].id));
    document.getElementById("shift-date").value = shift ? shift.date : defaultDate;
    document.getElementById("shift-start").value = shift ? shift.start : "09:00";
    document.getElementById("shift-end").value = shift ? shift.end : "17:00";
    document.getElementById("shift-repeat").checked = !!(shift && shift.repeat);
    deleteButton().hidden = !shift;
    document.getElementById("shift-dialog").showModal();
  }

  function closeDialog() {
    editing = null;
    document.getElementById("shift-dialog").close();
  }

  function pillLabel(shift, iso, member) {
    const line = document.createElement("strong");
    line.textContent = shift.start + "–" + shift.end;
    const bits = [line];
    if (member && member.brussels) {
      const bru = document.createElement("small");
      const endIso = TIME.shiftEndIso(iso, shift.start, shift.end);
      bru.textContent = "Brussels " + TIME.brusselsLabel(iso, shift.start) + "–" + TIME.brusselsLabel(endIso, shift.end);
      bits.push(bru);
    }
    if (shift.repeat) {
      const note = document.createElement("small");
      note.textContent = "Every week";
      bits.push(note);
    }
    return bits;
  }

  function render() {
    const grid = document.getElementById("sch-grid");
    const title = document.getElementById("sch-title");
    if (!grid || !title) return;
    const days = TIME.weekDates(anchor);
    const today = TIME.todayIso();
    title.textContent = TIME.weekTitle(anchor);
    grid.replaceChildren();

    const head = document.createElement("div");
    head.className = "sch-row sch-head";
    const corner = document.createElement("div");
    corner.className = "cal-head";
    head.append(corner);
    days.forEach(function (iso) {
      const label = document.createElement("div");
      label.className = "cal-head";
      label.textContent = TIME.dayLabel(iso);
      head.append(label);
    });
    grid.append(head);

    const members = MEMBERS.list();
    const known = {};
    members.forEach(function (member) { known[member.id] = true; });
    const rows = members.slice();
    if (shifts.some(function (shift) { return !known[shift.memberId]; })) {
      rows.push({ id: "", name: "Former member", colour: "#8a817a", brussels: false, orphan: true });
    }
    if (!rows.length) {
      setStatus("Add family members first, then add shifts.");
      return;
    }

    rows.forEach(function (member) {
      const row = document.createElement("div");
      row.className = "sch-row";
      const name = document.createElement("div");
      name.className = "sch-name";
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = member.orphan
        ? "#8a817a"
        : (MEMBERS.softenColour ? MEMBERS.softenColour(member.colour || "#8a817a") : (member.colour || "#8a817a"));
      const text = document.createElement("span");
      text.className = "member-row-title";
      if (member.orphan) {
        text.textContent = member.name;
      } else {
        text.append(MEMBERS.iconNode(member), document.createTextNode(MEMBERS.named(member)));
      }
      name.append(swatch, text);
      row.append(name);

      days.forEach(function (iso) {
        const cell = document.createElement("div");
        cell.className = "sch-cell" + (iso === today ? " is-today" : "");
        cell.dataset.label = TIME.dayLabel(iso);
        const mine = shifts.filter(function (shift) {
          if (!occursOn(shift, iso)) return false;
          if (member.orphan) return !known[shift.memberId];
          return shift.memberId === member.id;
        });
        mine.sort(function (a, b) { return TIME.minutes(a.start) - TIME.minutes(b.start); });
        mine.forEach(function (shift) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "shift-pill";
          button.style.background = member.colour || "#e7b089";
          button.style.color = pillInk(member.colour || "#e7b089");
          pillLabel(shift, iso, member.orphan ? null : member).forEach(function (node) {
            button.append(node);
          });
          button.addEventListener("click", function () { openDialog(shift); });
          cell.append(button);
        });
        row.append(cell);
      });
      grid.append(row);
    });
  }

  async function load() {
    const mark = edits;
    const rows = await SHEETS.read("schedules");
    if (mark !== edits) return shifts.slice();
    shifts = rows.map(mapRow).filter(function (shift) { return shift.id; });
    edits = 0;
    remember();
    render();
    document.dispatchEvent(new CustomEvent("shifts-changed"));
    return shifts.slice();
  }

  async function save(event) {
    event.preventDefault();
    const draft = {
      id: editing ? editing.id : SHEETS.newId(),
      memberId: document.getElementById("shift-member").value,
      date: document.getElementById("shift-date").value,
      start: hm(document.getElementById("shift-start").value),
      end: hm(document.getElementById("shift-end").value),
      repeat: document.getElementById("shift-repeat").checked,
      _row: editing ? editing._row : 0
    };
    if (!draft.memberId || !draft.date || !draft.start || !draft.end) {
      setStatus("Choose a member, a day, and both times.", true);
      return;
    }
    if (draft.start === draft.end) {
      setStatus("Start and end time need to be different.", true);
      return;
    }
    if (editing && !(editing._row > 1)) {
      setStatus("This shift is still saving. Try again in a moment.", true);
      return;
    }
    const snapshot = shifts.map(copyShift);
    edits += 1;
    const index = shifts.findIndex(function (shift) { return shift.id === draft.id; });
    if (index >= 0) shifts[index] = draft;
    else shifts.push(draft);
    remember();
    closeDialog();
    render();
    setStatus("Shift saved. Times are " + TIME.zoneLabel() + " time.");
    try {
      if (draft._row > 1) {
        await SHEETS.writeRow("schedules", draft._row, SHEETS.shiftValues(draft));
      } else {
        let row = await SHEETS.append("schedules", SHEETS.shiftValues(draft));
        if (!(row > 1)) {
          const found = (await SHEETS.read("schedules")).find(function (rowItem) {
            return String(rowItem.id || "").trim() === draft.id;
          });
          row = found ? found._row : 0;
        }
        draft._row = row;
        remember();
      }
    } catch (err) {
      edits -= 1;
      shifts = snapshot;
      remember();
      render();
      throw err;
    }
  }

  async function removeEditing() {
    if (!editing) return;
    const member = MEMBERS.byId(editing.memberId);
    const who = member ? MEMBERS.named(member) : "this shift";
    const extra = editing.repeat ? " This removes the weekly repeat too." : "";
    if (!window.confirm("Delete the shift for " + who + "?" + extra)) return;
    if (!(editing._row > 1)) {
      setStatus("This shift is still saving. Try again in a moment.", true);
      return;
    }
    const snapshot = shifts.map(copyShift);
    const rowNumber = editing._row;
    const id = editing.id;
    edits += 1;
    shifts = shifts.filter(function (shift) { return shift.id !== id; });
    shifts.forEach(function (shift) {
      if (shift._row > rowNumber) shift._row -= 1;
    });
    remember();
    closeDialog();
    render();
    setStatus("Shift deleted.");
    try {
      await SHEETS.removeRow("schedules", rowNumber);
    } catch (err) {
      edits -= 1;
      shifts = snapshot;
      remember();
      render();
      throw err;
    }
  }

  function move(days) {
    anchor = TIME.addDays(TIME.startOfWeek(anchor), days);
    render();
  }

  function bind() {
    const prev = document.getElementById("sch-prev");
    if (!prev) return;
    prev.addEventListener("click", function () { move(-7); });
    document.getElementById("sch-next").addEventListener("click", function () { move(7); });
    document.getElementById("sch-today").addEventListener("click", function () {
      anchor = TIME.todayIso();
      render();
    });
    document.getElementById("sch-add").addEventListener("click", function () { openDialog(null); });
    document.getElementById("shift-cancel").addEventListener("click", closeDialog);
    document.getElementById("shift-form").addEventListener("submit", function (event) {
      save(event).catch(function (err) { setStatus(err.message, true); });
    });
    document.addEventListener("family-data", function () {
      if (AUTH.getToken()) render();
    });
    document.addEventListener("place-changed", function (event) {
      if (event.detail && !event.detail.clock) return;
      if (AUTH.getToken()) render();
    });
  }

  return {
    bind: bind,
    load: load,
    shiftsOn: shiftsOn,
    render: render,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad
  };
})();
