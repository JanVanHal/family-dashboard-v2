/* One Google Sheet. One tab per feature. Creates missing tabs and headers.
   members and schedules keep their original columns. emoji is an extra members column. */
const SHEETS = (function () {
  const MEMBERS = ["id", "name", "email", "colour", "brussels", "emoji"];
  const SCHEDULES = ["id", "memberId", "date", "start", "end", "repeat"];
  const TABS = {
    members: MEMBERS,
    schedules: SCHEDULES,
    shopping: ["id", "text", "memberId", "done"],
    chores: ["id", "text", "memberId", "done"],
    todos: ["id", "text", "memberId", "done"],
    messages: ["id", "author", "body", "at"],
    meals: ["id", "day", "slot", "text"],
    info: ["id", "label", "value"],
    events: ["id", "title", "date", "time", "memberId", "colour"],
    favourites: ["id", "list", "text"]
  };

  let token = "";
  let spreadsheetId = "";

  function configure(nextToken, nextSheetId) {
    token = nextToken || "";
    spreadsheetId = nextSheetId || "";
  }

  function newId() {
    return "id_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  async function parseError(res) {
    const text = await res.text();
    try {
      const body = JSON.parse(text);
      if (body.error && body.error.message) return body.error.message;
    } catch (err) {
      /* plain text */
    }
    return text || res.statusText || "Sheets request failed";
  }

  async function request(path, options) {
    if (!token) throw new Error("Sign in before using the family sheet.");
    if (!spreadsheetId) throw new Error("SHEET_ID is empty.");
    const res = await fetch("https://sheets.googleapis.com/v4/spreadsheets/" + spreadsheetId + path, {
      method: (options && options.method) || "GET",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: options && options.body ? JSON.stringify(options.body) : undefined
    });
    if (res.status === 401) {
      const err = new Error("Google sign-in expired. Sign in again.");
      err.code = 401;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(await parseError(res));
      err.code = res.status;
      throw err;
    }
    if (res.status === 204) return null;
    return res.json();
  }

  async function ensureTab(title, existing) {
    if (existing[title]) return;
    await request(":batchUpdate", {
      method: "POST",
      body: {
        requests: [{ addSheet: { properties: { title: title } } }]
      }
    });
  }

  function columnName(index) {
    let n = index + 1;
    let name = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  async function ensureHeader(title, headers) {
    const data = await request("/values/" + encodeURIComponent(title + "!A1:Z1"));
    const row = (data.values && data.values[0]) || [];
    const ok = headers.every(function (name, i) { return row[i] === name; });
    if (ok) return;
    const prefix = row.length > 0 && row.length < headers.length && row.every(function (name, i) {
      return name === headers[i];
    });
    if (prefix) {
      const start = columnName(row.length);
      await request("/values/" + encodeURIComponent(title + "!" + start + "1") + "?valueInputOption=RAW", {
        method: "PUT",
        body: { values: [headers.slice(row.length)] }
      });
      return;
    }
    const occupied = row.some(function (cell) { return String(cell || "").trim() !== ""; });
    const headerRow = String(row[0] || "").trim().toLowerCase() === "id";
    if (occupied && !headerRow) {
      const id = await sheetNumericId(title);
      await request(":batchUpdate", {
        method: "POST",
        body: {
          requests: [{
            insertDimension: {
              range: { sheetId: id, dimension: "ROWS", startIndex: 0, endIndex: 1 }
            }
          }]
        }
      });
    }
    await request("/values/" + encodeURIComponent(title + "!A1") + "?valueInputOption=RAW", {
      method: "PUT",
      body: { values: [headers] }
    });
  }

  async function ensureReady() {
    const doc = await request("?fields=sheets.properties(title)");
    const existing = {};
    (doc.sheets || []).forEach(function (sheet) {
      existing[sheet.properties.title] = true;
    });
    const names = Object.keys(TABS);
    for (let i = 0; i < names.length; i += 1) {
      const name = names[i];
      const required = name === "members" || name === "schedules" || name === "events";
      try {
        await ensureTab(name, existing);
        existing[name] = true;
      } catch (err) {
        if (err.code === 401 || required) throw err;
      }
      try {
        await ensureHeader(name, TABS[name]);
      } catch (err) {
        if (err.code === 401 || required) throw err;
      }
    }
  }

  function rowsToObjects(values, headers) {
    const table = values || [];
    if (!table.length) return [];
    const first = table[0] || [];
    const headerHit = headers.every(function (name, i) {
      return String(first[i] == null ? "" : first[i]).trim() === name;
    });
    const start = headerHit ? 1 : 0;
    const indexOf = {};
    if (headerHit) {
      first.forEach(function (cell, i) {
        const key = String(cell == null ? "" : cell).trim();
        if (key && indexOf[key] == null) indexOf[key] = i;
      });
    }
    return table.slice(start).map(function (row, index) {
      const item = { _row: start + index + 1 };
      headers.forEach(function (key, i) {
        const col = headerHit && indexOf[key] != null ? indexOf[key] : i;
        const cell = row[col];
        item[key] = cell != null ? String(cell) : "";
      });
      return item;
    }).filter(function (item) {
      return headers.some(function (key) { return item[key].trim() !== ""; });
    });
  }

  async function read(tab, options) {
    const headers = TABS[tab];
    if (!headers) throw new Error("Unknown sheet tab: " + tab);
    let path = "/values/" + encodeURIComponent(tab + "!A:Z");
    if (options && options.unformatted) path += "?valueRenderOption=UNFORMATTED_VALUE";
    const data = await request(path);
    return rowsToObjects(data.values, headers);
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

  function tabTitle(range) {
    const text = String(range || "");
    const bang = text.lastIndexOf("!");
    let name = bang >= 0 ? text.slice(0, bang) : text;
    if (name.charAt(0) === "'" && name.charAt(name.length - 1) === "'") {
      name = name.slice(1, -1).replace(/''/g, "'");
    }
    return name;
  }

  function headersMatch(values, headers) {
    const row = (values && values[0]) || [];
    if (!row.length) return false;
    return headers.every(function (name, index) {
      return String(row[index] == null ? "" : row[index]).trim() === name;
    });
  }

  async function batchRaw() {
    const names = Object.keys(TABS);
    const query = names.map(function (name) {
      return "ranges=" + encodeURIComponent(name + "!A:Z");
    }).join("&");
    const data = await request("/values:batchGet?" + query + "&valueRenderOption=UNFORMATTED_VALUE");
    const raw = {};
    names.forEach(function (name) { raw[name] = []; });
    (data.valueRanges || []).forEach(function (part) {
      const title = tabTitle(part.range);
      if (TABS[title]) raw[title] = part.values || [];
    });
    return raw;
  }

  async function readAll() {
    const names = Object.keys(TABS);
    let raw;
    try {
      raw = await batchRaw();
    } catch (err) {
      if (err.code === 401) throw err;
      await ensureReady();
      raw = await batchRaw();
    }
    const ready = names.every(function (name) { return headersMatch(raw[name], TABS[name]); });
    if (!ready) {
      await ensureReady();
      raw = await batchRaw();
    }
    const book = {};
    names.forEach(function (name) {
      book[name] = rowsToObjects(raw[name], TABS[name]);
    });
    return book;
  }

  async function append(tab, values) {
    const width = Math.max((TABS[tab] || []).length, values.length, 1);
    const range = tab + "!A:" + columnName(width - 1);
    const data = await request(
      "/values/" + encodeURIComponent(range) + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
      { method: "POST", body: { values: [values] } }
    );
    const nums = String(data && data.updates && data.updates.updatedRange || "").match(/\d+/g);
    return nums && nums.length ? Number(nums[nums.length - 1]) : 0;
  }

  async function writeRow(tab, rowNumber, values) {
    const range = tab + "!A" + rowNumber;
    await request("/values/" + encodeURIComponent(range) + "?valueInputOption=RAW", {
      method: "PUT",
      body: { values: [values] }
    });
  }

  async function sheetNumericId(title) {
    const doc = await request("?fields=sheets.properties(sheetId,title)");
    const found = (doc.sheets || []).find(function (sheet) {
      return sheet.properties.title === title;
    });
    if (!found) throw new Error("Missing sheet tab: " + title);
    return found.properties.sheetId;
  }

  async function removeRow(tab, rowNumber) {
    const id = await sheetNumericId(tab);
    await request(":batchUpdate", {
      method: "POST",
      body: {
        requests: [{
          deleteDimension: {
            range: {
              sheetId: id,
              dimension: "ROWS",
              startIndex: rowNumber - 1,
              endIndex: rowNumber
            }
          }
        }]
      }
    });
  }

  return {
    configure: configure,
    newId: newId,
    ensureReady: ensureReady,
    readAll: readAll,
    read: read,
    append: append,
    writeRow: writeRow,
    removeRow: removeRow,
    memberValues: memberValues,
    shiftValues: shiftValues
  };
})();
