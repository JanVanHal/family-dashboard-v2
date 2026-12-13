/* Inbox chips. Filters are saved per Google account on this browser. */
const MAILFILTERS = (function () {
  const KEY = "family-dashboard-mail-filters";
  const DEFAULTS = [
    { id: "school", name: "School", from: "school", subject: "school" },
    { id: "sport", name: "Sport", from: "sport", subject: "sport" },
    { id: "work", name: "Work", from: "work", subject: "work" }
  ];
  let active = "";
  let editing = null;

  function email() {
    const profile = AUTH.getProfile();
    return profile && profile.email ? String(profile.email).toLowerCase() : "";
  }

  function storageKey() {
    return KEY + ":" + email();
  }

  function clean(item) {
    return {
      id: String(item.id || "").trim(),
      name: String(item.name || "").trim().slice(0, 24),
      from: String(item.from || "").trim().slice(0, 80),
      subject: String(item.subject || "").trim().slice(0, 80)
    };
  }

  function list() {
    const who = email();
    if (!who) return DEFAULTS.map(clean);
    try {
      const raw = localStorage.getItem(storageKey());
      if (raw === null) return DEFAULTS.map(clean);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return DEFAULTS.map(clean);
      return parsed.map(clean).filter(function (item) { return item.id && item.name; });
    } catch (err) {
      return DEFAULTS.map(clean);
    }
  }

  function saveAll(items) {
    const who = email();
    if (!who) throw new Error("Sign in to save mail filters.");
    localStorage.setItem(storageKey(), JSON.stringify(items.map(clean)));
    if (active && !items.some(function (item) { return item.id === active; })) active = "";
    document.dispatchEvent(new CustomEvent("mail-filters"));
  }

  function hit(hay, word) {
    const raw = String(hay || "").toLowerCase();
    const needle = String(word || "").toLowerCase();
    if (!needle) return true;
    if (needle.indexOf("@") !== -1 || needle.indexOf(".") !== -1) return raw.indexOf(needle) !== -1;
    const tokens = raw.split(/[^a-z0-9]+/).filter(Boolean);
    return tokens.some(function (token) {
      return token === needle || token === needle + "s";
    });
  }

  function words(value) {
    return String(value || "").trim().split(/\s+/).filter(Boolean);
  }

  function matches(msg, filter) {
    const fromWords = words(filter.from);
    const subjectWords = words(filter.subject);
    if (!fromWords.length && !subjectWords.length) return false;
    const fromHay = (msg.from || "") + " " + (msg.sender || "");
    const subjectHay = msg.subject || "";
    const fromOk = fromWords.length > 0 && fromWords.every(function (word) { return hit(fromHay, word); });
    const subjectOk = subjectWords.length > 0 && subjectWords.every(function (word) { return hit(subjectHay, word); });
    return fromOk || subjectOk;
  }

  function apply(messages) {
    if (!active) return messages.slice();
    const filter = list().find(function (item) { return item.id === active; });
    if (!filter) return messages.slice();
    return messages.filter(function (msg) { return matches(msg, filter); });
  }

  function setStatus(message, isError) {
    const el = document.getElementById("filter-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function paintChips() {
    const box = document.getElementById("mail-chips");
    if (!box) return;
    box.replaceChildren();
    const chips = [{ id: "", name: "All" }].concat(list());
    chips.forEach(function (filter) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chip" + (filter.id === active ? " is-active" : "");
      button.textContent = filter.name;
      button.setAttribute("aria-pressed", filter.id === active ? "true" : "false");
      button.addEventListener("click", function () {
        active = filter.id;
        paintChips();
        document.dispatchEvent(new CustomEvent("mail-filters"));
      });
      box.append(button);
    });
  }

  function resetForm() {
    editing = null;
    const form = document.getElementById("filter-form");
    if (form) form.reset();
    const save = document.getElementById("filter-save");
    const cancel = document.getElementById("filter-cancel");
    if (save) save.textContent = "Add filter";
    if (cancel) cancel.hidden = true;
  }

  function paintSettings() {
    const listEl = document.getElementById("filter-list");
    if (!listEl) return;
    listEl.replaceChildren();
    if (!email()) {
      setStatus("Sign in to edit mail filters.");
      return;
    }
    const items = list();
    setStatus(items.length ? "" : "No filters yet. All still shows the whole inbox.");
    items.forEach(function (filter) {
      const li = document.createElement("li");
      li.className = "choice-row";
      const body = document.createElement("div");
      body.className = "grow";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = filter.name;
      const meta = document.createElement("div");
      meta.className = "item-meta";
      const bits = [];
      if (filter.from) bits.push("From: " + filter.from);
      if (filter.subject) bits.push("Subject: " + filter.subject);
      if (!bits.length) bits.push("No words yet, so this chip matches nothing.");
      meta.textContent = bits.join(" · ");
      body.append(title, meta);
      const actions = document.createElement("div");
      actions.className = "member-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "btn";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () {
        editing = filter.id;
        document.getElementById("filter-name").value = filter.name;
        document.getElementById("filter-from").value = filter.from;
        document.getElementById("filter-subject").value = filter.subject;
        document.getElementById("filter-save").textContent = "Save filter";
        document.getElementById("filter-cancel").hidden = false;
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn danger";
      remove.textContent = "Remove";
      remove.addEventListener("click", function () {
        const ok = window.confirm("Remove the " + filter.name + " filter?");
        if (!ok) return;
        try {
          saveAll(list().filter(function (item) { return item.id !== filter.id; }));
          if (editing === filter.id) resetForm();
          paintSettings();
          paintChips();
        } catch (err) {
          setStatus(err.message || "Could not save filters.", true);
        }
      });
      actions.append(edit, remove);
      li.append(body, actions);
      listEl.append(li);
    });
  }

  function onSubmit(event) {
    event.preventDefault();
    const draft = clean({
      id: editing || SHEETS.newId(),
      name: document.getElementById("filter-name").value,
      from: document.getElementById("filter-from").value,
      subject: document.getElementById("filter-subject").value
    });
    if (!draft.name) {
      setStatus("Give the filter a name.", true);
      return;
    }
    const items = list();
    if (editing) {
      const index = items.findIndex(function (item) { return item.id === editing; });
      if (index >= 0) items[index] = draft;
      else items.push(draft);
    } else {
      items.push(draft);
    }
    try {
      saveAll(items);
      resetForm();
      paintSettings();
      paintChips();
      setStatus("Saved for this Google account.");
    } catch (err) {
      setStatus(err.message || "Could not save filters.", true);
    }
  }

  function bind() {
    const form = document.getElementById("filter-form");
    if (form) form.addEventListener("submit", onSubmit);
    const cancel = document.getElementById("filter-cancel");
    if (cancel) cancel.addEventListener("click", function () {
      resetForm();
      setStatus("");
    });
    paintChips();
  }

  function clearActive() {
    active = "";
    paintChips();
  }

  return {
    bind: bind,
    list: list,
    apply: apply,
    paintChips: paintChips,
    paintSettings: paintSettings,
    clearActive: clearActive
  };
})();
