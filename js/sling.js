/* Sling weekly-grid CSV parser and Calendar import modal. */
const SLING_IMPORT = (function () {
  const MONTHS = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12
  };

  let parsedResult = null;

  function parseCsv(text) {
    const src = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;

    for (let i = 0; i < src.length; i += 1) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') {
            cell += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && src[i + 1] === "\n") i += 1;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function normTime(raw) {
    const m = String(raw || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return "";
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh > 23 || mm > 59) return "";
    return pad2(hh) + ":" + pad2(mm);
  }

  function parseSlingGrid(text, startYear) {
    const rows = parseCsv(text);
    if (!rows.length) throw new Error("CSV file is empty.");
    const header = rows[0].map(function (c) { return String(c || "").trim().toUpperCase(); });
    if (header.indexOf("MONDAY") === -1 || header.indexOf("SUNDAY") === -1) {
      throw new Error("Expected a Sling weekly grid CSV with MONDAY–SUNDAY columns.");
    }

    let year = Number(startYear) || new Date().getFullYear();
    let prevMonth = 0;
    const shifts = [];
    const daysSeen = new Set();

    for (let r = 1; r < rows.length; r += 1) {
      const cols = rows[r];
      for (let c = 0; c < cols.length; c += 1) {
        const rawCell = String(cols[c] || "").replace(/\r\n/g, "\n").trim();
        if (!rawCell) continue;

        const lines = rawCell.split("\n");
        const dateHeader = lines[0].trim();
        const dm = dateHeader.match(/^(\d{1,2})\s+([A-Za-z]+)$/);
        if (!dm) continue;

        const day = Number(dm[1]);
        const month = MONTHS[dm[2].toLowerCase()];
        if (!month || day < 1 || day > 31) continue;

        if (prevMonth && month < prevMonth) {
          year += 1;
        }
        prevMonth = month;

        const iso = year + "-" + pad2(month) + "-" + pad2(day);
        const body = lines.slice(1).join("\n").trim();
        if (!body) continue;

        const blocks = body.split(/\n\s*\n/);
        blocks.forEach(function (block) {
          const bLines = block.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
          if (!bLines.length) return;
          const tm = bLines[0].match(/^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/);
          if (!tm) return;
          const start = normTime(tm[1]);
          const end = normTime(tm[2]);
          if (!start || !end) return;

          const role = bLines[1] || "";
          const assignee = bLines[2] || "";
          daysSeen.add(iso);
          shifts.push({
            date: iso,
            start: start,
            end: end,
            role: role,
            assignee: assignee
          });
        });
      }
    }

    return { shifts: shifts, daysCount: daysSeen.size };
  }

  function buildDrafts(parsed, importName, memberId, colour) {
    const label = String(importName || "").trim() || "Work";
    return parsed.shifts.map(function (shift) {
      const timeRange = shift.start + "–" + shift.end;
      const parts = [label + " (" + timeRange + ")"];
      if (shift.role) parts.push(shift.role);
      const title = parts.join(" · ").slice(0, 120);
      return {
        title: title,
        date: shift.date,
        time: shift.start,
        memberId: memberId,
        colour: colour
      };
    });
  }

  function setError(msg) {
    const el = document.getElementById("sling-error");
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || "";
  }

  function updatePreview() {
    const preview = document.getElementById("sling-preview");
    const submit = document.getElementById("sling-submit");
    if (!preview || !submit) return;
    if (!parsedResult || !parsedResult.shifts.length) {
      preview.hidden = true;
      preview.textContent = "";
      submit.disabled = true;
      return;
    }
    const nameInput = document.getElementById("sling-name");
    const whoSelect = document.getElementById("sling-who");
    const colourInput = document.getElementById("sling-colour");
    const drafts = buildDrafts(
      parsedResult,
      nameInput ? nameInput.value : "Work Jan",
      whoSelect ? whoSelect.value : "",
      colourInput ? colourInput.value : "#3b82f6"
    );
    const dupes = window.EVENTS && EVENTS.countDuplicates ? EVENTS.countDuplicates(drafts) : 0;
    const fresh = drafts.length - dupes;
    let summary = "Found " + parsedResult.shifts.length + " shifts across " + parsedResult.daysCount + " days";
    if (dupes > 0) summary += " (" + fresh + " new, " + dupes + " already on calendar)";
    summary += ".";
    const sample = drafts.slice(0, 3).map(function (d) { return d.date + " " + d.title; }).join(" · ");
    preview.textContent = summary + (sample ? " Sample: " + sample : "");
    preview.hidden = false;
    submit.disabled = fresh <= 0 && drafts.length > 0 ? false : false;
  }

  function fillPeople() {
    const select = document.getElementById("sling-who");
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
    const colourInput = document.getElementById("sling-colour");
    const picked = list.find(function (m) { return m.id === select.value; });
    if (colourInput && picked && picked.colour && !colourInput.dataset.touched) {
      colourInput.value = picked.colour;
    }
  }

  function open() {
    const dialog = document.getElementById("sling-dialog");
    if (!dialog) return;
    parsedResult = null;
    setError("");
    fillPeople();
    const fileInput = document.getElementById("sling-file");
    if (fileInput) fileInput.value = "";
    const yearInput = document.getElementById("sling-year");
    if (yearInput && !yearInput.value) yearInput.value = String(new Date().getFullYear());
    const nameInput = document.getElementById("sling-name");
    if (nameInput && !nameInput.value) nameInput.value = "Work Jan";
    updatePreview();
    dialog.showModal();
  }

  function readAndParse(file) {
    if (!file) {
      parsedResult = null;
      updatePreview();
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        setError("");
        const yearInput = document.getElementById("sling-year");
        const baseYear = yearInput ? Number(yearInput.value) : new Date().getFullYear();
        parsedResult = parseSlingGrid(String(reader.result || ""), baseYear);
        if (!parsedResult.shifts.length) {
          setError("No shifts found in this CSV.");
        }
        updatePreview();
      } catch (err) {
        parsedResult = null;
        setError((err && err.message) || "Could not parse CSV.");
        updatePreview();
      }
    };
    reader.readAsText(file);
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (!parsedResult || !parsedResult.shifts.length) {
      setError("Choose a valid Sling CSV file first.");
      return;
    }
    const nameInput = document.getElementById("sling-name");
    const whoSelect = document.getElementById("sling-who");
    const colourInput = document.getElementById("sling-colour");
    const memberId = whoSelect ? whoSelect.value : "";
    const drafts = buildDrafts(
      parsedResult,
      nameInput ? nameInput.value : "Work Jan",
      memberId,
      colourInput ? colourInput.value : "#3b82f6"
    );
    const res = await EVENTS.bulkImport(drafts);
    const dialog = document.getElementById("sling-dialog");
    if (dialog && dialog.open) dialog.close();
    if (typeof UI !== "undefined") {
      const msg = res.added > 0
        ? "Imported " + res.added + " shift" + (res.added === 1 ? "" : "s") + (res.skipped ? " (" + res.skipped + " already on calendar)." : ".")
        : "All " + res.skipped + " shifts were already on the calendar.";
      UI.toast(msg, "success");
    }
    if (typeof CALENDAR !== "undefined" && CALENDAR.refresh) CALENDAR.refresh();
  }

  function bind() {
    const openBtn = document.getElementById("cal-import-csv");
    const cancelBtn = document.getElementById("sling-cancel");
    const form = document.getElementById("sling-form");
    const fileInput = document.getElementById("sling-file");
    const yearInput = document.getElementById("sling-year");
    const nameInput = document.getElementById("sling-name");
    const whoSelect = document.getElementById("sling-who");
    const colourInput = document.getElementById("sling-colour");

    if (openBtn) openBtn.addEventListener("click", open);
    if (cancelBtn) {
      cancelBtn.addEventListener("click", function () {
        const dialog = document.getElementById("sling-dialog");
        if (dialog && dialog.open) dialog.close();
      });
    }
    if (fileInput) {
      fileInput.addEventListener("change", function () {
        readAndParse(fileInput.files && fileInput.files[0]);
      });
    }
    if (yearInput) {
      yearInput.addEventListener("change", function () {
        if (fileInput && fileInput.files && fileInput.files[0]) {
          readAndParse(fileInput.files[0]);
        }
      });
    }
    if (nameInput) nameInput.addEventListener("input", updatePreview);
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
    parseCsv: parseCsv,
    parseSlingGrid: parseSlingGrid
  };
})();
window.SLING_IMPORT = SLING_IMPORT;
