/* Shared factory for Shopping, Chores, and To-dos list modules. */
const LIST_MODULE = (function () {
  function create(cfg) {
    const TAB = cfg.tab;
    const FORM = cfg.form;
    const TEXT = cfg.text;
    const PERSON = cfg.person;
    const LIST = cfg.list;
    const STATUS = cfg.status;
    const FAVS = cfg.favs;
    const COPY_BTN = cfg.copyBtn;
    const COPY_TITLE = cfg.copyTitle;
    const HOME = cfg.home || "";
    const BADGE = cfg.badge || "";
    const EMPTY = cfg.empty;
    const MORE = cfg.more;
    const HOME_EMPTY = cfg.homeEmpty || "Nothing open.";

    let items = [];
    let loadError = "";
    let personChoice = null;
    let edits = 0;
    let tail = Promise.resolve();

    function enqueue(fn) {
      const run = tail.then(function () { return fn(); }, function () { return fn(); });
      tail = run.then(function () { return null; }, function () { return null; });
      return run;
    }

    function setStatus(message, isError) {
      const el = document.getElementById(STATUS);
      if (el) {
        el.textContent = message || "";
        el.className = isError ? "error" : "muted";
      }
      if (isError && typeof UI !== "undefined") UI.toast(message, "error");
    }

    function fail(err) {
      if (err && err.code === 401) {
        document.dispatchEvent(new CustomEvent("auth-expired"));
        return;
      }
      setStatus((err && err.message) || "Could not save.", true);
    }

    function values(item) {
      return [item.id, item.text, item.memberId, item.done ? "yes" : "no"];
    }

    function mapRow(row) {
      return {
        id: row.id.trim(),
        text: row.text.trim(),
        memberId: row.memberId.trim(),
        done: row.done === "yes",
        _row: row._row
      };
    }

    function personName(memberId) {
      if (!memberId) return "Anyone";
      const member = MEMBERS.byId(memberId);
      return member ? MEMBERS.named(member) : "Former member";
    }

    function defaultPerson() {
      const profile = AUTH.getProfile();
      if (!profile) return "";
      const member = MEMBERS.byEmail(profile.email);
      return member ? member.id : "";
    }

    function fillPeople(select, selectedId) {
      const chosen = selectedId || "";
      select.replaceChildren();
      const anyone = document.createElement("option");
      anyone.value = "";
      anyone.textContent = "Anyone";
      select.append(anyone);
      MEMBERS.list().forEach(function (member) {
        const option = document.createElement("option");
        option.value = member.id;
        option.textContent = MEMBERS.named(member);
        select.append(option);
      });
      if (chosen && !MEMBERS.byId(chosen)) {
        const gone = document.createElement("option");
        gone.value = chosen;
        gone.textContent = "Former member";
        select.append(gone);
      }
      let match = false;
      for (let i = 0; i < select.options.length; i += 1) {
        if (select.options[i].value === chosen) match = true;
      }
      select.value = match ? chosen : "";
    }

    function filteredItems() {
      const filterId = typeof UI !== "undefined" ? UI.getMemberFilter() : "";
      if (!filterId) return items;
      return items.filter(function (item) {
        return !item.memberId || item.memberId === filterId;
      });
    }

    function sorted() {
      return filteredItems().slice().sort(function (a, b) {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return a.text.localeCompare(b.text);
      });
    }

    function summary() {
      const list = filteredItems();
      const left = list.filter(function (item) { return !item.done; }).length;
      return left + " open · " + (list.length - left) + " done";
    }

    function paintHome() {
      const allSorted = sorted();
      const open = allSorted.filter(function (item) { return !item.done; });
      if (BADGE && typeof UI !== "undefined") UI.setBadge(BADGE, open.length);
      if (!HOME) return;
      const list = document.getElementById(HOME);
      if (!list) return;
      list.replaceChildren();
      if (loadError && !items.length) {
        const item = document.createElement("li");
        item.className = "item-meta";
        item.textContent = loadError;
        list.append(item);
        return;
      }
      const hasCheckboxes = TAB === "chores" || TAB === "todos" || TAB === "shopping";
      const visible = hasCheckboxes ? allSorted : open;
      if (!visible.length) {
        const item = document.createElement("li");
        item.className = "item-meta";
        item.textContent = HOME_EMPTY;
        list.append(item);
        return;
      }
      visible.slice(0, 6).forEach(function (item) {
        const member = item.memberId ? MEMBERS.byId(item.memberId) : null;
        const li = document.createElement("li");
        if (hasCheckboxes) {
          li.className = "task-row" + (item.done ? " is-done" : "");
          const box = document.createElement("input");
          box.type = "checkbox";
          box.className = "task-check";
          box.checked = item.done;
          box.setAttribute("aria-label", "Done: " + item.text);
          box.addEventListener("change", function () {
            li.classList.toggle("is-done", box.checked);
            const done = box.checked;
            enqueue(function () { return savePatch(item.id, { done: done }); }).catch(function (err) {
              render();
              fail(err);
            });
          });
          li.append(box);
        } else {
          const swatch = document.createElement("span");
          swatch.className = "swatch";
          swatch.style.background = member && member.colour
            ? (MEMBERS.softenColour ? MEMBERS.softenColour(member.colour) : member.colour)
            : "var(--line)";
          li.append(swatch);
        }
        const body = document.createElement("div");
        body.className = "grow";
        const title = document.createElement("div");
        title.className = "item-title";
        title.textContent = item.text;
        const meta = document.createElement("div");
        meta.className = "item-meta";
        if (member && MEMBERS.inlineTag) {
          meta.append(MEMBERS.inlineTag(member));
        } else {
          meta.textContent = personName(item.memberId);
        }
        body.append(title, meta);
        li.append(body);
        list.append(li);
      });
      if (visible.length > 6) {
        const more = document.createElement("li");
        more.className = "item-meta";
        more.textContent = (visible.length - 6) + " " + MORE;
        list.append(more);
      }
    }

    function render() {
      const select = document.getElementById(PERSON);
      if (select) fillPeople(select, personChoice === null ? defaultPerson() : personChoice);
      const list = document.getElementById(LIST);
      if (list) {
        list.replaceChildren();
        sorted().forEach(function (item) {
          const li = document.createElement("li");
          li.className = "task-row" + (item.done ? " is-done" : "");

          const box = document.createElement("input");
          box.type = "checkbox";
          box.className = "task-check";
          box.checked = item.done;
          box.setAttribute("aria-label", "Done: " + item.text);
          box.addEventListener("change", function () {
            li.classList.toggle("is-done", box.checked);
            const done = box.checked;
            enqueue(function () { return savePatch(item.id, { done: done }); }).catch(function (err) {
              render();
              fail(err);
            });
          });

          const title = document.createElement("div");
          title.className = "item-title grow";
          title.textContent = item.text;

          const star = FAVOURITES.starButton(TAB, item.text, function (err) {
            render();
            if (err) fail(err);
          });

          const who = document.createElement("select");
          who.setAttribute("aria-label", "Assign " + item.text);
          fillPeople(who, item.memberId);
          who.addEventListener("change", function () {
            const memberId = who.value;
            enqueue(function () { return savePatch(item.id, { memberId: memberId }); }).catch(function (err) {
              render();
              fail(err);
            });
          });

          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "btn danger sm";
          remove.textContent = "Remove";
          remove.addEventListener("click", function () {
            enqueue(function () { return removeItem(item.id); }).catch(function (err) {
              render();
              fail(err);
            });
          });

          const controls = document.createElement("div");
          controls.className = "task-controls";
          controls.append(star, who, remove);

          li.append(box, title, controls);
          list.append(li);
        });
      }
      FAVOURITES.paintChips(FAVS, TAB, function (text) {
        const person = document.getElementById(PERSON);
        const memberId = person ? person.value : "";
        enqueue(function () { return addItem(text, memberId); }).catch(fail);
      });
      if (!loadError) setStatus(filteredItems().length ? summary() : EMPTY);
      paintHome();
    }

    function copyItem(item) {
      return { id: item.id, text: item.text, memberId: item.memberId, done: item.done, _row: item._row };
    }

    function remember() {
      CACHE.set(TAB, items.map(copyItem));
    }

    function showCached() {
      const cached = CACHE.get(TAB);
      items = [];
      edits = 0;
      if (Array.isArray(cached)) {
        cached.forEach(function (row) {
          if (!row || !row.id || !row.text) return;
          items.push({
            id: String(row.id),
            text: String(row.text),
            memberId: String(row.memberId || ""),
            done: row.done === true || row.done === "yes",
            _row: Number(row._row) || 0
          });
        });
      }
      loadError = "";
      render();
    }

    function applyRows(rows) {
      if (edits) return;
      items = (rows || []).map(mapRow).filter(function (item) { return item.id && item.text; });
      loadError = "";
      remember();
      render();
    }

    function failLoad(err) {
      loadError = (err && err.message) || "Could not load.";
      paintHome();
      setStatus(loadError, true);
    }

    async function savePatch(id, patch) {
      const item = items.find(function (row) { return row.id === id; });
      if (!item) return;
      if (!(item._row > 1)) {
        render();
        setStatus("This item is still saving. Try again in a moment.", true);
        return;
      }
      const prev = { memberId: item.memberId, done: item.done };
      edits += 1;
      if (Object.prototype.hasOwnProperty.call(patch, "memberId")) item.memberId = patch.memberId;
      if (Object.prototype.hasOwnProperty.call(patch, "done")) item.done = patch.done;
      remember();
      render();
      try {
        await SHEETS.writeRow(TAB, item._row, values(item));
      } catch (err) {
        edits -= 1;
        item.memberId = prev.memberId;
        item.done = prev.done;
        remember();
        render();
        throw err;
      }
    }

    async function removeItem(id) {
      const item = items.find(function (row) { return row.id === id; });
      if (!item) return;
      if (!window.confirm("Remove this item?")) return;
      if (!(item._row > 1)) {
        setStatus("This item is still saving. Try again in a moment.", true);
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
        await SHEETS.removeRow(TAB, item._row);
        if (typeof UI !== "undefined") UI.toast("Removed");
      } catch (err) {
        edits -= 1;
        items = snapshot;
        remember();
        render();
        throw err;
      }
    }

    async function addItem(text, memberId) {
      const draft = {
        id: SHEETS.newId(),
        text: text,
        memberId: memberId || "",
        done: false,
        _row: 0
      };
      edits += 1;
      items.push(draft);
      remember();
      render();
      const input = document.getElementById(TEXT);
      if (input && input.value.trim() === text) input.value = "";
      try {
        let row = await SHEETS.append(TAB, values(draft));
        if (!(row > 1)) {
          const found = (await SHEETS.read(TAB)).map(mapRow).find(function (rowItem) {
            return rowItem.id === draft.id;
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

    function copyList() {
      const lines = sorted().filter(function (item) { return !item.done; }).map(function (item) {
        return item.text;
      });
      return FAVOURITES.copy([COPY_TITLE].concat(lines).join("\n")).then(function () {
        setStatus("Copied");
        if (typeof UI !== "undefined") UI.toast("Copied " + COPY_TITLE.toLowerCase(), "success");
      }).catch(function () {
        setStatus("Could not copy.", true);
      });
    }

    async function reload() {
      const mark = edits;
      await FAVOURITES.load();
      const rows = await SHEETS.read(TAB);
      if (mark !== edits) return;
      items = rows.map(mapRow).filter(function (item) { return item.id && item.text; });
      edits = 0;
      loadError = "";
      remember();
      render();
    }

    function load() {
      return enqueue(function () {
        return reload().catch(function (err) {
          loadError = (err && err.message) || "Could not load.";
          paintHome();
          if (err && err.code === 401) throw err;
          setStatus(loadError, true);
        });
      });
    }

    function bind() {
      const form = document.getElementById(FORM);
      const person = document.getElementById(PERSON);
      if (!form || !person) return;
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const input = document.getElementById(TEXT);
        const text = input.value.trim().slice(0, 140);
        const memberId = person.value;
        if (!text) {
          setStatus("Write an item first.", true);
          return;
        }
        input.value = "";
        enqueue(function () { return addItem(text, memberId); }).then(function () {
          if (typeof UI !== "undefined") UI.toast("Added", "success");
        }).catch(function (err) {
          if (input && !input.value) input.value = text;
          fail(err);
        });
      });
      person.addEventListener("change", function (event) {
        personChoice = event.target.value;
      });
      const copy = document.getElementById(COPY_BTN);
      if (copy) copy.addEventListener("click", function () { copyList(); });
      document.addEventListener("family-data", render);
      document.addEventListener("member-filter-changed", render);
    }

    function addQuick(text, memberId) {
      return enqueue(function () { return addItem(String(text || "").trim().slice(0, 140), memberId || ""); });
    }

    return {
      bind: bind,
      load: load,
      paintHome: paintHome,
      showCached: showCached,
      applyRows: applyRows,
      failLoad: failLoad,
      addQuick: addQuick,
      getItems: sorted
    };
  }

  return { create: create };
})();
