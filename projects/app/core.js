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
// Entry points: decide() judges the page as opened,
// decideShareMoment() judges the moment the user starts sharing, and
// buildMoveGuide() turns a chosen destination into the guided (never
// automated) move procedure shown from the banner.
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
    // The remedy sentence is its own line (the "\n"): the risk fact
    // first, then what to do, starting on a fresh line so it is not
    // buried at the end of a wrapped paragraph. The remedy is worded
    // as copying, never moving — Loop has no move operation, only
    // "ワークスペースにコピー", and "移してから" would promise an
    // operation that does not exist (user feedback, 2026-12-07).
    meetingNotePersonal:
      "この会議メモは個人の場所にあります。持ち主のアカウントが削除されると、共有している人全員がアクセスできなくなるおそれがあります（紛失リスク）。\n共有ワークスペースにコピーしてから共有すると、チームの資産として残ります。",
    shareMoment:
      "このページは個人の場所にあります。このまま共有をすると、持ち主のアカウントが削除されると共有先の全員がアクセスできなくなるおそれがあります（紛失リスク）。\n共有ワークスペースにコピーしてから共有すると、チームの資産として残ります。",
    inventoryNote:
      "各ページが共有中かどうかは画面からは判定できないため、気になるページは個別に確認してください。会議メモはこの一覧に含まれません。",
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
      "These meeting notes live in a personal space. If the owner's account is deleted, everyone they are shared with may lose access (risk of loss).\nCopying them into a shared workspace before sharing keeps them as a team asset.",
    shareMoment:
      "This page lives in a personal space. If you share it as-is, everyone you share it with may lose access when the owner's account is deleted (risk of loss).\nCopying it into a shared workspace before sharing keeps it as a team asset.",
    inventoryNote:
      "Whether each page is shared cannot be determined from the screen, so check the pages that matter individually. Meeting notes are not included in this list.",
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

  // Guided move flow. Workplace probing (2026-12-07) established the
  // exact shape of Loop's own copy UI: neither a normal page's nor a
  // Copilot Page's "…" menu has a copy item, and neither does a
  // meeting note's. "ワークスペースにコピー" exists only in the page
  // tree's row menu, immediately beside "ワークスペースに追加" —
  // which merely references the page, leaving the entity and its
  // owner on the personal side. The guidance therefore names the
  // tree row menu and separates コピー from 追加 explicitly; picking
  // 追加 would look like a move while the loss risk stayed. Meeting
  // notes are not in the tree and their copy UI location is still
  // unconfirmed, so their guidance is an honest manual copy instead
  // of invented menu steps. The extension never operates Loop's UI:
  // it presents the destination, the steps, and the stamp text, and
  // the owner clicks. Nothing is recorded here (stateless principle);
  // the stamp on the source page is the state.
  var MOVE_TITLE_MARK = "【複製済み】";
  var MOVE_LINK_PLACEHOLDER = "〈コピー先ページのリンクを貼る〉";

  function cleanGuideString(value, max) {
    if (typeof value !== "string") return null;
    var trimmed = value.trim();
    if (!trimmed || trimmed.length > max) return null;
    return trimmed;
  }

  function cleanGuideUrl(value) {
    var url = cleanGuideString(value, 2048);
    if (!url || !/^https:\/\/[^\s/]+(?:\/|$)/i.test(url)) return null;
    return url;
  }

  function normalizeGuideDestination(destination) {
    if (!destination || typeof destination !== "object") return null;
    var name = cleanGuideString(destination.name, 100);
    if (!name) return null;
    return {
      id: cleanGuideString(destination.id, 64),
      name: name,
      url: cleanGuideUrl(destination.url),
      layer:
        destination.layer === "org" || destination.layer === "personal"
          ? destination.layer
          : null,
    };
  }

  // Stamp text for the source page. An org stampTemplate wins; its
  // placeholders are {date}, {title}, {destinationName},
  // {destinationUrl} (also {url}, matching the examples the settings
  // tests have carried), {sourceUrl}, and {link}. {link} deliberately
  // expands to an instruction placeholder, not the destination URL:
  // the exact copied-page link does not exist until the copy is made,
  // and stamping the workspace root as if it were the copy would send
  // readers to the wrong place. Unknown placeholders are left as-is.
  function buildStampText(input, destination) {
    var date = cleanGuideString(input.date, 32) || "（日付）";
    var title = cleanGuideString(input.pageTitle, 300) || "（ページ名）";
    var destinationName = destination
      ? destination.name
      : "移動先の共有ワークスペース";
    var destinationUrl =
      destination && destination.url
        ? destination.url
        : "〈移動先ワークスペースのURL〉";
    var sourceUrl =
      cleanGuideString(input.sourceUrl, 2048) &&
      /^https?:\/\/[^\s/]+(?:\/|$)/i.test(input.sourceUrl.trim())
        ? input.sourceUrl.trim()
        : "〈元ページのリンク〉";
    var template = cleanGuideString(input.stampTemplate, 500);
    if (!template) {
      template = destination
        ? "このページは {date} に共有ワークスペース「{destinationName}」へ複製されました。以後の編集は複製先で行ってください。複製先: {link}。このページはマスターではありません。"
        : "このページは {date} に共有ワークスペースへ複製されました。以後の編集は複製先で行ってください。複製先: {link}。このページはマスターではありません。";
    }
    var values = {
      date: date,
      title: title,
      destination: destinationName,
      destinationName: destinationName,
      destinationUrl: destinationUrl,
      url: destinationUrl,
      sourceUrl: sourceUrl,
      link: MOVE_LINK_PLACEHOLDER,
    };
    return template.replace(
      /\{(date|title|destination|destinationName|destinationUrl|url|sourceUrl|link)\}/g,
      function (match, key) {
        return values[key];
      },
    );
  }

  // Build the move guidance for one surface and chosen destination.
  // destination is null when none is registered; the guide then uses
  // the generic form and says how to register one. Returns null for
  // an unknown surface — the panel only opens from a banner, which
  // itself only fires on a judged surface.
  function buildMoveGuide(input) {
    var options = input && typeof input === "object" ? input : {};
    var surface = options.surface;
    if (
      surface !== "loop-page" &&
      surface !== "copilot-page" &&
      surface !== "meeting-note"
    ) {
      return null;
    }
    var destination = normalizeGuideDestination(options.destination);
    var destinationName = destination
      ? "「" + destination.name + "」"
      : "移動先の共有ワークスペース";
    var stampText = buildStampText(options, destination);
    var stampStep =
      "元ページのタイトル先頭に「" +
      MOVE_TITLE_MARK +
      "」を付け、冒頭に下の刻印文を入れます。刻印文はパネルの「ページの先頭に挿入」で入れられます（入らない場合はコピーして貼ってください）。刻印文のリンク部分は、コピー先ページのリンクに差し替えます。";
    // Two different locks, kept apart in the wording: the page lock
    // stops editing (so the source is not edited on by mistake after
    // copying, diverging from the copy), while the sharing
    // permission change narrows who can reach the source at all.
    // The edit lock comes immediately after stamping, before anyone
    // can wander back into the source and keep editing it.
    var editLockStep =
      "元ページの「…」メニューから「ページをロックする」を選び、すぐに編集を止めます。コピー元を誤って編集し続けると、コピー先と内容が食い違ってしまいます。";
    var lockStep =
      "あわせて元ページの共有権限を、他のメンバーが編集できない状態に変更します。こちらは共有の範囲の話で、上記の編集ロックとは別です。元ページは削除しません。";

    var guide = {
      surface: surface,
      isMeetingNote: surface === "meeting-note",
      destination: destination,
      destinationRegistered: !!destination,
      destinationNote: destination
        ? null
        : "移動先が未登録です。設定画面の「移動先リスト」で共有ワークスペースを登録すると、ここで選べるようになります。未登録のままでも、下の一般形の手順は使えます。",
      titleMark: MOVE_TITLE_MARK,
      stampText: stampText,
      // The unedited stamp is the detection key for an existing
      // stamp. The panel lets the user edit stampText before
      // inserting; that edited value must not become the only key,
      // or an existing stamp would be missed and duplicated.
      stampDetectionText: stampText,
      stampNote:
        "刻印文は入れる前に編集できます。" +
        MOVE_LINK_PLACEHOLDER +
        " の部分は、コピー先ページを開いてそのリンクに差し替えてください。",
      guidelineUrl: cleanGuideUrl(options.guidelineUrl),
    };

    if (guide.isMeetingNote) {
      guide.title = "会議メモを共有ワークスペースへ残す手順";
      guide.intro =
        "会議メモはページ一覧（ツリー）に入らず、コピー用UIの場所は未確認です。そのため、現時点では手作業で内容をコピーする案内です。拡張はLoopの画面を自動操作しません。";
      guide.caution = null;
      guide.steps = [
        destinationName + "に新しいページを作ります。",
        "この会議メモの内容を新しいページへコピーし、見出し・表・リンクなどが欠けていないか確認します。",
        "コピー先ページを開き、以後はそちらが正本になることを確認します。",
        stampStep.replace("元ページ", "元の会議メモ"),
        "元の会議メモの編集を止めます。「…」メニューに「ページをロックする」があれば選びます（会議メモで使えるかは未確認です）。コピー元を誤って編集し続けると、コピー先と内容が食い違ってしまいます。",
        "あわせて元の会議メモの共有権限を、他のメンバーが編集できない状態に変更します。こちらは共有の範囲の話で、上記の編集を止める操作とは別です。元の会議メモは削除しません（Teamsの会議からのリンクが切れるため）。",
      ];
      return guide;
    }

    guide.title = "共有ワークスペースにコピーする手順";
    guide.intro =
      "拡張はLoopの画面を自動操作しません。次の順に操作してください。";
    guide.caution =
      "「ワークスペースに追加」ではなく「ワークスペースにコピー」を選んでください。追加はリンク参照で、実体と持ち主は個人側に残るため、紛失リスクは解消しません。";
    guide.steps = [
      "左の一覧（ページ一覧）で、このページの行の「…」を開きます。",
      "「ワークスペースにコピー」を選びます（隣の「ワークスペースに追加」ではありません）。",
      destination
        ? "移動先として" + destinationName + "を選びます。"
        : "移動先の共有ワークスペースを選びます。",
      "コピー先ページを開き、内容がそろっていて、以後はそちらが正本になることを確認します。",
      stampStep,
      editLockStep,
      lockStep,
    ];
    return guide;
  }

  // Stamp insertion. The panel's primary action inserts the stamp at
  // the top of the page body instead of copying it to the clipboard
  // (user feedback, 2026-12-07: inserting where it belongs is more
  // intuitive than copy-then-paste). The DOM work lives in
  // content.js; the judgement of whether the stamp is already there
  // — before inserting (never insert twice) and after (only claim
  // success when the page itself shows it) — is pure and lives here.
  // Matching is on the stamp's first line, whitespace-normalised,
  // because editors reflow line breaks and the read-back text rarely
  // matches the inserted text byte for byte.
  function normalizeStampDates(text) {
    // The stamp carries the copy date, but an existing stamp must
    // still be recognised when the panel is opened on a later day.
    // Dates therefore never take part in the match.
    return text
      .replace(/\d{4}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*\d{1,2}/g, "{date}")
      .replace(/\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日/g, "{date}");
  }

  function normalizeStampText(text) {
    if (typeof text !== "string") return "";
    // Whitespace is removed, not collapsed: in Japanese text an
    // editor's line break may read back with or without a space
    // where the stamp has none, and either form must match.
    return normalizeStampDates(text).replace(/[\s　]+/g, "");
  }

  function stampHead(stampText) {
    if (typeof stampText !== "string") return "";
    var lines = stampText.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = normalizeStampText(lines[i]);
      if (line) {
        // A short first line (a terse org template) is not specific
        // enough on its own, and its end boundary may read back as
        // a space rather than a line break; match the whole stamp
        // then, so recognition does not depend on that boundary.
        return line.length >= 20
          ? line.slice(0, 60)
          : normalizeStampText(stampText).slice(0, 60);
      }
    }
    return "";
  }

  // Is the stamp already near the top of the page text? Only the
  // head of the page is searched: the stamp belongs at the very top,
  // and the same words deep in the body are not the stamp.
  function stampPresentNearTop(pageText, stampText) {
    var head = stampHead(stampText);
    if (!head || typeof pageText !== "string") return false;
    // Compact the page text the same way as the stamp, but remember
    // where line/block boundaries fall. A long head is specific
    // enough to match anywhere near the top; a short stamp must
    // stand as its own line or block, or unrelated body text that
    // merely contains the same words would count as stamped.
    var text = normalizeStampDates(pageText);
    var compact = "";
    var boundaries = { 0: true };
    var atBoundary = true;
    for (var i = 0; i < text.length && compact.length < 1000; i++) {
      var ch = text[i];
      if (ch === "\n" || ch === "\r") {
        boundaries[compact.length] = true;
        atBoundary = true;
      } else if (/[\s　]/.test(ch)) {
        continue;
      } else {
        if (atBoundary) boundaries[compact.length] = true;
        compact += ch;
        atBoundary = false;
      }
    }
    if (i >= text.length) {
      boundaries[compact.length] = true;
    } else if (compact.length >= 1000) {
      // A stamp ending exactly at the search limit still counts as
      // its own line when what follows is a line break or the end.
      var j = i;
      while (j < text.length && /[ \t　]/.test(text[j])) j++;
      if (j >= text.length || text[j] === "\n" || text[j] === "\r") {
        boundaries[compact.length] = true;
      }
    }
    var from = 0;
    for (;;) {
      var index = compact.indexOf(head, from);
      if (index < 0) return false;
      if (
        head.length >= 20 ||
        (boundaries[index] && boundaries[index + head.length])
      ) {
        return true;
      }
      from = index + 1;
    }
  }

  // The text actually inserted: the stamp as edited in the panel,
  // followed by a blank line so the existing first line does not run
  // into it. Returns null for an empty stamp — nothing to insert.
  function buildStampInsertText(stampText) {
    if (typeof stampText !== "string") return null;
    var trimmed = stampText.replace(/^\s+/, "").replace(/\s+$/, "");
    if (!trimmed) return null;
    return trimmed + "\n\n";
  }

  // Inventory (S4): pages observed together in Loop's page tree while
  // the current page is in personal storage. Workplace probing
  // (2026-12-07) proved that the tree exposes each page's title and
  // type, but not whether it is shared; meeting notes are not in the
  // tree at all. The model therefore counts pages in the personal
  // space honestly, without calling every one of them at risk. The
  // adapter supplies descriptors ({ title, type, level }) plus the
  // tree's declared total (aria-setsize), when it has one. Only what
  // the screen itself shows is used — no Graph, and no extension-side
  // ledger (the stateless principle).
  var INVENTORY_TYPES = ["page", "copilot", "other"];

  function summarizeInventory(entries, declaredTotal) {
    var list = Array.isArray(entries) ? entries : [];
    var counts = { page: 0, copilot: 0, other: 0 };
    var items = list.map(function (entry) {
      var e = entry || {};
      var type = INVENTORY_TYPES.indexOf(e.type) >= 0 ? e.type : "other";
      counts[type] += 1;
      return {
        title:
          typeof e.title === "string" && e.title.trim()
            ? e.title.trim()
            : "（無題）",
        type: type,
        level: typeof e.level === "number" && e.level > 0 ? e.level : null,
      };
    });
    var rendered = items.length;
    // Keep the declared total as read, even when it equals (or falls
    // below) the rendered count: diagnostics report setsize as the
    // tree's own declaration, and discarding it whenever the whole
    // tree rendered made a complete read look like a missing signal
    // (real-machine check, 2026-12-07: 125 rendered, setsize null).
    var setsize =
      typeof declaredTotal === "number" &&
      isFinite(declaredTotal) &&
      declaredTotal > 0
        ? Math.floor(declaredTotal)
        : null;
    var total = setsize !== null && setsize > rendered ? setsize : rendered;
    return {
      total: total,
      rendered: rendered,
      treeCount: rendered,
      setsize: setsize,
      partial: rendered < total,
      counts: counts,
      items: items,
      note: MESSAGES.inventoryNote,
    };
  }

  global.ShareGuardCore = {
    decide: decide,
    decideShareMoment: decideShareMoment,
    isShareTriggerLabel: isShareTriggerLabel,
    buildMoveGuide: buildMoveGuide,
    stampPresentNearTop: stampPresentNearTop,
    buildStampInsertText: buildStampInsertText,
    summarizeInventory: summarizeInventory,
    MESSAGES: MESSAGES,
    MESSAGES_EN: MESSAGES_EN,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
