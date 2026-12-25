/* Imported calendars manager: tracks CSV & ICS import batches and removes them cleanly. */
const IMPORTS = (function () {
  const TAB = "imports";
  let rows = [];

  function mapRow(row) {
    return {
      id: String(row.id || "").trim(),
      name: String(row.name || "").trim(),
      source: String(row.source || "").trim(),
      timezone: String(row.timezone || "").trim(),
      who: String(row.who || "").trim(),
      count: Number(row.count) || 0,
      createdAt: String(row.createdAt || "").trim(),
      _row: Number(row._row) || 0
    };
  }

  function showCached() {
    const cached = CACHE.get(TAB);
    rows = Array.isArray(cached) ? cached.map(mapRow).filter(function (r) { return r.id; }) : [];
    render();
  }

  function applyRows(data) {
    rows = (data || []).map(mapRow).filter(function (r) { return r.id; });
    CACHE.set(TAB, rows);
    render();
  }

  async function load() {
    const data = await SHEETS.read(TAB);
    applyRows(data);
    return rows.slice();
  }

  async function record(entry) {
    const item = {
      id: entry.id || SHEETS.newId(),
      name: String(entry.name || "Imported calendar").trim().slice(0, 60),
      source: String(entry.source || "csv").toLowerCase(),
      timezone: String(entry.timezone || "auto"),
      who: String(entry.who || ""),
      count: Number(entry.count) || 0,
      createdAt: new Date().toISOString()
    };
    const rowNum = await SHEETS.append(TAB, [
      item.id, item.name, item.source, item.timezone, item.who, String(item.count), item.createdAt
    ]);
    item._row = rowNum;
    rows.push(item);
    CACHE.set(TAB, rows);
    render();
    return item;
  }

  async function remove(id) {
    const target = rows.find(function (r) { return r.id === id; });
    if (!target) return;
    if (typeof EVENTS !== "undefined" && EVENTS.removeByImportId) {
      await EVENTS.removeByImportId(id);
    }
    if (target._row > 1) {
      await SHEETS.removeRow(TAB, target._row);
    }
    await load();
    if (typeof CALENDAR !== "undefined" && CALENDAR.refresh) CALENDAR.refresh();
    if (typeof UI !== "undefined") UI.toast("Removed \"" + target.name + "\".", "success");
  }

  function tzLabel(tz) {
    if (tz === "Europe/Amsterdam") return "AMS";
    if (tz === "Asia/Bangkok") return "BKK";
    if (tz === "local") return "Local";
    return tz || "Auto";
  }

  function render() {
    const list = document.getElementById("imports-list");
    const empty = document.getElementById("imports-empty");
    if (!list) return;
    list.replaceChildren();
    if (empty) empty.hidden = rows.length > 0;

    rows.slice().reverse().forEach(function (imp) {
      const li = document.createElement("li");
      li.className = "item";

      const main = document.createElement("div");
      main.style.flex = "1";
      main.style.minWidth = "0";

      const title = document.createElement("div");
      title.className = "task-text";
      title.textContent = imp.name;

      const meta = document.createElement("div");
      meta.className = "muted";
      meta.style.fontSize = "0.82rem";
      const member = imp.who && typeof MEMBERS !== "undefined" ? MEMBERS.byId(imp.who) : null;
      const whoName = member ? MEMBERS.named(member) : "Anyone";
      meta.textContent = [
        imp.source.toUpperCase(),
        tzLabel(imp.timezone),
        whoName,
        imp.count + " event" + (imp.count === 1 ? "" : "s")
      ].join(" · ");

      main.append(title, meta);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn danger sm";
      btn.textContent = "Remove";
      btn.addEventListener("click", function () {
        remove(imp.id);
      });

      li.append(main, btn);
      list.append(li);
    });
  }

  function open() {
    const dialog = document.getElementById("imports-dialog");
    if (!dialog) return;
    load().catch(function () {}).then(function () {
      render();
      dialog.showModal();
    });
  }

  function bind() {
    const btn = document.getElementById("cal-imports-btn");
    const closeBtn = document.getElementById("imports-close");
    if (btn) btn.addEventListener("click", open);
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        const d = document.getElementById("imports-dialog");
        if (d && d.open) d.close();
      });
    }
  }

  function list() {
    return rows.slice();
  }

  async function reconcileCounts(importIds) {
    if (typeof EVENTS === "undefined" || !EVENTS.countByImportId) return;
    const idSet = new Set(importIds || []);
    if (!idSet.size) return;
    const current = await load();
    const toRemove = [];
    for (let i = 0; i < current.length; i += 1) {
      const imp = current[i];
      if (!idSet.has(imp.id) || !(imp._row > 1)) continue;
      const remaining = EVENTS.countByImportId(imp.id);
      if (remaining <= 0) {
        toRemove.push(imp._row);
      } else if (remaining !== imp.count) {
        await SHEETS.writeRow(TAB, imp._row, [
          imp.id, imp.name, imp.source, imp.timezone, imp.who, String(remaining), imp.createdAt
        ]);
      }
    }
    toRemove.sort(function (a, b) { return b - a; });
    for (let j = 0; j < toRemove.length; j += 1) {
      await SHEETS.removeRow(TAB, toRemove[j]);
    }
    await load();
  }

  return {
    bind: bind,
    list: list,
    load: load,
    open: open,
    record: record,
    remove: remove,
    reconcileCounts: reconcileCounts,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: function () {}
  };
})();
window.IMPORTS = IMPORTS;
