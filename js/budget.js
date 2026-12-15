/* Monthly Family Budget with favorites (1-tap recurring expenses) and member filtering. */
const BUDGET = (function () {
  const TAB = "budget";
  const FAV_LIST = "budget";
  const CAT_KEY = "family-dashboard-budget-categories";
  const ADD_CAT_VAL = "__add__";
  const DEFAULT_CATEGORIES = [
    "Housing", "Utilities", "Groceries", "Transport", "School",
    "Health", "Dining", "Entertainment", "Subscriptions", "Other"
  ];
  let items = [];
  let activeMonth = "";

  function currentMonthIso() {
    const today = typeof TIME !== "undefined" && TIME.todayIso ? TIME.todayIso() : new Date().toISOString().slice(0, 10);
    return today.slice(0, 7);
  }

  function ensureMonth() {
    if (!/^\d{4}-\d{2}$/.test(activeMonth)) activeMonth = currentMonthIso();
    return activeMonth;
  }

  function shiftMonth(delta) {
    const cur = ensureMonth();
    const parts = cur.split("-").map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1 + delta, 1));
    activeMonth = d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
    render();
  }

  function monthLabel(ym) {
    const parts = ym.split("-").map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, 1));
    return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(d);
  }

  function formatMoney(amount) {
    const num = Number(amount) || 0;
    if (typeof PLACE !== "undefined" && PLACE.money) return PLACE.money(num);
    return num.toFixed(2);
  }

  function currencySymbol() {
    const code = typeof PLACE !== "undefined" && PLACE.currency ? PLACE.currency() : "THB";
    const map = { THB: "฿", EUR: "€", USD: "$", GBP: "£", JPY: "¥", AUD: "A$", SGD: "S$" };
    if (map[code]) return map[code];
    try {
      const part = new Intl.NumberFormat("en-GB", { style: "currency", currency: code })
        .formatToParts(0)
        .find(function (p) { return p.type === "currency"; });
      return (part && part.value) || code;
    } catch (e) {
      return code;
    }
  }

  function buildDonutSvg(segments, total, centerLabel, ariaLabel) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 80 80");
    svg.setAttribute("class", "budget-donut");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", ariaLabel);

    const r = 28;
    const c = 2 * Math.PI * r;

    const track = document.createElementNS(ns, "circle");
    track.setAttribute("cx", "40");
    track.setAttribute("cy", "40");
    track.setAttribute("r", String(r));
    track.setAttribute("fill", "none");
    track.setAttribute("stroke", "var(--border, #e2d8cc)");
    track.setAttribute("stroke-width", "12");
    svg.append(track);

    if (total > 0) {
      let offset = 0;
      segments.forEach(function (seg) {
        if (!(seg.value > 0)) return;
        const frac = seg.value / total;
        const len = frac * c;
        const slice = document.createElementNS(ns, "circle");
        slice.setAttribute("cx", "40");
        slice.setAttribute("cy", "40");
        slice.setAttribute("r", String(r));
        slice.setAttribute("fill", "none");
        slice.setAttribute("stroke", seg.color);
        slice.setAttribute("stroke-width", "12");
        slice.setAttribute("stroke-dasharray", len.toFixed(2) + " " + c.toFixed(2));
        slice.setAttribute("stroke-dashoffset", (-offset).toFixed(2));
        slice.setAttribute("transform", "rotate(-90 40 40)");
        svg.append(slice);
        offset += len;
      });
    }

    if (centerLabel) {
      const text = document.createElementNS(ns, "text");
      text.setAttribute("x", "40");
      text.setAttribute("y", "40");
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "central");
      text.setAttribute("font-size", "14");
      text.setAttribute("font-weight", "700");
      text.setAttribute("fill", "currentColor");
      text.textContent = centerLabel;
      svg.append(text);
    }

    return svg;
  }

  function renderCharts(monthItems, total, paidTotal) {
    const catColors = ["#c46b4a", "#2f6f4e", "#0c5f8f", "#d49b35", "#7a5c9e", "#8d8074"];
    const catHost = document.getElementById("budget-cat-chart");
    if (catHost) {
      catHost.replaceChildren();
      if (!monthItems.length || total <= 0) {
        catHost.append(buildDonutSvg([], 0, "", "No expenses by category"));
        const empty = document.createElement("span");
        empty.className = "muted";
        empty.textContent = "No expenses";
        catHost.append(empty);
      } else {
        const totalsByCat = {};
        monthItems.forEach(function (it) {
          const key = it.category || "Uncategorized";
          totalsByCat[key] = (totalsByCat[key] || 0) + (Number(it.amount) || 0);
        });
        let entries = Object.keys(totalsByCat).map(function (k) {
          return { label: k, value: totalsByCat[k] };
        }).sort(function (a, b) { return b.value - a.value; });
        if (entries.length > 5) {
          const top = entries.slice(0, 4);
          const rest = entries.slice(4).reduce(function (s, e) { return s + e.value; }, 0);
          top.push({ label: "Other", value: rest });
          entries = top;
        }
        const segments = entries.map(function (e, idx) {
          return { label: e.label, value: e.value, color: catColors[idx % catColors.length] };
        });
        catHost.append(buildDonutSvg(segments, total, "", "Expenses by category"));
        const legend = document.createElement("ul");
        legend.className = "budget-legend";
        segments.forEach(function (seg) {
          const li = document.createElement("li");
          const dot = document.createElement("span");
          dot.className = "budget-legend-dot";
          dot.style.background = seg.color;
          const pct = Math.round((seg.value / total) * 100);
          const txt = document.createElement("span");
          txt.textContent = seg.label + " " + pct + "%";
          li.append(dot, txt);
          legend.append(li);
        });
        catHost.append(legend);
      }
    }

    const paidHost = document.getElementById("budget-paid-chart");
    if (paidHost) {
      paidHost.replaceChildren();
      if (!monthItems.length || total <= 0) {
        paidHost.append(buildDonutSvg([], 0, "0%", "Paid status: no expenses"));
        const empty = document.createElement("span");
        empty.className = "muted";
        empty.textContent = "No expenses";
        paidHost.append(empty);
      } else {
        const unpaidTotal = Math.max(0, total - paidTotal);
        const paidPct = Math.round((paidTotal / total) * 100);
        const unpaidPct = 100 - paidPct;
        const segments = [
          { label: "Paid", value: paidTotal, color: "#2f6f4e" },
          { label: "Unpaid", value: unpaidTotal, color: "#c46b4a" }
        ];
        paidHost.append(buildDonutSvg(segments, total, paidPct + "%", "Paid " + paidPct + "%, Unpaid " + unpaidPct + "%"));
        const legend = document.createElement("ul");
        legend.className = "budget-legend";
        [
          { text: paidPct + "% paid", color: "#2f6f4e" },
          { text: unpaidPct + "% unpaid", color: "#c46b4a" }
        ].forEach(function (row) {
          const li = document.createElement("li");
          const dot = document.createElement("span");
          dot.className = "budget-legend-dot";
          dot.style.background = row.color;
          const txt = document.createElement("span");
          txt.textContent = row.text;
          li.append(dot, txt);
          legend.append(li);
        });
        paidHost.append(legend);
      }
    }
  }

  function mapRow(row) {
    return {
      id: String(row.id || "").trim(),
      month: String(row.month || "").trim(),
      title: String(row.title || "").trim(),
      amount: Number(row.amount) || 0,
      memberId: String(row.memberId || "").trim(),
      category: String(row.category || "").trim(),
      paid: row.paid === "yes" || row.paid === true,
      _row: Number(row._row) || 0
    };
  }

  function values(item) {
    return [
      item.id,
      item.month,
      item.title,
      String(item.amount),
      item.memberId || "",
      item.category || "",
      item.paid ? "yes" : "no"
    ];
  }

  function showCached() {
    const cached = CACHE.get(TAB);
    items = Array.isArray(cached) ? cached.map(mapRow).filter(function (r) { return r.id && r.title; }) : [];
    fillCategories();
    render();
  }

  function applyRows(data) {
    items = (data || []).map(mapRow).filter(function (r) { return r.id && r.title; });
    CACHE.set(TAB, items);
    fillCategories();
    render();
  }

  async function load() {
    const data = await SHEETS.read(TAB);
    applyRows(data);
    return items.slice();
  }

  function fillPeople() {
    const select = document.getElementById("budget-who");
    if (!select) return;
    const prev = select.value;
    select.replaceChildren();
    const anyone = document.createElement("option");
    anyone.value = "";
    anyone.textContent = "Anyone";
    select.append(anyone);
    const list = typeof MEMBERS !== "undefined" ? MEMBERS.list() : [];
    list.forEach(function (member) {
      const opt = document.createElement("option");
      opt.value = member.id;
      opt.textContent = MEMBERS.named(member);
      select.append(opt);
    });
    if (prev && list.some(function (m) { return m.id === prev; })) select.value = prev;
    else select.value = "";
  }

  function readCustomCategories() {
    try {
      const raw = JSON.parse(localStorage.getItem(CAT_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw.map(function (c) { return String(c || "").trim().slice(0, 40); }).filter(Boolean);
    } catch (e) {
      return [];
    }
  }

  function writeCustomCategories(list) {
    try { localStorage.setItem(CAT_KEY, JSON.stringify(list)); } catch (e) {}
    if (window.SYNC) SYNC.touchField("budgetCategories");
  }

  function allCategories() {
    const out = [];
    const seen = {};
    const push = function (name) {
      const clean = String(name || "").trim().slice(0, 40);
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(clean);
    };
    DEFAULT_CATEGORIES.forEach(push);
    readCustomCategories().forEach(push);
    items.forEach(function (it) { push(it.category); });
    if (typeof FAVOURITES !== "undefined" && FAVOURITES.forList) {
      FAVOURITES.forList(FAV_LIST).forEach(function (raw) {
        push(parseFav(raw).category);
      });
    }
    return out;
  }

  function fillCategories(selectedValue) {
    const select = document.getElementById("budget-category");
    if (!select) return;
    const prev = selectedValue !== undefined ? selectedValue : select.value;
    const cats = allCategories();
    select.replaceChildren();

    const none = document.createElement("option");
    none.value = "";
    none.textContent = "Category (optional)";
    select.append(none);

    cats.forEach(function (cat) {
      const opt = document.createElement("option");
      opt.value = cat;
      opt.textContent = cat;
      select.append(opt);
    });

    const addOpt = document.createElement("option");
    addOpt.value = ADD_CAT_VAL;
    addOpt.textContent = "+ Add category…";
    select.append(addOpt);

    if (prev && prev !== ADD_CAT_VAL && cats.indexOf(prev) !== -1) {
      select.value = prev;
    } else {
      select.value = "";
    }
  }

  function addCustomCategory(name) {
    const clean = String(name || "").trim().slice(0, 40);
    if (!clean) return "";
    const existing = allCategories().find(function (c) {
      return c.toLowerCase() === clean.toLowerCase();
    });
    if (existing) {
      fillCategories(existing);
      return existing;
    }
    const custom = readCustomCategories();
    custom.push(clean);
    writeCustomCategories(custom);
    fillCategories(clean);
    return clean;
  }

  function encodeFav(item) {
    const cat = item.category ? " [" + item.category + "]" : "";
    return item.title + " · " + item.amount + cat;
  }

  function parseFav(text) {
    const str = String(text || "").trim();
    const m = str.match(/^(.+?)\s*·\s*(\d+(?:\.\d+)?)(?:\s*\[([^\]]+)\])?$/);
    if (!m) return { title: str, amount: 0, category: "" };
    return { title: m[1].trim(), amount: Number(m[2]) || 0, category: (m[3] || "").trim() };
  }

  async function addExpense(title, amount, memberId, category) {
    const cleanTitle = String(title || "").trim().slice(0, 100);
    const num = Math.max(0, Number(amount) || 0);
    if (!cleanTitle) return;
    const item = {
      id: SHEETS.newId(),
      month: ensureMonth(),
      title: cleanTitle,
      amount: num,
      memberId: String(memberId || ""),
      category: String(category || "").trim().slice(0, 40),
      paid: false,
      _row: 0
    };
    const row = await SHEETS.append(TAB, values(item));
    item._row = row;
    items.push(item);
    CACHE.set(TAB, items);
    render();
  }

  async function togglePaid(item) {
    item.paid = !item.paid;
    render();
    if (item._row > 1) {
      await SHEETS.writeRow(TAB, item._row, values(item));
      CACHE.set(TAB, items);
    }
  }

  async function changeMember(item, memberId) {
    item.memberId = memberId;
    if (item._row > 1) {
      await SHEETS.writeRow(TAB, item._row, values(item));
      CACHE.set(TAB, items);
    }
  }

  async function removeItem(item) {
    if (item._row > 1) {
      await SHEETS.removeRow(TAB, item._row);
    }
    await load();
  }

  function renderFavorites() {
    const host = document.getElementById("budget-favs");
    if (!host || typeof FAVOURITES === "undefined") return;
    host.replaceChildren();
    const list = FAVOURITES.forList(FAV_LIST);
    if (!list.length) {
      const hint = document.createElement("span");
      hint.className = "muted";
      hint.textContent = "Star any expense below to save it as a 1-tap monthly favourite.";
      host.append(hint);
      return;
    }
    list.forEach(function (raw) {
      const parsed = parseFav(raw);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = parsed.amount ? parsed.title + " · " + formatMoney(parsed.amount) : parsed.title;
      chip.addEventListener("click", function () {
        const who = document.getElementById("budget-who");
        addExpense(parsed.title, parsed.amount, who ? who.value : "", parsed.category);
      });
      host.append(chip);
    });
  }

  function render() {
    const ym = ensureMonth();
    const titleEl = document.getElementById("budget-month-title");
    if (titleEl) titleEl.textContent = monthLabel(ym);

    const filter = typeof UI !== "undefined" && UI.getMemberFilter ? UI.getMemberFilter() : "";
    const monthItems = items.filter(function (item) {
      if (item.month !== ym) return false;
      if (filter && item.memberId !== filter) return false;
      return true;
    });

    const total = monthItems.reduce(function (sum, item) { return sum + (Number(item.amount) || 0); }, 0);
    const paidTotal = monthItems.filter(function (i) { return i.paid; }).reduce(function (s, i) { return s + (Number(i.amount) || 0); }, 0);
    const paidCount = monthItems.filter(function (i) { return i.paid; }).length;

    const totalEl = document.getElementById("budget-total");
    const countsEl = document.getElementById("budget-counts");
    const currencyEl = document.getElementById("budget-currency-badge");
    if (totalEl) totalEl.textContent = formatMoney(total);
    if (countsEl) {
      countsEl.textContent = monthItems.length
        ? paidCount + "/" + monthItems.length + " paid (" + formatMoney(paidTotal) + ")"
        : "No expenses yet";
    }
    if (currencyEl) {
      const sym = currencySymbol();
      currencyEl.textContent = sym;
      currencyEl.title = typeof PLACE !== "undefined" && PLACE.currency ? PLACE.currency() : "";
    }

    renderCharts(monthItems, total, paidTotal);
    updatePrintHeader(ym);
    renderFavorites();

    const listEl = document.getElementById("budget-list");
    if (!listEl) return;
    listEl.replaceChildren();
    const members = typeof MEMBERS !== "undefined" ? MEMBERS.list() : [];

    monthItems.forEach(function (item) {
      const li = document.createElement("li");
      li.className = "item task-row" + (item.paid ? " is-done" : "");

      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "task-check";
      check.checked = item.paid;
      check.setAttribute("aria-label", "Mark " + item.title + " paid");
      check.addEventListener("change", function () { togglePaid(item); });

      const textSpan = document.createElement("span");
      textSpan.className = "task-text";
      const cat = item.category ? " · " + item.category : "";
      textSpan.textContent = item.title + cat + " — " + formatMoney(item.amount);

      const controls = document.createElement("div");
      controls.className = "task-controls";

      const favKey = encodeFav(item);
      const star = typeof FAVOURITES !== "undefined" && FAVOURITES.starButton
        ? FAVOURITES.starButton(FAV_LIST, favKey, render)
        : document.createElement("span");

      const who = document.createElement("select");
      who.setAttribute("aria-label", "Who");
      const anyone = document.createElement("option");
      anyone.value = "";
      anyone.textContent = "Anyone";
      who.append(anyone);
      members.forEach(function (m) {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = MEMBERS.named(m);
        who.append(opt);
      });
      who.value = item.memberId || "";
      who.addEventListener("change", function () { changeMember(item, who.value); });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn danger sm";
      del.textContent = "Remove";
      del.addEventListener("click", function () { removeItem(item); });

      controls.append(star, who, del);
      li.append(check, textSpan, controls);
      listEl.append(li);
    });
  }

  function updatePrintHeader(ym) {
    const titleEl = document.getElementById("budget-print-title");
    const metaEl = document.getElementById("budget-print-meta");
    if (!titleEl || !metaEl) return;
    let dashName = "Family Dashboard";
    try {
      const saved = (localStorage.getItem("family-dashboard-name") || "").trim();
      if (saved) dashName = saved;
    } catch (e) {}
    titleEl.textContent = dashName + " — Budget";
    const filterId = typeof UI !== "undefined" && UI.getMemberFilter ? UI.getMemberFilter() : "";
    const member = filterId && typeof MEMBERS !== "undefined" ? MEMBERS.byId(filterId) : null;
    const whoLabel = member ? MEMBERS.named(member) : "All family";
    const printedOn = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(new Date());
    metaEl.textContent = monthLabel(ym || ensureMonth()) + " · " + whoLabel + " · Printed " + printedOn;
  }

  function printBudget() {
    updatePrintHeader(ensureMonth());
    window.print();
  }

  function bind() {
    ensureMonth();
    fillPeople();
    fillCategories();

    const prev = document.getElementById("budget-prev");
    const next = document.getElementById("budget-next");
    const today = document.getElementById("budget-today");
    const printBtn = document.getElementById("budget-print");
    const form = document.getElementById("budget-form");
    const catSelect = document.getElementById("budget-category");
    const catAddBar = document.getElementById("budget-cat-add");
    const catNewInput = document.getElementById("budget-cat-new");
    const catSaveBtn = document.getElementById("budget-cat-save");
    const catCancelBtn = document.getElementById("budget-cat-cancel");

    const closeAddBar = function (resetSelect) {
      if (catAddBar) catAddBar.hidden = true;
      if (catNewInput) catNewInput.value = "";
      if (resetSelect && catSelect && catSelect.value === ADD_CAT_VAL) catSelect.value = "";
    };

    const commitNewCategory = function () {
      const val = catNewInput ? catNewInput.value : "";
      const added = addCustomCategory(val);
      closeAddBar(!added);
      if (added && catSelect) catSelect.value = added;
    };

    if (catSelect) {
      catSelect.addEventListener("change", function () {
        if (catSelect.value === ADD_CAT_VAL) {
          if (catAddBar) catAddBar.hidden = false;
          if (catNewInput) {
            catNewInput.value = "";
            catNewInput.focus();
          }
        } else {
          closeAddBar(false);
        }
      });
    }
    if (catSaveBtn) catSaveBtn.addEventListener("click", commitNewCategory);
    if (catCancelBtn) catCancelBtn.addEventListener("click", function () { closeAddBar(true); });
    if (catNewInput) {
      catNewInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          commitNewCategory();
        } else if (e.key === "Escape") {
          e.preventDefault();
          closeAddBar(true);
        }
      });
    }

    if (prev) prev.addEventListener("click", function () { shiftMonth(-1); });
    if (next) next.addEventListener("click", function () { shiftMonth(1); });
    if (today) today.addEventListener("click", function () { activeMonth = currentMonthIso(); render(); });
    if (printBtn) printBtn.addEventListener("click", printBudget);
    window.addEventListener("beforeprint", function () { updatePrintHeader(ensureMonth()); });

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const titleEl = document.getElementById("budget-title");
        const amtEl = document.getElementById("budget-amount");
        const whoEl = document.getElementById("budget-who");
        const catEl = document.getElementById("budget-category");
        const chosenCat = catEl && catEl.value !== ADD_CAT_VAL ? catEl.value : "";
        addExpense(
          titleEl ? titleEl.value : "",
          amtEl ? amtEl.value : 0,
          whoEl ? whoEl.value : "",
          chosenCat
        ).then(function () {
          if (titleEl) titleEl.value = "";
          if (amtEl) amtEl.value = "";
          if (catEl) catEl.value = "";
          closeAddBar(false);
        });
      });
    }

    document.addEventListener("family-data", function () { fillPeople(); fillCategories(); render(); });
    document.addEventListener("member-filter-changed", render);
    document.addEventListener("place-changed", render);
  }

  return {
    bind: bind,
    load: load,
    render: render,
    showCached: showCached,
    applyRows: applyRows,
    fillCategories: fillCategories,
    failLoad: function () {}
  };
})();
window.BUDGET = BUDGET;
