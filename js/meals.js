/* Weekly meal plan on the "meals" tab. Monday to Sunday, repeating each week. */
const MEALS = (function () {
  const DAYS = [
    { key: "mon", label: "Monday" },
    { key: "tue", label: "Tuesday" },
    { key: "wed", label: "Wednesday" },
    { key: "thu", label: "Thursday" },
    { key: "fri", label: "Friday" },
    { key: "sat", label: "Saturday" },
    { key: "sun", label: "Sunday" }
  ];
  const SLOTS = [
    { key: "breakfast", label: "Breakfast" },
    { key: "lunch", label: "Lunch" },
    { key: "dinner", label: "Dinner" }
  ];
  let items = [];
  let loadError = "";
  let edits = 0;
  let tail = Promise.resolve();
  let pendingDish = "";
  let placeTarget = null;
  let focusAfter = false;

  function enqueue(fn) {
    const run = tail.then(function () { return fn(); }, function () { return fn(); });
    tail = run.then(function () { return null; }, function () { return null; });
    return run;
  }

  function setStatus(message, isError) {
    const el = document.getElementById("meal-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function fail(err) {
    if (err && err.code === 401) {
      document.dispatchEvent(new CustomEvent("auth-expired"));
      return;
    }
    setStatus((err && err.message) || "Could not save the meal.", true);
  }

  function todayKey() {
    return DAYS[TIME.weekdayIndex(TIME.todayIso())].key;
  }

  function cell(day, slot) {
    return items.find(function (item) {
      return item.day === day && item.slot === slot && item.id;
    }) || null;
  }

  function markToday() {
    const today = todayKey();
    const cards = document.querySelectorAll(".meal-day");
    for (let i = 0; i < cards.length; i += 1) {
      const card = cards[i];
      const key = card.getAttribute("data-day");
      const on = key === today;
      card.classList.toggle("is-today", on);
      const heading = card.querySelector("h3");
      const day = DAYS.find(function (item) { return item.key === key; });
      if (heading && day) heading.textContent = day.label + (on ? " · today" : "");
    }
  }

  function paintHome() {
    markToday();
    const list = document.getElementById("home-meals");
    if (!list) return;
    list.replaceChildren();
    if (loadError && !items.length) {
      const item = document.createElement("li");
      item.className = "item-meta";
      item.textContent = loadError;
      list.append(item);
      return;
    }
    const today = todayKey();
    SLOTS.forEach(function (slot) {
      const found = cell(today, slot.key);
      const li = document.createElement("li");
      const body = document.createElement("div");
      body.className = "grow";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = slot.label;
      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.textContent = found && found.text ? found.text : "Not planned";
      body.append(title, meta);
      li.append(body);
      list.append(li);
    });
  }

  function paintFavs() {
    FAVOURITES.paintChips("meal-favs", "meals", function (text) {
      if (pendingDish && pendingDish.toLowerCase() === String(text).toLowerCase()) {
        pendingDish = "";
        paintFavs();
        setStatus("");
        return;
      }
      const dish = String(text || "").trim().slice(0, 80);
      const target = placeTarget;
      if (target && target.input && target.input.isConnected) {
        pendingDish = "";
        target.input.value = dish;
        FAVOURITES.paintStar(target.star, "meals", dish);
        paintFavs();
        setStatus("");
        enqueue(function () { return saveCell(target.day, target.slot, dish); }).catch(fail);
        return;
      }
      pendingDish = dish;
      paintFavs();
      setStatus("Tap a day's meal to place " + dish + ".");
    }, pendingDish);
  }

  function planText() {
    const lines = ["Meal plan"];
    DAYS.forEach(function (day) {
      lines.push(day.label);
      SLOTS.forEach(function (slot) {
        const found = cell(day.key, slot.key);
        lines.push(slot.label + ": " + (found && found.text ? found.text : ""));
      });
    });
    return lines.join("\n");
  }

  function copyList() {
    return FAVOURITES.copy(planText()).then(function () {
      setStatus("Copied");
    }).catch(function () {
      setStatus("Could not copy.", true);
    });
  }

  function focusTodayInput() {
    const card = document.querySelector('#meal-grid .meal-day[data-day="' + todayKey() + '"]');
    if (!card) return false;
    const inputs = card.querySelectorAll("input");
    let target = inputs[0] || null;
    for (let i = 0; i < inputs.length; i += 1) {
      if (!String(inputs[i].value || "").trim()) {
        target = inputs[i];
        break;
      }
    }
    if (!target) return false;
    target.focus();
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }

  function restoreMealFocus(grid, label, typed) {
    if (label) {
      const inputs = grid.querySelectorAll("input");
      for (let i = 0; i < inputs.length; i += 1) {
        if (inputs[i].getAttribute("aria-label") !== label) continue;
        inputs[i].value = typed;
        inputs[i].focus();
        focusAfter = false;
        return;
      }
    }
    if (!focusAfter) return;
    focusAfter = false;
    focusTodayInput();
  }

  function render() {
    const grid = document.getElementById("meal-grid");
    if (!grid) return;
    const active = document.activeElement && grid.contains(document.activeElement) ? document.activeElement : null;
    const label = active && active.tagName === "INPUT" ? active.getAttribute("aria-label") : "";
    const typed = label ? active.value : "";
    placeTarget = null;
    const today = todayKey();
    grid.replaceChildren();
    DAYS.forEach(function (day) {
      const card = document.createElement("article");
      card.className = "meal-day" + (day.key === today ? " is-today" : "");
      card.setAttribute("data-day", day.key);
      const title = document.createElement("h3");
      title.textContent = day.label + (day.key === today ? " · today" : "");
      card.append(title);
      SLOTS.forEach(function (slot) {
        const name = document.createElement("span");
        name.className = "meal-slot-name";
        name.textContent = slot.label;
        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 80;
        input.autocomplete = "off";
        input.setAttribute("aria-label", day.label + " " + slot.label);
        const existing = cell(day.key, slot.key);
        input.value = existing ? existing.text : "";
        const star = FAVOURITES.starButton("meals", function () { return input.value; }, function (err) {
          paintFavs();
          if (err) fail(err);
        });
        input.addEventListener("keydown", function (event) {
          if (event.key === "Enter") {
            event.preventDefault();
            input.blur();
          }
        });
        input.addEventListener("input", function () {
          FAVOURITES.paintStar(star, "meals", input.value);
        });
        input.addEventListener("focus", function () {
          placeTarget = { day: day.key, slot: slot.key, input: input, star: star };
          if (!pendingDish) return;
          const dish = pendingDish;
          pendingDish = "";
          input.value = dish;
          FAVOURITES.paintStar(star, "meals", dish);
          paintFavs();
          setStatus("");
          enqueue(function () { return saveCell(day.key, slot.key, dish); }).catch(fail);
        });
        input.addEventListener("blur", function () {
          const value = input.value;
          enqueue(function () { return saveCell(day.key, slot.key, value); }).catch(function (err) {
            fail(err);
          });
        });
        const row = document.createElement("div");
        row.className = "meal-slot";
        row.append(input, star);
        card.append(name, row);
      });
      grid.append(card);
    });
    if (!loadError && !pendingDish) setStatus("");
    paintFavs();
    paintHome();
    restoreMealFocus(grid, label, typed);
  }

  function copyItem(item) {
    return { id: item.id, day: item.day, slot: item.slot, text: item.text, _row: item._row };
  }

  function mapRow(row) {
    return {
      id: row.id.trim(),
      day: row.day.trim().toLowerCase(),
      slot: row.slot.trim().toLowerCase(),
      text: row.text.trim(),
      _row: row._row
    };
  }

  function remember() {
    CACHE.set("meals", items.map(copyItem));
  }

  function showCached() {
    const cached = CACHE.get("meals");
    items = [];
    edits = 0;
    if (Array.isArray(cached)) {
      cached.forEach(function (row) {
        if (!row || !row.id || !row.day || !row.slot) return;
        items.push({
          id: String(row.id),
          day: String(row.day).toLowerCase(),
          slot: String(row.slot).toLowerCase(),
          text: String(row.text || ""),
          _row: Number(row._row) || 0
        });
      });
    }
    loadError = "";
    render();
  }

  function applyRows(rows) {
    if (edits) return;
    const grid = document.getElementById("meal-grid");
    const active = grid && document.activeElement && grid.contains(document.activeElement) ? document.activeElement : null;
    const label = active ? active.getAttribute("aria-label") : "";
    const typed = active ? active.value : "";
    items = (rows || []).map(mapRow).filter(function (item) { return item.id && item.day && item.slot; });
    loadError = "";
    remember();
    render();
    if (!label) return;
    const inputs = document.querySelectorAll("#meal-grid input");
    for (let i = 0; i < inputs.length; i += 1) {
      if (inputs[i].getAttribute("aria-label") !== label) continue;
      inputs[i].value = typed;
      inputs[i].focus();
      break;
    }
  }

  function failLoad(err) {
    loadError = (err && err.message) || "Could not load meals.";
    paintHome();
    setStatus(loadError, true);
  }

  async function fetchItems() {
    const mark = edits;
    await FAVOURITES.load();
    const rows = await SHEETS.read("meals");
    if (mark !== edits) return;
    items = rows.map(mapRow).filter(function (item) { return item.id && item.day && item.slot; });
    edits = 0;
    loadError = "";
    remember();
  }

  async function saveCell(day, slot, raw) {
    if (!AUTH.getToken()) return;
    const text = String(raw || "").trim().slice(0, 80);
    const existing = cell(day, slot);
    const previous = existing ? existing.text : "";
    if (text === previous) return;
    const snapshot = items.map(copyItem);
    edits += 1;
    try {
      if (!text && existing) {
        if (!(existing._row > 1)) throw new Error("This meal is still saving. Try again in a moment.");
        const rowNumber = existing._row;
        items = items.filter(function (item) { return item.id !== existing.id; });
        items.forEach(function (item) {
          if (item._row > rowNumber) item._row -= 1;
        });
        remember();
        paintHome();
        await SHEETS.removeRow("meals", rowNumber);
      } else if (text && existing) {
        if (!(existing._row > 1)) throw new Error("This meal is still saving. Try again in a moment.");
        existing.text = text;
        remember();
        paintHome();
        await SHEETS.writeRow("meals", existing._row, [existing.id, day, slot, text]);
      } else if (text) {
        const draft = { id: SHEETS.newId(), day: day, slot: slot, text: text, _row: 0 };
        items.push(draft);
        remember();
        paintHome();
        let row = await SHEETS.append("meals", [draft.id, day, slot, text]);
        if (!(row > 1)) {
          const found = (await SHEETS.read("meals")).find(function (rowItem) {
            return String(rowItem.id || "").trim() === draft.id;
          });
          row = found ? found._row : 0;
        }
        draft._row = row;
        remember();
      }
      setStatus("Saved.");
    } catch (err) {
      edits -= 1;
      items = snapshot;
      remember();
      paintHome();
      throw err;
    }
  }

  function load() {
    return enqueue(function () {
      return fetchItems().then(render).catch(function (err) {
        loadError = (err && err.message) || "Could not load meals.";
        paintHome();
        if (focusAfter) {
          focusAfter = false;
          focusTodayInput();
        }
        if (err && err.code === 401) throw err;
        setStatus(loadError, true);
      });
    });
  }

  function armFocus() {
    focusAfter = true;
  }

  function focusAdd() {
    focusTodayInput();
  }

  function saveWeekSnapshot() {
    try {
      const snap = items.filter(function (i) { return i.text; }).map(function (i) {
        return { day: i.day, slot: i.slot, text: i.text };
      });
      if (snap.length) localStorage.setItem("family-dashboard-meals-prev", JSON.stringify(snap));
    } catch (err) { /* ignore */ }
  }

  async function copyLastWeek() {
    let snap = null;
    try {
      const raw = localStorage.getItem("family-dashboard-meals-prev");
      if (raw) snap = JSON.parse(raw);
    } catch (err) { /* ignore */ }
    if (!Array.isArray(snap) || !snap.length) {
      if (typeof UI !== "undefined") UI.toast("No saved week snapshot yet. Edit meals first.");
      return;
    }
    let count = 0;
    for (let i = 0; i < snap.length; i += 1) {
      const entry = snap[i];
      if (entry && entry.day && entry.slot && entry.text && !cell(entry.day, entry.slot)) {
        await saveCell(entry.day, entry.slot, entry.text);
        count += 1;
      }
    }
    render();
    if (typeof UI !== "undefined") UI.toast(count ? "Filled " + count + " meals from snapshot" : "All snapshot slots already filled", "success");
  }

  async function addMealsToShop() {
    const dishes = items.filter(function (i) { return i.text; }).map(function (i) { return i.text; });
    const unique = [];
    dishes.forEach(function (d) { if (unique.indexOf(d) === -1) unique.push(d); });
    if (!unique.length) {
      if (typeof UI !== "undefined") UI.toast("No planned meals to add yet.");
      return;
    }
    const pick = window.prompt("Add meal ingredients to Shop (comma-separated):", unique.slice(0, 5).join(", "));
    if (!pick) return;
    const parts = pick.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    for (let i = 0; i < parts.length; i += 1) {
      if (typeof SHOPPING !== "undefined" && SHOPPING.addQuick) await SHOPPING.addQuick(parts[i], "");
    }
    if (typeof UI !== "undefined") UI.toast("Added " + parts.length + " item(s) to Shop", "success");
  }

  function bind() {
    const copy = document.getElementById("meal-copy");
    if (copy) copy.addEventListener("click", function () { copyList(); });
    const copyWeek = document.getElementById("meal-copy-week");
    if (copyWeek) copyWeek.addEventListener("click", function () { enqueue(copyLastWeek).catch(fail); });
    const toShop = document.getElementById("meal-to-shop");
    if (toShop) toShop.addEventListener("click", function () { addMealsToShop().catch(fail); });
    document.addEventListener("family-data", saveWeekSnapshot);
    document.addEventListener("place-changed", function (event) {
      if (event.detail && !event.detail.clock) return;
      const grid = document.getElementById("meal-grid");
      if (!grid || (!grid.children.length && !loadError)) return;
      markToday();
      paintHome();
    });
  }

  return {
    bind: bind,
    load: load,
    paintHome: paintHome,
    armFocus: armFocus,
    focusAdd: focusAdd,
    showCached: showCached,
    applyRows: applyRows,
    failLoad: failLoad
  };
})();
