/* Show or hide Google calendars. Saved per Google account on this browser. */
const CALPREFS = (function () {
  const KEY = "family-dashboard-cal-hidden";
  let calendars = [];
  let painting = false;

  function email() {
    const profile = AUTH.getProfile();
    return profile && profile.email ? String(profile.email).toLowerCase() : "";
  }

  function storageKey() {
    return KEY + ":" + email();
  }

  function hiddenSet() {
    const who = email();
    if (!who) return new Set();
    try {
      const raw = localStorage.getItem(storageKey());
      const list = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(list) ? list.map(String) : []);
    } catch (err) {
      return new Set();
    }
  }

  function isShown(calId) {
    if (!calId) return true;
    return !hiddenSet().has(String(calId));
  }

  function setShown(calId, shown) {
    const who = email();
    if (!who || !calId) return;
    const set = hiddenSet();
    if (shown) set.delete(String(calId));
    else set.add(String(calId));
    localStorage.setItem(storageKey(), JSON.stringify(Array.from(set)));
    document.dispatchEvent(new CustomEvent("calendars-changed"));
  }

  function setStatus(message, isError) {
    const el = document.getElementById("cal-choice-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  async function fetchCalendars() {
    const token = AUTH.getToken();
    if (!token) throw new Error("Sign in to choose calendars.");
    const items = [];
    let pageToken = "";
    do {
      const join = pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : "";
      const res = await fetch(
        "https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250" + join,
        { headers: { Authorization: "Bearer " + token } }
      );
      if (res.status === 401) {
        const err = new Error("Google sign-in expired. Sign in again.");
        err.code = 401;
        throw err;
      }
      if (!res.ok) {
        let message = "Could not list Google calendars.";
        try {
          const body = await res.json();
          if (body.error && body.error.message) message = body.error.message;
        } catch (err) { /* keep the short message */ }
        const error = new Error(message);
        error.code = res.status;
        throw error;
      }
      const body = await res.json();
      (body.items || []).forEach(function (item) { items.push(item); });
      pageToken = body.nextPageToken || "";
    } while (pageToken);
    items.sort(function (a, b) {
      if (a.primary && !b.primary) return -1;
      if (b.primary && !a.primary) return 1;
      return String(a.summary || a.id).localeCompare(String(b.summary || b.id));
    });
    return items;
  }

  function render() {
    const list = document.getElementById("cal-choice-list");
    if (!list) return;
    list.replaceChildren();
    calendars.forEach(function (cal) {
      const li = document.createElement("li");
      li.className = "choice-row";
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = cal.backgroundColor || "#e7b089";
      const body = document.createElement("div");
      body.className = "grow";
      const title = document.createElement("div");
      title.className = "item-title";
      title.textContent = cal.summary || cal.id;
      const meta = document.createElement("div");
      meta.className = "item-meta";
      const bits = [];
      if (cal.primary) bits.push("Primary");
      if (cal.id && cal.summary && cal.id !== cal.summary) bits.push(cal.id);
      meta.textContent = bits.join(" · ");
      body.append(title);
      if (meta.textContent) body.append(meta);
      const label = document.createElement("label");
      label.className = "check";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = isShown(cal.id);
      box.setAttribute("aria-label", "Show " + (cal.summary || cal.id));
      box.addEventListener("change", function () {
        setShown(cal.id, box.checked);
      });
      const caption = document.createElement("span");
      caption.textContent = "Show";
      label.append(box, caption);
      li.append(swatch, body, label);
      list.append(li);
    });
  }

  async function paint() {
    const list = document.getElementById("cal-choice-list");
    if (!list || painting) return;
    if (!email()) {
      calendars = [];
      list.replaceChildren();
      setStatus("Sign in to choose calendars.");
      return;
    }
    painting = true;
    setStatus("Loading calendars…");
    try {
      calendars = await fetchCalendars();
      render();
      setStatus(calendars.length ? "" : "No Google calendars on this account.");
    } catch (err) {
      calendars = [];
      list.replaceChildren();
      setStatus(err.message || "Could not list Google calendars.", true);
      if (err.code === 401) document.dispatchEvent(new CustomEvent("auth-expired"));
    } finally {
      painting = false;
    }
  }

  function clear() {
    calendars = [];
    const list = document.getElementById("cal-choice-list");
    if (list) list.replaceChildren();
    setStatus("");
  }

  function bind() {}

  return {
    bind: bind,
    paint: paint,
    clear: clear,
    isShown: isShown
  };
})();
