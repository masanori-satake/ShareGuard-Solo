// ShareGuard-Solo UI: the extension's own DOM only (banner, subtle note,
// diagnostics panel). Nothing here reads or anchors into the host page's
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

  // Inventory panel (S4): the at-risk pages found on a list screen, most
  // urgent first, with the pages that need nothing counted below. Built
  // only from what the list screen itself showed. Top-left, under where
  // the banner would sit; the close button dismisses it.
  function kindLabel(item) {
    if (item.kind === "personal-shared") return "個人スペース × 共有中";
    if (item.kind === "share-moment") return "個人スペース（共有の瞬間）";
    if (item.kind === "meeting-note-personal")
      return "会議メモ（個人スペース）";
    if (item.kind === "meeting-note-self")
      return "会議メモ（自分の個人スペース）";
    if (item.kind === "meeting-note-other") {
      return (
        "会議メモ（" +
        (item.ownerName ? item.ownerName + " さん" : "他のメンバー") +
        "の個人スペース）"
      );
    }
    return item.reason || "";
  }

  function showInventory(doc, summary) {
    removeById(doc, INVENTORY_ID);
    var panel = el(doc, "div");
    panel.id = INVENTORY_ID;
    panel.style.cssText =
      "position:fixed;top:56px;left:16px;z-index:" +
      Z +
      ";width:460px;max-width:calc(100vw - 32px);max-height:70vh;overflow:auto;" +
      "background:#fff;color:#1f2a37;font:13px/1.5 sans-serif;" +
      "border:1px solid #d97706;border-radius:10px;" +
      "box-shadow:0 8px 24px rgba(0,0,0,.18);padding:12px 14px;" +
      "box-sizing:border-box;";

    var head = el(doc, "div");
    head.style.cssText =
      "display:flex;gap:12px;align-items:center;margin-bottom:6px;";
    var title = el(doc, "strong", "棚卸し：紛失リスクのあるページ");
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
      "全" +
        summary.total +
        "件中、紛失リスク " +
        summary.atRisk +
        "件（要対応 " +
        summary.counts.banner +
        "件／注意 " +
        summary.counts.subtle +
        "件）",
    );
    counts.style.cssText = "margin-bottom:8px;";
    panel.appendChild(counts);

    summary.items.forEach(function (item) {
      if (item.action === "none") return;
      var row = el(doc, "div");
      row.style.cssText =
        "display:flex;gap:8px;align-items:baseline;padding:6px 0;" +
        "border-top:1px solid #e5e7eb;";
      var badge = el(doc, "span", item.action === "banner" ? "要対応" : "注意");
      badge.style.cssText =
        "flex:none;color:#fff;border-radius:4px;padding:1px 6px;" +
        "font-size:11px;" +
        (item.action === "banner"
          ? "background:#d97706;"
          : "background:#64748b;");
      var texts = el(doc, "span");
      var name = el(doc, "span", item.title);
      name.style.cssText = "font-weight:600;";
      var sub = el(doc, "span", " — " + kindLabel(item));
      sub.style.cssText = "color:#475569;";
      texts.appendChild(name);
      texts.appendChild(sub);
      row.appendChild(badge);
      row.appendChild(texts);
      panel.appendChild(row);
    });

    if (summary.counts.none > 0) {
      var okTitles = summary.items
        .filter(function (item) {
          return item.action === "none";
        })
        .map(function (item) {
          return item.title;
        });
      var ok = el(
        doc,
        "div",
        "問題なし " + summary.counts.none + "件：" + okTitles.join("、"),
      );
      ok.style.cssText =
        "margin-top:8px;padding-top:6px;border-top:1px solid #e5e7eb;" +
        "color:#64748b;";
      panel.appendChild(ok);
    }

    var note = el(
      doc,
      "div",
      "この一覧は、Loop の画面で見える情報だけから作られています。",
    );
    note.style.cssText = "margin-top:8px;color:#64748b;font-size:12px;";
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
        "inventory: total " +
          info.inventory.total +
          ", at-risk " +
          info.inventory.atRisk,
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
    panel.style.cssText =
      "position:fixed;left:16px;bottom:16px;z-index:" +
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
    showDiagnostics: showDiagnostics,
    removeById: removeById,
    IDS: {
      banner: BANNER_ID,
      subtle: SUBTLE_ID,
      diagnostics: DIAG_ID,
      inventory: INVENTORY_ID,
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
