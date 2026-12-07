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
// Step 1: the move button is a placeholder; the move flow is a later step.
(function () {
  "use strict";

  var SETTINGS_KEY = "shareguard.settings.v1";
  var ORG_KEY = "shareguard.org.v1";
  var RETRY_DELAYS_MS = [1000, 2000, 3000, 5000, 8000];
  var URL_WATCH_MS = 1000;

  function loadSettings(callback) {
    // Fixture pages opened from a plain local server have no chrome.* APIs;
    // there the diagnostics flag comes from ?sg-diagnostics=1 instead.
    if (
      typeof chrome === "undefined" ||
      !chrome.storage ||
      !chrome.storage.local
    ) {
      var on = /[?&]sg-diagnostics=1(&|$)/.test(location.search);
      var inventoryButton = !/[?&]sg-inventory=0(&|$)/.test(location.search);
      callback({ diagnostics: on, inventoryButton: inventoryButton });
      return;
    }
    chrome.storage.local.get([SETTINGS_KEY, ORG_KEY], function (items) {
      var saved = (items && items[SETTINGS_KEY]) || {};
      callback({
        diagnostics: !!saved.diagnostics,
        inventoryButton: saved.inventoryButton !== false,
        destinations: summarizeDestinations(saved, items && items[ORG_KEY]),
      });
    });
  }

  // The merged destination list (org layer minus hidden, plus personal
  // additions) as a one-line summary for the diagnostics panel: it proves
  // the settings pipeline reached the page without rendering the list
  // itself here (the banner's move flow is a later step).
  function summarizeDestinations(personalRecord, orgState) {
    var S = window.ShareGuardSettings;
    if (!S) return null;
    var personal = S.normalizePersonal(personalRecord);
    var orgSettings = orgState && orgState.settings ? orgState.settings : null;
    var merged = S.mergeDestinations(orgSettings, personal);
    if (merged.items.length === 0) return null;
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
  var shareMomentShown = false;
  var shareMomentActive = false;
  var lastShareTrigger = null;

  function onMovePlaceholder() {
    // TODO (later step): open the move flow with the destination list.
    console.info("[ShareGuard-Solo] move requested (not implemented yet)");
  }

  function render(adapter, result, verdict, settings, inventorySummary) {
    var UI = window.ShareGuardUI;
    if (!UI) return;
    if (verdict.action === "banner") {
      UI.showBanner(document, verdict, onMovePlaceholder);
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
      window.ShareGuardUI.showBanner(document, verdict, onMovePlaceholder);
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
