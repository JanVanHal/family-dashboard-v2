/* Family events on the shared "events" tab. Shown beside Google events. */
const EVENTS = (function () {
  const TAB = "events";
  let items = [];
  let editing = null;
  let edits = 0;

  function safeColour(value) {
    return /^#[0-9a-fA-F]{6}$/.test(value || "") ? value : "#c46b4a";
  }

  function setError(message) {
    const el = document.getElementById("event-error");
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || "";
  }

  function setBanner(message) {
    document.querySelectorAll(".js-events-error").forEach(function (el) {
      el.hidden = !message;
      el.textContent = message || "";
    });
  }

  function report(err, fallback) {
    const message = (err && err.message) || fallback;
    setError(message);
    setBanner(message);
    if (err && err.code === 401) document.dispatchEvent(new CustomEvent("auth-expired"));
  }

  function values(item) {
    return [item.id, item.title, item.date, item.time, item.memberId, item.colour, item.uid || "", item.importId || ""];
  }

  function hm(value) {
    const match = String(value || "").trim().match(/^(\d{2}):(\d{2})/);
    return match ? match[1] + ":" + match[2] : "";
  }

  function mapRow(row) {
    const parsed = TIME.sheetDateTime(row.date, row.time);
    return {
      id: String(row.id || "").trim(),
      title: String(row.title || "").trim(),
      date: parsed.date,
      time: parsed.time,
      memberId: String(row.memberId || "").trim(),
      colour: safeColour(row.colour),
      uid: String(row.uid || "").trim(),
      importId: String(row.importId || "").trim(),
      _row: row._row
    };
  }

  function byWhen(a, b) {
    const rank = function (item) { return item.time ? "1" + item.time : "0"; };
    return a.date.localeCompare(b.date) || rank(a).localeCompare(rank(b)) || a.title.localeCompare(b.title);
  }

  function toDisplay(item) {
    const member = MEMBERS.byId(item.memberId);
    return {
      iso: item.date,
      title: item.title,
      time: item.time,
      calendarId: "",
      colour: item.colour,
      family: true,
      familyId: item.id,
      memberId: item.memberId,
      memberName: member ? MEMBERS.named(member) : ""
    };
  }

  function inRange(startIso, endIso) {
    return items.filter(function (item) {
      return item.date >= startIso && item.date < endIso;
    }).sort(byWhen).map(toDisplay);
  }

  function onDay(iso) {
    return items.filter(function (item) { return item.date === iso; }).sort(byWhen).map(toDisplay);
  }

  function upcoming(fromIso) {
    const start = fromIso || TIME.todayIso();
    return items.filter(function (item) { return item.date >= start; }).sort(byWhen).map(toDisplay);
  }

  function copyItem(item) {
    return {
      id: item.id,
      title: item.title,
      date: item.date,
      time: item.time,
      memberId: item.memberId,
      colour: item.colour,
      uid: item.uid || "",
      importId: item.importId || "",
      _row: item._row
    };
  }

  function remember() {
    CACHE.set(TAB, items.map(copyItem));
  }

  function upsert(draft, rowNumber) {
    const item = {
      id: draft.id,
      title: draft.title,
      date: draft.date,
      time: draft.time,
      memberId: draft.memberId,
      colour: safeColour(draft.colour),
      uid: String(draft.uid || "").trim(),
      importId: String(draft.importId || "").trim(),
      _row: rowNumber || 0
    };
    const index = items.findIndex(function (entry) { return entry.id === item.id; });
    if (index >= 0) items[index] = item;
    else items.push(item);
    remember();
    document.dispatchEvent(new CustomEvent("family-events"));
  }

  function showCached() {
    const cached = CACHE.get(TAB);
    items = [];
    edits = 0;
    if (Array.isArray(cached)) {
      cached.forEach(function (row) {
        if (!row || !row.id || !row.title || !row.date || row.id === "id") return;
        items.push({
          id: String(row.id),
          title: String(row.title),
          date: String(row.date),
          time: hm(row.time),
          memberId: String(row.memberId || ""),
          colour: safeColour(row.colour),
          uid: String(row.uid || ""),
          importId: String(row.importId || ""),
          _row: Number(row._row) || 0
        });
      });
    }
    remember();
  }

  function applyRows(rows) {
    if (edits) return;
    items = (rows || []).map(mapRow).filter(function (item) {
      return item.id && item.title && item.date && item.id !== "id";
    });
    setBanner("");
    remember();
    document.dispatchEvent(new CustomEvent("family-events"));
  }

  function failLoad(err) {
    setBanner((err && err.message) || "Could not load local events.");
  }

  function byId(id) {
    return items.find(function (item) { return item.id === id; }) || null;
  }

  function fillWho(selected) {
    const select = document.getElementById("event-who");
    if (!select) return;
    const current = selected || select.value;
    select.replaceChildren();
    MEMBERS.list().forEach(function (member) {
      const option = document.createElement("option");
      option.value = member.id;
      option.textContent = MEMBERS.named(member);
      select.append(option);
    });
    if (current && MEMBERS.byId(current)) select.value = current;
    else if (current) {
      const option = document.createElement("option");
      option.value = current;
      option.textContent = "Former member";
      select.append(option);
      select.value = current;
    }
  }

  function fillTimezone() {
    const select = document.getElementById("event-tz");
    if (!select) return;
    const tgt = TIME.zone();
    const zones = typeof PLACE !== "undefined" && PLACE.allZones ? PLACE.allZones() : ["Asia/Bangkok", "Europe/Amsterdam"];
    if (zones.indexOf(tgt) === -1) zones.unshift(tgt);
    select.replaceChildren();
    zones.forEach(function (z) {
      const el = document.createElement("option");
      el.value = z;
      el.textContent = typeof PLACE !== "undefined" && PLACE.zoneDisplay ? PLACE.zoneDisplay(z) : z;
      select.append(el);
    });
    select.value = tgt;
  }

  function updateZonePreview() {
    const note = document.getElementById("event-zone-note");
    if (!note) return;
    const tzEl = document.getElementById("event-tz");
    const dateEl = document.getElementById("event-date");
    const timeEl = document.getElementById("event-time");
    const tz = tzEl ? tzEl.value : TIME.zone();
    const date = dateEl ? dateEl.value : "";
    const time = timeEl ? hm(timeEl.value) : "";
    const tgt = TIME.zone();
    if (!time || !tz || tz === tgt || tz === "local" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      note.textContent = TIME.zoneLabel() + " time. Leave the time empty for an all-day event.";
      return;
    }
    const conv = TIME.convertWallTime(date, time, tz);
    note.textContent = "Converts to " + conv.time + " " + TIME.zoneLabel() + " time" + (conv.date !== date ? " (" + conv.date + ")" : "") + ".";
  }

  function openDialog(item, dateIso) {
    editing = item;
    fillWho(item ? item.memberId : "");
    fillTimezone();
    const people = MEMBERS.list();
    document.getElementById("event-dialog-title").textContent = item ? "Edit event" : "Add event";
    document.getElementById("event-submit").textContent = item ? "Save" : "Add event";
    document.getElementById("event-delete").hidden = !item;
    document.getElementById("event-title").value = item ? item.title : "";
    document.getElementById("event-date").value = item ? item.date : (dateIso || TIME.todayIso());
    document.getElementById("event-time").value = item ? item.time : "";
    const who = document.getElementById("event-who");
    const picked = item ? MEMBERS.byId(item.memberId) : (people[0] || null);
    if (!item && picked) who.value = picked.id;
    const colour = item ? item.colour : (picked ? picked.colour : "#c46b4a");
    document.getElementById("event-colour").value = safeColour(colour);
    updateZonePreview();
    setError(people.length ? "" : "Add someone on the Family page first.");
    document.getElementById("event-dialog").showModal();
  }

  function closeDialog() {
    editing = null;
    setError("");
    const dialog = document.getElementById("event-dialog");
    if (dialog && dialog.open) dialog.close();
  }

  function draftFromForm() {
    let date = document.getElementById("event-date").value;
    let time = hm(document.getElementById("event-time").value);
    const tzEl = document.getElementById("event-tz");
    const tz = tzEl ? tzEl.value : "";
    if (time && tz && tz !== "local" && tz !== TIME.zone() && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const conv = TIME.convertWallTime(date, time, tz);
      date = conv.date;
      time = conv.time;
    }
    return {
      id: editing ? editing.id : SHEETS.newId(),
      title: document.getElementById("event-title").value.trim().slice(0, 120),
      date: date,
      time: time,
      memberId: document.getElementById("event-who").value,
      colour: safeColour(document.getElementById("event-colour").value)
    };
  }

  async function save(event) {
    event.preventDefault();
    const draft = draftFromForm();
    if (!draft.title || !/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !draft.memberId) {
      setError("Add a title, a date, and a person.");
      return;
    }
    if (!MEMBERS.byId(draft.memberId)) {
      setError("Choose a family member.");
      return;
    }
    if (editing && !(editing._row > 1)) {
      setError("This event is still saving. Wait a moment, then edit it again.");
      return;
    }
    setError("");
    const rowNumber = editing ? editing._row : 0;
    const snapshot = items.map(copyItem);
    edits += 1;
    upsert(draft, rowNumber);
    closeDialog();
    try {
      if (rowNumber > 1) {
        await SHEETS.writeRow(TAB, rowNumber, values(draft));
      } else {
        let row = await SHEETS.append(TAB, values(draft));
        if (!(row > 1)) {
          const found = (await SHEETS.read(TAB, { unformatted: true })).find(function (rowItem) {
            return String(rowItem.id || "").trim() === draft.id;
          });
          row = found ? found._row : 0;
        }
        const current = byId(draft.id);
        if (current) current._row = row;
        remember();
      }
    } catch (err) {
      edits -= 1;
      items = snapshot;
      remember();
      document.dispatchEvent(new CustomEvent("family-events"));
      report(err, "Could not save the event.");
    }
  }

  async function removeEditing() {
    if (!editing) return;
    if (!(editing._row > 1)) {
      setError("This event is not ready to delete yet. Wait for it to reload.");
      return;
    }
    const ok = window.confirm("Delete this event?");
    if (!ok) return;
    const id = editing.id;
    const rowNumber = editing._row;
    const snapshot = items.map(copyItem);
    edits += 1;
    items = items.filter(function (item) { return item.id !== id; });
    items.forEach(function (item) {
      if (item._row > rowNumber) item._row -= 1;
    });
    remember();
    document.dispatchEvent(new CustomEvent("family-events"));
    closeDialog();
    try {
      await SHEETS.removeRow(TAB, rowNumber);
    } catch (err) {
      edits -= 1;
      items = snapshot;
      remember();
      document.dispatchEvent(new CustomEvent("family-events"));
      report(err, "Could not delete the event.");
    }
  }

  async function load() {
    const mark = edits;
    try {
      const rows = await SHEETS.read(TAB, { unformatted: true });
      if (mark !== edits) return items.slice();
      items = rows.map(mapRow).filter(function (item) {
        return item.id && item.title && item.date && item.id !== "id";
      });
      edits = 0;
      setBanner("");
      remember();
      document.dispatchEvent(new CustomEvent("family-events"));
      return items.slice();
    } catch (err) {
      setBanner(err.message || "Could not load local events.");
      document.dispatchEvent(new CustomEvent("family-events"));
      throw err;
    }
  }

  function edit(id) {
    const item = byId(id);
    if (!item) return;
    if (!(item._row > 1)) {
      load().then(function () {
        const again = byId(id);
        if (again && again._row > 1) openDialog(again);
        else setBanner("Could not open that event yet. It is still waiting for a row number from the sheet.");
      }).catch(function (err) { report(err, "Could not load local events."); });
      return;
    }
    openDialog(item);
  }

  function add(dateIso) {
    openDialog(null, dateIso || TIME.todayIso());
  }

  function bind() {
    document.getElementById("event-cancel").addEventListener("click", closeDialog);
    document.getElementById("event-delete").addEventListener("click", function () {
      removeEditing().catch(function (err) { report(err, "Could not delete the event."); });
    });
    document.getElementById("event-form").addEventListener("submit", function (event) {
      save(event).catch(function (err) { report(err, "Could not save the event."); });
    });
    document.getElementById("event-who").addEventListener("change", function () {
      const member = MEMBERS.byId(document.getElementById("event-who").value);
      if (member) document.getElementById("event-colour").value = safeColour(member.colour);
    });
    ["event-date", "event-time", "event-tz"].forEach(function (id) {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("input", updateZonePreview);
        el.addEventListener("change", updateZonePreview);
      }
    });
    document.getElementById("cal-add").addEventListener("click", function () {
      const iso = CALENDAR.focusIso ? CALENDAR.focusIso() : TIME.todayIso();
      openDialog(null, iso);
    });
    document.getElementById("home-add-event").addEventListener("click", function () {
      add(TIME.todayIso());
    });
    document.getElementById("home-add-tomorrow").addEventListener("click", function () {
      add(TIME.addDays(TIME.todayIso(), 1));
    });
    const localAdd = document.getElementById("local-add");
    if (localAdd) {
      localAdd.addEventListener("click", function () {
        const iso = window.LOCALCAL && LOCALCAL.focusIso ? LOCALCAL.focusIso() : TIME.todayIso();
        add(iso);
      });
    }
    document.addEventListener("family-data", function () {
      const dialog = document.getElementById("event-dialog");
      const who = document.getElementById("event-who");
      if (dialog && dialog.open) fillWho(editing ? editing.memberId : (who ? who.value : ""));
    });
  }

  function isDuplicate(draft) {
    const draftUid = String(draft && draft.uid || "").trim();
    return items.some(function (item) {
      if (draftUid && item.uid && item.uid === draftUid && item.date === draft.date) {
        return true;
      }
      return item.date === draft.date && item.time === draft.time && item.title === draft.title;
    });
  }

  function countDuplicates(drafts) {
    return (drafts || []).filter(isDuplicate).length;
  }

  async function bulkImport(drafts) {
    let added = 0;
    let skipped = 0;
    for (let i = 0; i < (drafts || []).length; i += 1) {
      const d = drafts[i];
      if (isDuplicate(d)) {
        skipped += 1;
        continue;
      }
      const item = {
        id: SHEETS.newId(),
        title: String(d.title || "").trim().slice(0, 120),
        date: d.date,
        time: hm(d.time),
        memberId: d.memberId,
        colour: safeColour(d.colour),
        uid: String(d.uid || "").trim(),
        importId: String(d.importId || "").trim(),
        _row: 0
      };
      const row = await SHEETS.append(TAB, values(item));
      item._row = row;
      items.push(item);
      added += 1;
    }
    if (added > 0) {
      remember();
      document.dispatchEvent(new CustomEvent("family-events"));
    }
    return { added: added, skipped: skipped };
  }

  async function removeByImportId(importId) {
    if (!importId) return 0;
    const targetRows = items
      .filter(function (item) { return item.importId === importId && item._row > 1; })
      .map(function (item) { return item._row; })
      .sort(function (a, b) { return b - a; });
    for (let i = 0; i < targetRows.length; i += 1) {
      await SHEETS.removeRow(TAB, targetRows[i]);
    }
    const before = items.length;
    items = items.filter(function (item) { return item.importId !== importId; });
    await load();
    return before - items.length;
  }

  function findImportedInMonths(months, memberId, importIds) {
    const monthSet = new Set(months || []);
    const idSet = new Set(importIds || []);
    const targetMember = String(memberId || "").trim();
    return items.filter(function (item) {
      return item.importId &&
        idSet.has(item.importId) &&
        monthSet.has(item.date.slice(0, 7)) &&
        item.memberId === targetMember;
    }).map(copyItem);
  }

  function countByImportId(importId) {
    if (!importId) return 0;
    return items.filter(function (item) { return item.importId === importId; }).length;
  }

  async function removeByIds(ids) {
    const idSet = new Set(ids || []);
    if (!idSet.size) return 0;
    const targetRows = items
      .filter(function (item) { return idSet.has(item.id) && item._row > 1; })
      .map(function (item) { return item._row; })
      .sort(function (a, b) { return b - a; });
    for (let i = 0; i < targetRows.length; i += 1) {
      await SHEETS.removeRow(TAB, targetRows[i]);
    }
    const before = items.length;
    items = items.filter(function (item) { return !idSet.has(item.id); });
    await load();
    return before - items.length;
  }

  return {
    bind: bind,
    load: load,
    edit: edit,
    add: add,
    openAdd: add,
    bulkImport: bulkImport,
    removeByImportId: removeByImportId,
    removeByIds: removeByIds,
    findImportedInMonths: findImportedInMonths,
    countByImportId: countByImportId,
    countDuplicates: countDuplicates,
    inRange: inRange,
    onDay: onDay,
    upcoming: upcoming,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad
  };
})();
window.EVENTS = EVENTS;
