/* Local browser-only storage layer replacing Google Sheets.
   Stores all family tables in localStorage under "family-dashboard-local-db". */
const SHEETS = (function () {
  const DB_KEY = "family-dashboard-local-db";
  const TABS = {
    members: ["id", "name", "email", "colour", "brussels", "emoji"],
    schedules: ["id", "memberId", "date", "start", "end", "repeat"],
    shopping: ["id", "text", "memberId", "done"],
    chores: ["id", "text", "memberId", "done"],
    todos: ["id", "text", "memberId", "done"],
    messages: ["id", "author", "body", "at"],
    meals: ["id", "day", "slot", "text"],
    info: ["id", "label", "value"],
    events: ["id", "title", "date", "time", "memberId", "colour", "uid", "importId"],
    favourites: ["id", "list", "text"],
    imports: ["id", "name", "source", "timezone", "who", "count", "createdAt"],
    budget: ["id", "month", "title", "amount", "memberId", "category", "paid"]
  };
  let suppressSyncNotify = false;

  function notifySync() {
    if (!suppressSyncNotify && window.SYNC && SYNC.schedulePush) {
      SYNC.schedulePush();
    }
  }

  function newId() {
    return "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function todayIso() {
    return typeof TIME !== "undefined" && TIME.todayIso ? TIME.todayIso() : new Date().toISOString().slice(0, 10);
  }

  function addDays(iso, n) {
    if (typeof TIME !== "undefined" && TIME.addDays) return TIME.addDays(iso, n);
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function starterDb() {
    const today = todayIso();
    const tomorrow = addDays(today, 1);
    const nowIso = new Date().toISOString();
    const base = {
      members: [
        ["m_jan", "Jan", "jan@family.local", "#d98a6c", "no", "home"],
        ["m_alex", "Alex", "alex@family.local", "#7eb08c", "no", "leaf"],
        ["m_sam", "Sam", "sam@family.local", "#789ec2", "no", "backpack"]
      ],
      schedules: [],
      shopping: [
        ["s_1", "Fresh milk & oat milk", "m_jan", "no"],
        ["s_2", "Bananas & mangoes", "m_alex", "no"],
        ["s_3", "Coffee beans", "m_jan", "yes"]
      ],
      chores: [
        ["c_1", "Water the garden plants", "m_alex", "no"],
        ["c_2", "Take out recycling", "m_sam", "no"],
        ["c_3", "Empty dishwasher", "m_jan", "yes"]
      ],
      todos: [
        ["t_1", "Book dentist checkup", "m_jan", "no"],
        ["t_2", "Pack school sports bag", "m_sam", "no"]
      ],
      messages: [
        ["msg_1", "Jan", "Welcome to your local Dashboard! Everything saves right in your browser.", nowIso]
      ],
      meals: [
        ["ml_1", "mon", "dinner", "Pad Kra Pao & rice"],
        ["ml_2", "tue", "dinner", "Roasted chicken & veggies"],
        ["ml_3", "wed", "dinner", "Pasta pesto"],
        ["ml_4", "thu", "dinner", "Green curry"],
        ["ml_5", "fri", "dinner", "Homemade pizza night"]
      ],
      info: [
        ["i_1", "Home Wi-Fi", "FamilyNet · Ask Jan for the password"],
        ["i_2", "Emergency", "1669 (Medical) · 191 (Police)"]
      ],
      events: [
        ["e_1", "Family dinner", today, "18:30", "m_jan", "#c4623e"],
        ["e_2", "School sports practice", tomorrow, "16:00", "m_sam", "#0c5f8f"]
      ],
      favourites: [
        ["f_1", "shopping", "Milk"],
        ["f_2", "shopping", "Bread"],
        ["f_3", "meals", "Pasta pesto"],
        ["f_4", "chores", "Take out recycling"]
      ],
      imports: [],
      budget: [],
      _meta: {},
      _tombstones: {}
    };
    Object.keys(TABS).forEach(function (tab) {
      base._meta[tab] = {};
      base._tombstones[tab] = {};
      base[tab].forEach(function (row) {
        if (row && row[0]) base._meta[tab][String(row[0])] = { updatedAt: 1 };
      });
    });
    return base;
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (!raw) {
        const seeded = starterDb();
        saveDb(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        const seeded = starterDb();
        saveDb(seeded);
        return seeded;
      }
      if (!parsed._meta || typeof parsed._meta !== "object") parsed._meta = {};
      if (!parsed._tombstones || typeof parsed._tombstones !== "object") parsed._tombstones = {};
      Object.keys(TABS).forEach(function (tab) {
        if (!Array.isArray(parsed[tab])) parsed[tab] = [];
        if (!parsed._meta[tab] || typeof parsed._meta[tab] !== "object") parsed._meta[tab] = {};
        if (!parsed._tombstones[tab] || typeof parsed._tombstones[tab] !== "object") parsed._tombstones[tab] = {};
      });
      return parsed;
    } catch (err) {
      return starterDb();
    }
  }

  function saveDb(db) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch (err) {
      throw new Error("Could not save to browser storage.");
    }
  }

  function rowsToObjects(rows, headers) {
    return (rows || []).map(function (row, index) {
      const item = { _row: index + 2 };
      headers.forEach(function (key, i) {
        const cell = Array.isArray(row) ? row[i] : "";
        item[key] = cell != null ? String(cell) : "";
      });
      return item;
    }).filter(function (item) {
      return headers.some(function (key) { return item[key].trim() !== ""; });
    });
  }

  async function read(tab) {
    const headers = TABS[tab];
    if (!headers) throw new Error("Unknown table: " + tab);
    const db = loadDb();
    return rowsToObjects(db[tab], headers);
  }

  async function readAll() {
    const db = loadDb();
    const book = {};
    Object.keys(TABS).forEach(function (tab) {
      book[tab] = rowsToObjects(db[tab], TABS[tab]);
    });
    return book;
  }

  async function append(tab, values) {
    if (!TABS[tab]) throw new Error("Unknown table: " + tab);
    const db = loadDb();
    const row = values.map(function (v) { return v == null ? "" : String(v); });
    db[tab].push(row);
    const id = row[0];
    if (id) {
      db._meta[tab][id] = { updatedAt: Date.now() };
      delete db._tombstones[tab][id];
    }
    saveDb(db);
    notifySync();
    return db[tab].length + 1;
  }

  async function writeRow(tab, rowNumber, values) {
    if (!TABS[tab]) throw new Error("Unknown table: " + tab);
    const db = loadDb();
    const idx = Number(rowNumber) - 2;
    if (idx < 0 || idx >= db[tab].length) {
      throw new Error("Row not found.");
    }
    const row = values.map(function (v) { return v == null ? "" : String(v); });
    db[tab][idx] = row;
    const id = row[0];
    if (id) {
      db._meta[tab][id] = { updatedAt: Date.now() };
      delete db._tombstones[tab][id];
    }
    saveDb(db);
    notifySync();
  }

  async function removeRow(tab, rowNumber) {
    if (!TABS[tab]) throw new Error("Unknown table: " + tab);
    const db = loadDb();
    const idx = Number(rowNumber) - 2;
    if (idx < 0 || idx >= db[tab].length) return;
    const removed = db[tab].splice(idx, 1)[0];
    const id = removed && removed[0] ? String(removed[0]) : "";
    if (id) {
      const now = Date.now();
      if (tab === "meals" && removed[1] && removed[2]) {
        const mealKey = String(removed[1]) + ":" + String(removed[2]);
        db._tombstones.meals[mealKey] = {
          id: id,
          day: String(removed[1]),
          slot: String(removed[2]),
          text: "",
          updatedAt: now,
          deletedAt: now
        };
      } else {
        db._tombstones[tab][id] = { id: id, updatedAt: now, deletedAt: now };
      }
      delete db._meta[tab][id];
    }
    saveDb(db);
    notifySync();
  }

  function memberValues(item) {
    return [
      item.id,
      item.name,
      item.email,
      item.colour,
      item.brussels === true || item.brussels === "yes" ? "yes" : "no",
      item.emoji || ""
    ];
  }

  function shiftValues(item) {
    return [
      item.id,
      item.memberId,
      item.date,
      item.start,
      item.end,
      item.repeat === true || item.repeat === "yes" ? "yes" : "no"
    ];
  }

  function exportData() {
    let dashboardName = "";
    let place = null;
    let layout = null;
    let budgetCategories = [];
    try {
      dashboardName = localStorage.getItem("family-dashboard-name") || "";
      place = JSON.parse(localStorage.getItem("family-dashboard-place") || "null");
      layout = JSON.parse(localStorage.getItem("family-dashboard-home-layout") || "null");
      const rawCats = JSON.parse(localStorage.getItem("family-dashboard-budget-categories") || "[]");
      if (Array.isArray(rawCats)) budgetCategories = rawCats;
    } catch (err) { /* ignore */ }
    return JSON.stringify({
      version: 2,
      exportedAt: new Date().toISOString(),
      dashboardName: dashboardName,
      place: place,
      layout: layout,
      budgetCategories: budgetCategories,
      data: loadDb()
    }, null, 2);
  }

  function importData(jsonText) {
    const parsed = JSON.parse(jsonText);
    const payload = parsed && parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    if (!payload || typeof payload !== "object") throw new Error("Invalid backup file.");
    const next = {};
    Object.keys(TABS).forEach(function (tab) {
      next[tab] = Array.isArray(payload[tab]) ? payload[tab] : [];
    });
    saveDb(next);
    if (parsed && typeof parsed.dashboardName === "string") {
      try {
        const clean = parsed.dashboardName.trim();
        if (clean) localStorage.setItem("family-dashboard-name", clean);
        else localStorage.removeItem("family-dashboard-name");
      } catch (err) { /* ignore */ }
    }
    if (parsed && parsed.place && typeof parsed.place === "object") {
      try { localStorage.setItem("family-dashboard-place", JSON.stringify(parsed.place)); } catch (err) { /* ignore */ }
    }
    if (parsed && parsed.layout && typeof parsed.layout === "object") {
      try { localStorage.setItem("family-dashboard-home-layout", JSON.stringify(parsed.layout)); } catch (err) { /* ignore */ }
    }
    if (parsed && Array.isArray(parsed.budgetCategories)) {
      const cleanCats = parsed.budgetCategories
        .map(function (c) { return String(c || "").trim().slice(0, 40); })
        .filter(Boolean);
      try { localStorage.setItem("family-dashboard-budget-categories", JSON.stringify(cleanCats)); } catch (err) { /* ignore */ }
    }
    return next;
  }

  function clearAll(reseed) {
    if (reseed) {
      const fresh = starterDb();
      saveDb(fresh);
      return fresh;
    }
    const empty = {};
    Object.keys(TABS).forEach(function (tab) { empty[tab] = []; });
    saveDb(empty);
    return empty;
  }

  function exportSyncTables() {
    const db = loadDb();
    const mapTab = function (localTab) {
      const headers = TABS[localTab];
      const meta = db._meta[localTab] || {};
      const list = (db[localTab] || []).map(function (row) {
        const obj = {};
        headers.forEach(function (k, i) { obj[k] = row[i] != null ? String(row[i]) : ""; });
        const m = meta[obj.id];
        obj.updatedAt = m && m.updatedAt ? Number(m.updatedAt) : 1;
        return obj;
      }).filter(function (o) { return o.id; });
      const tombs = db._tombstones[localTab] || {};
      Object.keys(tombs).forEach(function (id) {
        if (!list.some(function (o) { return o.id === id; })) {
          list.push(tombs[id]);
        }
      });
      return list;
    };

    const mealsObj = {};
    (db.meals || []).forEach(function (row) {
      const id = String(row[0] || "");
      const day = String(row[1] || "");
      const slot = String(row[2] || "");
      const text = String(row[3] || "");
      if (!day || !slot) return;
      const m = db._meta.meals && db._meta.meals[id];
      mealsObj[day + ":" + slot] = {
        id: id,
        day: day,
        slot: slot,
        text: text,
        updatedAt: m && m.updatedAt ? Number(m.updatedAt) : 1
      };
    });
    Object.keys(db._tombstones.meals || {}).forEach(function (k) {
      if (!mealsObj[k]) mealsObj[k] = db._tombstones.meals[k];
    });

    return {
      members: mapTab("members"),
      schedules: mapTab("schedules"),
      shop: mapTab("shopping"),
      chores: mapTab("chores"),
      todos: mapTab("todos"),
      messages: mapTab("messages"),
      info: mapTab("info"),
      events: mapTab("events"),
      favourites: mapTab("favourites"),
      imports: mapTab("imports"),
      budget: mapTab("budget"),
      meals: mealsObj
    };
  }

  function applySyncTables(serverData) {
    if (!serverData || typeof serverData !== "object") return;
    suppressSyncNotify = true;
    try {
      const db = loadDb();
      const applyTab = function (localTab, remoteKey) {
        const remoteList = Array.isArray(serverData[remoteKey]) ? serverData[remoteKey] : null;
        if (!remoteList) return;
        const headers = TABS[localTab];
        const active = [];
        const meta = {};
        const tombs = {};
        remoteList.forEach(function (item) {
          if (!item || !item.id) return;
          const id = String(item.id);
          const updatedAt = Number(item.updatedAt) || 1;
          const deletedAt = Number(item.deletedAt) || 0;
          if (deletedAt && deletedAt >= updatedAt) {
            tombs[id] = { id: id, updatedAt: updatedAt, deletedAt: deletedAt };
            return;
          }
          const row = headers.map(function (k) { return item[k] != null ? String(item[k]) : ""; });
          active.push(row);
          meta[id] = { updatedAt: updatedAt };
        });
        db[localTab] = active;
        db._meta[localTab] = meta;
        db._tombstones[localTab] = tombs;
      };

      applyTab("members", "members");
      applyTab("schedules", "schedules");
      applyTab("shopping", "shop");
      applyTab("chores", "chores");
      applyTab("todos", "todos");
      applyTab("messages", "messages");
      applyTab("info", "info");
      applyTab("events", "events");
      applyTab("favourites", "favourites");
      applyTab("imports", "imports");
      applyTab("budget", "budget");

      if (serverData.meals && typeof serverData.meals === "object" && !Array.isArray(serverData.meals)) {
        const activeMeals = [];
        const mealMeta = {};
        const mealTombs = {};
        Object.keys(serverData.meals).forEach(function (key) {
          const item = serverData.meals[key];
          if (!item) return;
          const parts = key.split(":");
          const day = String(item.day || parts[0] || "");
          const slot = String(item.slot || parts[1] || "");
          if (!day || !slot) return;
          const id = String(item.id || ("ml_" + day + "_" + slot));
          const updatedAt = Number(item.updatedAt) || 1;
          const deletedAt = Number(item.deletedAt) || 0;
          if (deletedAt && deletedAt >= updatedAt) {
            mealTombs[key] = { id: id, day: day, slot: slot, text: "", updatedAt: updatedAt, deletedAt: deletedAt };
            return;
          }
          activeMeals.push([id, day, slot, String(item.text || "")]);
          mealMeta[id] = { updatedAt: updatedAt };
        });
        db.meals = activeMeals;
        db._meta.meals = mealMeta;
        db._tombstones.meals = mealTombs;
      }

      saveDb(db);
    } finally {
      suppressSyncNotify = false;
    }
  }

  return {
    configure: function () {},
    newId: newId,
    ensureReady: function () { return Promise.resolve(); },
    readAll: readAll,
    read: read,
    append: append,
    writeRow: writeRow,
    removeRow: removeRow,
    memberValues: memberValues,
    shiftValues: shiftValues,
    exportSyncTables: exportSyncTables,
    applySyncTables: applySyncTables,
    exportData: exportData,
    importData: importData,
    clearAll: clearAll
  };
})();
