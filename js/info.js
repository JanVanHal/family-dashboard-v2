/* Shared important info on the "info" tab: wifi, doctors, numbers. */
const INFO = (function () {
  let items = [];
  let editingId = null;
  let loadError = "";
  let edits = 0;
  let tail = Promise.resolve();

  function enqueue(fn) {
    const run = tail.then(function () { return fn(); }, function () { return fn(); });
    tail = run.then(function () { return null; }, function () { return null; });
    return run;
  }

  function setStatus(message, isError) {
    const el = document.getElementById("info-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function fail(err) {
    if (err && err.code === 401) {
      document.dispatchEvent(new CustomEvent("auth-expired"));
      return;
    }
    setStatus((err && err.message) || "Could not save.", true);
  }

  function fillForm(item) {
    editingId = item ? item.id : null;
    const label = document.getElementById("info-label");
    const value = document.getElementById("info-value");
    const save = document.getElementById("info-save");
    const cancel = document.getElementById("info-cancel");
    if (!label || !value || !save || !cancel) return;
    label.value = item ? item.label : "";
    value.value = item ? item.value : "";
    save.textContent = item ? "Save" : "Add";
    cancel.hidden = !item;
  }

  function sorted() {
    return items.slice().sort(function (a, b) { return a.label.localeCompare(b.label); });
  }

  function render() {
    const list = document.getElementById("info-list");
    if (!list) return;
    list.replaceChildren();
    sorted().forEach(function (item) {
      const li = document.createElement("li");
      const body = document.createElement("div");
      body.className = "grow";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = item.label;
      const meta = document.createElement("div");
      meta.textContent = item.value;
      body.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "member-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "btn";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () {
        const current = items.find(function (row) { return row.id === item.id; });
        if (!current) return;
        fillForm(current);
        const form = document.getElementById("info-form");
        if (form && form.scrollIntoView) form.scrollIntoView({ block: "nearest" });
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn danger";
      remove.textContent = "Remove";
      remove.addEventListener("click", function () {
        enqueue(function () { return removeInfo(item.id); }).catch(fail);
      });
      actions.append(edit, remove);
      li.append(body, actions);
      list.append(li);
    });
    if (!loadError) {
      setStatus(items.length ? "" : "Nothing saved yet. Add wifi, a doctor, or an emergency number.");
    }
  }

  function copyItem(item) {
    return { id: item.id, label: item.label, value: item.value, _row: item._row };
  }

  function mapRow(row) {
    return {
      id: row.id.trim(),
      label: row.label.trim(),
      value: row.value.trim(),
      _row: row._row
    };
  }

  function remember() {
    CACHE.set("info", items.map(copyItem));
  }

  function showCached() {
    const cached = CACHE.get("info");
    items = [];
    edits = 0;
    if (Array.isArray(cached)) {
      cached.forEach(function (row) {
        if (!row || !row.id || (!row.label && !row.value)) return;
        items.push({
          id: String(row.id),
          label: String(row.label || ""),
          value: String(row.value || ""),
          _row: Number(row._row) || 0
        });
      });
    }
    loadError = "";
    render();
  }

  function applyRows(rows) {
    if (edits) return;
    items = (rows || []).map(mapRow).filter(function (item) { return item.id && (item.label || item.value); });
    loadError = "";
    remember();
    render();
  }

  function failLoad(err) {
    loadError = (err && err.message) || "Could not load info.";
    setStatus(loadError, true);
  }

  async function reload() {
    const mark = edits;
    const rows = await SHEETS.read("info");
    if (mark !== edits) return;
    items = rows.map(mapRow).filter(function (item) { return item.id && (item.label || item.value); });
    edits = 0;
    loadError = "";
    remember();
    render();
  }

  async function writeInfo(label, value, id) {
    if (id) {
      const item = items.find(function (row) { return row.id === id; });
      if (!item) {
        endEdit();
        setStatus("That entry is no longer on the list.", true);
        return;
      }
      if (!(item._row > 1)) {
        setStatus("This entry is still saving. Try again in a moment.", true);
        return;
      }
      const prev = { label: item.label, value: item.value };
      edits += 1;
      item.label = label;
      item.value = value;
      remember();
      endEdit();
      render();
      try {
        await SHEETS.writeRow("info", item._row, [item.id, label, value]);
      } catch (err) {
        edits -= 1;
        item.label = prev.label;
        item.value = prev.value;
        remember();
        render();
        throw err;
      }
      return;
    }
    const draft = { id: SHEETS.newId(), label: label, value: value, _row: 0 };
    edits += 1;
    items.push(draft);
    remember();
    endEdit();
    render();
    try {
      let row = await SHEETS.append("info", [draft.id, label, value]);
      if (!(row > 1)) {
        const found = (await SHEETS.read("info")).find(function (rowItem) {
          return String(rowItem.id || "").trim() === draft.id;
        });
        row = found ? found._row : 0;
      }
      draft._row = row;
      remember();
    } catch (err) {
      edits -= 1;
      items = items.filter(function (row) { return row.id !== draft.id; });
      remember();
      render();
      throw err;
    }
  }

  function endEdit() {
    editingId = null;
    const label = document.getElementById("info-label");
    const value = document.getElementById("info-value");
    if (label && value && !label.value && !value.value) {
      fillForm(null);
      return;
    }
    const save = document.getElementById("info-save");
    const cancel = document.getElementById("info-cancel");
    if (save) save.textContent = "Add";
    if (cancel) cancel.hidden = true;
  }

  async function removeInfo(id) {
    const item = items.find(function (row) { return row.id === id; });
    if (!item) return;
    const ok = window.confirm("Remove this entry?");
    if (!ok) return;
    if (!(item._row > 1)) {
      setStatus("This entry is still saving. Try again in a moment.", true);
      return;
    }
    const snapshot = items.map(copyItem);
    edits += 1;
    items = items.filter(function (row) { return row.id !== id; });
    items.forEach(function (row) {
      if (row._row > item._row) row._row -= 1;
    });
    if (editingId === id) fillForm(null);
    remember();
    render();
    try {
      await SHEETS.removeRow("info", item._row);
    } catch (err) {
      edits -= 1;
      items = snapshot;
      remember();
      render();
      throw err;
    }
  }

  function load() {
    return enqueue(function () {
      return reload().catch(function (err) {
        loadError = (err && err.message) || "Could not load info.";
        if (err && err.code === 401) throw err;
        setStatus(loadError, true);
      });
    });
  }

  function bind() {
    const form = document.getElementById("info-form");
    const cancel = document.getElementById("info-cancel");
    if (!form || !cancel) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const labelInput = document.getElementById("info-label");
      const valueInput = document.getElementById("info-value");
      const label = labelInput.value.trim().slice(0, 40);
      const value = valueInput.value.trim().slice(0, 200);
      const id = editingId;
      if (!label || !value) {
        setStatus("Add both a label and the details.", true);
        return;
      }
      labelInput.value = "";
      valueInput.value = "";
      enqueue(function () { return writeInfo(label, value, id); }).catch(function (err) {
        if (labelInput && !labelInput.value) labelInput.value = label;
        if (valueInput && !valueInput.value) valueInput.value = value;
        fail(err);
      });
    });
    cancel.addEventListener("click", function () { fillForm(null); });
  }

  return { bind: bind, load: load, showCached: showCached, applyRows: applyRows, failLoad: failLoad };
})();
