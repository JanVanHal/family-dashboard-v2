/* Shared shopping list on the "shopping" tab, plus Share PNG card export. */
const SHOPPING = (function () {
  const base = LIST_MODULE.create({
    tab: "shopping",
    form: "shop-form",
    text: "shop-text",
    person: "shop-person",
    list: "shop-list",
    status: "shop-status",
    favs: "shop-favs",
    copyBtn: "shop-copy",
    copyTitle: "Shopping list",
    home: "home-shop",
    badge: "badge-shop",
    empty: "Nothing to buy.",
    more: "more on the Shop page.",
    homeEmpty: "Nothing open."
  });

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const next = current + " " + words[i];
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
    return lines;
  }

  function memberLabel(memberId) {
    if (!memberId || typeof MEMBERS === "undefined") return "";
    const member = MEMBERS.byId(memberId);
    return member ? MEMBERS.named(member) : "";
  }

  function formattedDate() {
    const iso = typeof TIME !== "undefined" && TIME.todayIso ? TIME.todayIso() : new Date().toISOString().slice(0, 10);
    const parts = iso.split("-").map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const label = new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC"
    }).format(d);
    return { iso: iso, label: label };
  }

  function renderPngCanvas() {
    const all = base.getItems();
    const open = all.filter(function (it) { return !it.done; });
    const done = all.filter(function (it) { return it.done; });
    const dateInfo = formattedDate();

    const width = 800;
    const outerPad = 36;
    const cardW = width - outerPad * 2;
    const innerPad = 40;
    const textX = outerPad + innerPad + 44;
    const textMaxW = cardW - innerPad * 2 - 48;
    const lineH = 32;

    const measureCanvas = document.createElement("canvas");
    measureCanvas.width = width;
    measureCanvas.height = 100;
    const mctx = measureCanvas.getContext("2d");
    mctx.font = "500 25px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

    const layoutItems = function (list) {
      return list.map(function (it) {
        const lines = wrapText(mctx, it.text, textMaxW);
        const who = memberLabel(it.memberId);
        const h = Math.max(34, lines.length * lineH) + (who ? 26 : 0) + 18;
        return { item: it, lines: lines, who: who, height: h };
      });
    };

    const openLayout = layoutItems(open);
    const doneLayout = layoutItems(done);

    let bodyH = 0;
    if (!openLayout.length && !doneLayout.length) {
      bodyH = 88;
    } else {
      openLayout.forEach(function (entry) { bodyH += entry.height; });
      if (doneLayout.length) {
        bodyH += (openLayout.length ? 28 : 0) + 42;
        doneLayout.forEach(function (entry) { bodyH += entry.height; });
      }
    }

    const headerH = 128;
    const cardH = headerH + bodyH + innerPad;
    const totalH = outerPad * 2 + cardH;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = totalH;
    const ctx = canvas.getContext("2d");

    // Warm backdrop
    ctx.fillStyle = "#F6F1EA";
    ctx.fillRect(0, 0, width, totalH);

    // Card shadow + surface
    ctx.save();
    ctx.shadowColor = "rgba(42, 34, 28, 0.08)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, outerPad, outerPad, cardW, cardH, 28);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, outerPad, outerPad, cardW, cardH, 28);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#E8DFD3";
    ctx.stroke();

    // Title & date
    const titleX = outerPad + innerPad;
    const titleY = outerPad + 54;
    ctx.fillStyle = "#2A221C";
    ctx.font = "700 36px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText("Shopping List", titleX, titleY);

    ctx.fillStyle = "#7A6D61";
    ctx.font = "500 22px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.fillText(dateInfo.label, titleX, titleY + 34);

    // Count pill badge
    const badgeText = open.length === 1 ? "1 item" : open.length + " items";
    ctx.font = "700 20px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const badgePadX = 18;
    const badgeW = Math.ceil(ctx.measureText(badgeText).width) + badgePadX * 2;
    const badgeH = 38;
    const badgeX = outerPad + cardW - innerPad - badgeW;
    const badgeY = outerPad + 36;
    roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 19);
    ctx.fillStyle = "#F3E3DA";
    ctx.fill();
    ctx.fillStyle = "#9F4A2C";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, badgeX + badgePadX, badgeY + badgeH / 2 + 1);
    ctx.textBaseline = "alphabetic";

    // Header divider
    const divY = outerPad + headerH - 18;
    ctx.beginPath();
    ctx.moveTo(titleX, divY);
    ctx.lineTo(outerPad + cardW - innerPad, divY);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#EFE7DC";
    ctx.stroke();

    let y = outerPad + headerH + 12;

    if (!openLayout.length && !doneLayout.length) {
      ctx.fillStyle = "#8D8074";
      ctx.font = "500 24px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("Nothing on the shopping list.", titleX, y + 28);
      return { canvas: canvas, iso: dateInfo.iso };
    }

    const drawItem = function (entry, muted) {
      const boxX = titleX;
      const boxY = y + 2;
      const boxSize = 26;
      roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 7);
      if (muted) {
        ctx.fillStyle = "#D8CEC2";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(boxX + 6, boxY + 13);
        ctx.lineTo(boxX + 11, boxY + 18);
        ctx.lineTo(boxX + 20, boxY + 8);
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
      } else {
        ctx.fillStyle = "#FFFDFB";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#C46B4A";
        ctx.stroke();
      }

      ctx.font = "500 25px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillStyle = muted ? "#8D8074" : "#2A221C";
      entry.lines.forEach(function (line, idx) {
        const lineY = y + 23 + idx * lineH;
        ctx.fillText(line, textX, lineY);
        if (muted) {
          const w = ctx.measureText(line).width;
          ctx.beginPath();
          ctx.moveTo(textX, lineY - 7);
          ctx.lineTo(textX + w, lineY - 7);
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#8D8074";
          ctx.stroke();
        }
      });

      if (entry.who) {
        ctx.font = "500 19px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillStyle = "#8D8074";
        ctx.fillText(entry.who, textX, y + 23 + entry.lines.length * lineH - 4);
      }

      y += entry.height;
    };

    openLayout.forEach(function (entry) { drawItem(entry, false); });

    if (doneLayout.length) {
      if (openLayout.length) {
        y += 10;
        ctx.beginPath();
        ctx.moveTo(titleX, y);
        ctx.lineTo(outerPad + cardW - innerPad, y);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#EFE7DC";
        ctx.stroke();
        y += 28;
      } else {
        y += 8;
      }
      ctx.fillStyle = "#8D8074";
      ctx.font = "700 19px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.fillText("CHECKED (" + doneLayout.length + ")", titleX, y);
      y += 22;
      doneLayout.forEach(function (entry) { drawItem(entry, true); });
    }

    return { canvas: canvas, iso: dateInfo.iso };
  }

  function renderPngBlob() {
    const rendered = renderPngCanvas();
    return new Promise(function (resolve, reject) {
      rendered.canvas.toBlob(function (blob) {
        if (!blob) {
          reject(new Error("Could not create PNG image."));
          return;
        }
        resolve({ blob: blob, filename: "shopping-list-" + rendered.iso + ".png", width: rendered.canvas.width, height: rendered.canvas.height });
      }, "image/png");
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  let bound = false;
  let sharingPromise = null;

  function setShareButtonsDisabled(disabled) {
    ["shop-share-png", "home-share-shop"].forEach(function (id) {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = Boolean(disabled);
    });
  }

  function sharePng() {
    if (sharingPromise) return sharingPromise;
    setShareButtonsDisabled(true);
    sharingPromise = (async function () {
      try {
        const result = await renderPngBlob();
        const file = typeof File !== "undefined"
          ? new File([result.blob], result.filename, { type: "image/png" })
          : null;
        if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: "Shopping List" });
            return result;
          } catch (err) {
            if (err && err.name === "AbortError") return result;
          }
        }
        downloadBlob(result.blob, result.filename);
        if (typeof UI !== "undefined") UI.toast("Saved " + result.filename, "success");
        return result;
      } catch (err) {
        if (typeof UI !== "undefined") UI.toast((err && err.message) || "Could not export PNG.", "error");
        return null;
      } finally {
        sharingPromise = null;
        setShareButtonsDisabled(false);
      }
    })();
    return sharingPromise;
  }

  function bind() {
    if (bound) return;
    bound = true;
    base.bind();
    const shopBtn = document.getElementById("shop-share-png");
    const homeBtn = document.getElementById("home-share-shop");
    if (shopBtn) {
      shopBtn.addEventListener("click", function (event) {
        event.stopPropagation();
        sharePng();
      });
    }
    if (homeBtn) {
      homeBtn.addEventListener("click", function (event) {
        event.stopPropagation();
        sharePng();
      });
    }
  }

  return Object.assign({}, base, {
    bind: bind,
    renderPngBlob: renderPngBlob,
    sharePng: sharePng
  });
})();
