/* RFC 5545 .ics calendar parser (Google Calendar & Microsoft 365) and import modal. */
const ICS_IMPORT = (function () {
  const WIN_ZONES = {
    "UTC": "UTC",
    "GMT Standard Time": "Europe/London",
    "W. Europe Standard Time": "Europe/Berlin",
    "Romance Standard Time": "Europe/Paris",
    "Central European Standard Time": "Europe/Warsaw",
    "Central Europe Standard Time": "Europe/Prague",
    "E. Europe Standard Time": "Europe/Bucharest",
    "FLE Standard Time": "Europe/Helsinki",
    "Eastern Standard Time": "America/New_York",
    "Central Standard Time": "America/Chicago",
    "Mountain Standard Time": "America/Denver",
    "Pacific Standard Time": "America/Los_Angeles",
    "SE Asia Standard Time": "Asia/Bangkok",
    "Singapore Standard Time": "Asia/Singapore",
    "Tokyo Standard Time": "Asia/Tokyo",
    "China Standard Time": "Asia/Shanghai",
    "India Standard Time": "Asia/Kolkata",
    "AUS Eastern Standard Time": "Australia/Sydney"
  };

  const DAY_MAP = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 0 };

  let parsedEvents = [];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function unfoldLines(text) {
    return String(text || "")
      .replace(/^\uFEFF/, "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\n[ \t]/g, "")
      .split("\n");
  }

  function unescapeText(value) {
    return String(value || "").replace(/\\([\\,;nN])/g, function (_, ch) {
      if (ch === "n" || ch === "N") return " ";
      return ch;
    }).trim();
  }

  function parsePropLine(line) {
    const colon = line.indexOf(":");
    if (colon === -1) return null;
    const rawLeft = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const parts = rawLeft.split(";");
    const name = parts[0].trim().toUpperCase();
    const params = {};
    for (let i = 1; i < parts.length; i += 1) {
      const eq = parts[i].indexOf("=");
      if (eq === -1) continue;
      const k = parts[i].slice(0, eq).trim().toUpperCase();
      const v = parts[i].slice(eq + 1).trim().replace(/^"(.*)"$/, "$1");
      params[k] = v;
    }
    return { name: name, params: params, value: value };
  }

  function resolveZone(tzid) {
    if (!tzid) return "";
    const mapped = WIN_ZONES[tzid] || tzid;
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone: mapped });
      return mapped;
    } catch (err) {
      return "";
    }
  }

  function targetZone() {
    if (typeof TIME !== "undefined" && TIME.zone) return TIME.zone();
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  }

  function zoneParts(dateObj, timeZone) {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    const bag = { year: "1970", month: "01", day: "01", hour: "00", minute: "00", second: "00" };
    fmt.formatToParts(dateObj).forEach(function (p) {
      if (p.type !== "literal") bag[p.type] = p.value;
    });
    let hour = Number(bag.hour);
    let year = Number(bag.year);
    let month = Number(bag.month);
    let day = Number(bag.day);
    if (hour === 24) {
      hour = 0;
      const rolled = new Date(Date.UTC(year, month - 1, day));
      rolled.setUTCDate(rolled.getUTCDate() + 1);
      year = rolled.getUTCFullYear();
      month = rolled.getUTCMonth() + 1;
      day = rolled.getUTCDate();
    }
    return {
      year: year,
      month: month,
      day: day,
      hour: hour,
      minute: Number(bag.minute),
      second: Number(bag.second)
    };
  }

  function formatInTargetZone(dateObj) {
    const p = zoneParts(dateObj, targetZone());
    return {
      date: p.year + "-" + pad2(p.month) + "-" + pad2(p.day),
      time: pad2(p.hour) + ":" + pad2(p.minute)
    };
  }

  function zonedWallToUtc(y, m, d, hh, mm, ss, sourceZone) {
    let guess = Date.UTC(y, m - 1, d, hh, mm, ss);
    for (let i = 0; i < 2; i += 1) {
      const p = zoneParts(new Date(guess), sourceZone);
      const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
      const wanted = Date.UTC(y, m - 1, d, hh, mm, ss);
      const diff = wanted - shown;
      if (diff === 0) break;
      guess += diff;
    }
    return new Date(guess);
  }

  function parseDateTime(rawValue, params, fallbackZone) {
    const val = String(rawValue || "").trim();
    const dateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (dateOnly || (params && params.VALUE === "DATE" && val.length >= 8)) {
      const m = val.match(/^(\d{4})(\d{2})(\d{2})/);
      if (!m) return null;
      return {
        date: m[1] + "-" + m[2] + "-" + m[3],
        time: "",
        allDay: true
      };
    }

    const dt = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
    if (!dt) return null;
    const y = Number(dt[1]);
    const mo = Number(dt[2]);
    const d = Number(dt[3]);
    const hh = Number(dt[4]);
    const mm = Number(dt[5]);
    const ss = Number(dt[6] || "0");
    const isUtc = Boolean(dt[7]);

    if (isUtc) {
      const formatted = formatInTargetZone(new Date(Date.UTC(y, mo - 1, d, hh, mm, ss)));
      return { date: formatted.date, time: formatted.time, allDay: false };
    }

    const rawTz = (params && params.TZID) || (fallbackZone && fallbackZone !== "auto" ? fallbackZone : "");
    const sourceZone = resolveZone(rawTz);
    if (sourceZone) {
      const utcDate = zonedWallToUtc(y, mo, d, hh, mm, ss, sourceZone);
      const formatted = formatInTargetZone(utcDate);
      return { date: formatted.date, time: formatted.time, allDay: false };
    }

    return {
      date: dt[1] + "-" + dt[2] + "-" + dt[3],
      time: pad2(hh) + ":" + pad2(mm),
      allDay: false
    };
  }

  function isoToUtcDate(iso) {
    const bits = iso.split("-").map(Number);
    return new Date(Date.UTC(bits[0], bits[1] - 1, bits[2]));
  }

  function utcDateToIso(d) {
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  }

  function parseRrule(raw) {
    const out = {};
    String(raw || "").split(";").forEach(function (part) {
      const eq = part.indexOf("=");
      if (eq === -1) return;
      out[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).trim();
    });
    return out;
  }

  function parseUntilIso(rawUntil) {
    if (!rawUntil) return "";
    const parsed = parseDateTime(rawUntil, {});
    return parsed ? parsed.date : "";
  }

  function expandDates(startIso, rruleRaw, exdates) {
    if (!rruleRaw) return [startIso];
    const rule = parseRrule(rruleRaw);
    const freq = (rule.FREQ || "").toUpperCase();
    if (!freq) return [startIso];

    const interval = Math.max(1, Number(rule.INTERVAL) || 1);
    const count = rule.COUNT ? Math.max(1, Number(rule.COUNT)) : 0;
    const untilIso = parseUntilIso(rule.UNTIL);
    const capDate = isoToUtcDate(startIso);
    capDate.setUTCFullYear(capDate.getUTCFullYear() + 1);
    const maxIso = untilIso && untilIso < utcDateToIso(capDate) ? untilIso : utcDateToIso(capDate);
    const maxOccurrences = count ? Math.min(count, 366) : 366;

    const results = [];
    const excluded = new Set(exdates || []);
    const byDay = rule.BYDAY
      ? rule.BYDAY.split(",").map(function (s) { return DAY_MAP[s.trim().slice(-2).toUpperCase()]; }).filter(function (v) { return v !== undefined; })
      : null;

    if (freq === "WEEKLY" && byDay && byDay.length) {
      const startDate = isoToUtcDate(startIso);
      const startDow = startDate.getUTCDay();
      const weekStart = new Date(startDate.getTime());
      const mondayOffset = startDow === 0 ? -6 : 1 - startDow;
      weekStart.setUTCDate(weekStart.getUTCDate() + mondayOffset);

      for (let w = 0; w < 104 && results.length < maxOccurrences; w += interval) {
        for (let offset = 0; offset < 7 && results.length < maxOccurrences; offset += 1) {
          const cur = new Date(weekStart.getTime());
          cur.setUTCDate(weekStart.getUTCDate() + w * 7 + offset);
          const iso = utcDateToIso(cur);
          if (iso < startIso) continue;
          if (iso > maxIso) return results;
          if (byDay.indexOf(cur.getUTCDay()) !== -1 && !excluded.has(iso)) {
            results.push(iso);
          }
        }
      }
      return results.length ? results : [startIso];
    }

    const cur = isoToUtcDate(startIso);
    const origDay = cur.getUTCDate();
    for (let i = 0; i < 400 && results.length < maxOccurrences; i += 1) {
      const iso = utcDateToIso(cur);
      if (iso > maxIso) break;
      if (!excluded.has(iso)) results.push(iso);

      if (freq === "DAILY") {
        cur.setUTCDate(cur.getUTCDate() + interval);
      } else if (freq === "WEEKLY") {
        cur.setUTCDate(cur.getUTCDate() + 7 * interval);
      } else if (freq === "MONTHLY") {
        cur.setUTCMonth(cur.getUTCMonth() + interval, 1);
        const daysInMonth = new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 0)).getUTCDate();
        cur.setUTCDate(Math.min(origDay, daysInMonth));
      } else if (freq === "YEARLY") {
        cur.setUTCFullYear(cur.getUTCFullYear() + interval);
      } else {
        break;
      }
    }
    return results.length ? results : [startIso];
  }

  function parseIcs(text, fallbackZone) {
    const lines = unfoldLines(text);
    const events = [];
    let current = null;
    let inAlarm = false;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line) continue;
      const upper = line.trim().toUpperCase();
      if (upper === "BEGIN:VEVENT") {
        current = { exdates: [] };
        inAlarm = false;
        continue;
      }
      if (upper === "END:VEVENT") {
        if (current && current.dtstart && current.summary) {
          const dates = expandDates(current.dtstart.date, current.rrule, current.exdates);
          dates.forEach(function (dateIso) {
            events.push({
              uid: current.uid || "",
              summary: current.summary,
              date: dateIso,
              time: current.dtstart.time || "",
              location: current.location || "",
              description: current.description || ""
            });
          });
        }
        current = null;
        inAlarm = false;
        continue;
      }
      if (!current) continue;
      if (upper === "BEGIN:VALARM") { inAlarm = true; continue; }
      if (upper === "END:VALARM") { inAlarm = false; continue; }
      if (inAlarm) continue;

      const prop = parsePropLine(line);
      if (!prop) continue;

      if (prop.name === "SUMMARY") current.summary = unescapeText(prop.value);
      else if (prop.name === "UID") current.uid = String(prop.value || "").trim();
      else if (prop.name === "LOCATION") current.location = unescapeText(prop.value);
      else if (prop.name === "DESCRIPTION") current.description = unescapeText(prop.value);
      else if (prop.name === "RRULE") current.rrule = prop.value.trim();
      else if (prop.name === "DTSTART") current.dtstart = parseDateTime(prop.value, prop.params, fallbackZone);
      else if (prop.name === "EXDATE") {
        prop.value.split(",").forEach(function (v) {
          const ex = parseDateTime(v.trim(), prop.params, fallbackZone);
          if (ex) current.exdates.push(ex.date);
        });
      }
    }

    return events;
  }

  function buildDrafts(events, label, memberId, colour, importId) {
    const prefix = String(label || "").trim();
    return (events || []).map(function (ev) {
      const rawTitle = prefix ? prefix + " · " + ev.summary : ev.summary;
      return {
        title: rawTitle.slice(0, 120),
        date: ev.date,
        time: ev.time || "",
        memberId: memberId,
        colour: colour,
        uid: ev.uid || "",
        importId: importId || ""
      };
    });
  }

  function setError(msg) {
    const el = document.getElementById("ics-error");
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || "";
  }

  function updatePreview() {
    const preview = document.getElementById("ics-preview");
    const submit = document.getElementById("ics-submit");
    if (!preview || !submit) return;
    if (!parsedEvents.length) {
      preview.hidden = true;
      preview.textContent = "";
      submit.disabled = true;
      return;
    }
    const labelInput = document.getElementById("ics-label");
    const whoSelect = document.getElementById("ics-who");
    const colourInput = document.getElementById("ics-colour");
    const drafts = buildDrafts(
      parsedEvents,
      labelInput ? labelInput.value : "",
      whoSelect ? whoSelect.value : "",
      colourInput ? colourInput.value : "#3b82f6"
    );
    const dupes = window.EVENTS && EVENTS.countDuplicates ? EVENTS.countDuplicates(drafts) : 0;
    const fresh = drafts.length - dupes;
    let summary = "Found " + drafts.length + " event" + (drafts.length === 1 ? "" : "s");
    if (dupes > 0) summary += " (" + fresh + " new, " + dupes + " already on calendar)";
    summary += ".";
    const sample = drafts.slice(0, 3).map(function (d) { return d.date + " " + d.title; }).join(" · ");
    preview.textContent = summary + (sample ? " Sample: " + sample : "");
    preview.hidden = false;
    submit.disabled = false;
  }

  function fillPeople() {
    const select = document.getElementById("ics-who");
    if (!select) return;
    const prev = select.value;
    select.replaceChildren();
    const list = typeof MEMBERS !== "undefined" ? MEMBERS.list() : [];
    const anyone = document.createElement("option");
    anyone.value = "";
    anyone.textContent = "Anyone";
    select.append(anyone);
    list.forEach(function (member) {
      const opt = document.createElement("option");
      opt.value = member.id;
      opt.textContent = MEMBERS.named(member);
      select.append(opt);
    });
    if (prev && list.some(function (m) { return m.id === prev; })) {
      select.value = prev;
    } else if (list[0]) {
      select.value = list[0].id;
    } else {
      select.value = "";
    }
    const colourInput = document.getElementById("ics-colour");
    const picked = list.find(function (m) { return m.id === select.value; });
    if (colourInput && picked && picked.colour && !colourInput.dataset.touched) {
      colourInput.value = picked.colour;
    }
  }

  function fillTimezones() {
    const select = document.getElementById("ics-tz");
    if (!select) return;
    const prev = select.value;
    const extras = typeof PLACE !== "undefined" && PLACE.extraZones ? PLACE.extraZones() : ["Europe/Amsterdam"];
    const primary = typeof PLACE !== "undefined" && PLACE.timezone ? PLACE.timezone() : "Asia/Bangkok";
    const list = extras.concat([primary]).filter(function (z, i, arr) { return z && arr.indexOf(z) === i; });
    select.replaceChildren();
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "Auto (from .ics / dashboard local)";
    select.append(autoOpt);
    list.forEach(function (z) {
      const opt = document.createElement("option");
      opt.value = z;
      opt.textContent = typeof PLACE !== "undefined" && PLACE.zoneDisplay ? PLACE.zoneDisplay(z) : z;
      select.append(opt);
    });
    if (prev && Array.prototype.some.call(select.options, function (o) { return o.value === prev; })) {
      select.value = prev;
    } else {
      select.value = "auto";
    }
  }

  function open() {
    const dialog = document.getElementById("ics-dialog");
    if (!dialog) return;
    parsedEvents = [];
    setError("");
    fillPeople();
    fillTimezones();
    const fileInput = document.getElementById("ics-file");
    if (fileInput) fileInput.value = "";
    updatePreview();
    dialog.showModal();
  }

  function readAndParse(file) {
    if (!file) {
      parsedEvents = [];
      updatePreview();
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        setError("");
        const tzSelect = document.getElementById("ics-tz");
        const fallbackZone = tzSelect ? tzSelect.value : "auto";
        parsedEvents = parseIcs(String(reader.result || ""), fallbackZone);
        if (!parsedEvents.length) {
          setError("No events found in this .ics file.");
        }
        updatePreview();
      } catch (err) {
        parsedEvents = [];
        setError((err && err.message) || "Could not parse .ics file.");
        updatePreview();
      }
    };
    reader.readAsText(file);
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!parsedEvents.length) {
      setError("Choose a valid .ics file first.");
      return;
    }
    const labelInput = document.getElementById("ics-label");
    const whoSelect = document.getElementById("ics-who");
    const colourInput = document.getElementById("ics-colour");
    const tzSelect = document.getElementById("ics-tz");
    const fileInput = document.getElementById("ics-file");
    const memberId = whoSelect ? whoSelect.value : "";
    const importId = SHEETS.newId();
    const labelText = (labelInput ? labelInput.value.trim() : "") || (fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0].name.replace(/\.ics$/i, "") : "ICS Calendar");
    const drafts = buildDrafts(
      parsedEvents,
      labelInput ? labelInput.value : "",
      memberId,
      colourInput ? colourInput.value : "#3b82f6",
      importId
    );
    const res = await EVENTS.bulkImport(drafts);
    if (res.added > 0 && window.IMPORTS && IMPORTS.record) {
      await IMPORTS.record({
        id: importId,
        name: labelText,
        source: "ics",
        timezone: tzSelect ? tzSelect.value : "auto",
        who: memberId,
        count: res.added
      });
    }
    const dialog = document.getElementById("ics-dialog");
    if (dialog && dialog.open) dialog.close();
    if (typeof UI !== "undefined") {
      const msg = res.added > 0
        ? "Imported " + res.added + " event" + (res.added === 1 ? "" : "s") + (res.skipped ? " (" + res.skipped + " already on calendar)." : ".")
        : "All " + res.skipped + " events were already on the calendar.";
      UI.toast(msg, "success");
    }
    if (typeof CALENDAR !== "undefined" && CALENDAR.refresh) CALENDAR.refresh();
  }

  function bind() {
    const openBtn = document.getElementById("cal-import-ics");
    const cancelBtn = document.getElementById("ics-cancel");
    const form = document.getElementById("ics-form");
    const fileInput = document.getElementById("ics-file");
    const labelInput = document.getElementById("ics-label");
    const whoSelect = document.getElementById("ics-who");
    const colourInput = document.getElementById("ics-colour");
    const tzSelect = document.getElementById("ics-tz");

    if (openBtn) openBtn.addEventListener("click", open);
    if (cancelBtn) {
      cancelBtn.addEventListener("click", function () {
        const dialog = document.getElementById("ics-dialog");
        if (dialog && dialog.open) dialog.close();
      });
    }
    if (fileInput) {
      fileInput.addEventListener("change", function () {
        readAndParse(fileInput.files && fileInput.files[0]);
      });
    }
    if (labelInput) labelInput.addEventListener("input", updatePreview);
    if (tzSelect) {
      tzSelect.addEventListener("change", function () {
        if (fileInput && fileInput.files && fileInput.files[0]) {
          readAndParse(fileInput.files[0]);
        }
      });
    }
    if (whoSelect) {
      whoSelect.addEventListener("change", function () {
        const list = typeof MEMBERS !== "undefined" ? MEMBERS.list() : [];
        const picked = list.find(function (m) { return m.id === whoSelect.value; });
        if (colourInput && picked && picked.colour && !colourInput.dataset.touched) {
          colourInput.value = picked.colour;
        }
        updatePreview();
      });
    }
    document.addEventListener("family-data", fillPeople);
    if (colourInput) {
      colourInput.addEventListener("input", function () {
        colourInput.dataset.touched = "1";
      });
    }
    if (form) form.addEventListener("submit", onSubmit);
  }

  return {
    bind: bind,
    open: open,
    parseIcs: parseIcs,
    buildDrafts: buildDrafts
  };
})();
window.ICS_IMPORT = ICS_IMPORT;
