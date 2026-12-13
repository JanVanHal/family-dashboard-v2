/* Shared favourites on the "favourites" tab: id, list, text.
   Lists are shopping, chores, todos, and meals. Existing list tabs are not changed. */
const FAVOURITES = (function () {
  const TAB = "favourites";
  let rows = [];
  let edits = 0;
  let tail = Promise.resolve();

  function enqueue(fn) {
    const run = tail.then(function () { return fn(); }, function () { return fn(); });
    tail = run.then(function () { return null; }, function () { return null; });
    return run;
  }

  function norm(text) {
    return String(text || "").trim().slice(0, 140);
  }

  function same(a, b) {
    return norm(a).toLowerCase() === norm(b).toLowerCase();
  }

  function mapRow(row) {
    return {
      id: row.id.trim(),
      list: row.list.trim(),
      text: row.text.trim(),
      _row: row._row
    };
  }

  function copyRow(row) {
    return { id: row.id, list: row.list, text: row.text, _row: row._row };
  }

  function remember() {
    CACHE.set(TAB, rows.map(copyRow));
  }

  function showCached() {
    const cached = CACHE.get(TAB);
    rows = [];
    edits = 0;
    if (!Array.isArray(cached)) return;
    cached.forEach(function (row) {
      if (!row || !row.id || !row.list || !row.text) return;
      rows.push({
        id: String(row.id),
        list: String(row.list),
        text: String(row.text),
        _row: Number(row._row) || 0
      });
    });
  }

  function applyRows(data) {
    if (edits) return;
    rows = (data || []).map(mapRow).filter(function (row) {
      return row.id && row.list && row.text;
    });
    remember();
  }

  function failLoad() { /* list sections report the sheet error */ }

  async function reload() {
    const mark = edits;
    const data = await SHEETS.read(TAB);
    if (mark !== edits) return;
    rows = data.map(mapRow).filter(function (row) {
      return row.id && row.list && row.text;
    });
    edits = 0;
    remember();
  }

  function load() {
    return enqueue(function () {
      return reload().catch(function (err) {
        if (err && err.code === 401) throw err;
        return null;
      });
    });
  }

  function has(list, text) {
    const value = norm(text);
    if (!value) return false;
    return rows.some(function (row) {
      return row.list === list && same(row.text, value);
    });
  }

  function forList(list) {
    const seen = {};
    const out = [];
    rows.forEach(function (row) {
      if (row.list !== list) return;
      const key = norm(row.text).toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push(row.text);
    });
    out.sort(function (a, b) { return a.localeCompare(b); });
    return out;
  }

  async function toggle(list, text) {
    const value = norm(text);
    if (!value) return false;
    const matches = rows.filter(function (row) {
      return row.list === list && same(row.text, value);
    });
    const snapshot = rows.map(copyRow);
    edits += 1;
    if (matches.length) {
      const drop = {};
      matches.forEach(function (row) { drop[row.id] = true; });
      rows = rows.filter(function (row) { return !drop[row.id]; });
      const ordered = matches.slice().sort(function (a, b) { return b._row - a._row; });
      ordered.forEach(function (gone) {
        rows.forEach(function (row) {
          if (row._row > gone._row) row._row -= 1;
        });
      });
    } else {
      rows.push({ id: SHEETS.newId(), list: list, text: value, _row: 0 });
    }
    remember();
    try {
      if (matches.length) {
        const ordered = matches.slice().sort(function (a, b) { return b._row - a._row; });
        for (let i = 0; i < ordered.length; i += 1) {
          if (!(ordered[i]._row > 1)) throw new Error("That favourite is still saving. Try again in a moment.");
          await SHEETS.removeRow(TAB, ordered[i]._row);
        }
      } else {
        const added = rows[rows.length - 1];
        let row = await SHEETS.append(TAB, [added.id, list, value]);
        if (!(row > 1)) {
          const found = (await SHEETS.read(TAB)).find(function (rowItem) {
            return String(rowItem.id || "").trim() === added.id;
          });
          row = found ? found._row : 0;
        }
        added._row = row;
        remember();
      }
    } catch (err) {
      edits -= 1;
      rows = snapshot;
      remember();
      throw err;
    }
    return has(list, value);
  }

  function paintStar(button, list, text) {
    const value = norm(text);
    const on = has(list, value);
    button.className = "star-btn" + (on ? " is-on" : "");
    button.textContent = on ? "★" : "☆";
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.setAttribute("aria-label", value ? (on ? "Remove favourite " : "Save as favourite ") + value : "Favourite");
    button.disabled = !value;
  }

  function starButton(list, textOrGet, onChange) {
    const button = document.createElement("button");
    button.type = "button";
    function current() {
      return norm(typeof textOrGet === "function" ? textOrGet() : textOrGet);
    }
    paintStar(button, list, current());
    button.addEventListener("click", function () {
      const text = current();
      if (!text) return;
      button.disabled = true;
      enqueue(function () {
        const pending = toggle(list, text);
        if (onChange) onChange();
        return pending;
      }).then(function () {
        paintStar(button, list, current());
      }).catch(function (err) {
        paintStar(button, list, current());
        if (onChange) onChange(err);
      });
    });
    return button;
  }

  function paintChips(container, list, onPick, activeText) {
    const el = typeof container === "string" ? document.getElementById(container) : container;
    if (!el) return;
    el.replaceChildren();
    const texts = forList(list);
    if (!texts.length) {
      const note = document.createElement("span");
      note.className = "muted";
      note.textContent = "No favourites yet.";
      el.append(note);
      return;
    }
    texts.forEach(function (text) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip" + (activeText && same(text, activeText) ? " is-active" : "");
      chip.textContent = text;
      chip.addEventListener("click", function () { onPick(text); });
      el.append(chip);
    });
  }

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.top = "0";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.focus();
      area.select();
      area.setSelectionRange(0, area.value.length);
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      area.remove();
      if (ok) resolve();
      else reject(new Error("Could not copy."));
    });
  }

  return {
    load: load,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad,
    has: has,
    forList: forList,
    paintStar: paintStar,
    starButton: starButton,
    paintChips: paintChips,
    copy: copy
  };
})();
