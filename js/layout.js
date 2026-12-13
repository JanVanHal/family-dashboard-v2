/* Home section order and collapsed state, saved on this browser only. */
const LAYOUT = (function () {
  const KEY = "family-dashboard-home-layout";
  const ORDER = ["clock-local", "clock-amsterdam", "events", "tomorrow", "weather", "shopping", "chores", "todos", "meals", "messages", "mail"];
  const CLOCKS = ["clock-local", "clock-amsterdam"];
  const CARD_COLORS = [
    { id: "default", label: "Default", hex: "#ffffff" },
    { id: "sand", label: "Sand", hex: "#f6efe6" },
    { id: "blush", label: "Blush", hex: "#faece8" },
    { id: "sage", label: "Sage", hex: "#eaf2ec" },
    { id: "sky", label: "Sky", hex: "#e9f1f8" },
    { id: "lavender", label: "Lavender", hex: "#f0ecf8" },
    { id: "butter", label: "Butter", hex: "#faf3dc" }
  ];

  let drag = null;
  let editingSection = null;

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.order)) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function write(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      if (window.SYNC) SYNC.touchField("layout");
    } catch (err) {
      /* private mode */
    }
  }

  function sections() {
    const root = document.getElementById("home-sections");
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll(".home-section"));
  }

  function titleOf(section) {
    const heading = section.querySelector("h2");
    return heading ? heading.textContent : "section";
  }

  function setCollapsed(section, collapsed) {
    section.classList.toggle("is-collapsed", !!collapsed);
    const body = section.querySelector(".section-body");
    if (body) body.hidden = !!collapsed;
    const toggle = section.querySelector(".section-toggle");
    if (!toggle) return;
    const name = titleOf(section);
    toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    toggle.setAttribute("aria-label", (collapsed ? "Show " : "Hide ") + name);
    toggle.setAttribute("title", collapsed ? "Show" : "Hide");
    toggle.innerHTML = collapsed
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 15l-6-6-6 6"/></svg>';
  }

  function snapshot() {
    const order = [];
    const collapsed = {};
    const styles = {};
    sections().forEach(function (section) {
      const id = section.getAttribute("data-section");
      if (!id) return;
      order.push(id);
      if (section.classList.contains("is-collapsed")) collapsed[id] = true;
      const color = section.getAttribute("data-card-color") || "";
      const span = getSectionSpan(section);
      const defaultSpan = id === "events" ? 2 : 1;
      if ((color && color !== "default") || span !== defaultSpan) {
        styles[id] = { color: color || "default", span: span };
      }
    });
    return { order: order, collapsed: collapsed, styles: styles };
  }

  function getSectionSpan(section) {
    if (section.classList.contains("bento-span-3")) return 3;
    if (section.classList.contains("bento-span-2") || section.classList.contains("bento-wide")) return 2;
    return 1;
  }

  function applyCardStyle(section, style) {
    if (!section) return;
    const id = section.getAttribute("data-section");
    const defaultSpan = id === "events" ? 2 : 1;
    const color = style && style.color ? style.color : "default";
    const span = style && [1, 2, 3].indexOf(Number(style.span)) !== -1 ? Number(style.span) : defaultSpan;
    if (color && color !== "default") section.setAttribute("data-card-color", color);
    else section.removeAttribute("data-card-color");
    section.classList.remove("bento-wide", "bento-span-1", "bento-span-2", "bento-span-3");
    section.classList.add("bento-span-" + span);
  }

  function expand(id) {
    if (id === "clock") return CLOCKS.slice();
    if (id === "shifts" || id === "local") return [];
    return [id];
  }

  function apply(saved) {
    const root = document.getElementById("home-sections");
    if (!root) return;
    const byId = {};
    sections().forEach(function (section) {
      const id = section.getAttribute("data-section");
      if (id) byId[id] = section;
    });
    const order = [];
    const source = saved && Array.isArray(saved.order) ? saved.order : [];
    source.forEach(function (id) {
      expand(id).forEach(function (key) {
        if (byId[key] && order.indexOf(key) === -1) order.push(key);
      });
    });
    const hadClock = source.indexOf("clock") !== -1 || source.indexOf("clock-local") !== -1 || source.indexOf("clock-amsterdam") !== -1;
    if (!hadClock) {
      CLOCKS.slice().reverse().forEach(function (id) {
        if (byId[id] && order.indexOf(id) === -1) order.unshift(id);
      });
    }
    ORDER.forEach(function (id) {
      if (byId[id] && order.indexOf(id) === -1) order.push(id);
    });
    if (byId.tomorrow && source.indexOf("tomorrow") === -1) {
      const at = order.indexOf("tomorrow");
      if (at !== -1) order.splice(at, 1);
      const afterEvents = order.indexOf("events");
      if (afterEvents === -1) order.push("tomorrow");
      else order.splice(afterEvents + 1, 0, "tomorrow");
    }
    order.forEach(function (id) { root.append(byId[id]); });
    const collapsed = saved && saved.collapsed && typeof saved.collapsed === "object" ? saved.collapsed : {};
    const styles = saved && saved.styles && typeof saved.styles === "object" ? saved.styles : {};
    const oldClockHidden = !!collapsed.clock;
    order.forEach(function (id) {
      let hidden = !!collapsed[id];
      if ((id === "clock-local" || id === "clock-amsterdam") && collapsed[id] === undefined && oldClockHidden) hidden = true;
      setCollapsed(byId[id], hidden);
      applyCardStyle(byId[id], styles[id]);
    });
  }

  function save() {
    write(snapshot());
  }

  function reset() {
    if (drag) {
      drag.section.classList.remove("is-dragging");
      document.body.classList.remove("is-home-dragging");
      drag = null;
    }
    try {
      localStorage.removeItem(KEY);
      if (window.SYNC) SYNC.touchField("layout");
    } catch (err) {
      /* private mode */
    }
    apply({ order: ORDER.slice(), collapsed: {} });
  }

  function sameRow(a, b) {
    return Math.abs(a.top - b.top) < 28;
  }

  function follow(x, y) {
    const section = drag.section;
    const root = drag.root;
    const hit = document.elementFromPoint(x, y);
    if (!hit || !hit.closest) return;
    const target = hit.closest(".home-section");
    root.querySelectorAll(".home-section.is-drop-target").forEach(function (el) {
      if (el !== target) el.classList.remove("is-drop-target");
    });
    if (!target || target === section || !root.contains(target)) return;
    target.classList.add("is-drop-target");
    const items = sections();
    const from = items.indexOf(section);
    const to = items.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    const sr = section.getBoundingClientRect();
    const tr = target.getBoundingClientRect();
    const forward = to > from;
    const across = sameRow(sr, tr)
      ? (forward ? x > tr.left + tr.width / 2 : x < tr.left + tr.width / 2)
      : (forward ? y > tr.top + tr.height / 2 : y < tr.top + tr.height / 2);
    if (!across) return;
    if (forward) root.insertBefore(section, target.nextSibling);
    else root.insertBefore(section, target);
  }

  function endDrag() {
    if (!drag) return;
    drag.root.querySelectorAll(".home-section.is-drop-target").forEach(function (el) {
      el.classList.remove("is-drop-target");
    });
    drag.section.classList.remove("is-dragging");
    document.body.classList.remove("is-home-dragging");
    drag = null;
    save();
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    const section = event.currentTarget.closest(".home-section");
    const root = document.getElementById("home-sections");
    if (!section || !root) return;
    event.preventDefault();
    drag = { pointerId: event.pointerId, section: section, root: root };
    event.currentTarget.setPointerCapture(event.pointerId);
    section.classList.add("is-dragging");
    document.body.classList.add("is-home-dragging");
  }

  function onPointerMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    follow(event.clientX, event.clientY);
  }

  function onPointerUp(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    endDrag();
  }

  function onToggle(event) {
    event.stopPropagation();
    const section = event.currentTarget.closest(".home-section");
    if (!section) return;
    setCollapsed(section, !section.classList.contains("is-collapsed"));
    save();
  }

  function moveSection(section, dir) {
    const root = document.getElementById("home-sections");
    if (!root || !section) return;
    const items = sections();
    const idx = items.indexOf(section);
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    if (dir < 0) root.insertBefore(section, items[nextIdx]);
    else root.insertBefore(section, items[nextIdx].nextSibling);
    save();
  }

  function bind() {
    apply(read());
    document.querySelectorAll("#home-sections .drag-handle").forEach(function (handle) {
      handle.addEventListener("pointerdown", onPointerDown);
      handle.addEventListener("pointermove", onPointerMove);
      handle.addEventListener("pointerup", onPointerUp);
      handle.addEventListener("pointercancel", onPointerUp);
      handle.addEventListener("lostpointercapture", onPointerUp);
      handle.addEventListener("keydown", function (e) {
        const sec = handle.closest(".home-section");
        if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          moveSection(sec, -1);
          handle.focus();
        } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
          e.preventDefault();
          moveSection(sec, 1);
          handle.focus();
        }
      });
    });
    document.querySelectorAll("#home-sections .section-toggle").forEach(function (button) {
      button.addEventListener("click", onToggle);
    });
    const resetButton = document.getElementById("home-reset-layout");
    if (resetButton) resetButton.addEventListener("click", reset);
    bindCardEditor();
  }

  function paintEditorState() {
    if (!editingSection) return;
    const color = editingSection.getAttribute("data-card-color") || "default";
    const span = getSectionSpan(editingSection);
    document.querySelectorAll("#card-editor-colours .card-color-btn").forEach(function (btn) {
      const active = btn.getAttribute("data-card-color-choice") === color;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    document.querySelectorAll("#card-editor-widths [data-card-span]").forEach(function (btn) {
      const active = Number(btn.getAttribute("data-card-span")) === span;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function openCardEditor(section) {
    const dialog = document.getElementById("card-editor-dialog");
    if (!dialog || !section) return;
    editingSection = section;
    const title = document.getElementById("card-editor-title");
    const h2 = section.querySelector("h2");
    if (title) title.textContent = "Edit " + (h2 ? h2.textContent.replace(/\d+$/, "").trim() : "card");
    paintEditorState();
    dialog.showModal();
  }

  function bindCardEditor() {
    const colorsEl = document.getElementById("card-editor-colours");
    if (colorsEl && !colorsEl.children.length) {
      CARD_COLORS.forEach(function (c) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "card-color-btn";
        btn.setAttribute("data-card-color-choice", c.id);
        btn.setAttribute("aria-label", c.label);
        btn.title = c.label;
        btn.style.background = c.hex;
        btn.addEventListener("click", function () {
          if (!editingSection) return;
          applyCardStyle(editingSection, { color: c.id, span: getSectionSpan(editingSection) });
          paintEditorState();
          save();
        });
        colorsEl.append(btn);
      });
    }
    document.querySelectorAll("#card-editor-widths [data-card-span]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!editingSection) return;
        const span = Number(btn.getAttribute("data-card-span")) || 1;
        const color = editingSection.getAttribute("data-card-color") || "default";
        applyCardStyle(editingSection, { color: color, span: span });
        paintEditorState();
        save();
      });
    });
    const closeBtn = document.getElementById("card-editor-close");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        const dialog = document.getElementById("card-editor-dialog");
        if (dialog && dialog.open) dialog.close();
        editingSection = null;
      });
    }
    document.querySelectorAll("#home-sections .home-section > .section-head").forEach(function (head) {
      head.addEventListener("click", function (event) {
        if (!head.contains(event.target)) return;
        if (event.target.closest('button, a, input, select, [role="button"], .section-actions, .drag-handle, .section-toggle, .icon-add, .view-all-link, .card-toggle, .collapse-btn')) {
          return;
        }
        const section = head.closest(".home-section");
        if (section) openCardEditor(section);
      });
    });
  }

  return { bind: bind, apply: apply, read: read };
})();
