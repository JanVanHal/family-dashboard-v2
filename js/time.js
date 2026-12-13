/* Household wall clock, Monday weeks, and Brussels labels for shifts.
   The household timezone comes from Settings. Default is Asia/Bangkok.
   Amsterdam is Europe/Amsterdam and follows daylight saving. */
const TIME = (function () {
  const BRUSSELS = "Europe/Brussels";
  const AMSTERDAM = "Europe/Amsterdam";

  function zone() {
    try {
      if (typeof PLACE !== "undefined" && PLACE.timezone) {
        const value = PLACE.timezone();
        if (value) return value;
      }
    } catch (err) {
      /* keep the default */
    }
    return "Asia/Bangkok";
  }

  function zoneLabel() {
    if (typeof PLACE !== "undefined" && PLACE.zoneLabel) return PLACE.zoneLabel();
    const bits = zone().split("/");
    return (bits[bits.length - 1] || zone()).replace(/_/g, " ");
  }
  const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  function parts(date, timeZone) {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone,
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    const bag = { year: "1970", month: "01", day: "01", hour: "00", minute: "00", second: "00", weekday: "Mon" };
    fmt.formatToParts(date).forEach(function (p) {
      if (p.type !== "literal") bag[p.type] = p.value;
    });
    let hour = Number(bag.hour);
    let day = Number(bag.day);
    let month = Number(bag.month);
    let year = Number(bag.year);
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
      second: Number(bag.second),
      weekday: bag.weekday
    };
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function isoFromParts(p) {
    return p.year + "-" + pad(p.month) + "-" + pad(p.day);
  }

  function isoFromUtcDate(d) {
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function utcDate(iso) {
    const bits = iso.split("-").map(Number);
    return new Date(Date.UTC(bits[0], bits[1] - 1, bits[2]));
  }

  function todayIso(now) {
    return isoFromParts(parts(now || new Date(), zone()));
  }

  function addDays(iso, n) {
    const d = utcDate(iso);
    d.setUTCDate(d.getUTCDate() + n);
    return isoFromUtcDate(d);
  }

  function weekdayIndex(iso) {
    const js = utcDate(iso).getUTCDay();
    return js === 0 ? 6 : js - 1;
  }

  function startOfWeek(iso) {
    return addDays(iso, -weekdayIndex(iso));
  }

  function startOfMonth(iso) {
    return iso.slice(0, 8) + "01";
  }

  function daysInMonth(iso) {
    const bits = iso.split("-").map(Number);
    return new Date(Date.UTC(bits[0], bits[1], 0)).getUTCDate();
  }

  function weekDates(anchorIso) {
    const start = startOfWeek(anchorIso);
    const days = [];
    for (let i = 0; i < 7; i += 1) days.push(addDays(start, i));
    return days;
  }

  function monthCells(anchorIso) {
    const start = startOfMonth(anchorIso);
    const gridStart = startOfWeek(start);
    const count = daysInMonth(anchorIso);
    const month = anchorIso.slice(0, 7);
    const cells = [];
    for (let i = 0; i < 42; i += 1) {
      const iso = addDays(gridStart, i);
      cells.push({ iso: iso, inMonth: iso.slice(0, 7) === month });
    }
    return cells;
  }

  function face(now, timeZone) {
    const when = now || new Date();
    const p = parts(when, timeZone);
    const long = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(when);
    return {
      time: pad(p.hour) + ":" + pad(p.minute) + ":" + pad(p.second),
      date: long,
      iso: isoFromParts(p)
    };
  }

  function clock(now) {
    return face(now, zone());
  }

  function clocks(now) {
    const when = now || new Date();
    const extras = typeof PLACE !== "undefined" && PLACE.extraZones ? PLACE.extraZones() : [AMSTERDAM];
    const secondaryZone = extras.length ? extras[0] : "";
    return {
      local: face(when, zone()),
      secondaryZone: secondaryZone,
      secondary: secondaryZone ? face(when, secondaryZone) : null,
      amsterdam: face(when, secondaryZone || AMSTERDAM)
    };
  }

  function dayLabel(iso) {
    const d = utcDate(iso);
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short"
    }).format(d);
  }

  function monthTitle(iso) {
    const d = utcDate(startOfMonth(iso));
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      month: "long",
      year: "numeric"
    }).format(d);
  }

  function weekTitle(anchorIso) {
    const days = weekDates(anchorIso);
    return dayLabel(days[0]) + " – " + dayLabel(days[6]);
  }

  function wallToDate(iso, hm, timeZone) {
    const bits = iso.split("-").map(Number);
    const hmBits = (hm || "00:00").split(":").map(Number);
    const desired = Date.UTC(bits[0], bits[1] - 1, bits[2], hmBits[0], hmBits[1], 0);
    let utc = desired;
    for (let i = 0; i < 2; i += 1) {
      const got = parts(new Date(utc), timeZone);
      const gotUtc = Date.UTC(got.year, got.month - 1, got.day, got.hour, got.minute, 0);
      utc += desired - gotUtc;
    }
    return new Date(utc);
  }

  function hmInZone(date, timeZone) {
    const p = parts(date, timeZone);
    return pad(p.hour) + ":" + pad(p.minute);
  }

  function brusselsLabel(iso, hm) {
    const here = zone();
    const instant = wallToDate(iso, hm, here);
    const home = parts(instant, here);
    const bru = parts(instant, BRUSSELS);
    let label = pad(bru.hour) + ":" + pad(bru.minute);
    const homeIso = isoFromParts(home);
    const bruIso = isoFromParts(bru);
    if (bruIso !== homeIso) label += " (" + dayLabel(bruIso) + ")";
    return label;
  }

  function minutes(hm) {
    const bits = (hm || "00:00").split(":").map(Number);
    return bits[0] * 60 + bits[1];
  }

  const MONTHS = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
  };

  function isoFromYmd(year, month, day) {
    if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return "";
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return "";
    return year + "-" + pad(month) + "-" + pad(day);
  }

  /* Google Sheets date serials count from 1899-12-30. The integer is the
     civil date, not a UTC instant, so it must not be formatted in a timezone. */
  function serialToIso(serial) {
    if (!Number.isFinite(serial)) return "";
    const whole = Math.floor(serial + 1e-9);
    if (whole < 20000 || whole > 80000) return "";
    const utc = new Date(Date.UTC(1899, 11, 30) + whole * 86400000);
    return isoFromYmd(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
  }

  function fractionToHm(serial) {
    if (!Number.isFinite(serial)) return "";
    const frac = serial - Math.floor(serial);
    if (frac <= 0) return "";
    const total = Math.round(frac * 1440) % 1440;
    return pad(Math.floor(total / 60)) + ":" + pad(total % 60);
  }

  function sheetDay(value) {
    if (typeof value === "number") return serialToIso(value);
    const text = String(value == null ? "" : value).trim();
    if (!text) return "";
    if (/^\d+(\.\d+)?$/.test(text)) return serialToIso(Number(text));
    let match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
    if (match) return isoFromYmd(Number(match[1]), Number(match[2]), Number(match[3]));
    match = text.match(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})(?:\s.*)?$/);
    if (match) return isoFromYmd(Number(match[1]), Number(match[2]), Number(match[3]));
    match = text.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?:\s.*)?$/);
    if (match) {
      const first = Number(match[1]);
      const second = Number(match[2]);
      const year = Number(match[3]);
      if (first > 12 && second <= 12) return isoFromYmd(year, second, first);
      if (second > 12 && first <= 12) return isoFromYmd(year, first, second);
      return isoFromYmd(year, second, first);
    }
    match = text.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
    if (match && MONTHS[match[2].slice(0, 3).toLowerCase()]) {
      return isoFromYmd(Number(match[3]), MONTHS[match[2].slice(0, 3).toLowerCase()], Number(match[1]));
    }
    match = text.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/);
    if (match && MONTHS[match[1].slice(0, 3).toLowerCase()]) {
      return isoFromYmd(Number(match[3]), MONTHS[match[1].slice(0, 3).toLowerCase()], Number(match[2]));
    }
    return "";
  }

  function sheetClock(value) {
    if (typeof value === "number" && Number.isFinite(value)) return fractionToHm(value);
    const text = String(value == null ? "" : value).trim();
    if (!text) return "";
    if (/^\d+\.\d+$/.test(text)) return fractionToHm(Number(text));
    let match = text.match(/(?:T|\s)(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
    if (!match) match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!match) return "";
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const ampm = (match[3] || "").toUpperCase();
    if (ampm === "PM" && hour < 12) hour += 12;
    if (ampm === "AM" && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return "";
    return pad(hour) + ":" + pad(minute);
  }

  function sheetDateTime(dateValue, timeValue) {
    const date = sheetDay(dateValue);
    const fromColumn = sheetClock(timeValue);
    const fromDate = fromColumn ? "" : sheetClock(dateValue);
    return { date: date, time: fromColumn || fromDate };
  }

  function shiftEndIso(iso, start, end) {
    if (minutes(end) < minutes(start)) return addDays(iso, 1);
    return iso;
  }

  function convertWallTime(isoDate, hhmm, sourceZone, targetZoneOverride) {
    if (!isoDate || !hhmm || !sourceZone || sourceZone === "local") {
      return { date: isoDate, time: hhmm };
    }
    const tgt = targetZoneOverride || zone();
    if (sourceZone === tgt) return { date: isoDate, time: hhmm };
    const dBits = isoDate.split("-").map(Number);
    const tBits = hhmm.split(":").map(Number);
    if (dBits.length !== 3 || tBits.length < 2) return { date: isoDate, time: hhmm };
    let guess = Date.UTC(dBits[0], dBits[1] - 1, dBits[2], tBits[0], tBits[1], 0);
    const wanted = guess;
    for (let i = 0; i < 2; i += 1) {
      const p = parts(new Date(guess), sourceZone);
      const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
      const diff = wanted - shown;
      if (diff === 0) break;
      guess += diff;
    }
    const out = parts(new Date(guess), tgt);
    return {
      date: isoFromParts(out),
      time: pad(out.hour) + ":" + pad(out.minute)
    };
  }

  return {
    get BANGKOK() { return zone(); },
    BRUSSELS: BRUSSELS,
    AMSTERDAM: AMSTERDAM,
    zone: zone,
    zoneLabel: zoneLabel,
    WEEKDAYS: WEEKDAYS,
    todayIso: todayIso,
    addDays: addDays,
    weekdayIndex: weekdayIndex,
    startOfWeek: startOfWeek,
    weekDates: weekDates,
    monthCells: monthCells,
    clock: clock,
    clocks: clocks,
    sheetDay: sheetDay,
    sheetClock: sheetClock,
    sheetDateTime: sheetDateTime,
    dayLabel: dayLabel,
    monthTitle: monthTitle,
    weekTitle: weekTitle,
    brusselsLabel: brusselsLabel,
    hmInZone: hmInZone,
    minutes: minutes,
    shiftEndIso: shiftEndIso,
    wallToDate: wallToDate,
    convertWallTime: convertWallTime,
    face: face
  };
})();
