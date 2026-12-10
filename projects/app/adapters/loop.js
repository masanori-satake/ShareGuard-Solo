// Loop adapter (personal-account profile): reads signals from a real
// Microsoft Loop page, based on the landmarks confirmed on a real personal
// Loop tenant on 2026-12-05. This module is the ONLY place that knows what
// a Loop page looks like (spec memo: DOM knowledge stays in one adapter).
//
// Landmarks (personal Loop, loop.cloud.microsoft):
//   - Page URL: https://loop.cloud.microsoft/p/<Base64url(JSON)>
//       decoded.w          present when the page belongs to a workspace;
//                          decoded.w.t is the workspace id. decoded.w.u is
//                          the workspace's own content URL — present for
//                          shared and unshared pages alike, so it is NOT
//                          sharing evidence (see the signal assembly).
//       decoded.p.u        for pages outside any workspace ("Ideas"), this
//                          points at my.microsoftpersonalcontent.com.
//                          There is no "My workspace" wording in personal
//                          Loop; the personal area is "アイデア" (Ideas).
//   - A page outside any workspace has a toolbar button
//     "ワークスペースに追加します" (the strongest identifier), no workspace
//     name heading, and no member-count button.
//   - A page inside a workspace has a "<N> 人のメンバー" / "<N> member(s)"
//     button (the only quantitative membership signal; it can count the
//     owner, so 1 does not prove the page is unshared), a "共有場所"
//     button, a "共有" button, and a connection button
//     "<workspace name> に接続しました" — the only place the workspace
//     name is read from (see findWorkspaceName).
//   - The page title is the "タイトル" textbox value and matches
//     document.title.
//   - The share dialog lives in a cross-origin iframe: its contents are
//     NOT readable from a content script and are never used for signals.
//   - The "共有場所" flyout is in-page (heading "次の場所に共有"); it is
//     read only when already open — this adapter never opens it.
//
// Workplace-tenant findings (probed on a real work tenant, 2026-12-07):
//   - "マイ ワークスペース" (My workspace, the personal container) and
//     Copilot Pages live on this same host and read exactly like the
//     personal profile above: "w" present, member button "1 人の
//     メンバー", connection button "マイ ワークスペース に接続しました".
//   - Page-level sharing state is NOT exposed in the page DOM: sharing
//     a page does not raise the member-count button (My workspace is
//     always 1), the "新規作成、未共有" chip appears only on newly
//     created unshared pages, and the "共有場所" flyout is identical
//     shared/unshared. So "shared" is never claimed from DOM signals;
//     the share moment itself is detected in content.js instead (S3).
//   - Meeting notes ARE identifiable from the URL shape alone: the
//     payload has an "m" key (meeting metadata), no "w", and "p.u"
//     points at the personal-OneDrive host ("<tenant>-my.sharepoint.com")
//     with "p.r" true. The owner (self vs other organiser) is not
//     distinguishable — the URL path carries an owner identifier, but
//     it is deliberately not used yet — so owner stays "unknown" and
//     the core warns with owner-neutral copy.
//   - The page list is a Fluent UI tree, not links: items match
//     [data-testid="page-tree"] [role="treeitem"], the title attribute
//     carries the page title, aria-setsize carries the declared total,
//     and the icon image distinguishes a normal page
//     (item-types/20/loop.svg) from a Copilot Page
//     (item-types/20/aipage.svg); some rows have no matching icon.
//     Row avatar groups are not a sharing/owner signal and are never
//     read. Meeting notes are not in this tree.
(function (global) {
  "use strict";

  // ---------------------------------------------------------------------
  // Base64url + UTF-8 decoding, self-contained (no atob/TextDecoder
  // dependency, so the same code runs in the page and in vm-based tests).
  // Any failure returns null; callers fall back to "unknown" signals.
  // ---------------------------------------------------------------------

  var B64_ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  function base64UrlToBytes(text) {
    if (typeof text !== "string" || text.length === 0) return null;
    var normalized = text.replace(/-/g, "+").replace(/_/g, "/");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) return null;
    while (normalized.length % 4 !== 0) normalized += "=";
    var bytes = [];
    var buffer = 0;
    var bits = 0;
    for (var i = 0; i < normalized.length; i++) {
      var ch = normalized.charAt(i);
      if (ch === "=") break;
      var value = B64_ALPHABET.indexOf(ch);
      if (value < 0) return null;
      buffer = (buffer << 6) | value;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes.push((buffer >> bits) & 0xff);
      }
    }
    return bytes;
  }

  function utf8Decode(bytes) {
    var out = "";
    var i = 0;
    while (i < bytes.length) {
      var b0 = bytes[i];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
        i += 1;
      } else if (b0 >= 0xc2 && b0 <= 0xdf && i + 1 < bytes.length) {
        out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i + 1] & 0x3f));
        i += 2;
      } else if (b0 >= 0xe0 && b0 <= 0xef && i + 2 < bytes.length) {
        out += String.fromCharCode(
          ((b0 & 0x0f) << 12) |
            ((bytes[i + 1] & 0x3f) << 6) |
            (bytes[i + 2] & 0x3f),
        );
        i += 3;
      } else if (b0 >= 0xf0 && b0 <= 0xf4 && i + 3 < bytes.length) {
        var cp =
          ((b0 & 0x07) << 18) |
          ((bytes[i + 1] & 0x3f) << 12) |
          ((bytes[i + 2] & 0x3f) << 6) |
          (bytes[i + 3] & 0x3f);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
        i += 4;
      } else {
        // Invalid sequence: skip one byte rather than failing the page.
        i += 1;
      }
    }
    return out;
  }

  // Extract the path of a URL string without relying on the URL global.
  function urlPath(url) {
    if (typeof url !== "string") return "";
    var rest = url;
    var schemeEnd = rest.indexOf("://");
    if (schemeEnd >= 0) {
      var slash = rest.indexOf("/", schemeEnd + 3);
      rest = slash >= 0 ? rest.slice(slash) : "/";
    }
    var end = rest.length;
    var q = rest.indexOf("?");
    if (q >= 0 && q < end) end = q;
    var h = rest.indexOf("#");
    if (h >= 0 && h < end) end = h;
    return rest.slice(0, end);
  }

  // Decode the /p/<Base64url(JSON)> payload of a Loop page URL.
  // Returns { ok: true, data } or { ok: false, data: null }.
  function decodePageUrl(url) {
    try {
      var segments = urlPath(url).split("/");
      var pIndex = segments.indexOf("p");
      if (pIndex < 0 || pIndex + 1 >= segments.length) {
        return { ok: false, data: null };
      }
      var bytes = base64UrlToBytes(segments[pIndex + 1]);
      if (!bytes) return { ok: false, data: null };
      var data = JSON.parse(utf8Decode(bytes));
      if (!data || typeof data !== "object") return { ok: false, data: null };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, data: null };
    }
  }

  function classifySurface(url) {
    var path = urlPath(url);
    if (path.indexOf("/p/") >= 0) return "loop-page";
    if (path === "" || path === "/") return "loop-home";
    return "unknown";
  }

  // Extract the host of a URL string without relying on the URL global.
  function urlHost(url) {
    if (typeof url !== "string") return "";
    var schemeEnd = url.indexOf("://");
    if (schemeEnd < 0) return "";
    var rest = url.slice(schemeEnd + 3);
    var slash = rest.indexOf("/");
    var host = slash >= 0 ? rest.slice(0, slash) : rest;
    var colon = host.indexOf(":");
    if (colon >= 0) host = host.slice(0, colon);
    return host.toLowerCase();
  }

  // Meeting-notes payload shape (work tenant, 2026-12-07): an "m" key
  // (meeting metadata), no "w" key, and "p.u" on the personal-OneDrive
  // host "<tenant>-my.sharepoint.com". All three must hold; any subset
  // is not enough to claim the surface.
  function meetingNotesShape(data) {
    var hasMeetingKey = !!(data && data.m && typeof data.m === "object");
    var pageHost =
      data && data.p && typeof data.p.u === "string" ? urlHost(data.p.u) : "";
    var personalHost = /-my\.sharepoint\.com$/.test(pageHost);
    return {
      hasMeetingKey: hasMeetingKey,
      personalHost: personalHost,
      isMeetingNotes: hasMeetingKey && personalHost && !data.w,
    };
  }

  // ---------------------------------------------------------------------
  // Member-count button parsing. The label is locale- and surface-
  // dependent:
  //   "3 人のメンバー" (ja, page toolbar) / "3 members" / "1 member" (en)
  //   "1メンバーの招待と管理" (ja, workspace member button — confirmed on a
  //   real personal Loop page, 2026-12-05; the toolbar form was absent
  //   there, so both forms must parse)
  // Returns a non-negative integer, or null when the text is not a
  // member-count label.
  // ---------------------------------------------------------------------

  function parseMemberCount(text) {
    if (typeof text !== "string") return null;
    var ja = text.match(/([0-9]+)\s*人のメンバー/);
    if (ja) return parseInt(ja[1], 10);
    var jaManage = text.match(/([0-9]+)\s*メンバー/);
    if (jaManage) return parseInt(jaManage[1], 10);
    var en = text.match(/([0-9]+)\s*members?\b/i);
    if (en) return parseInt(en[1], 10);
    return null;
  }

  // ---------------------------------------------------------------------
  // DOM helpers. Everything is guarded: a missing/foreign DOM must yield
  // "unknown" signals, never an exception.
  // ---------------------------------------------------------------------

  function queryAll(doc, selector) {
    try {
      if (!doc || typeof doc.querySelectorAll !== "function") return [];
      return Array.prototype.slice.call(doc.querySelectorAll(selector));
    } catch (e) {
      return [];
    }
  }

  function elementText(node) {
    if (!node) return "";
    var text = "";
    if (typeof node.textContent === "string") text = node.textContent;
    if (!text && typeof node.getAttribute === "function") {
      text = node.getAttribute("aria-label") || "";
    } else if (typeof node.getAttribute === "function") {
      // Prefer the longer of visible text / aria-label: the member-count
      // label can live in either, depending on the layout.
      var aria = node.getAttribute("aria-label") || "";
      if (aria.length > text.length) text = aria;
    }
    return text.replace(/\s+/g, " ").trim();
  }

  var ADD_TO_WORKSPACE_JA = "ワークスペースに追加します";

  function isAddToWorkspaceLabel(text) {
    return (
      text.indexOf(ADD_TO_WORKSPACE_JA) >= 0 ||
      /add to (a\s+)?workspace/i.test(text)
    );
  }

  // The workspace name is read from exactly one place: the toolbar's
  // connection button, whose label is a formatted string —
  // "<name> に接続しました" (verified on a real page, 2026-12-05:
  // "テストワークスペース に接続しました"). That is a structure, not a
  // guess; when no button matches, the name is null. An earlier build
  // scanned the buttons in DOM order and returned the first that did
  // not look like a toolbar label; on real pages it reported
  // "設定その他", the account-manager label, and finally
  // "ナビゲーション バーを折りたたむ" (the sidebar toggle) as the
  // workspace name, so the scan and its exclusion list are gone.
  // The English pattern is unverified; a non-match simply yields null.
  //
  // Verified shape of that button (real page, 2026-12-05): its
  // textContent is EMPTY and the whole label lives in aria-label, so
  // each candidate string (merged element text, aria-label alone,
  // textContent alone) is matched separately — a longer unrelated
  // textContent must not shadow a correct aria-label. The button also
  // renders later than the member-count landmarks, so content.js
  // keeps retrying until the name resolves (see isSettled there).
  var CONNECTED_PATTERNS = [
    /^(.+?)\s*に接続しました$/,
    /^connected to\s+(.+)$/i,
  ];

  function normalizeText(s) {
    return typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
  }

  function findWorkspaceName(buttons) {
    for (var i = 0; i < buttons.length; i++) {
      var el = buttons[i];
      var candidates = [elementText(el)];
      if (typeof el.getAttribute === "function") {
        candidates.push(normalizeText(el.getAttribute("aria-label") || ""));
      }
      candidates.push(normalizeText(el.textContent || ""));
      for (var c = 0; c < candidates.length; c++) {
        var text = candidates[c];
        if (!text) continue;
        for (var j = 0; j < CONNECTED_PATTERNS.length; j++) {
          var m = CONNECTED_PATTERNS[j].exec(text);
          if (m) {
            var name = m[1].trim();
            if (name && name.length <= 60) return name;
          }
        }
      }
    }
    return null;
  }

  function findPageTitle(doc) {
    var boxes = queryAll(doc, '[role="textbox"]');
    for (var i = 0; i < boxes.length; i++) {
      var label =
        typeof boxes[i].getAttribute === "function"
          ? boxes[i].getAttribute("aria-label") || ""
          : "";
      if (label === "タイトル" || /^title$/i.test(label)) {
        var value =
          typeof boxes[i].value === "string"
            ? boxes[i].value
            : elementText(boxes[i]);
        // An untitled page leaves the box empty; elementText then falls
        // back to the aria-label itself, which is not a title.
        if (value && value !== label) return value;
      }
    }
    return typeof doc.title === "string" && doc.title ? doc.title : null;
  }

  // The page title FIELD, for applying the 【複製済み】 title mark
  // automatically (user choice, 2026-12-10). Its exact DOM shape is
  // unmeasured — only the "タイトル" textbox landmark above is
  // verified — so candidates are tried in order of confidence and
  // anything ambiguous yields null (the caller then asks for the
  // mark to be added by hand; writing into the wrong field would
  // be far worse than not writing):
  //   1. a [role="textbox"] labelled exactly "タイトル"/"Title"
  //      (the verified landmark), when it is editable;
  //   2. an editable element whose aria-label names the title
  //      (contains タイトル / the word "title", never search);
  //   3. an editable heading whose text is the page title;
  //   4. the single editable element whose text is exactly the
  //      page title (two or more matches: give up).
  // "Editable" means input/textarea or contenteditable. Extension
  // UI and over-long text (the body editor) never qualify. The
  // returned "via" names the candidate that matched, so diagnostics
  // can show how the field was identified on a real page.
  function isEditableField(node) {
    if (!node) return false;
    var tag =
      typeof node.tagName === "string" ? node.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA") return true;
    if (node.isContentEditable === true) return true;
    if (typeof node.getAttribute === "function") {
      var ce = node.getAttribute("contenteditable");
      if (ce === "" || ce === "true" || ce === "plaintext-only") return true;
    }
    return false;
  }

  function fieldLabel(node) {
    return node && typeof node.getAttribute === "function"
      ? node.getAttribute("aria-label") || ""
      : "";
  }

  function fieldText(node) {
    if (!node) return "";
    if (typeof node.value === "string") return node.value;
    var text =
      typeof node.innerText === "string"
        ? node.innerText
        : node.textContent || "";
    return text;
  }

  function isExtensionUiNode(node) {
    return !!(
      node &&
      typeof node.closest === "function" &&
      node.closest('[id^="shareguard-"]')
    );
  }

  function titleFieldCandidate(node, via) {
    if (!node || isExtensionUiNode(node) || !isEditableField(node)) {
      return null;
    }
    // The body dwarfs a title; a long text is never the title field.
    if (normalizeText(fieldText(node)).length > 300) return null;
    return { element: node, via: via };
  }

  function findTitleField(doc, pageTitle) {
    var boxes = queryAll(doc, '[role="textbox"]');
    for (var i = 0; i < boxes.length; i++) {
      var label = fieldLabel(boxes[i]);
      if (label === "タイトル" || /^title$/i.test(label)) {
        var exact = titleFieldCandidate(boxes[i], "textbox-label");
        if (exact) return exact;
      }
    }
    var editables = queryAll(
      doc,
      'input, textarea, [contenteditable="true"], [contenteditable=""], ' +
        '[contenteditable="plaintext-only"]',
    );
    for (var j = 0; j < editables.length; j++) {
      var aria = fieldLabel(editables[j]);
      if (
        aria &&
        (aria.indexOf("タイトル") >= 0 || /\btitle\b/i.test(aria)) &&
        !/検索|search/i.test(aria)
      ) {
        var labelled = titleFieldCandidate(editables[j], "aria-label");
        if (labelled) return labelled;
      }
    }
    var wanted = normalizeText(pageTitle || "");
    if (!wanted) return null;
    var headings = queryAll(doc, 'h1, h2, [role="heading"]');
    var headingMatches = [];
    for (var k = 0; k < headings.length; k++) {
      if (normalizeText(fieldText(headings[k])) === wanted) {
        var heading = titleFieldCandidate(headings[k], "heading-text");
        if (heading) headingMatches.push(heading);
      }
    }
    if (headingMatches.length === 1) return headingMatches[0];
    if (headingMatches.length > 1) return null;
    var textMatches = [];
    for (var m = 0; m < editables.length; m++) {
      if (normalizeText(fieldText(editables[m])) === wanted) {
        var byText = titleFieldCandidate(editables[m], "title-text");
        if (byText) textMatches.push(byText);
      }
    }
    return textMatches.length === 1 ? textMatches[0] : null;
  }

  // Diagnostics form of findTitleField: how (or whether) the title
  // field was identified, without the element itself.
  function describeTitleField(doc, pageTitle) {
    var found = findTitleField(doc, pageTitle);
    return found ? { via: found.via } : null;
  }

  // The shared-locations flyout ("共有場所" / "Shared locations"),
  // read only when it is already open. Returns the shared-location
  // labels, or null when the flyout is not open. The heading is an
  // exact match in either UI language, like the other detection
  // labels in this adapter; the English forms are unverified on a
  // real page, and a non-match simply yields null (no signal).
  var SHARED_LOCATIONS_HEADINGS = [
    "次の場所に共有",
    "Shared in",
    "Shared locations",
    "Shared to",
  ];

  function readSharedLocations(doc) {
    var headings = queryAll(doc, 'h1, h2, h3, h4, h5, h6, [role="heading"]');
    var heading = null;
    for (var i = 0; i < headings.length; i++) {
      if (SHARED_LOCATIONS_HEADINGS.indexOf(elementText(headings[i])) >= 0) {
        heading = headings[i];
        break;
      }
    }
    if (!heading) return null;
    var node = heading;
    for (var depth = 0; depth < 4 && node; depth++) {
      node = node.parentNode;
      if (!node || typeof node.querySelectorAll !== "function") continue;
      var items = Array.prototype.slice.call(
        node.querySelectorAll('li, [role="listitem"]'),
      );
      if (items.length > 0) {
        var texts = [];
        for (var j = 0; j < items.length && texts.length < 20; j++) {
          var t = elementText(items[j]);
          if (t) texts.push(t);
        }
        return texts;
      }
    }
    return [];
  }

  // Inventory (S4): read Loop's page tree exactly as rendered. The
  // selectors and icon names are Loop DOM knowledge, so they live here
  // and nowhere else. Each descriptor is only { title, type, level };
  // avatar groups are deliberately ignored because workplace probing
  // showed they do not identify sharing or ownership. aria-setsize is
  // the tree's declared sibling total; the largest value seen is kept
  // so the core can say honestly when only part of the tree rendered.
  function inventoryItemType(item) {
    var images = [];
    try {
      if (item && typeof item.querySelectorAll === "function") {
        images = Array.prototype.slice.call(item.querySelectorAll("img"));
      }
    } catch (e) {
      images = [];
    }
    for (var i = 0; i < images.length; i++) {
      var src = "";
      if (typeof images[i].src === "string") src = images[i].src;
      if (!src && typeof images[i].getAttribute === "function") {
        src = images[i].getAttribute("src") || "";
      }
      if (/item-types\/20\/aipage\.svg(?:[?#]|$)/.test(src)) {
        return "copilot";
      }
      if (/item-types\/20\/loop\.svg(?:[?#]|$)/.test(src)) {
        return "page";
      }
    }
    return "other";
  }

  function inventoryItemTitle(item) {
    if (!item || typeof item.getAttribute !== "function") return null;
    var title = normalizeText(item.getAttribute("title") || "");
    if (title) return title;
    var labelled = normalizeText(item.getAttribute("aria-label") || "");
    // The row's accessible name appends the item kind ("<title> ページ"
    // / "<title> page"); strip only that known suffix.
    labelled = labelled.replace(/\s+(ページ|page)$/i, "").trim();
    return labelled || null;
  }

  function readInventory(doc) {
    var items = queryAll(doc, '[data-testid="page-tree"] [role="treeitem"]');
    var entries = [];
    var setsize = null;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var level = null;
      if (typeof item.getAttribute === "function") {
        var parsedLevel = parseInt(item.getAttribute("aria-level"), 10);
        if (!isNaN(parsedLevel) && parsedLevel > 0) level = parsedLevel;
        var parsedSetsize = parseInt(item.getAttribute("aria-setsize"), 10);
        if (
          !isNaN(parsedSetsize) &&
          parsedSetsize > 0 &&
          (setsize === null || parsedSetsize > setsize)
        ) {
          setsize = parsedSetsize;
        }
      }
      entries.push({
        title: inventoryItemTitle(item),
        type: inventoryItemType(item),
        level: level,
      });
    }
    return {
      entries: entries,
      total: setsize,
      treeCount: entries.length,
      setsize: setsize,
    };
  }

  // ---------------------------------------------------------------------
  // Signal assembly (personal profile verified 2026-12-05, workplace
  // tenant verified 2026-12-07):
  //   surface: meeting-notes URL shape -> "meeting-note", else from the
  //            path ("/p/" -> "loop-page", root -> "loop-home").
  //   storage: meeting notes -> personal (the owner's OneDrive). Else
  //            no "w" -> personal. With "w": member count >= 2 ->
  //            shared, <= 1 -> personal, button unreadable -> unknown.
  //            (A shared workspace whose only member is its creator
  //            still reads "personal"; nothing in the DOM separates it
  //            from My workspace. Known limitation.)
  //   shared:  meeting notes -> true (shared with the participants by
  //            nature). Otherwise always "unknown": page-level sharing
  //            leaves no trace in the URL payload or the DOM (member
  //            count never rises for page sharing, the unshared chip is
  //            new-page-only, the flyout is identical either way), and
  //            the share dialog is a cross-origin iframe. Neither
  //            member count nor chip absence is sharing evidence; the
  //            share moment is detected separately (S3, content.js).
  //   owner:   cannot be determined -> always "unknown".
  // ---------------------------------------------------------------------

  function readSignals(doc) {
    var url =
      (doc && doc.location && doc.location.href) || (doc && doc.URL) || "";
    var surface = classifySurface(url);
    var decoded = decodePageUrl(url);
    var data = decoded.ok ? decoded.data : null;

    var hasWorkspace = data ? !!data.w : null;
    // "w.u" is the workspace's own content URL (on the personal content
    // host), present on shared and unshared pages alike. It is kept in
    // the raw signals for diagnostics only; it is NOT sharing evidence.
    var workspaceContentUrl = !!(
      data &&
      data.w &&
      typeof data.w.u === "string" &&
      data.w.u.length > 0
    );
    var personalContentUrl = !!(
      data &&
      data.p &&
      typeof data.p.u === "string" &&
      data.p.u.indexOf("microsoftpersonalcontent.com") >= 0
    );

    var buttons = queryAll(doc, "button");
    var memberButtonText = null;
    var memberCount = null;
    var addToWorkspace = false;
    for (var i = 0; i < buttons.length; i++) {
      var text = elementText(buttons[i]);
      if (!text) continue;
      if (isAddToWorkspaceLabel(text)) addToWorkspace = true;
      var count = parseMemberCount(text);
      if (count !== null && memberCount === null) {
        memberCount = count;
        memberButtonText = text;
      }
    }

    var meeting = meetingNotesShape(data);
    if (meeting.isMeetingNotes) surface = "meeting-note";

    var storage = "unknown";
    var shared = "unknown";
    if (meeting.isMeetingNotes) {
      // The .loop file sits in one person's OneDrive (the organiser's,
      // or whoever first opened the notes) and is shared with the
      // meeting participants by nature.
      storage = "personal";
      shared = true;
    } else if (data) {
      if (!hasWorkspace) {
        storage = "personal";
      } else if (memberCount === null) {
        storage = "unknown";
      } else {
        storage = memberCount >= 2 ? "shared" : "personal";
      }
      // "shared" stays "unknown" here on purpose: no DOM signal proves
      // page-level sharing (see the header), so it is not claimed.
    }

    var signals = {
      surface: surface,
      storage: storage,
      shared: shared,
      owner: "unknown",
      ownerName: null,
    };
    var raw = {
      urlDecoded: decoded.ok,
      hasWorkspace: hasWorkspace,
      hasMeetingKey: meeting.hasMeetingKey,
      personalHost: meeting.personalHost,
      workspaceContentUrl: workspaceContentUrl,
      personalContentUrl: personalContentUrl,
      memberButtonText: memberButtonText,
      memberCount: memberCount,
      addToWorkspaceButton: addToWorkspace,
      workspaceName: hasWorkspace ? findWorkspaceName(buttons) : null,
      pageTitle: findPageTitle(doc),
      titleField: describeTitleField(doc, findPageTitle(doc)),
      sharedLocations: readSharedLocations(doc),
    };
    return { signals: signals, raw: raw };
  }

  global.ShareGuardAdapters = global.ShareGuardAdapters || {};
  global.ShareGuardAdapters.loop = {
    name: "loop-personal",
    version: "0.4.0",
    readSignals: readSignals,
    readInventory: readInventory,
    findTitleField: findTitleField,
    internals: {
      decodePageUrl: decodePageUrl,
      parseMemberCount: parseMemberCount,
      classifySurface: classifySurface,
      meetingNotesShape: meetingNotesShape,
      urlHost: urlHost,
      findTitleField: findTitleField,
    },
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
