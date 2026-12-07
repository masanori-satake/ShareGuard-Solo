// ShareGuard-Solo UI: the extension's own DOM only (banner, subtle note,
// inventory button/panel, diagnostics panel). Nothing here reads or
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
  var INVENTORY_ID = "shareguard-inventory";
  var INVENTORY_BUTTON_ID = "shareguard-inventory-button";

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
  // onMove is a placeholder callback in Step 1 (the move flow itself is a
  // later step); "後で" dismisses the banner.
  function showBanner(doc, verdict, onMove) {
    removeById(doc, BANNER_ID);
    var bar = el(doc, "div");
    bar.id = BANNER_ID;
    bar.setAttribute("role", "alert");
    bar.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:" +
      Z +
      ";background:#fdf3e7;color:#3d2c00;font:14px/1.5 sans-serif;" +
      "padding:10px 16px;display:flex;gap:12px;align-items:center;" +
      "border-bottom:2px solid #d97706;box-sizing:border-box;";

    var msg = el(doc, "span", verdict.message);
    msg.style.cssText = "flex:1;";

    var moveBtn = el(doc, "button", "共有ワークスペースへ移動");
    moveBtn.type = "button";
    moveBtn.style.cssText =
      "background:#d97706;color:#fff;border:0;border-radius:6px;" +
      "padding:6px 12px;cursor:pointer;font:inherit;white-space:nowrap;";
    moveBtn.addEventListener("click", function () {
      if (typeof onMove === "function") onMove(verdict);
    });

    var laterBtn = el(doc, "button", "後で");
    laterBtn.type = "button";
    laterBtn.style.cssText =
      "background:transparent;color:inherit;border:1px solid #d97706;" +
      "border-radius:6px;padding:6px 12px;cursor:pointer;font:inherit;" +
      "white-space:nowrap;";
    laterBtn.addEventListener("click", function () {
      removeById(doc, BANNER_ID);
    });

    bar.appendChild(msg);
    bar.appendChild(moveBtn);
    bar.appendChild(laterBtn);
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

  // Inventory button (S4): a quiet entry point in the bottom-left dock.
  // It only opens the panel; the panel reads the page tree at click
  // time (content.js owns that wiring).
  function showInventoryButton(doc, onOpen) {
    removeById(doc, INVENTORY_BUTTON_ID);
    var btn = el(doc, "button", "棚卸し");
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
    if (type === "page") return "通常ページ";
    return "その他";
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
    panel.setAttribute("aria-label", "棚卸し");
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
    var title = el(
      doc,
      "strong",
      "個人の場所にあるページ " + summary.total + "件",
    );
    title.style.cssText = "flex:1;font-size:14px;";
    var closeBtn = el(doc, "button", "閉じる");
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
      (summary.partial ? "表示中の内訳：通常ページ " : "通常ページ ") +
        summary.counts.page +
        "件 / Copilot Page " +
        summary.counts.copilot +
        "件 / その他 " +
        summary.counts.other +
        "件",
    );
    counts.style.cssText = "margin-bottom:4px;flex:none;";
    panel.appendChild(counts);

    if (summary.partial) {
      var partial = el(
        doc,
        "div",
        "表示中の " +
          summary.rendered +
          "件 / 全 " +
          summary.total +
          "件（スクロールで読み込まれる分は未取得）",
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
    showInventory: showInventory,
    showInventoryButton: showInventoryButton,
    showDiagnostics: showDiagnostics,
    removeById: removeById,
    IDS: {
      banner: BANNER_ID,
      subtle: SUBTLE_ID,
      diagnostics: DIAG_ID,
      inventory: INVENTORY_ID,
      inventoryButton: INVENTORY_BUTTON_ID,
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
