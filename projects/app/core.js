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
//   kind:   "personal-shared" | "share-moment" | "meeting-note-self" |
//           "meeting-note-other" | "meeting-note-personal" | null
//   message: string | null
//   reason: machine-readable explanation (also shown in diagnostics)
//
// Two entry points: decide() judges the page as opened, and
// decideShareMoment() judges the moment the user starts sharing.
// Page-level sharing state is not exposed in the Loop page DOM
// (workplace-tenant probing, 2026-12-07: the member-count button never
// rises for page sharing, the "新規作成、未共有" chip exists only on
// newly created unshared pages, and the "共有場所" flyout is identical
// shared/unshared), so an already-shared personal page cannot be told
// apart from an unshared one on open. The share moment itself is the
// one reliable signal, which is what decideShareMoment() is for.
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
    // Owner unknown (the usual case from the Loop adapter): the copy
    // must not presume the viewer is the owner or the organiser — old
    // notes belong to whoever first opened them, new ones to the
    // organiser. Only the personal storage is asserted.
    meetingNotePersonal:
      "この会議メモは個人の場所にあります。持ち主が替わると、共有している人全員がアクセスできなくなるおそれがあります（紛失リスク）。共有ワークスペースへコピーして残すと、チームの資産として残ります。",
    shareMoment:
      "このページは個人の場所にあります。このまま共有しても、持ち主が替わると共有先全員がアクセスできなくなるおそれがあります（紛失リスク）。共有ワークスペースへ移してから共有すると、チームの資産として残ります。",
  };

  // English equivalents of the copy above. The banner UI is Japanese
  // only for now; these are kept beside the Japanese so the wording is
  // decided once, in one place, before any i18n wiring exists.
  var MESSAGES_EN = {
    personalShared:
      "This page is stored in a personal space, so it carries a risk of being lost. If the owner's situation changes, everyone it is shared with may lose access.",
    meetingNoteSelf:
      "These meeting notes are stored in your personal space (OneDrive). Documents in a personal space carry a risk of being lost.",
    meetingNoteOther: function (ownerName) {
      var who = ownerName ? ownerName : "another member";
      return (
        "These meeting notes are stored in " +
        who +
        "'s personal space. If the owner's situation changes, all participants may lose access."
      );
    },
    meetingNotePersonal:
      "These meeting notes live in a personal space. If the owner changes, everyone they are shared with may lose access (risk of loss). Copying them into a shared workspace keeps them as a team asset.",
    shareMoment:
      "This page lives in a personal space. Even if you share it as-is, everyone you share it with may lose access when the owner changes (risk of loss). Moving it to a shared workspace before sharing keeps it as a team asset.",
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
      // Owner unknown: meeting notes are shared with the participants by
      // nature, and the personal storage is certain (the adapter only
      // reports this surface from the URL shape), so the loss risk is
      // real whoever the owner is. Warn with owner-neutral copy rather
      // than staying silent.
      return {
        action: "banner",
        kind: "meeting-note-personal",
        message: MESSAGES.meetingNotePersonal,
        reason: "meeting-note-personal",
      };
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

  // Share-moment detection (S3). The trigger labels are exact matches:
  // the toolbar share button and the share dialog's accessible name are
  // both exactly "共有" / "Share" (confirmed on real pages). Near-miss
  // labels such as "共有場所" (shared locations) must not fire.
  function isShareTriggerLabel(text) {
    if (typeof text !== "string") return false;
    var label = text.replace(/\s+/g, " ").trim();
    return label === "共有" || /^share$/i.test(label);
  }

  // Judge the moment the user starts sharing the current page. Only a
  // page known to sit in personal storage warns; unknown storage stays
  // silent (判定できないときは出さない), shared storage needs nothing,
  // and meeting notes already carry their own banner from decide().
  function decideShareMoment(signals) {
    if (!signals || typeof signals !== "object") {
      return none("no-signals");
    }
    var surface = signals.surface || "unknown";
    var storage = signals.storage || "unknown";

    if (surface === "unknown") return none("surface-unknown");
    if (surface === "meeting-note") return none("meeting-note-banner");
    if (storage === "unknown") return none("storage-unknown");
    if (storage === "shared") return none("shared-storage");
    return {
      action: "banner",
      kind: "share-moment",
      message: MESSAGES.shareMoment,
      reason: "share-moment-personal",
    };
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
    decideShareMoment: decideShareMoment,
    isShareTriggerLabel: isShareTriggerLabel,
    summarizeInventory: summarizeInventory,
    MESSAGES: MESSAGES,
    MESSAGES_EN: MESSAGES_EN,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
