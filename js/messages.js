/* Family message board on the "messages" tab. Newest first. */
const MESSAGES = (function () {
  let items = [];
  let loadError = "";
  let edits = 0;
  let tail = Promise.resolve();

  function enqueue(fn) {
    const run = tail.then(function () { return fn(); }, function () { return fn(); });
    tail = run.then(function () { return null; }, function () { return null; });
    return run;
  }

  function setStatus(message, isError) {
    const el = document.getElementById("msg-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function fail(err) {
    if (err && err.code === 401) {
      document.dispatchEvent(new CustomEvent("auth-expired"));
      return;
    }
    setStatus((err && err.message) || "Could not save the note.", true);
  }

  function whenLabel(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso || "";
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME.BANGKOK,
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(date);
  }

  function authorLabel(name) {
    const found = MEMBERS.list().find(function (member) { return member.name === name; });
    return found ? MEMBERS.named(found) : name;
  }

  function authorName() {
    const profile = AUTH.getProfile();
    if (!profile) return "Someone";
    const member = MEMBERS.byEmail(profile.email);
    if (member && member.name) return member.name;
    if (profile.name && profile.name !== profile.email) return profile.name;
    return profile.email || "Someone";
  }

  function newest() {
    return items.slice().sort(function (a, b) {
      if (a.at === b.at) return 0;
      return a.at < b.at ? 1 : -1;
    });
  }

  function rowView(item, withRemove) {
    const li = document.createElement("li");
    const body = document.createElement("div");
    body.className = "grow";
    const title = document.createElement("div");
    title.className = "item-title";
    title.textContent = item.body;
    const meta = document.createElement("div");
    meta.className = "item-meta";
    const found = MEMBERS.list().find(function (member) { return member.name === item.author; });
    if (found && MEMBERS.inlineTag) {
      meta.append(MEMBERS.inlineTag(found), document.createTextNode(" · " + whenLabel(item.at)));
    } else {
      meta.textContent = authorLabel(item.author) + " · " + whenLabel(item.at);
    }
    body.append(title, meta);
    li.append(body);
    if (withRemove) {
      const actions = document.createElement("div");
      actions.className = "row-actions";
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", function () {
        openInlineEdit(li, item);
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn danger";
      remove.textContent = "Remove";
      remove.addEventListener("click", function () {
        enqueue(function () { return removeMessage(item.id); }).catch(fail);
      });
      actions.append(editBtn, remove);
      li.append(actions);
    }
    return li;
  }

  function openInlineEdit(li, item) {
    const form = document.createElement("form");
    form.className = "inline-edit-form grow";
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 280;
    input.required = true;
    input.value = item.body;
    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn primary";
    saveBtn.textContent = "Save";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn ghost";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", function () { render(); });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const clean = input.value.trim().slice(0, 280);
      if (!clean) {
        setStatus("Message cannot be empty.", true);
        return;
      }
      enqueue(function () { return editMessage(item.id, clean); }).catch(fail);
    });
    form.append(input, saveBtn, cancelBtn);
    li.replaceChildren(form);
    input.focus();
  }

  function paintHome() {
    const list = document.getElementById("home-messages");
    if (!list) return;
    list.replaceChildren();
    if (loadError && !items.length) {
      const item = document.createElement("li");
      item.className = "item-meta";
      item.textContent = loadError;
      list.append(item);
      return;
    }
    const rows = newest();
    if (!rows.length) {
      const item = document.createElement("li");
      item.className = "item-meta";
      item.textContent = "No messages yet.";
      list.append(item);
      return;
    }
    rows.slice(0, 4).forEach(function (item) { list.append(rowView(item, false)); });
  }

  function render() {
    const list = document.getElementById("msg-list");
    if (!list) return;
    list.replaceChildren();
    const rows = newest();
    rows.forEach(function (item) { list.append(rowView(item, true)); });
    if (!loadError) setStatus(rows.length ? "" : "No notes yet.");
    paintHome();
  }

  function copyItem(item) {
    return { id: item.id, author: item.author, body: item.body, at: item.at, _row: item._row };
  }

  function mapRow(row) {
    return {
      id: row.id.trim(),
      author: row.author.trim() || "Someone",
      body: row.body.trim(),
      at: row.at.trim(),
      _row: row._row
    };
  }

  function remember() {
    CACHE.set("messages", items.map(copyItem));
  }

  function showCached() {
    const cached = CACHE.get("messages");
    items = [];
    edits = 0;
    if (Array.isArray(cached)) {
      cached.forEach(function (row) {
        if (!row || !row.id || !row.body) return;
        items.push({
          id: String(row.id),
          author: String(row.author || "Someone"),
          body: String(row.body),
          at: String(row.at || ""),
          _row: Number(row._row) || 0
        });
      });
    }
    loadError = "";
    render();
  }

  function applyRows(rows) {
    if (edits) return;
    items = (rows || []).map(mapRow).filter(function (item) { return item.id && item.body; });
    loadError = "";
    remember();
    render();
  }

  function failLoad(err) {
    loadError = (err && err.message) || "Could not load messages.";
    paintHome();
    setStatus(loadError, true);
  }

  async function reload() {
    const mark = edits;
    const rows = await SHEETS.read("messages");
    if (mark !== edits) return;
    items = rows.map(mapRow).filter(function (item) { return item.id && item.body; });
    edits = 0;
    loadError = "";
    remember();
    render();
  }

  async function post(body) {
    const draft = {
      id: SHEETS.newId(),
      author: authorName(),
      body: body,
      at: new Date().toISOString(),
      _row: 0
    };
    edits += 1;
    items.push(draft);
    remember();
    render();
    const input = document.getElementById("msg-text");
    if (input && input.value.trim() === body) input.value = "";
    try {
      let row = await SHEETS.append("messages", [draft.id, draft.author, draft.body, draft.at]);
      if (!(row > 1)) {
        const found = (await SHEETS.read("messages")).find(function (rowItem) {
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

  async function editMessage(id, newBody) {
    const item = items.find(function (row) { return row.id === id; });
    if (!item) return;
    if (newBody === item.body) {
      render();
      return;
    }
    if (!(item._row > 1)) {
      setStatus("This note is still saving. Try again in a moment.", true);
      return;
    }
    const prevBody = item.body;
    edits += 1;
    item.body = newBody;
    remember();
    render();
    try {
      await SHEETS.writeRow("messages", item._row, [item.id, item.author, item.body, item.at]);
    } catch (err) {
      edits -= 1;
      item.body = prevBody;
      remember();
      render();
      throw err;
    }
  }

  async function removeMessage(id) {
    const item = items.find(function (row) { return row.id === id; });
    if (!item) return;
    const ok = window.confirm("Remove this note?");
    if (!ok) return;
    if (!(item._row > 1)) {
      setStatus("This note is still saving. Try again in a moment.", true);
      return;
    }
    const snapshot = items.map(copyItem);
    edits += 1;
    items = items.filter(function (row) { return row.id !== id; });
    items.forEach(function (row) {
      if (row._row > item._row) row._row -= 1;
    });
    remember();
    render();
    try {
      await SHEETS.removeRow("messages", item._row);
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
        loadError = (err && err.message) || "Could not load messages.";
        paintHome();
        if (err && err.code === 401) throw err;
        setStatus(loadError, true);
      });
    });
  }

  function bind() {
    const form = document.getElementById("msg-form");
    if (!form) return;
    document.addEventListener("place-changed", function (event) {
      if (event.detail && !event.detail.clock) return;
      if (!items.length && !loadError) return;
      render();
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const input = document.getElementById("msg-text");
      const body = input.value.trim().slice(0, 280);
      if (!body) {
        setStatus("Write a note first.", true);
        return;
      }
      input.value = "";
      enqueue(function () { return post(body); }).catch(function (err) {
        if (input && !input.value) input.value = body;
        fail(err);
      });
    });
  }

  return {
    bind: bind,
    load: load,
    paintHome: paintHome,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad
  };
})();
