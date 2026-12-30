/* Family members live on the "members" tab of the shared sheet. */
const MEMBERS = (function () {
  const COLOURS = [
    "#d98a6c", "#e0a96d", "#d4bc6a", "#7eb08c", "#6ea8a1",
    "#789ec2", "#9b8ec7", "#c9859b", "#a89382", "#8792a2"
  ];
  const ICONS = [
    {
      id: "home",
      label: "Home",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z"/></svg>'
    },
    {
      id: "leaf",
      label: "Leaf",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>'
    },
    {
      id: "cat",
      label: "Cat",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3.1-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5z"/><path d="M8 14v.5M16 14v.5M11.25 16.25h1.5L12 17l-.75-.75z"/></svg>'
    },
    {
      id: "glasses",
      label: "Glasses",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="14" r="4"/><circle cx="18" cy="14" r="4"/><path d="M10 14h4M2 14l1.5-6a2 2 0 0 1 2-1.5h1M22 14l-1.5-6a2 2 0 0 0-2-1.5h-1"/></svg>'
    },
    {
      id: "heart",
      label: "Heart",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/></svg>'
    },
    {
      id: "smile",
      label: "Smile",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg>'
    },
    {
      id: "user",
      label: "Person",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
    },
    {
      id: "sparkles",
      label: "Sparkles",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z"/></svg>'
    },
    {
      id: "sun",
      label: "Sun",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
    },
    {
      id: "paw",
      label: "Paw",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="4" cy="8" r="2"/><circle cx="19" cy="14" r="2"/><path d="M14 14a4 4 0 0 0-8 0c0 2.5 2 4 4 4s4-1.5 4-4z"/></svg>'
    },
    {
      id: "backpack",
      label: "Backpack",
      svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V10z"/><path d="M9 6V4a3 3 0 0 1 6 0v2M8 13h8M10 13v2M14 13v2"/></svg>'
    }
  ];
  const LEGACY_MAP = {
    "🏡": "home",
    "🏠": "home",
    "🌿": "leaf",
    "🌱": "leaf",
    "🍃": "leaf",
    "🐱": "cat",
    "🐈": "cat",
    "👴": "glasses",
    "👓": "glasses",
    "👵": "heart",
    "❤️": "heart",
    "❤": "heart",
    "♥": "heart",
    "😊": "smile",
    "🙂": "smile",
    "👩": "user",
    "👨": "user",
    "👧": "sparkles",
    "✨": "sparkles",
    "👦": "sun",
    "👶": "sun",
    "☀️": "sun",
    "☀": "sun",
    "🐶": "paw",
    "🐾": "paw",
    "🎒": "backpack"
  };
  let items = [];
  let editing = null;
  let edits = 0;

  function initial(text) {
    const chars = Array.from(String(text || "").trim());
    if (!chars.length) return "?";
    return chars[0].toUpperCase();
  }

  function resolveIcon(value) {
    const raw = String(value || "").trim();
    if (!raw) return null;
    const key = LEGACY_MAP[raw] || raw.toLowerCase();
    return ICONS.find(function (icon) { return icon.id === key; }) || null;
  }

  function iconNode(member) {
    const span = document.createElement("span");
    span.setAttribute("aria-hidden", "true");
    const icon = member ? resolveIcon(member.emoji) : null;
    if (icon) {
      span.className = "member-icon";
      span.innerHTML = icon.svg;
      return span;
    }
    span.className = "member-initial-badge";
    span.textContent = initial(member && (member.name || member.email));
    return span;
  }

  function inlineTag(member) {
    const wrap = document.createElement("span");
    wrap.className = "member-inline-tag";
    wrap.append(iconNode(member));
    const text = document.createElement("span");
    text.textContent = (member && (member.name || member.email)) || "";
    wrap.append(text);
    return wrap;
  }

  function softenColour(value) {
    const hex = safeColour(value);
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d) + (g < b ? 6 : 0);
      else if (max === g) h = ((b - r) / d) + 2;
      else h = ((r - g) / d) + 4;
      h /= 6;
    }
    const hDeg = Math.round(h * 360);
    const sPct = Math.round(Math.min(Math.max(s * 100, 26), 46));
    const lPct = Math.round(Math.min(Math.max(l * 100, 56), 68));
    return "hsl(" + hDeg + ", " + sPct + "%, " + lPct + "%)";
  }

  function mark(member) {
    if (!member) return "";
    return initial(member.name || member.email || "");
  }

  function named(member) {
    if (!member) return "";
    return member.name || member.email || "";
  }

  function cleanEmoji(value, previous) {
    const text = String(value || "").trim();
    if (!text) return "";
    const icon = resolveIcon(text);
    if (icon) return icon.id;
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
      swatch.style.background = softenColour(member.colour);

      const main = document.createElement("div");
      main.className = "member-main";
      const title = document.createElement("div");
      title.className = "item-title member-row-title";
      title.append(iconNode(member), document.createTextNode(named(member)));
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
    const resolved = member && member.emoji ? resolveIcon(member.emoji) : null;
    document.getElementById("member-emoji").value = resolved ? resolved.id : (member && member.emoji ? member.emoji : "");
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
    ICONS.forEach(function (icon) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pick-btn";
      button.innerHTML = icon.svg;
      button.setAttribute("data-member-emoji", icon.id);
      button.setAttribute("aria-label", icon.label + " icon");
      button.setAttribute("title", icon.label);
      button.addEventListener("click", function () {
        const input = document.getElementById("member-emoji");
        input.value = input.value === icon.id ? "" : icon.id;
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
    softenColour: softenColour,
    iconNode: iconNode,
    inlineTag: inlineTag,
    mark: mark,
    named: named,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad
  };
})();
