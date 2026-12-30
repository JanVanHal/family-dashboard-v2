/* Shared UI utilities: toasts, member filter bar, quick-add modal, sidebar, and count badges. */
const UI = (function () {
  const SIDEBAR_KEY = "family-dashboard-sidebar-collapsed";
  let memberFilter = "";
  let qaType = "shopping";

  function toast(message, type) {
    const stack = document.getElementById("toast-stack");
    if (!stack || !message) return;
    const el = document.createElement("div");
    el.className = "toast" + (type === "error" ? " is-error" : type === "success" ? " is-success" : "");
    el.textContent = message;
    stack.append(el);
    setTimeout(function () {
      el.remove();
    }, 3200);
  }

  function setBadge(id, count) {
    const el = document.getElementById(id);
    if (!el) return;
    const n = Number(count) || 0;
    el.hidden = n <= 0;
    el.textContent = String(n);
  }

  function getMemberFilter() {
    return memberFilter;
  }

  function setMemberFilter(id) {
    memberFilter = id || "";
    paintMemberFilter();
    document.dispatchEvent(new CustomEvent("member-filter-changed", { detail: { memberId: memberFilter } }));
  }

  function myMemberId() {
    if (typeof AUTH === "undefined" || typeof MEMBERS === "undefined") return "";
    const profile = AUTH.getProfile();
    if (!profile || !profile.email) return "";
    const me = MEMBERS.byEmail(profile.email);
    return me ? me.id : "";
  }

  function paintMemberFilter() {
    const bar = document.getElementById("member-filter-bar");
    if (!bar) return;
    if (typeof MEMBERS === "undefined" || typeof AUTH === "undefined" || !AUTH.getProfile()) {
      bar.hidden = true;
      return;
    }
    const members = MEMBERS.list();
    if (!members.length) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    bar.replaceChildren();

    function addPill(id, label, colour, member) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "member-pill" + (memberFilter === id ? " is-active" : "");
      if (colour) {
        const dot = document.createElement("span");
        dot.className = "member-dot";
        dot.style.background = typeof MEMBERS !== "undefined" && MEMBERS.softenColour
          ? MEMBERS.softenColour(colour)
          : colour;
        btn.append(dot);
      }
      if (member && typeof MEMBERS !== "undefined" && MEMBERS.iconNode) {
        btn.append(MEMBERS.iconNode(member));
      }
      const span = document.createElement("span");
      span.textContent = label;
      btn.append(span);
      btn.addEventListener("click", function () {
        setMemberFilter(memberFilter === id && id !== "" ? "" : id);
      });
      bar.append(btn);
    }

    addPill("", "All family", "", null);
    const meId = myMemberId();
    if (meId) addPill(meId, "Me", "", null);
    members.forEach(function (m) {
      if (m.id === meId) return;
      addPill(m.id, m.name || m.email || "", m.colour || "#d98a6c", m);
    });
  }

  function setQaType(type) {
    qaType = type;
    document.querySelectorAll("[data-qa-type]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-qa-type") === type);
    });
    const personWrap = document.getElementById("qa-person-wrap");
    const dateWrap = document.getElementById("qa-date-wrap");
    if (personWrap) personWrap.hidden = type === "messages";
    if (dateWrap) dateWrap.hidden = type !== "event";
  }

  function fillQaPeople() {
    const select = document.getElementById("qa-person");
    if (!select || typeof MEMBERS === "undefined") return;
    select.replaceChildren();
    const any = document.createElement("option");
    any.value = "";
    any.textContent = "Anyone";
    select.append(any);
    MEMBERS.list().forEach(function (m) {
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = MEMBERS.named(m);
      select.append(opt);
    });
    const meId = myMemberId();
    if (meId) select.value = meId;
  }

  function openQuickAdd(defaultType) {
    const dialog = document.getElementById("quick-add-dialog");
    if (!dialog) return;
    fillQaPeople();
    setQaType(defaultType || qaType || "shopping");
    const dateInput = document.getElementById("qa-date");
    if (dateInput && !dateInput.value && typeof TIME !== "undefined") {
      dateInput.value = TIME.todayIso();
    }
    const textInput = document.getElementById("qa-text");
    if (textInput) textInput.value = "";
    dialog.showModal();
    if (textInput) textInput.focus();
  }

  async function submitQuickAdd(event) {
    event.preventDefault();
    const dialog = document.getElementById("quick-add-dialog");
    const text = (document.getElementById("qa-text").value || "").trim();
    if (!text) return;
    const memberId = (document.getElementById("qa-person").value || "");
    try {
      if (qaType === "shopping" && typeof SHOPPING !== "undefined" && SHOPPING.addQuick) {
        await SHOPPING.addQuick(text, memberId);
        toast("Added to Shop", "success");
      } else if (qaType === "chores" && typeof CHORES !== "undefined" && CHORES.addQuick) {
        await CHORES.addQuick(text, memberId);
        toast("Added to Chores", "success");
      } else if (qaType === "todos" && typeof TODOS !== "undefined" && TODOS.addQuick) {
        await TODOS.addQuick(text, memberId);
        toast("Added to To-dos", "success");
      } else if (qaType === "messages" && typeof MESSAGES !== "undefined") {
        const input = document.getElementById("msg-text");
        const form = document.getElementById("msg-form");
        if (input && form) {
          input.value = text;
          form.dispatchEvent(new Event("submit", { cancelable: true }));
          toast("Posted to Board", "success");
        }
      } else if (qaType === "event" && typeof EVENTS !== "undefined") {
        const date = document.getElementById("qa-date").value || TIME.todayIso();
        const time = document.getElementById("qa-time").value || "";
        const titleInput = document.getElementById("event-title");
        const dateInput = document.getElementById("event-date");
        const timeInput = document.getElementById("event-time");
        const whoInput = document.getElementById("event-who");
        if (titleInput && dateInput && timeInput && whoInput) {
          EVENTS.openAdd(date);
          titleInput.value = text;
          timeInput.value = time;
          if (memberId) whoInput.value = memberId;
        }
      }
      if (dialog && dialog.open) dialog.close();
    } catch (err) {
      toast((err && err.message) || "Could not add item.", "error");
    }
  }

  function paintSidebarToggle(btn, collapsed) {
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    btn.setAttribute("aria-label", collapsed ? "Show sidebar" : "Hide sidebar");
    btn.setAttribute("title", collapsed ? "Show sidebar" : "Hide sidebar");
    btn.innerHTML = collapsed
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
  }

  function bindSidebar() {
    const app = document.getElementById("app");
    const btn = document.getElementById("sidebar-collapse");
    if (!app || !btn) return;
    let initialCollapsed = false;
    try {
      initialCollapsed = localStorage.getItem(SIDEBAR_KEY) === "1";
      if (initialCollapsed) app.classList.add("is-sidebar-collapsed");
    } catch (err) { /* ignore */ }
    paintSidebarToggle(btn, initialCollapsed);
    btn.addEventListener("click", function () {
      const collapsed = app.classList.toggle("is-sidebar-collapsed");
      paintSidebarToggle(btn, collapsed);
      try { localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0"); } catch (err) { /* ignore */ }
    });
  }

  function bind() {
    bindSidebar();
    const qaBtn = document.getElementById("quick-add-btn");
    const qaDialog = document.getElementById("quick-add-dialog");
    const qaClose = document.getElementById("quick-add-close");
    const qaCancel = document.getElementById("quick-add-cancel");
    const qaForm = document.getElementById("quick-add-form");
    if (qaBtn) qaBtn.addEventListener("click", function () { openQuickAdd(); });
    if (qaClose && qaDialog) qaClose.addEventListener("click", function () { qaDialog.close(); });
    if (qaCancel && qaDialog) qaCancel.addEventListener("click", function () { qaDialog.close(); });
    if (qaForm) qaForm.addEventListener("submit", submitQuickAdd);
    document.querySelectorAll("[data-qa-type]").forEach(function (btn) {
      btn.addEventListener("click", function () { setQaType(btn.getAttribute("data-qa-type")); });
    });

    const moreBtn = document.getElementById("mobile-more-btn");
    const moreDialog = document.getElementById("more-dialog");
    const moreClose = document.getElementById("more-close");
    if (moreBtn && moreDialog) moreBtn.addEventListener("click", function () { moreDialog.showModal(); });
    if (moreClose && moreDialog) moreClose.addEventListener("click", function () { moreDialog.close(); });

    document.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (typeof AUTH !== "undefined" && AUTH.getProfile()) {
          e.preventDefault();
          openQuickAdd();
        }
      }
    });
    document.addEventListener("family-data", paintMemberFilter);
  }

  return {
    bind: bind,
    toast: toast,
    setBadge: setBadge,
    getMemberFilter: getMemberFilter,
    setMemberFilter: setMemberFilter,
    paintMemberFilter: paintMemberFilter,
    openQuickAdd: openQuickAdd
  };
})();
