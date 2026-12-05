// ShareGuard-Solo detection core: pure functions, no DOM access.
//
// Input "signals" describe what an adapter observed on the page:
//   surface:   "loop-page" | "copilot-page" | "meeting-note" | "unknown"
//   storage:   "personal" | "shared" | "unknown"
//   shared:    true | false | "unknown"   (shared with other members?)
//   owner:     "self" | "organizer" | "other" | "unknown"
//   ownerName: string | null              (display name when owner is "other")
//
// Output "verdict" decides what the UI shows:
//   action: "banner" | "subtle" | "none"
//   kind:   "personal-shared" | "meeting-note-self" | "meeting-note-other" | null
//   message: string | null
//   reason: machine-readable explanation (also shown in diagnostics)
//
// Governing principle (spec memo): when a needed signal is unknown, show
// nothing. A false warning costs more trust than a missed one.
(function (global) {
  "use strict";

  var MESSAGES = {
    personalShared:
      "このページは個人用に保存されているため、紛失のリスクがあります。持ち主の状況が変わると、共有しているメンバー全員がアクセスできなくなるおそれがあります。",
    meetingNoteSelf:
      "この会議メモは、あなたの個人スペース（OneDrive）に保存されています。個人スペースの文書には紛失のリスクがあります。",
    meetingNoteOther: function (ownerName) {
      var who = ownerName ? ownerName + " さん" : "他のメンバー";
      return (
        "この会議メモは " +
        who +
        "の個人スペースに保存されています。持ち主の状況が変わると、参加者全員がアクセスできなくなるおそれがあります。"
      );
    },
  };

  function none(reason) {
    return { action: "none", kind: null, message: null, reason: reason };
  }

  function decide(signals) {
    if (!signals || typeof signals !== "object") {
      return none("no-signals");
    }
    var surface = signals.surface || "unknown";
    var storage = signals.storage || "unknown";
    var shared = signals.shared === undefined ? "unknown" : signals.shared;
    var owner = signals.owner || "unknown";

    if (surface === "unknown") return none("surface-unknown");
    if (storage === "unknown") return none("storage-unknown");

    // Shared-side storage (shared workspace / team SharePoint) survives the
    // owner, so there is nothing to warn about regardless of the rest.
    if (storage === "shared") return none("shared-storage");

    // From here: storage === "personal".

    if (surface === "meeting-note") {
      if (owner === "other") {
        return {
          action: "subtle",
          kind: "meeting-note-other",
          message: MESSAGES.meetingNoteOther(signals.ownerName || null),
          reason: "meeting-note-owned-by-other",
        };
      }
      if (owner === "self" || owner === "organizer") {
        // The copy deliberately does not presume whether the owner is the
        // organiser; the fact that matters is the personal storage.
        return {
          action: "banner",
          kind: "meeting-note-self",
          message: MESSAGES.meetingNoteSelf,
          reason: "meeting-note-owned-by-self",
        };
      }
      return none("owner-unknown");
    }

    // Loop pages and Copilot Pages.
    if (shared === "unknown") return none("shared-unknown");
    if (shared === true) {
      return {
        action: "banner",
        kind: "personal-shared",
        message: MESSAGES.personalShared,
        reason: "personal-and-shared",
      };
    }
    // Personal and not shared: the owner's own memo. Stay silent.
    return none("personal-unshared");
  }

  // Inventory (S4): classify the pages observed together on a list screen
  // (Loop home, a workspace's page list). The adapter supplies one entry
  // per visible row: { title, signals }. Only what the list screen itself
  // shows is used — no Graph, and no extension-side ledger (the stateless
  // principle). An entry is at risk when its per-page verdict is "banner"
  // or "subtle"; items are ordered banner first, then subtle, then the
  // rest, keeping the observed order inside each group.
  function summarizeInventory(entries) {
    var list = Array.isArray(entries) ? entries : [];
    var items = list.map(function (entry, index) {
      var e = entry || {};
      var signals = e.signals || {};
      var verdict = decide(signals);
      return {
        title: e.title || "（無題）",
        action: verdict.action,
        kind: verdict.kind,
        reason: verdict.reason,
        owner: signals.owner || "unknown",
        ownerName: signals.ownerName || null,
        index: index,
      };
    });
    var rank = { banner: 0, subtle: 1, none: 2 };
    items.sort(function (a, b) {
      return rank[a.action] - rank[b.action] || a.index - b.index;
    });
    var counts = { total: items.length, banner: 0, subtle: 0, none: 0 };
    items.forEach(function (item) {
      counts[item.action] += 1;
    });
    return {
      total: counts.total,
      atRisk: counts.banner + counts.subtle,
      counts: counts,
      items: items,
    };
  }

  global.ShareGuardCore = {
    decide: decide,
    summarizeInventory: summarizeInventory,
    MESSAGES: MESSAGES,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
