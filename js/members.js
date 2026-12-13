/* Family members live on the "members" tab of the shared sheet. */
const MEMBERS = (function () {
  const COLOURS = ["#c46b4a", "#c4623e", "#d4a017", "#3e6b58", "#2a9d8f", "#457b9d", "#3d405b", "#6d597a", "#b44b6a", "#8a5a3b"];
  const EMOJIS = ["😊", "👩", "👨", "👧", "👦", "👶", "👵", "👴", "🐶", "🐱"];
  let items = [];
  let editing = null;
  let edits = 0;

  function initial(text) {
    const chars = Array.from(String(text || "").trim());
    if (!chars.length) return "?";
    return chars[0].toUpperCase();
  }

  function mark(member) {
    if (!member) return "";
    const emoji = String(member.emoji || "").trim();
    if (emoji) return emoji;
    return initial(member.name || member.email || "");
  }

  function named(member) {
    if (!member) return "";
    const name = member.name || "";
    const face = mark(member);
    if (!name) return face;
    return face + " " + name;
  }

  function cleanEmoji(value, previous) {
    const text = String(value || "").trim();
    if (!text) return "";
    if (EMOJIS.indexOf(text) >= 0) return text;
    if (previous && text === previous) return previous;
    return "";
  }

  function list() {
    return items.slice();
  }

  function byId(id) {
    return items.find(function (member) { return member.id === id; }) || null;
  }

  function byEmail(email) {
    const key = String(email || "").trim().toLowerCase();
    if (!key) return null;
    return items.find(function (member) { return member.email === key; }) || null;
  }

  function colourFor(email, fallback) {
    const member = byEmail(email);
    if (member && member.colour) return member.colour;
    return fallback || "#c4623e";
  }

  function safeColour(value) {
    return /^#[0-9a-fA-F]{6}$/.test(value || "") ? value : "#c4623e";
  }

  function setStatus(message, isError) {
    const el = document.getElementById("member-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function render() {
    const listEl = document.getElementById("member-list");
    if (!listEl) return;
    listEl.replaceChildren();
    if (!items.length) {
      setStatus("No one is on the list yet. Add each person with the Google email on their calendar.");
      return;
    }
    setStatus("");
    items.forEach(function (member) {
      const li = document.createElement("li");
      li.className = "member-row";

      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = member.colour;

      const main = document.createElement("div");
      main.className = "member-main";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = named(member);
      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.textContent = member.email + (member.brussels ? " · Brussels time on shifts" : "");
      main.append(title, meta);

      const actions = document.createElement("div");
      actions.className = "member-actions";
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "btn";
      edit.textContent = "Edit";
      edit.addEventListener("click", function () { openDialog(member); });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn danger";
      remove.textContent = "Remove";
      remove.addEventListener("click", function () {
        removeMember(member).catch(function (err) { setStatus(err.message, true); });
      });
      actions.append(edit, remove);
      li.append(swatch, main, actions);
      listEl.append(li);
    });
  }

  function openDialog(member) {
    editing = member;
    document.getElementById("member-dialog-title").textContent = member ? "Edit member" : "Add member";
    document.getElementById("member-name").value = member ? member.name : "";
    document.getElementById("member-email").value = member ? member.email : "";
    document.getElementById("member-colour").value = safeColour(member && member.colour);
    document.getElementById("member-emoji").value = member && member.emoji ? member.emoji : "";
    document.getElementById("member-brussels").checked = !!(member && member.brussels);
    paintPicks();
    document.getElementById("member-dialog").showModal();
  }

  function paintPicks() {
    const colour = String(document.getElementById("member-colour").value || "").toLowerCase();
    document.querySelectorAll("[data-member-colour]").forEach(function (button) {
      const on = button.getAttribute("data-member-colour").toLowerCase() === colour;
      button.classList.toggle("is-on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const emoji = document.getElementById("member-emoji").value;
    document.querySelectorAll("[data-member-emoji]").forEach(function (button) {
      const on = button.getAttribute("data-member-emoji") === emoji;
      button.classList.toggle("is-on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function closeDialog() {
    editing = null;
    document.getElementById("member-dialog").close();
  }

  function mapRow(row) {
    return {
      id: row.id,
      name: row.name.trim(),
      email: row.email.trim().toLowerCase(),
      colour: safeColour(row.colour),
      brussels: row.brussels === "yes",
      emoji: String(row.emoji || "").trim(),
      _row: row._row
    };
  }

  function copyMember(member) {
    return {
      id: member.id,
      name: member.name,
      email: member.email,
      colour: member.colour,
      brussels: member.brussels,
      emoji: member.emoji,
      _row: member._row
    };
  }

  function remember() {
    CACHE.set("members", items.map(copyMember));
  }

  function publish() {
    render();
    document.dispatchEvent(new CustomEvent("family-data"));
  }

  function showCached() {
    const cached = CACHE.get("members");
    items = [];
    edits = 0;
    if (Array.isArray(cached)) {
      cached.forEach(function (row) {
        if (!row || !row.id || (!row.name && !row.email)) return;
        items.push({
          id: String(row.id),
          name: String(row.name || ""),
          email: String(row.email || "").toLowerCase(),
          colour: safeColour(row.colour),
          brussels: row.brussels === true || row.brussels === "yes",
          emoji: String(row.emoji || ""),
          _row: Number(row._row) || 0
        });
      });
    }
    render();
  }

  function applyRows(rows) {
    if (edits) return;
    items = (rows || []).map(mapRow).filter(function (member) {
      return member.id && (member.name || member.email);
    });
    remember();
    publish();
  }

  function failLoad(err) {
    setStatus((err && err.message) || "Could not load the family list.", true);
  }

  async function load() {
    const mark = edits;
    const rows = await SHEETS.read("members");
    if (mark !== edits) return list();
    items = rows.map(mapRow).filter(function (member) {
      return member.id && (member.name || member.email);
    });
    edits = 0;
    remember();
    publish();
    return list();
  }

  async function save(event) {
    event.preventDefault();
    const draft = {
      id: editing ? editing.id : SHEETS.newId(),
      name: document.getElementById("member-name").value.trim(),
      email: document.getElementById("member-email").value.trim().toLowerCase(),
      colour: safeColour(document.getElementById("member-colour").value),
      brussels: document.getElementById("member-brussels").checked,
      emoji: cleanEmoji(document.getElementById("member-emoji").value, editing && editing.emoji)
    };
    const duplicate = items.find(function (member) {
      return member.email === draft.email && member.id !== draft.id;
    });
    if (duplicate) {
      setStatus(draft.email + " is already used by " + duplicate.name + ".", true);
      return;
    }
    const previous = editing ? copyMember(editing) : null;
    if (editing && !(editing._row > 1)) {
      setStatus("This person is still saving. Try again in a moment.", true);
      return;
    }
    edits += 1;
    if (editing) {
      const current = items.find(function (member) { return member.id === draft.id; });
      if (current) {
        current.name = draft.name;
        current.email = draft.email;
        current.colour = draft.colour;
        current.brussels = draft.brussels;
        current.emoji = draft.emoji;
      }
    } else {
      draft._row = 0;
      items.push(draft);
    }
    remember();
    closeDialog();
    publish();
    setStatus("Saved.");
    try {
      if (previous) {
        await SHEETS.writeRow("members", previous._row, SHEETS.memberValues(draft));
      } else {
        let row = await SHEETS.append("members", SHEETS.memberValues(draft));
        if (!(row > 1)) {
          const found = (await SHEETS.read("members")).find(function (rowItem) {
            return String(rowItem.id || "").trim() === draft.id;
          });
          row = found ? found._row : 0;
        }
        const current = items.find(function (member) { return member.id === draft.id; });
        if (current) current._row = row;
        remember();
      }
    } catch (err) {
      edits -= 1;
      if (previous) {
        const current = items.find(function (member) { return member.id === draft.id; });
        if (current) {
          current.name = previous.name;
          current.email = previous.email;
          current.colour = previous.colour;
          current.brussels = previous.brussels;
          current.emoji = previous.emoji;
        }
      } else {
        items = items.filter(function (member) { return member.id !== draft.id; });
      }
      remember();
      publish();
      throw err;
    }
  }

  async function removeMember(member) {
    const ok = window.confirm("Remove " + named(member) + " from the family list?");
    if (!ok) return;
    if (!(member._row > 1)) {
      setStatus("This person is still saving. Try again in a moment.", true);
      return;
    }
    const snapshot = items.map(copyMember);
    edits += 1;
    items = items.filter(function (row) { return row.id !== member.id; });
    items.forEach(function (row) {
      if (row._row > member._row) row._row -= 1;
    });
    remember();
    publish();
    setStatus("Removed " + named(member) + ".");
    try {
      await SHEETS.removeRow("members", member._row);
    } catch (err) {
      edits -= 1;
      items = snapshot;
      remember();
      publish();
      throw err;
    }
  }

  function buildPicks() {
    const colours = document.getElementById("member-colours");
    const emojis = document.getElementById("member-emojis");
    if (!colours || !emojis || colours.childElementCount) return;
    COLOURS.forEach(function (colour) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pick-swatch";
      button.style.background = colour;
      button.setAttribute("data-member-colour", colour);
      button.setAttribute("aria-label", "Colour " + colour);
      button.addEventListener("click", function () {
        document.getElementById("member-colour").value = colour;
        paintPicks();
      });
      colours.append(button);
    });
    EMOJIS.forEach(function (emoji) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pick-btn";
      button.textContent = emoji;
      button.setAttribute("data-member-emoji", emoji);
      button.setAttribute("aria-label", "Emoji " + emoji);
      button.addEventListener("click", function () {
        const input = document.getElementById("member-emoji");
        input.value = input.value === emoji ? "" : emoji;
        paintPicks();
      });
      emojis.append(button);
    });
    document.getElementById("member-colour").addEventListener("input", paintPicks);
  }

  function bind() {
    buildPicks();
    document.getElementById("member-add").addEventListener("click", function () { openDialog(null); });
    document.getElementById("member-cancel").addEventListener("click", closeDialog);
    document.getElementById("member-form").addEventListener("submit", function (event) {
      save(event).catch(function (err) { setStatus(err.message, true); });
    });
  }

  return {
    bind: bind,
    load: load,
    list: list,
    byId: byId,
    byEmail: byEmail,
    colourFor: colourFor,
    mark: mark,
    named: named,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad
  };
})();
