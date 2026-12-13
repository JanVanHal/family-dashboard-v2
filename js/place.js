/* Weather place, timezone, and currency. Saved in this browser only.
   Does not read or write the Google Client ID or Sheet ID. */
const PLACE = (function () {
  const KEY = "family-dashboard-place";
  const CURRENCIES = ["THB", "EUR", "USD"];
  const DEFAULTS = {
    name: "Chiang Rai",
    latitude: 19.9105,
    longitude: 99.8406,
    timezone: "Asia/Bangkok",
    currency: "THB",
    extraZones: ["Europe/Amsterdam"]
  };
  const ZONE_CODES = {
    "Asia/Bangkok": "BKK",
    "Europe/Amsterdam": "AMS",
    "Europe/Brussels": "BRU",
    "Europe/London": "LON",
    "Europe/Paris": "PAR",
    "Europe/Berlin": "BER",
    "America/New_York": "NYC",
    "America/Chicago": "CHI",
    "America/Denver": "DEN",
    "America/Los_Angeles": "LAX",
    "Asia/Singapore": "SIN",
    "Asia/Tokyo": "TYO",
    "Australia/Sydney": "SYD",
    "UTC": "UTC"
  };
  const FALLBACK_ZONES = [
    "UTC",
    "Europe/Brussels",
    "Europe/London",
    "Europe/Paris",
    "Europe/Berlin",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "Asia/Bangkok",
    "Asia/Singapore",
    "Asia/Tokyo",
    "Australia/Sydney"
  ];

  let state = sanitise(readStored() || DEFAULTS);

  function readStored() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function isZone(value) {
    if (!value || String(value).length > 80) return false;
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone: value }).format(new Date());
      return true;
    } catch (err) {
      return false;
    }
  }

  function sanitise(src) {
    const data = src || {};
    const lat = Number(data.latitude);
    const lon = Number(data.longitude);
    const name = String(data.name || "").trim();
    const timezone = String(data.timezone || "").trim();
    const currency = String(data.currency || "").trim().toUpperCase();
    const spotOk = name && Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lon) && lon >= -180 && lon <= 180;
    const primaryZone = isZone(timezone) ? timezone : DEFAULTS.timezone;
    let extras;
    if (Array.isArray(data.extraZones)) {
      extras = [];
      data.extraZones.forEach(function (z) {
        const clean = String(z || "").trim();
        if (clean && clean !== primaryZone && isZone(clean) && extras.indexOf(clean) === -1) {
          extras.push(clean);
        }
      });
    } else {
      extras = DEFAULTS.extraZones.filter(function (z) { return z !== primaryZone; });
    }
    return {
      name: spotOk ? name : DEFAULTS.name,
      latitude: spotOk ? lat : DEFAULTS.latitude,
      longitude: spotOk ? lon : DEFAULTS.longitude,
      timezone: primaryZone,
      currency: CURRENCIES.indexOf(currency) >= 0 ? currency : DEFAULTS.currency,
      extraZones: extras
    };
  }

  function zoneShort(tz) {
    if (ZONE_CODES[tz]) return ZONE_CODES[tz];
    const parts = String(tz || "").split("/");
    return (parts[parts.length - 1] || String(tz || "")).replace(/_/g, " ");
  }

  function zoneDisplay(tz) {
    const city = (String(tz || "").split("/").pop() || tz).replace(/_/g, " ");
    const code = ZONE_CODES[tz];
    return code ? (code + " — " + city + " (" + tz + ")") : (city + " (" + tz + ")");
  }

  function extraZones() {
    return state.extraZones.slice();
  }

  function allZones() {
    const list = [state.timezone];
    state.extraZones.forEach(function (z) {
      if (list.indexOf(z) === -1) list.push(z);
    });
    return list;
  }

  function zoneOptions() {
    let list = [];
    try {
      if (typeof Intl.supportedValuesOf === "function") list = Intl.supportedValuesOf("timeZone").slice();
    } catch (err) {
      list = [];
    }
    if (!list.length) list = FALLBACK_ZONES.slice();
    if (list.indexOf(state.timezone) < 0) list.unshift(state.timezone);
    return list;
  }

  function zoneLabel() {
    const parts = state.timezone.split("/");
    return (parts[parts.length - 1] || state.timezone).replace(/_/g, " ");
  }

  function spot() {
    return { name: state.name, latitude: state.latitude, longitude: state.longitude };
  }

  function timezone() {
    return state.timezone;
  }

  function currency() {
    return state.currency;
  }

  function formatAmount(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "";
    try {
      return new Intl.NumberFormat("en-GB", { style: "currency", currency: state.currency }).format(amount);
    } catch (err) {
      return state.currency + " " + amount.toFixed(2);
    }
  }

  function setStatus(message, isError) {
    const el = document.getElementById("place-status");
    if (!el) return;
    el.textContent = message || "";
    el.className = isError ? "error" : "muted";
  }

  function paintChrome() {
    const clock = document.getElementById("clock-zone");
    if (clock) clock.textContent = zoneLabel();
    const label = zoneLabel();
    const notes = {
      mail: "Latest 10 messages in this Google account's inbox. Read only. Each one opens in Gmail. The first five lines are shown as plain text. Times are " + label + " time.",
      messages: "Short notes for the family. Newest first. Times are " + label + " time.",
      shift: "Times are " + label + " time.",
      event: label + " time. Leave the time empty for an all-day event."
    };
    document.querySelectorAll("[data-zone-note]").forEach(function (el) {
      const key = el.getAttribute("data-zone-note");
      if (notes[key]) el.textContent = notes[key];
    });
  }

  function paintForm() {
    const current = document.getElementById("place-current");
    if (current) current.textContent = "Weather place: " + state.name + " · " + state.currency;
    const zone = document.getElementById("place-zone");
    if (zone) {
      if (!zone.options.length) {
        zoneOptions().forEach(function (name) {
          const option = document.createElement("option");
          option.value = name;
          option.textContent = name.replace(/_/g, " ");
          zone.append(option);
        });
      }
      if (zone.value !== state.timezone) zone.value = state.timezone;
    }
    const money = document.getElementById("place-currency");
    if (money && money.value !== state.currency) money.value = state.currency;
    paintExtraZones();
  }

  function paintExtraZones() {
    const list = document.getElementById("place-extra-zones");
    const addSelect = document.getElementById("place-extra-add");
    if (addSelect && !addSelect.options.length) {
      zoneOptions().forEach(function (name) {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = zoneDisplay(name);
        addSelect.append(option);
      });
      addSelect.value = "Europe/London";
    }
    if (!list) return;
    list.replaceChildren();
    if (!state.extraZones.length) {
      const empty = document.createElement("li");
      empty.className = "item-meta";
      empty.textContent = "No additional timezones configured.";
      list.append(empty);
      return;
    }
    state.extraZones.forEach(function (tz) {
      const li = document.createElement("li");
      const label = document.createElement("span");
      label.className = "grow";
      label.textContent = zoneDisplay(tz);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn danger";
      btn.textContent = "Remove";
      btn.addEventListener("click", function () { removeExtraZone(tz); });
      li.append(label, btn);
      list.append(li);
    });
  }

  function addExtraZone(tz) {
    const clean = String(tz || "").trim();
    if (!isZone(clean) || clean === state.timezone || state.extraZones.indexOf(clean) !== -1) return;
    persist({
      name: state.name,
      latitude: state.latitude,
      longitude: state.longitude,
      timezone: state.timezone,
      currency: state.currency,
      extraZones: state.extraZones.concat([clean])
    });
    setStatus("Added timezone " + zoneShort(clean) + ".");
  }

  function removeExtraZone(tz) {
    persist({
      name: state.name,
      latitude: state.latitude,
      longitude: state.longitude,
      timezone: state.timezone,
      currency: state.currency,
      extraZones: state.extraZones.filter(function (z) { return z !== tz; })
    });
    setStatus("Removed timezone " + zoneShort(tz) + ".");
  }

  function persist(next) {
    const prev = {
      name: state.name,
      latitude: state.latitude,
      longitude: state.longitude,
      timezone: state.timezone,
      currency: state.currency,
      extraZones: state.extraZones.slice()
    };
    const clean = sanitise(next);
    localStorage.setItem(KEY, JSON.stringify(clean));
    state = clean;
    paintChrome();
    paintForm();
    if (window.SYNC) SYNC.touchField("place");
    const weather = prev.latitude !== clean.latitude || prev.longitude !== clean.longitude || prev.timezone !== clean.timezone;
    const clock = prev.timezone !== clean.timezone || JSON.stringify(prev.extraZones) !== JSON.stringify(clean.extraZones);
    document.dispatchEvent(new CustomEvent("place-changed", {
      detail: { weather: weather, clock: clock }
    }));
  }

  function choose(item) {
    try {
      persist({
        name: item.name,
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: state.timezone,
        currency: state.currency
      });
    } catch (err) {
      setStatus("Could not save in this browser.", true);
      return;
    }
    const results = document.getElementById("place-results");
    if (results) results.replaceChildren();
    const query = document.getElementById("place-query");
    if (query) query.value = state.name;
    setStatus("Saved " + state.name + " on this browser.");
  }

  function resultButton(item) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn place-hit";
    const bits = [item.name, item.admin1, item.country].filter(Boolean);
    button.textContent = bits.join(", ");
    button.addEventListener("click", function () { choose(item); });
    li.append(button);
    return li;
  }

  async function search() {
    const input = document.getElementById("place-query");
    const list = document.getElementById("place-results");
    const query = input ? input.value.trim() : "";
    if (!list) return;
    list.replaceChildren();
    if (query.length < 2) {
      setStatus("Type at least two letters.", true);
      return;
    }
    setStatus("Searching…");
    try {
      const url = "https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(query) + "&count=8&language=en&format=json";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Place search did not load.");
      const data = await res.json();
      const results = (data.results || []).filter(function (item) {
        return item && item.name && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude));
      });
      if (!results.length) {
        setStatus("No places matched that name.");
        return;
      }
      results.forEach(function (item) { list.append(resultButton(item)); });
      setStatus(results.length + " places. Choose one.");
    } catch (err) {
      setStatus("Place search did not load.", true);
    }
  }

  function savePrefs(event) {
    event.preventDefault();
    const zone = document.getElementById("place-zone");
    const money = document.getElementById("place-currency");
    const timezone = zone ? zone.value : "";
    const nextCurrency = money ? money.value : "";
    if (!isZone(timezone) || CURRENCIES.indexOf(nextCurrency) < 0) {
      setStatus("Choose a timezone and a currency.", true);
      return;
    }
    try {
      persist({
        name: state.name,
        latitude: state.latitude,
        longitude: state.longitude,
        timezone: timezone,
        currency: nextCurrency,
        extraZones: state.extraZones
      });
    } catch (err) {
      setStatus("Could not save in this browser.", true);
      return;
    }
    setStatus("Saved on this browser.");
  }

  function bind() {
    paintChrome();
    paintForm();
    const form = document.getElementById("place-form");
    const button = document.getElementById("place-search");
    const query = document.getElementById("place-query");
    if (query) {
      query.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") return;
        event.preventDefault();
        search();
      });
    }
    if (form) form.addEventListener("submit", savePrefs);
    if (button) button.addEventListener("click", function () { search(); });
    const addExtraBtn = document.getElementById("place-extra-add-btn");
    const addExtraSelect = document.getElementById("place-extra-add");
    if (addExtraBtn && addExtraSelect) {
      addExtraBtn.addEventListener("click", function () {
        addExtraZone(addExtraSelect.value);
      });
    }
  }

  paintChrome();

  return {
    bind: bind,
    paintForm: paintForm,
    spot: spot,
    timezone: timezone,
    currency: currency,
    zoneLabel: zoneLabel,
    zoneShort: zoneShort,
    zoneDisplay: zoneDisplay,
    extraZones: extraZones,
    allZones: allZones,
    addExtraZone: addExtraZone,
    removeExtraZone: removeExtraZone,
    formatAmount: formatAmount
  };
})();
