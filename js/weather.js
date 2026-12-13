/* Weather from Open-Meteo for the place in Settings. No key. Works before sign-in. */
const WEATHER = (function () {
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    partly: '<circle cx="7.5" cy="8" r="2.3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7.5 3.4v1.4M7.5 11.2v1.3M3.2 8h1.4M10.4 8h1.3M4.6 5.1l1 1M10.4 10.9l1 1M10.4 5.1l-1 1M4.6 10.9l-1 1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 17.2h8.2a3.2 3.2 0 0 0 .2-6.4 4.3 4.3 0 0 0-8.1-.5 3 3 0 0 0-.3 6.9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    cloud: '<path d="M7 17.5h10.2a4 4 0 0 0 .3-8 5.4 5.4 0 0 0-10.4-1.3A3.6 3.6 0 0 0 7 17.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    fog: '<path d="M7.2 13.2h9.6a3.4 3.4 0 0 0 .3-6.8 4.6 4.6 0 0 0-8.8-1A3 3 0 0 0 7.2 13.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M4.5 16.4h15M6.5 19.3h11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    drizzle: '<path d="M7 14.2h10a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.6-1.1A3.3 3.3 0 0 0 7 14.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 17.2v1.5M12 17.2v1.5M16 17.2v1.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    rain: '<path d="M7 13.4h10a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.6-1.1A3.3 3.3 0 0 0 7 13.4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 16.2l-1 3.2M12 16.2l-1 3.2M16 16.2l-1 3.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    thunder: '<path d="M7 12.6h9.4a3.4 3.4 0 0 0 .3-6.8 4.7 4.7 0 0 0-9-1A3.1 3.1 0 0 0 7 12.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12.6 12.2l-2.4 3.4h2.2L11 19l3.4-4.2h-2.1l1.3-2.6z" fill="currentColor"/>',
    snow: '<path d="M7 13.2h10a3.6 3.6 0 0 0 .3-7.2 5 5 0 0 0-9.6-1.1A3.3 3.3 0 0 0 7 13.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 16.6v2.4M6.8 17.8h2.4M12 16.6v2.4M10.8 17.8h2.4M16 16.6v2.4M14.8 17.8h2.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    night: '<path d="M15.2 3.4a7.2 7.2 0 1 0 5.2 11.6A6.3 6.3 0 0 1 15.2 3.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'
  };

  const STORE = "family-dashboard-weather";
  let last = null;
  let lastKey = "";
  let errorText = "";
  let lastFetch = 0;
  let started = false;

  function readStore() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || !saved.key || !saved.data) return null;
      return saved;
    } catch (err) {
      return null;
    }
  }

  function writeStore(key, data) {
    try {
      localStorage.setItem(STORE, JSON.stringify({ key: key, data: data }));
    } catch (err) {
      /* private mode or a full disk */
    }
  }

  function placeName() {
    return (typeof PLACE !== "undefined" && PLACE.spot) ? PLACE.spot().name : "Chiang Rai";
  }

  function spotKey() {
    if (typeof PLACE === "undefined" || !PLACE.spot) return "default";
    const spot = PLACE.spot();
    return spot.latitude + "," + spot.longitude + "," + PLACE.timezone();
  }

  function forecastUrl() {
    const spot = PLACE.spot();
    const params = new URLSearchParams({
      latitude: String(spot.latitude),
      longitude: String(spot.longitude),
      current: "temperature_2m,weather_code,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      timezone: PLACE.timezone(),
      forecast_days: "4"
    });
    return "https://api.open-meteo.com/v1/forecast?" + params.toString();
  }

  function iconKind(code, isDay) {
    const n = Number(code);
    const night = Number(isDay) === 0;
    if (n === 0) return night ? "night" : "sun";
    if (n === 1) return night ? "night" : "sun";
    if (n === 2) return "partly";
    if (n === 3) return "cloud";
    if (n === 45 || n === 48) return "fog";
    if (n === 51 || n === 53 || n === 55 || n === 56 || n === 57) return "drizzle";
    if (n === 61 || n === 63 || n === 65 || n === 66 || n === 67) return "rain";
    if (n === 80 || n === 81 || n === 82) return "rain";
    if (n === 71 || n === 73 || n === 75 || n === 77 || n === 85 || n === 86) return "snow";
    if (n === 95 || n === 96 || n === 99) return "thunder";
    return "cloud";
  }

  function weatherIcon(kind) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "wx-icon wx-" + kind);
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[kind] || ICONS.cloud;
    return svg;
  }

  function describe(code) {
    const n = Number(code);
    if (n === 0) return "Clear";
    if (n === 1) return "Mostly clear";
    if (n === 2) return "Partly cloudy";
    if (n === 3) return "Overcast";
    if (n === 45 || n === 48) return "Fog";
    if (n === 51 || n === 53 || n === 55 || n === 56 || n === 57) return "Drizzle";
    if (n === 61) return "Light rain";
    if (n === 63) return "Rain";
    if (n === 65) return "Heavy rain";
    if (n === 66 || n === 67) return "Freezing rain";
    if (n === 71 || n === 73 || n === 75 || n === 77) return "Snow";
    if (n === 80) return "Light showers";
    if (n === 81) return "Showers";
    if (n === 82) return "Heavy showers";
    if (n === 85 || n === 86) return "Snow showers";
    if (n === 95 || n === 96 || n === 99) return "Thunderstorm";
    return "Weather";
  }

  function degrees(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "–";
    return Math.round(n) + "°";
  }

  function dayName(iso) {
    const bits = String(iso || "").split("-").map(Number);
    if (bits.length < 3 || !bits[0]) return "";
    const date = new Date(Date.UTC(bits[0], bits[1] - 1, bits[2]));
    return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" }).format(date);
  }

  function fillSlot(slot) {
    slot.replaceChildren();
    const name = placeName();
    if (!last) {
      const note = document.createElement("p");
      note.className = errorText ? "error" : "muted";
      note.textContent = errorText || "Loading weather for " + name + "…";
      slot.append(note);
      return;
    }
    const current = last.current || {};
    const kicker = document.createElement("p");
    kicker.className = "kicker";
    kicker.textContent = name;
    const temp = document.createElement("p");
    temp.className = "weather-temp";
    temp.textContent = degrees(current.temperature_2m);
    const now = document.createElement("div");
    now.className = "weather-now";
    now.append(weatherIcon(iconKind(current.weather_code, current.is_day)), temp);
    const sky = document.createElement("p");
    sky.textContent = describe(current.weather_code);
    const daily = last.daily || {};
    const pills = document.createElement("div");
    pills.className = "weather-pills";
    const hi = (daily.temperature_2m_max || [])[0];
    const lo = (daily.temperature_2m_min || [])[0];
    if (Number.isFinite(Number(hi)) && Number.isFinite(Number(lo))) {
      const rangePill = document.createElement("span");
      rangePill.className = "wx-pill";
      rangePill.textContent = "H " + degrees(hi) + " · L " + degrees(lo);
      pills.append(rangePill);
    }
    const rainProb = (daily.precipitation_probability_max || [])[0];
    if (Number.isFinite(Number(rainProb))) {
      const rainPill = document.createElement("span");
      rainPill.className = "wx-pill";
      rainPill.textContent = "Rain " + Math.round(Number(rainProb)) + "%";
      pills.append(rainPill);
    }
    const forecast = document.createElement("div");
    forecast.className = "forecast";
    const dates = daily.time || [];
    const today = TIME.todayIso();
    dates.forEach(function (iso, index) {
      const day = document.createElement("div");
      day.className = "forecast-day";
      const label = document.createElement("div");
      label.className = "item-title";
      label.textContent = iso === today ? "Today" : dayName(iso);
      const code = (daily.weather_code || [])[index];
      const range = document.createElement("div");
      range.textContent = degrees((daily.temperature_2m_max || [])[index]) + " / " + degrees((daily.temperature_2m_min || [])[index]);
      const word = document.createElement("div");
      word.className = "item-meta";
      word.textContent = describe(code);
      day.append(label, weatherIcon(iconKind(code, 1)), range, word);
      forecast.append(day);
    });
    const source = document.createElement("p");
    source.className = "muted";
    source.textContent = "Open-Meteo";
    slot.append(kicker, now, sky, pills, forecast, source);
    if (errorText) {
      const note = document.createElement("p");
      note.className = "muted";
      note.textContent = errorText;
      slot.append(note);
    }
  }

  function paint() {
    const slots = document.querySelectorAll(".weather-slot");
    for (let i = 0; i < slots.length; i += 1) fillSlot(slots[i]);
  }

  async function refresh(force) {
    const key = spotKey();
    if (key !== lastKey) {
      last = null;
      lastKey = key;
      lastFetch = 0;
      errorText = "";
      paint();
    }
    const now = Date.now();
    if (!force && now - lastFetch < 60 * 1000) return;
    lastFetch = now;
    const name = placeName();
    try {
      const res = await fetch(forecastUrl(), { cache: "no-store" });
      if (!res.ok) throw new Error("Weather for " + name + " did not load.");
      const data = await res.json();
      if (spotKey() !== key) return;
      if (!data.current) throw new Error("Weather for " + name + " did not load.");
      last = data;
      errorText = "";
      writeStore(key, data);
    } catch (err) {
      if (spotKey() !== key) return;
      errorText = "Weather for " + name + " did not load.";
    }
    paint();
  }

  function start() {
    if (started) return;
    started = true;
    const saved = readStore();
    const key = spotKey();
    if (saved && saved.key === key && saved.data && saved.data.current) {
      last = saved.data;
      lastKey = key;
      errorText = "";
      paint();
    }
    refresh(true);
    setInterval(function () { refresh(false); }, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") refresh(false);
    });
    document.addEventListener("place-changed", function (event) {
      if (event.detail && event.detail.weather === false) return;
      refresh(true);
    });
  }

  return { start: start };
})();
