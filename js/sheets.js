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
    events: ["id", "title", "date", "time", "memberId", "colour"],
    favourites: ["id", "list", "text"]
  };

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
    return {
      members: [
        ["m_jan", "Jan", "jan@family.local", "#c4623e", "no", "🏡"],
        ["m_alex", "Alex", "alex@family.local", "#386a56", "no", "🌿"],
        ["m_sam", "Sam", "sam@family.local", "#0c5f8f", "no", "🎒"]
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
      ]
    };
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
      Object.keys(TABS).forEach(function (tab) {
        if (!Array.isArray(parsed[tab])) parsed[tab] = [];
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
    db[tab].push(values.map(function (v) { return v == null ? "" : String(v); }));
    saveDb(db);
    return db[tab].length + 1;
  }

  async function writeRow(tab, rowNumber, values) {
    if (!TABS[tab]) throw new Error("Unknown table: " + tab);
    const db = loadDb();
    const idx = Number(rowNumber) - 2;
    if (idx < 0 || idx >= db[tab].length) {
      throw new Error("Row not found.");
    }
    db[tab][idx] = values.map(function (v) { return v == null ? "" : String(v); });
    saveDb(db);
  }

  async function removeRow(tab, rowNumber) {
    if (!TABS[tab]) throw new Error("Unknown table: " + tab);
    const db = loadDb();
    const idx = Number(rowNumber) - 2;
    if (idx < 0 || idx >= db[tab].length) return;
    db[tab].splice(idx, 1);
    saveDb(db);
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
    try {
      dashboardName = localStorage.getItem("family-dashboard-name") || "";
    } catch (err) { /* ignore */ }
    return JSON.stringify({
      version: 2,
      exportedAt: new Date().toISOString(),
      dashboardName: dashboardName,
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
    exportData: exportData,
    importData: importData,
    clearAll: clearAll
  };
})();
