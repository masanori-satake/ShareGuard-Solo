// ShareGuard-Solo UI: the extension's own DOM only (banner, subtle note,
// guided-move panel, inventory button/panel, diagnostics panel).
// Nothing here reads or
// anchors into the host page's
// own UI; positions are fixed slots owned by this extension.
//
// Slot convention (spec memo): the main notice is a top banner, which does
// not compete with floating buttons. The subtle note and the diagnostics
// panel sit at the bottom-left, away from Replace-Solo's right-edge stack
// (right:16px / bottom:88px, panel top:56px, z-index 2147483000). Our
// z-index band stays below that value.
(function (global) {
  "use strict";

  var Z = 2147482000;
  var BANNER_ID = "shareguard-banner";
  var SUBTLE_ID = "shareguard-subtle";
  var DIAG_ID = "shareguard-diagnostics";
  var MOVE_ID = "shareguard-move-guide";
  var INVENTORY_ID = "shareguard-inventory";
  var INVENTORY_BUTTON_ID = "shareguard-inventory-button";

  // Display copy comes from ShareGuardI18n (i18n.js loads first in
  // the manifest and the fixtures), same as core.js.
  function t(key, subs) {
    var i18n = global.ShareGuardI18n;
    return i18n && typeof i18n.t === "function" ? i18n.t(key, subs) : "";
  }

  function el(doc, tag, text) {
    var node = doc.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }

  function removeById(doc, id) {
    var node = doc.getElementById(id);
    if (node && node.parentNode) node.parentNode.removeChild(node);
  }

  // verdict.action === "banner". Returns the banner element.
  // onMove opens the guided copy panel; the Later button dismisses it.
  // The message may carry a "\n": the remedy sentence is its own
  // block line under the risk fact, so it starts on a fresh line at
  // normal widths instead of trailing a wrapped paragraph (user
  // feedback, 2026-12-07). The bar wraps as a whole — message first,
  // buttons after — so at narrow widths the text keeps the full row
  // and the buttons drop below it, still full-size and tappable,
  // rather than squeezing the text into a column.
  function showBanner(doc, verdict, onMove) {
    removeById(doc, BANNER_ID);
    var bar = el(doc, "div");
    bar.id = BANNER_ID;
    bar.setAttribute("role", "alert");
    bar.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:" +
      Z +
      ";background:#fdf3e7;color:#3d2c00;font:14px/1.5 sans-serif;" +
      "padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px 12px;" +
      "align-items:center;" +
      "border-bottom:2px solid #d97706;box-sizing:border-box;";

    var msg = el(doc, "div");
    msg.style.cssText = "flex:1 1 320px;min-width:0;";
    String(verdict.message || "")
      .split("\n")
      .forEach(function (line) {
        var lineEl = el(doc, "div", line);
        lineEl.style.cssText = "overflow-wrap:anywhere;";
        msg.appendChild(lineEl);
      });

    var buttons = el(doc, "div");
    buttons.style.cssText =
      "display:flex;flex-wrap:wrap;gap:8px;align-items:center;flex:none;";

    // The panel is guidance, not the operation itself, and Loop has
    // no move operation to name: the button says what it opens.
    var moveBtn = el(doc, "button", t("uiCopyProcedure"));
    moveBtn.type = "button";
    moveBtn.style.cssText =
      "background:#d97706;color:#fff;border:0;border-radius:6px;" +
      "padding:8px 14px;cursor:pointer;font:inherit;white-space:nowrap;";
    moveBtn.addEventListener("click", function () {
      if (typeof onMove === "function") onMove(verdict);
    });

    var laterBtn = el(doc, "button", t("uiLater"));
    laterBtn.type = "button";
    laterBtn.style.cssText =
      "background:transparent;color:inherit;border:1px solid #d97706;" +
      "border-radius:6px;padding:8px 14px;cursor:pointer;font:inherit;" +
      "white-space:nowrap;";
    laterBtn.addEventListener("click", function () {
      removeById(doc, BANNER_ID);
    });

    buttons.appendChild(moveBtn);
    buttons.appendChild(laterBtn);
    bar.appendChild(msg);
    bar.appendChild(buttons);
    doc.body.appendChild(bar);
    return bar;
  }

  // verdict.action === "subtle": a small note, bottom-left.
  function showSubtle(doc, verdict) {
    removeById(doc, SUBTLE_ID);
    var note = el(doc, "div", verdict.message);
    note.id = SUBTLE_ID;
    note.style.cssText =
      "position:fixed;left:16px;bottom:16px;z-index:" +
      Z +
      ";max-width:420px;background:#eef2f7;color:#1f2a37;" +
      "font:13px/1.5 sans-serif;padding:8px 12px;border-radius:8px;" +
      "border:1px solid #64748b;box-sizing:border-box;";
    doc.body.appendChild(note);
    return note;
  }

  function moveDestinationLabel(destination) {
    var layer =
      destination.layer === "org"
        ? t("uiDestinationOrg")
        : destination.layer === "personal"
          ? t("uiDestinationPersonal")
          : null;
    return layer
      ? t("uiDestinationWithLayer", [destination.name, layer])
      : destination.name;
  }

  // Guided copy panel: destination choice, the procedure for that
  // destination, and the stamp text with insert/copy buttons. The
  // panel is deliberately non-modal and sits on the right, opposite
  // Loop's page tree, because the procedure's first step is
  // operating that tree's row menu while the guidance stays
  // visible. It never clicks anything in the host page; the one
  // host-page write it can request is inserting the stamp at the
  // top of the page body, delegated to the onInsertStamp handler
  // and reported only when the page itself confirms it. model
  // carries the merged destination list, the initial selection, and
  // the first guide; handlers rebuild the guide on selection
  // change, record the choice as the last used destination, insert
  // the stamp, and open the options page.
  function showMoveGuide(doc, model, handlers) {
    if (!model || !model.guide) return null;
    var callbacks = handlers || {};
    var destinations = Array.isArray(model.destinations)
      ? model.destinations
      : [];
    removeById(doc, MOVE_ID);

    var panel = el(doc, "div");
    panel.id = MOVE_ID;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", model.guide.title);
    panel.setAttribute("aria-modal", "false");
    panel.tabIndex = -1;
    panel.style.cssText =
      "position:fixed;top:76px;right:16px;z-index:" +
      Z +
      ";width:480px;max-width:calc(100vw - 32px);" +
      "max-height:calc(100vh - 92px);overflow:auto;" +
      "background:#fff;color:#1f2a37;font:13px/1.6 sans-serif;" +
      "border:1px solid #d97706;border-radius:10px;" +
      "box-shadow:0 8px 24px rgba(0,0,0,.18);padding:12px 14px;" +
      "box-sizing:border-box;";
    panel.addEventListener("keydown", function (event) {
      if (event.key === "Escape") removeById(doc, MOVE_ID);
    });

    var head = el(doc, "div");
    head.style.cssText =
      "display:flex;gap:12px;align-items:center;margin-bottom:8px;";
    var title = el(doc, "strong", model.guide.title);
    title.style.cssText = "flex:1;font-size:14px;";
    var closeBtn = el(doc, "button", t("uiClose"));
    closeBtn.type = "button";
    closeBtn.style.cssText =
      "background:transparent;color:inherit;border:1px solid #d97706;" +
      "border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit;" +
      "white-space:nowrap;";
    closeBtn.addEventListener("click", function () {
      removeById(doc, MOVE_ID);
    });
    head.appendChild(title);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    if (destinations.length > 0) {
      var destinationLabel = el(doc, "label", t("uiDestinationLabel"));
      destinationLabel.htmlFor = MOVE_ID + "-destination";
      destinationLabel.style.cssText =
        "display:block;font-weight:600;margin-bottom:4px;";
      panel.appendChild(destinationLabel);

      var select = el(doc, "select");
      select.id = MOVE_ID + "-destination";
      select.style.cssText =
        "width:100%;box-sizing:border-box;padding:6px 8px;font:inherit;" +
        "color:inherit;background:#fff;border:1px solid #94a3b8;" +
        "border-radius:6px;";
      var selectedIndex = 0;
      destinations.forEach(function (destination, index) {
        var option = el(doc, "option", moveDestinationLabel(destination));
        option.value = String(index);
        select.appendChild(option);
        if (model.selectedId && destination.id === model.selectedId) {
          selectedIndex = index;
        }
      });
      select.value = String(selectedIndex);
      select.addEventListener("change", function () {
        var destination = destinations[Number(select.value)];
        if (!destination) return;
        if (typeof callbacks.buildGuide === "function") {
          var nextGuide = callbacks.buildGuide(destination);
          if (nextGuide) {
            title.textContent = nextGuide.title;
            panel.setAttribute("aria-label", nextGuide.title);
            renderGuide(nextGuide);
          }
        }
        if (typeof callbacks.onDestinationChange === "function") {
          callbacks.onDestinationChange(destination);
        }
      });
      panel.appendChild(select);
    } else {
      var emptyNote = el(doc, "div", model.guide.destinationNote);
      emptyNote.style.cssText =
        "background:#fdf3e7;border:1px solid #f59e0b;border-radius:8px;" +
        "padding:8px 10px;margin-bottom:8px;";
      panel.appendChild(emptyNote);
      if (model.canOpenOptions) {
        var optionsBtn = el(doc, "button", t("uiOpenOptions"));
        optionsBtn.type = "button";
        optionsBtn.style.cssText =
          "background:#d97706;color:#fff;border:0;border-radius:6px;" +
          "padding:6px 12px;cursor:pointer;font:inherit;" +
          "margin-bottom:8px;";
        optionsBtn.addEventListener("click", function () {
          if (typeof callbacks.onOpenOptions === "function") {
            callbacks.onOpenOptions();
          }
        });
        panel.appendChild(optionsBtn);
      }
    }

    var body = el(doc, "div");
    panel.appendChild(body);

    function renderGuide(guide) {
      body.textContent = "";

      if (guide.destination && guide.destination.url) {
        var destinationLinkRow = el(doc, "div");
        destinationLinkRow.style.cssText = "margin:8px 0 4px;";
        var destinationLink = el(doc, "a", t("uiOpenDestination"));
        destinationLink.href = guide.destination.url;
        destinationLink.target = "_blank";
        destinationLink.rel = "noopener noreferrer";
        destinationLink.style.cssText = "color:#92400e;";
        destinationLinkRow.appendChild(destinationLink);
        body.appendChild(destinationLinkRow);
      }

      var intro = el(doc, "div", guide.intro);
      intro.style.cssText = "margin:8px 0;";
      body.appendChild(intro);

      if (guide.caution) {
        var caution = el(doc, "div", guide.caution);
        caution.style.cssText =
          "background:#fff7ed;border-left:4px solid #d97706;" +
          "padding:8px 10px;margin:8px 0;";
        body.appendChild(caution);
      }

      var stepsTitle = el(doc, "strong", t("uiSteps"));
      stepsTitle.style.cssText = "display:block;margin-top:10px;";
      body.appendChild(stepsTitle);

      var steps = el(doc, "ol");
      steps.style.cssText = "margin:4px 0 8px;padding-left:22px;";
      guide.steps.forEach(function (step, index) {
        var item = el(doc, "li", step);
        item.style.cssText = "margin:4px 0;";
        if (index === guide.emphasisStepIndex) {
          // The edit-lock recommendation sits late in a long
          // procedure and was easy to skim past (real-machine
          // feedback, 2026-12-10): bold it on a highlighted ground
          // so it catches the eye. Wording unchanged.
          item.style.cssText =
            "margin:4px 0;font-weight:700;background:rgba(232,179,61,0.18);" +
            "border-left:3px solid #e8b33d;padding:4px 6px;border-radius:2px;";
        }
        steps.appendChild(item);
      });
      body.appendChild(steps);

      var stampTitle = el(doc, "strong", t("uiStampHeading"));
      stampTitle.style.cssText = "display:block;margin-top:10px;";
      body.appendChild(stampTitle);

      var titleMark = el(doc, "div", t("uiTitleMark", [guide.titleMark]));
      titleMark.style.cssText = "margin:4px 0;";
      body.appendChild(titleMark);

      var stampLabel = el(doc, "label", t("uiStampLabel"));
      stampLabel.htmlFor = MOVE_ID + "-stamp";
      stampLabel.style.cssText = "display:block;margin-bottom:4px;";
      body.appendChild(stampLabel);

      var stamp = el(doc, "textarea");
      stamp.id = MOVE_ID + "-stamp";
      stamp.value = guide.stampText;
      stamp.rows = 5;
      stamp.style.cssText =
        "width:100%;box-sizing:border-box;padding:8px;font:inherit;" +
        "color:inherit;background:#fff;border:1px solid #94a3b8;" +
        "border-radius:6px;resize:vertical;";
      body.appendChild(stamp);

      // Inserting the stamp at the top of the page body is the
      // primary action; copying stays as the fallback for editors
      // that refuse the insertion (user feedback, 2026-12-07). The
      // insertion itself is the host page's DOM, so it is delegated
      // to the onInsertStamp handler; this panel only reports the
      // outcome it is told, never assumes success.
      var stampRow = el(doc, "div");
      stampRow.style.cssText =
        "display:flex;flex-wrap:wrap;gap:8px;align-items:center;" +
        "margin-top:6px;";
      var insertBtn = el(doc, "button", t("uiInsertStamp"));
      insertBtn.type = "button";
      insertBtn.style.cssText =
        "background:#d97706;color:#fff;border:0;border-radius:6px;" +
        "padding:6px 12px;cursor:pointer;font:inherit;white-space:nowrap;";
      var copyBtn = el(doc, "button", t("uiCopyStamp"));
      copyBtn.type = "button";
      copyBtn.style.cssText =
        "background:transparent;color:inherit;border:1px solid #d97706;" +
        "border-radius:6px;padding:6px 12px;cursor:pointer;font:inherit;" +
        "white-space:nowrap;";
      var stampStatus = el(doc, "span");
      stampStatus.setAttribute("aria-live", "polite");
      stampStatus.style.cssText = "color:#475569;flex:1 1 160px;min-width:0;";
      insertBtn.addEventListener("click", function () {
        if (typeof callbacks.onInsertStamp !== "function") {
          stampStatus.textContent = t("stampInsertFailed");
          return;
        }
        insertBtn.disabled = true;
        stampStatus.textContent = t("stampInserting");
        callbacks.onInsertStamp(
          stamp.value,
          guide.stampDetectionText || guide.stampText,
          function (result) {
            insertBtn.disabled = false;
            // The press does two writes — the stamp and the title
            // mark — and each outcome is reported: a title mark
            // that could not be applied automatically must say so
            // (add it by hand), without turning a landed stamp
            // into a failure.
            var stampResult =
              result && typeof result === "object" ? result.stamp : result;
            var titleResult =
              result && typeof result === "object" ? result.title : null;
            var text;
            if (stampResult === "inserted") {
              text = t("stampInserted");
            } else if (stampResult === "already") {
              text = t("stampAlreadyPresent");
            } else if (stampResult === "empty") {
              text = t("stampEmpty");
            } else {
              text = t("stampInsertUnconfirmed");
            }
            if (titleResult === "applied") {
              text += t("titleMarkApplied", [guide.titleMark]);
            } else if (titleResult === "already") {
              text += t("titleMarkAlready", [guide.titleMark]);
            } else if (titleResult === "manual") {
              text += t("titleMarkManual", [guide.titleMark]);
            }
            stampStatus.textContent = text;
          },
        );
      });
      copyBtn.addEventListener("click", function () {
        copyStampText(doc, stamp, function (ok) {
          stampStatus.textContent = ok
            ? t("stampCopied")
            : t("stampCopyFailed");
        });
      });
      stampRow.appendChild(insertBtn);
      stampRow.appendChild(copyBtn);
      stampRow.appendChild(stampStatus);
      body.appendChild(stampRow);

      var stampNote = el(doc, "div", guide.stampNote);
      stampNote.style.cssText = "margin-top:6px;color:#64748b;font-size:12px;";
      body.appendChild(stampNote);

      if (guide.guidelineUrl) {
        var guidelineRow = el(doc, "div");
        guidelineRow.style.cssText = "margin-top:10px;";
        var guidelineLink = el(doc, "a", t("uiGuidelineLink"));
        guidelineLink.href = guide.guidelineUrl;
        guidelineLink.target = "_blank";
        guidelineLink.rel = "noopener noreferrer";
        guidelineLink.style.cssText = "color:#92400e;";
        guidelineRow.appendChild(guidelineLink);
        body.appendChild(guidelineRow);
      }
    }

    renderGuide(model.guide);
    doc.body.appendChild(panel);
    if (typeof panel.focus === "function") {
      try {
        panel.focus({ preventScroll: true });
      } catch (e) {
        panel.focus();
      }
    }
    return panel;
  }

  function copyStampText(doc, textarea, done) {
    function fallback() {
      var ok = false;
      try {
        textarea.focus();
        textarea.select();
        ok = typeof doc.execCommand === "function" && doc.execCommand("copy");
      } catch (e) {
        ok = false;
      }
      done(!!ok);
    }
    var clipboard = global.navigator && global.navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === "function") {
      clipboard.writeText(textarea.value).then(
        function () {
          done(true);
        },
        function () {
          fallback();
        },
      );
      return;
    }
    fallback();
  }

  // Inventory button (S4): a quiet entry point in the bottom-left dock.
  // It only opens the panel; the panel reads the page tree at click
  // time (content.js owns that wiring).
  function showInventoryButton(doc, onOpen) {
    removeById(doc, INVENTORY_BUTTON_ID);
    var btn = el(doc, "button", t("invButton"));
    btn.id = INVENTORY_BUTTON_ID;
    btn.type = "button";
    btn.style.cssText =
      "position:fixed;left:16px;bottom:16px;z-index:" +
      Z +
      ";background:#fff;color:#1f2a37;font:13px/1.5 sans-serif;" +
      "border:1px solid #94a3b8;border-radius:999px;padding:6px 14px;" +
      "cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.12);" +
      "box-sizing:border-box;";
    btn.addEventListener("click", function () {
      if (typeof onOpen === "function") onOpen();
    });
    doc.body.appendChild(btn);
    return btn;
  }

  function inventoryTypeLabel(type) {
    if (type === "copilot") return "Copilot Page";
    if (type === "page") return t("invTypePage");
    return t("invTypeOther");
  }

  // Inventory panel (S4): the pages sitting in the personal space, as
  // read from Loop's page tree. Sharing state is not exposed in the
  // screen (workplace probing, 2026-12-07), so the headline counts
  // personal-space pages honestly and the footnote says what cannot
  // be determined. Meeting notes are not in the tree and are named as
  // excluded. Rows are titles only — no navigation in this version.
  function showInventory(doc, summary) {
    removeById(doc, INVENTORY_ID);
    var panel = el(doc, "div");
    panel.id = INVENTORY_ID;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", t("invButton"));
    panel.style.cssText =
      "position:fixed;top:56px;left:16px;z-index:" +
      Z +
      ";width:460px;max-width:calc(100vw - 32px);max-height:70vh;" +
      "display:flex;flex-direction:column;" +
      "background:#fff;color:#1f2a37;font:13px/1.5 sans-serif;" +
      "border:1px solid #d97706;border-radius:10px;" +
      "box-shadow:0 8px 24px rgba(0,0,0,.18);padding:12px 14px;" +
      "box-sizing:border-box;";

    var head = el(doc, "div");
    head.style.cssText =
      "display:flex;gap:12px;align-items:center;margin-bottom:6px;flex:none;";
    var title = el(doc, "strong", t("invTitle", [String(summary.total)]));
    title.style.cssText = "flex:1;font-size:14px;";
    var closeBtn = el(doc, "button", t("uiClose"));
    closeBtn.type = "button";
    closeBtn.style.cssText =
      "background:transparent;color:inherit;border:1px solid #d97706;" +
      "border-radius:6px;padding:4px 10px;cursor:pointer;font:inherit;" +
      "white-space:nowrap;";
    closeBtn.addEventListener("click", function () {
      removeById(doc, INVENTORY_ID);
    });
    head.appendChild(title);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    var counts = el(
      doc,
      "div",
      t(summary.partial ? "invCountsPartial" : "invCounts", [
        String(summary.counts.page),
        String(summary.counts.copilot),
        String(summary.counts.other),
      ]),
    );
    counts.style.cssText = "margin-bottom:4px;flex:none;";
    panel.appendChild(counts);

    if (summary.partial) {
      var partial = el(
        doc,
        "div",
        t("invPartial", [String(summary.rendered), String(summary.total)]),
      );
      partial.style.cssText = "margin-bottom:4px;color:#92400e;flex:none;";
      panel.appendChild(partial);
    }

    var list = el(doc, "div");
    list.style.cssText =
      "overflow:auto;min-height:0;margin-top:4px;" +
      "border-top:1px solid #e5e7eb;";
    summary.items.forEach(function (item) {
      var row = el(doc, "div");
      row.style.cssText =
        "display:flex;gap:8px;align-items:baseline;padding:6px 0;" +
        "border-bottom:1px solid #e5e7eb;";
      var badge = el(doc, "span", inventoryTypeLabel(item.type));
      badge.style.cssText =
        "flex:none;color:#475569;border:1px solid #cbd5e1;" +
        "border-radius:4px;padding:1px 6px;font-size:11px;" +
        "white-space:nowrap;";
      var name = el(doc, "span", item.title);
      name.style.cssText = "overflow-wrap:anywhere;";
      row.appendChild(badge);
      row.appendChild(name);
      list.appendChild(row);
    });
    panel.appendChild(list);

    var note = el(doc, "div", summary.note);
    note.style.cssText =
      "margin-top:8px;color:#64748b;font-size:12px;flex:none;";
    panel.appendChild(note);

    doc.body.appendChild(panel);
    return panel;
  }

  // Diagnostics panel: everything a single screenshot needs to carry home —
  // adapter identity, the verdict, and the raw + normalised signals.
  function showDiagnostics(doc, info) {
    removeById(doc, DIAG_ID);
    var panel = el(doc, "div");
    panel.id = DIAG_ID;
    var lines = [
      "ShareGuard-Solo diagnostics",
      "adapter: " + info.adapterName + " (v" + info.adapterVersion + ")",
      "verdict: " + info.verdict.action + " / " + (info.verdict.kind || "-"),
      "reason: " + info.verdict.reason,
    ];
    if (info.inventory) {
      lines.push(
        "inventory: treeCount " +
          info.inventory.treeCount +
          ", setsize " +
          (info.inventory.setsize === null ? "null" : info.inventory.setsize) +
          ", partial " +
          !!info.inventory.partial,
      );
    }
    if (info.destinations) {
      lines.push(
        "destinations: " +
          info.destinations.total +
          " (org " +
          info.destinations.org +
          ", personal " +
          info.destinations.personal +
          ") via " +
          info.destinations.source,
      );
    }
    lines.push(
      "signals: " + JSON.stringify(info.signals),
      "raw: " + JSON.stringify(info.raw),
    );
    panel.textContent = lines.join("\n");
    // The inventory button owns the bottom-left slot when it is shown;
    // diagnostics stack above it instead of covering it.
    var bottom = doc.getElementById(INVENTORY_BUTTON_ID) ? 64 : 16;
    panel.style.cssText =
      "position:fixed;left:16px;bottom:" +
      bottom +
      "px;z-index:" +
      (Z + 1) +
      ";background:#111827;color:#d1fae5;font:11px/1.5 monospace;" +
      "white-space:pre-wrap;padding:8px 10px;border-radius:6px;" +
      "max-width:520px;box-sizing:border-box;";
    doc.body.appendChild(panel);
    return panel;
  }

  global.ShareGuardUI = {
    showBanner: showBanner,
    showSubtle: showSubtle,
    showMoveGuide: showMoveGuide,
    showInventory: showInventory,
    showInventoryButton: showInventoryButton,
    showDiagnostics: showDiagnostics,
    removeById: removeById,
    IDS: {
      banner: BANNER_ID,
      subtle: SUBTLE_ID,
      diagnostics: DIAG_ID,
      moveGuide: MOVE_ID,
      inventory: INVENTORY_ID,
      inventoryButton: INVENTORY_BUTTON_ID,
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
