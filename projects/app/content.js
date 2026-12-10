// ShareGuard-Solo content script: glue between settings, the adapter layer,
// the detection core, and the UI.
//
// Flow: pick an adapter (fixture when the page carries fixture attributes,
// otherwise the Loop adapter) -> read signals -> decide -> render.
//
// Loop is a single-page app: its toolbar can take seconds to render after
// the document loads, and moving between pages does not reload the
// document. Evaluation is therefore not one-shot: it retries while the
// DOM landmarks the Loop adapter needs are still missing, and it re-runs
// whenever the URL changes.
//
// Share moment (S3): page-level sharing state is not exposed in the DOM
// (workplace probing, 2026-12-07), so instead of judging an opened page,
// the warning fires when sharing starts — a click on the "共有"/"Share"
// button, or the share dialog appearing. Shown once per page view;
// dismissal is in-memory only (stateless principle).
//
// Inventory (S4): on a personally stored page whose page tree is
// present, a quiet "棚卸し" button opens a panel listing the pages in
// the personal space, read from the tree at click time. The tree does
// not expose sharing state and does not contain meeting notes; the
// panel copy says both bounds plainly.
//
// Guided copy flow: the banner's "コピーの手順" button opens a
// panel with the merged destination list (org layer minus hidden,
// plus personal additions; last used preselected), the procedure
// for the chosen destination, and the stamp text. The extension
// never operates Loop's menus — "ワークスペースにコピー" lives in
// the page tree's row menu beside the look-alike
// "ワークスペースに追加" (workplace probing, 2026-12-07), so the
// guidance names that menu and separates the two. The one write it
// offers is inserting the stamp at the top of the page body when
// the user presses that button, verified by reading the page back.
// Choosing a destination records it as last used, the one personal
// preference the stateless principle allows here.
(function () {
  "use strict";

  var SETTINGS_KEY = "shareguard.settings.v1";
  var ORG_KEY = "shareguard.org.v1";
  var RETRY_DELAYS_MS = [1000, 2000, 3000, 5000, 8000];
  var URL_WATCH_MS = 1000;

  function loadSettings(callback) {
    // Fixture pages opened from a plain local server have no chrome.* APIs;
    // there the diagnostics flag comes from ?sg-diagnostics=1 instead,
    // and the move panel shows its no-destination form.
    if (
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.local
    ) {
      var on = /[?&]sg-diagnostics=1(&|$)/.test(location.search);
      var inventoryButton = !/[?&]sg-inventory=0(&|$)/.test(location.search);
      callback({
        diagnostics: on,
        inventoryButton: inventoryButton,
        destinations: null,
        move: {
          destinations: [],
          selectedId: null,
          stampTemplate: null,
          guidelineUrl: null,
        },
        canOpenOptions: false,
      });
      return;
    }
    chrome.storage.local.get([SETTINGS_KEY, ORG_KEY], function (items) {
      var saved = (items && items[SETTINGS_KEY]) || {};
      var orgState = (items && items[ORG_KEY]) || null;
      var S = window.ShareGuardSettings;
      var personal = S ? S.normalizePersonal(saved) : null;
      var orgSettings =
        orgState && orgState.settings ? orgState.settings : null;
      var merged =
        S && personal
          ? S.mergeDestinations(orgSettings, personal)
          : { items: [], initialId: null };
      callback({
        diagnostics: !!saved.diagnostics,
        inventoryButton: saved.inventoryButton !== false,
        destinations: summarizeDestinations(merged, orgState),
        move: {
          destinations: merged.items,
          selectedId: merged.initialId,
          stampTemplate:
            orgSettings && orgSettings.stampTemplate
              ? orgSettings.stampTemplate
              : null,
          guidelineUrl:
            orgSettings && orgSettings.guidelineUrl
              ? orgSettings.guidelineUrl
              : null,
        },
        canOpenOptions: !!(
          chrome.runtime && typeof chrome.runtime.sendMessage === "function"
        ),
      });
    });
  }

  // The merged destination list (org layer minus hidden, plus personal
  // additions) as a one-line summary for the diagnostics panel: it
  // proves the settings pipeline reached the page. The list itself is
  // rendered only in the move panel, at click time.
  function summarizeDestinations(merged, orgState) {
    if (!merged || merged.items.length === 0) return null;
    var orgCount = 0;
    merged.items.forEach(function (d) {
      if (d.layer === "org") orgCount++;
    });
    return {
      total: merged.items.length,
      org: orgCount,
      personal: merged.items.length - orgCount,
      source: orgState && orgState.source ? orgState.source.type : "personal",
    };
  }

  function pickAdapter(doc) {
    var adapters = window.ShareGuardAdapters || {};
    // On the real Loop hosts, always use the real Loop adapter.
    var host = "";
    try {
      host =
        (doc && doc.location && doc.location.hostname) ||
        location.hostname ||
        "";
    } catch (e) {
      host = "";
    }
    if (
      host === "loop.cloud.microsoft" ||
      host === "loop.cloud.microsoft.com" ||
      host === "loop.microsoft.com"
    ) {
      return adapters.loop;
    }
    // Elsewhere (the local fixtures), use the fixture adapter when the page
    // carries fixture attributes, and fall back to the Loop adapter.
    if (adapters.fixture && adapters.fixture.looksLikeFixture(doc)) {
      return adapters.fixture;
    }
    return adapters.loop;
  }

  // Share-moment state, per page view (reset on URL change). Nothing is
  // persisted: dismissal lives only in these variables.
  var currentSignals = null;
  var currentRaw = null;
  var shareMomentShown = false;
  var shareMomentActive = false;
  var lastShareTrigger = null;

  function localDateString(now) {
    function pad(n) {
      return (n < 10 ? "0" : "") + n;
    }
    return (
      now.getFullYear() +
      "-" +
      pad(now.getMonth() + 1) +
      "-" +
      pad(now.getDate())
    );
  }

  // The surface the move guidance is for. The banner only fires on a
  // judged surface, so this is the current read, with the verdict
  // kind as a meeting-note fallback; anything else stays silent
  // rather than guessing a procedure.
  function moveSurface(verdict) {
    var surface = currentSignals && currentSignals.surface;
    if (
      surface === "loop-page" ||
      surface === "copilot-page" ||
      surface === "meeting-note"
    ) {
      return surface;
    }
    if (verdict && /^meeting-note-/.test(verdict.kind || "")) {
      return "meeting-note";
    }
    return null;
  }

  function recordLastUsedDestination(destination) {
    var S = window.ShareGuardSettings;
    if (
      !S ||
      !destination ||
      !destination.id ||
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.local
    ) {
      return;
    }
    // Re-read before writing so a preference changed in the options
    // page meanwhile is not overwritten by a stale snapshot.
    chrome.storage.local.get([SETTINGS_KEY], function (items) {
      var saved = (items && items[SETTINGS_KEY]) || {};
      var personal = S.recordLastUsedDestination(
        S.normalizePersonal(saved),
        destination.id,
      );
      var update = {};
      update[SETTINGS_KEY] = {
        diagnostics: !!saved.diagnostics,
        inventoryButton: personal.inventoryButton !== false,
        destinations: personal.destinations,
        hiddenOrgIds: personal.hiddenOrgIds,
        lastUsedId: personal.lastUsedId,
      };
      chrome.storage.local.set(update);
    });
  }

  function openOptionsPage() {
    if (
      typeof chrome === "undefined" ||
      !chrome.runtime ||
      typeof chrome.runtime.sendMessage !== "function"
    ) {
      return;
    }
    // Content scripts cannot call chrome.runtime.openOptionsPage;
    // the background worker owns that call.
    chrome.runtime.sendMessage(
      { type: "shareguard-open-options" },
      function () {
        void (chrome.runtime && chrome.runtime.lastError);
      },
    );
  }

  // --- Stamp insertion -------------------------------------------------
  // The panel's primary stamp action: insert the stamp at the top of
  // the page body, instead of copy-then-paste (user feedback,
  // 2026-12-07). This is the extension's only write into the host
  // page, and it happens only on that button press. Whether Loop's
  // editor accepts a synthetic insertText is unverified on a real
  // page, so success is claimed only when reading the editor back
  // shows the stamp near the top; anything else reports failure and
  // the panel points at the copy fallback. An editor that reverts
  // the DOM write (controlled-editor behaviour) therefore reads as
  // failure, not as a silent no-op.
  var STAMP_VERIFY_DELAY_MS = 400;
  // Real-machine check (2026-12-10): the first press only focused
  // the editor and inserted nothing; the second press inserted.
  // Focus, caret placement, and insertText ran synchronously, so
  // the insert landed before the editor's editing surface became
  // active and was dropped. One press now waits for the focus to
  // settle, inserts, verifies by reading back, and retries within
  // the same press while the stamp is not there yet.
  var STAMP_FOCUS_SETTLE_MS = 150;
  var STAMP_MAX_ATTEMPTS = 3;

  function isExtensionUi(node) {
    return !!(
      node &&
      typeof node.closest === "function" &&
      node.closest('[id^="shareguard-"]')
    );
  }

  // The page-body editor among the page's editable regions. The
  // title field is typically editable too and must not receive the
  // stamp, so title/search-labelled regions are excluded and the
  // largest remaining region wins — the body dwarfs the title.
  function findStampEditor(doc) {
    var nodes = doc.querySelectorAll(
      '[contenteditable="true"], [contenteditable=""], ' +
        '[contenteditable="plaintext-only"]',
    );
    var best = null;
    var bestArea = 0;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (isExtensionUi(node)) continue;
      var label =
        (typeof node.getAttribute === "function" &&
          node.getAttribute("aria-label")) ||
        "";
      if (/タイトル|title|検索|search/i.test(label)) continue;
      var rects =
        typeof node.getClientRects === "function" ? node.getClientRects() : [];
      if (!rects.length) continue;
      var area = rects[0].width * rects[0].height;
      if (area > bestArea) {
        best = node;
        bestArea = area;
      }
    }
    return best;
  }

  function editorHeadText(editor) {
    var text =
      typeof editor.innerText === "string"
        ? editor.innerText
        : editor.textContent || "";
    return text.slice(0, 4000);
  }

  function placeCaretAtEditorStart(doc, editor) {
    editor.focus();
    var selection = doc.getSelection && doc.getSelection();
    if (!selection) return false;
    var range = doc.createRange();
    // The start boundary of the editor itself, not the first text
    // node: leading empty blocks or non-text content must not push
    // the stamp below the top of the body.
    range.setStart(editor, 0);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  // After a verified insert, leave the caret just after the stamp
  // so typing continues below it. On an empty page the editor
  // otherwise snaps the caret back to the stamp's first character
  // (real-machine check, 2026-12-10). Best effort only: if the
  // stamp's last line cannot be located in a single text node, the
  // selection is left as the editor set it.
  function placeCaretAfterStamp(doc, editor, stampText) {
    try {
      var lines = String(stampText || "")
        .split(/\r?\n/)
        .map(function (line) {
          return line.trim();
        })
        .filter(Boolean);
      if (!lines.length || !doc.createTreeWalker) return;
      var headLine = lines[0];
      var lastLine = lines[lines.length - 1];
      // Concatenate the editor's text nodes so positions can be
      // compared across nodes, remembering where each node starts.
      var nodes = [];
      var text = "";
      var walker = doc.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
      var node;
      while ((node = walker.nextNode())) {
        nodes.push({ node: node, start: text.length });
        text += node.nodeValue;
      }
      // Anchor on the stamp's first line, then take the last line
      // at or after it: the last line's words may also occur inside
      // the first line, and the body's later text must not win.
      var headAt = text.indexOf(headLine);
      if (headAt < 0) return;
      var lastAt = text.indexOf(lastLine, headAt + headLine.length);
      if (lastAt < 0) lastAt = headAt + headLine.length - lastLine.length;
      if (lastAt < headAt) return;
      var caretAt = lastAt + lastLine.length;
      for (var i = nodes.length - 1; i >= 0; i--) {
        if (caretAt >= nodes[i].start) {
          var range = doc.createRange();
          range.setStart(nodes[i].node, caretAt - nodes[i].start);
          range.collapse(true);
          var selection = doc.getSelection && doc.getSelection();
          if (selection) {
            selection.removeAllRanges();
            selection.addRange(range);
          }
          return;
        }
      }
    } catch (e) {
      // Caret placement must never turn a verified insert into a
      // reported failure.
    }
  }

  // The stamp now ends with a paragraph break (see the insert
  // below), so the caret left at the stamp's last character would
  // type back into the stamp's own paragraph. When the read-back
  // shows a line/block break right after the stamp, step the caret
  // to the next paragraph so typing continues in a separate one.
  // Best effort: Selection.modify is Chromium's, and any failure
  // leaves the caret where placeCaretAfterStamp put it.
  function advanceCaretPastStampParagraph(doc, editor, stampText) {
    try {
      var lines = String(stampText || "")
        .split(/\r?\n/)
        .map(function (line) {
          return line.trim();
        })
        .filter(Boolean);
      if (!lines.length) return;
      var headText = editorHeadText(editor);
      var lastLine = lines[lines.length - 1];
      var at = headText.indexOf(lastLine);
      if (at < 0) return;
      var after = headText.slice(at + lastLine.length);
      if (!/^\s*\n/.test(after) && after.trim() !== "") return;
      var selection = doc.getSelection && doc.getSelection();
      if (selection && typeof selection.modify === "function") {
        selection.modify("move", "forward", "paragraph");
      }
    } catch (e) {
      // Caret placement must never turn a verified insert into a
      // reported failure.
    }
  }

  // --- Title mark ------------------------------------------------------
  // The same button press also prepends the title mark
  // (【複製済み】 / [Copied]) to the page title (user choice,
  // 2026-12-10: as a manual step it was simply missed). Finding
  // the title field is Loop DOM knowledge, so it lives in the Loop
  // adapter; the fixture adapter has no finder of its own, so the
  // Loop adapter's is used there too (the fixture page carries the
  // same タイトル-labelled field). The field's exact shape on a
  // real page is unmeasured, so the adapter is defensive and may
  // return null — then, or when the write does not read back, the
  // outcome is "manual" and the panel asks for the mark to be
  // added by hand. A title-mark failure never fails the stamp.
  // done(outcome): "applied" | "already" | "manual".
  function titleFieldText(field) {
    if (typeof field.value === "string") return field.value;
    return typeof field.innerText === "string"
      ? field.innerText
      : field.textContent || "";
  }

  function placeCaretAtFieldStart(doc, field) {
    field.focus();
    if (typeof field.setSelectionRange === "function") {
      try {
        field.setSelectionRange(0, 0);
        return true;
      } catch (e) {
        // Fall through to the selection API.
      }
    }
    var selection = doc.getSelection && doc.getSelection();
    if (!selection) return false;
    var range = doc.createRange();
    range.setStart(field, 0);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  }

  function applyTitleMark(done) {
    var core = window.ShareGuardCore;
    var adapters = window.ShareGuardAdapters || {};
    var adapter = pickAdapter(document);
    var finder =
      adapter && typeof adapter.findTitleField === "function"
        ? adapter.findTitleField
        : adapters.loop && adapters.loop.findTitleField;
    var mark =
      core && typeof core.titleMark === "function" ? core.titleMark() : "";
    if (!core || !finder || !mark) {
      done("manual");
      return;
    }
    var found = null;
    try {
      found = finder(
        document,
        (currentRaw && currentRaw.pageTitle) || document.title || null,
      );
    } catch (e) {
      found = null;
    }
    if (!found || !found.element) {
      done("manual");
      return;
    }
    var field = found.element;
    function markIsPresent() {
      try {
        return core.titleMarkPresent(titleFieldText(field), mark);
      } catch (e) {
        return false;
      }
    }
    if (markIsPresent()) {
      done("already");
      return;
    }
    function attempt(number) {
      try {
        if (!placeCaretAtFieldStart(document, field)) {
          done("manual");
          return;
        }
      } catch (e) {
        done("manual");
        return;
      }
      // Same focus-settle lesson as the stamp insert: writing in
      // the same synchronous turn as the focus is dropped.
      setTimeout(function () {
        if (markIsPresent()) {
          done("applied");
          return;
        }
        try {
          document.execCommand("insertText", false, mark);
        } catch (e) {
          done("manual");
          return;
        }
        setTimeout(function () {
          if (markIsPresent()) {
            done("applied");
          } else if (number < STAMP_MAX_ATTEMPTS) {
            attempt(number + 1);
          } else {
            done("manual");
          }
        }, STAMP_VERIFY_DELAY_MS);
      }, STAMP_FOCUS_SETTLE_MS);
    }
    attempt(1);
  }

  // stampText is what gets inserted (as edited in the panel);
  // detectionText is the unedited stamp used to recognise an
  // existing one. They are kept apart so editing the stamp in the
  // panel cannot hide an existing stamp and duplicate it.
  // done(result): { stamp: "inserted" | "already" | "empty" |
  // "failed", title: "applied" | "already" | "manual" | null }.
  // The title mark is attempted first (except for an empty stamp,
  // which marks nothing), and its outcome rides along whatever
  // the stamp does — including "already", so pressing the button
  // on a stamped page still completes a missing title mark.
  function insertStamp(stampText, detectionText, done) {
    var core = window.ShareGuardCore;
    var finished = false;
    var titleOutcome = null;
    function finish(stampResult) {
      if (!finished) {
        finished = true;
        done({ stamp: stampResult, title: titleOutcome });
      }
    }
    if (!core || typeof core.buildStampInsertText !== "function") {
      finish("failed");
      return;
    }
    var insertText = core.buildStampInsertText(stampText);
    if (!insertText) {
      finish("empty");
      return;
    }
    applyTitleMark(function (outcome) {
      titleOutcome = outcome;
      insertStampBody();
    });
    function insertStampBody() {
      var editor = findStampEditor(document);
      if (!editor) {
        finish("failed");
        return;
      }
      function stampIsPresent() {
        try {
          var headText = editorHeadText(editor);
          return (
            core.stampPresentNearTop(headText, detectionText) ||
            core.stampPresentNearTop(headText, stampText)
          );
        } catch (e) {
          return false;
        }
      }
      if (stampIsPresent()) {
        finish("already");
        return;
      }
      function attempt(number) {
        try {
          if (!placeCaretAtEditorStart(document, editor)) {
            finish("failed");
            return;
          }
        } catch (e) {
          finish("failed");
          return;
        }
        // Let the focus settle before inserting: inserting in the
        // same synchronous turn as the focus is what made the first
        // press a focus-only no-op on the real editor.
        setTimeout(function () {
          // Re-check before writing: a previous attempt may have
          // landed late, and inserting again would duplicate it.
          if (stampIsPresent()) {
            placeCaretAfterStamp(document, editor, stampText);
            advanceCaretPastStampParagraph(document, editor, stampText);
            finish("inserted");
            return;
          }
          try {
            // execCommand insertText is the path rich-text editors
            // are built to receive: Chromium fires beforeinput/input
            // for it, so framework editors can apply it to their
            // model. Its return value is not trusted either way —
            // the read-back below is the verdict.
            document.execCommand("insertText", false, insertText);
            // End the stamp as its own paragraph: plain newlines
            // left it running into the following text as one
            // paragraph/component (real-machine check,
            // 2026-12-10). insertParagraph is the editor's own
            // paragraph split; where an editor ignores it, the
            // stamp still lands and only the separation is lost.
            document.execCommand("insertParagraph", false, null);
          } catch (e) {
            finish("failed");
            return;
          }
          setTimeout(function () {
            var outcome = core.stampAttemptOutcome(
              stampIsPresent(),
              number,
              STAMP_MAX_ATTEMPTS,
            );
            if (outcome === "inserted") {
              placeCaretAfterStamp(document, editor, stampText);
              advanceCaretPastStampParagraph(document, editor, stampText);
              finish("inserted");
            } else if (outcome === "retry") {
              attempt(number + 1);
            } else {
              finish("failed");
            }
          }, STAMP_VERIFY_DELAY_MS);
        }, STAMP_FOCUS_SETTLE_MS);
      }
      attempt(1);
    }
  }

  function onMoveGuide(verdict) {
    var core = window.ShareGuardCore;
    var UI = window.ShareGuardUI;
    if (!core || !UI || typeof core.buildMoveGuide !== "function") return;
    var surface = moveSurface(verdict);
    if (!surface) return;
    // Settings are read fresh at click time: destinations may have
    // been registered (or the org list refetched) since page load.
    loadSettings(function (settings) {
      var move = settings.move || { destinations: [], selectedId: null };
      var destinations = move.destinations || [];
      var selected = null;
      destinations.forEach(function (destination) {
        if (move.selectedId && destination.id === move.selectedId) {
          selected = destination;
        }
      });
      if (!selected && destinations.length > 0) selected = destinations[0];

      function buildGuide(destination) {
        return core.buildMoveGuide({
          surface: surface,
          destination: destination,
          stampTemplate: move.stampTemplate,
          guidelineUrl: move.guidelineUrl,
          date: localDateString(new Date()),
          pageTitle:
            (currentRaw && currentRaw.pageTitle) || document.title || null,
          sourceUrl: location.href,
        });
      }

      UI.showMoveGuide(
        document,
        {
          destinations: destinations,
          selectedId: selected ? selected.id : null,
          guide: buildGuide(selected),
          canOpenOptions: !!settings.canOpenOptions,
        },
        {
          buildGuide: buildGuide,
          onDestinationChange: recordLastUsedDestination,
          onInsertStamp: insertStamp,
          onOpenOptions: openOptionsPage,
        },
      );
    });
  }

  function render(adapter, result, verdict, settings, inventorySummary) {
    var UI = window.ShareGuardUI;
    if (!UI) return;
    if (verdict.action === "banner") {
      UI.showBanner(document, verdict, onMoveGuide);
    } else if (!shareMomentActive) {
      UI.removeById(document, UI.IDS.banner);
    }
    // When shareMomentActive, the banner on screen is the share-moment
    // warning: leave it (or its absence, after dismissal) untouched.
    // Rendering never re-creates it, so "後で" stays dismissed.
    if (verdict.action === "subtle") {
      UI.showSubtle(document, verdict);
    } else {
      UI.removeById(document, UI.IDS.subtle);
    }
    if (inventoryEligible(result.signals, settings, inventorySummary)) {
      UI.showInventoryButton(document, onInventoryOpen);
    } else {
      UI.removeById(document, UI.IDS.inventoryButton);
      UI.removeById(document, UI.IDS.inventory);
    }
    // An open inventory panel is left as the user left it while the
    // page stays eligible; evaluation never reopens or refreshes it.
    if (settings.diagnostics) {
      UI.showDiagnostics(document, {
        adapterName: adapter.name,
        adapterVersion: adapter.version,
        verdict: verdict,
        signals: result.signals,
        raw: result.raw,
        inventory: inventorySummary
          ? {
              treeCount: inventorySummary.treeCount,
              setsize: inventorySummary.setsize,
              partial: inventorySummary.partial,
            }
          : null,
        destinations: settings.destinations || null,
      });
    } else {
      UI.removeById(document, UI.IDS.diagnostics);
    }
  }

  // Inventory (S4): adapters that can read the page tree expose
  // readInventory. The summary is read on every evaluation so the
  // button's presence follows the tree rendering (the settle/retry
  // cycle), and read again at click time so the panel shows the tree
  // as it stands when opened. Nothing is persisted.
  function readInventorySummary(adapter) {
    if (!adapter || typeof adapter.readInventory !== "function") return null;
    var core = window.ShareGuardCore;
    if (!core || typeof core.summarizeInventory !== "function") return null;
    var inv = adapter.readInventory(document);
    if (!inv || !Array.isArray(inv.entries)) return null;
    return core.summarizeInventory(inv.entries, inv.total);
  }

  // The button belongs to personally stored pages (My workspace /
  // Copilot Page context) with a readable page tree. Meeting notes
  // are excluded: they are not in the tree, and they already banner.
  // Unknown storage stays silent, as everywhere else.
  function inventoryEligible(signals, settings, inventorySummary) {
    if (!settings || settings.inventoryButton === false) return false;
    if (!signals || signals.storage !== "personal") return false;
    if (signals.surface !== "loop-page" && signals.surface !== "copilot-page") {
      return false;
    }
    return !!(inventorySummary && inventorySummary.treeCount >= 1);
  }

  function onInventoryOpen() {
    var adapter = pickAdapter(document);
    var summary = readInventorySummary(adapter);
    if (!summary || summary.treeCount < 1 || !window.ShareGuardUI) return;
    window.ShareGuardUI.showInventory(document, summary);
    // Refresh diagnostics with the inventory just read; render leaves
    // the open panel untouched while the page stays eligible.
    evaluate();
  }

  // The Loop adapter's DOM landmarks (the member-count button, the
  // add-to-workspace button) appear only once Loop has finished rendering.
  // Until one of them is seen on a page surface, the read is provisional
  // and worth retrying. Other adapters (fixtures) settle immediately.
  // On a workspace page the connection button — the only source of the
  // workspace name — renders LATER than those landmarks (verified on a
  // real page, 2026-12-05: the member count was already known while the
  // name stayed null), so the read is also provisional until the name
  // resolves; the retry budget bounds the wait either way.
  function isSettled(result) {
    var raw = result && result.raw;
    if (!raw || typeof raw.memberCount === "undefined") return true;
    if (result.signals.surface !== "loop-page") return true;
    if (!raw.urlDecoded) return true;
    if (raw.memberCount === null && raw.addToWorkspaceButton !== true) {
      return false;
    }
    if (raw.hasWorkspace && raw.workspaceName === null) return false;
    return true;
  }

  var retryIndex = 0;
  var retryTimer = null;
  var lastUrl = location.href;

  function evaluate() {
    var adapter = pickAdapter(document);
    if (!adapter) return;
    var result = adapter.readSignals(document);
    currentSignals = result.signals;
    currentRaw = result.raw || null;
    if (result.raw && typeof result.raw === "object") {
      result.raw.shareMomentTrigger = lastShareTrigger;
    }
    var verdict = window.ShareGuardCore.decide(result.signals);
    var inventorySummary = readInventorySummary(adapter);
    if (result.raw && typeof result.raw === "object") {
      result.raw.inventory = inventorySummary
        ? {
            treeCount: inventorySummary.treeCount,
            setsize: inventorySummary.setsize,
            total: inventorySummary.total,
            partial: inventorySummary.partial,
            counts: inventorySummary.counts,
          }
        : null;
    }
    loadSettings(function (settings) {
      render(adapter, result, verdict, settings, inventorySummary);
    });
    if (!isSettled(result) && retryIndex < RETRY_DELAYS_MS.length) {
      var delay = RETRY_DELAYS_MS[retryIndex++];
      retryTimer = setTimeout(evaluate, delay);
    }
  }

  function restart() {
    retryIndex = 0;
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    // A new page view: the share-moment warning may fire again.
    shareMomentShown = false;
    shareMomentActive = false;
    lastShareTrigger = null;
    if (window.ShareGuardUI) {
      window.ShareGuardUI.removeById(
        document,
        window.ShareGuardUI.IDS.inventoryButton,
      );
      window.ShareGuardUI.removeById(
        document,
        window.ShareGuardUI.IDS.inventory,
      );
      window.ShareGuardUI.removeById(
        document,
        window.ShareGuardUI.IDS.moveGuide,
      );
    }
    evaluate();
  }

  // --- Share-moment detection (S3) -------------------------------------
  // Two triggers, both exact-label matches via the core predicate:
  // a capture-phase click on the "共有"/"Share" button, and a
  // role="dialog" named "共有"/"Share" appearing in the DOM. The pure
  // eligibility decision lives in ShareGuardCore.decideShareMoment;
  // this is only the DOM wiring.

  function accessibleLabel(node) {
    if (!node || typeof node.getAttribute !== "function") return "";
    var aria = node.getAttribute("aria-label");
    if (aria) return aria;
    return typeof node.textContent === "string" ? node.textContent : "";
  }

  function onShareMoment(trigger) {
    lastShareTrigger = trigger;
    // Re-read the page's signals before judging: the snapshot from the
    // last evaluation can be stale (toolbar settled since, or an SPA
    // transition the URL watcher has not caught yet). evaluate() reads
    // synchronously and refreshes the diagnostics panel with the
    // trigger; its render preserves the banner shown below.
    evaluate();
    if (shareMomentShown) return;
    var core = window.ShareGuardCore;
    var verdict =
      core && typeof core.decideShareMoment === "function"
        ? core.decideShareMoment(currentSignals)
        : null;
    if (verdict && verdict.action === "banner" && window.ShareGuardUI) {
      shareMomentShown = true;
      shareMomentActive = true;
      window.ShareGuardUI.showBanner(document, verdict, onMoveGuide);
    }
  }

  function onDocumentClick(event) {
    var core = window.ShareGuardCore;
    if (!core || typeof core.isShareTriggerLabel !== "function") return;
    var target = event && event.target;
    if (!target || typeof target.closest !== "function") return;
    var button = target.closest("button");
    if (!button) return;
    if (core.isShareTriggerLabel(accessibleLabel(button))) {
      onShareMoment("click");
    }
  }

  function checkShareDialog(node) {
    var core = window.ShareGuardCore;
    if (!core || typeof core.isShareTriggerLabel !== "function") return false;
    if (!node || node.nodeType !== 1) return false;
    var dialogs = [];
    if (
      typeof node.getAttribute === "function" &&
      node.getAttribute("role") === "dialog"
    ) {
      dialogs.push(node);
    }
    if (typeof node.querySelectorAll === "function") {
      var found = node.querySelectorAll('[role="dialog"]');
      for (var i = 0; i < found.length; i++) dialogs.push(found[i]);
    }
    for (var j = 0; j < dialogs.length; j++) {
      if (core.isShareTriggerLabel(accessibleLabel(dialogs[j]))) {
        onShareMoment("dialog");
        return true;
      }
    }
    return false;
  }

  function watchShareMoment() {
    document.addEventListener("click", onDocumentClick, true);
    if (typeof MutationObserver === "undefined") return;
    var observer = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          if (checkShareDialog(added[j])) return;
        }
      }
    });
    var root = document.body || document.documentElement;
    if (root) observer.observe(root, { childList: true, subtree: true });
  }

  function watchUrl() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      restart();
    }
  }

  function start() {
    evaluate();
    watchShareMoment();
    setInterval(watchUrl, URL_WATCH_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
