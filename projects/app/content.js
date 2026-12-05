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
      callback({ diagnostics: on });
      return;
    }
    chrome.storage.local.get([SETTINGS_KEY, ORG_KEY], function (items) {
      var saved = (items && items[SETTINGS_KEY]) || {};
      callback({
        diagnostics: !!saved.diagnostics,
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

  function render(adapter, result, verdict, settings, inventorySummary) {
    var UI = window.ShareGuardUI;
    if (!UI) return;
    if (verdict.action === "banner") {
      UI.showBanner(document, verdict, function () {
        // TODO (later step): open the move flow with the destination list.
        console.info("[ShareGuard-Solo] move requested (not implemented yet)");
      });
    } else {
      UI.removeById(document, UI.IDS.banner);
    }
    if (verdict.action === "subtle") {
      UI.showSubtle(document, verdict);
    } else {
      UI.removeById(document, UI.IDS.subtle);
    }
    if (inventorySummary) {
      UI.showInventory(document, inventorySummary);
    } else {
      UI.removeById(document, UI.IDS.inventory);
    }
    if (settings.diagnostics) {
      UI.showDiagnostics(document, {
        adapterName: adapter.name,
        adapterVersion: adapter.version,
        verdict: verdict,
        signals: result.signals,
        raw: result.raw,
        inventory: inventorySummary
          ? { total: inventorySummary.total, atRisk: inventorySummary.atRisk }
          : null,
        destinations: settings.destinations || null,
      });
    } else {
      UI.removeById(document, UI.IDS.diagnostics);
    }
  }

  // Inventory (S4): adapters that can read a list screen expose
  // readInventory. The Loop adapter does not implement it yet, so on real
  // Loop pages nothing changes; the fixture adapter models the list
  // screen until a real one is observed.
  function readInventorySummary(adapter) {
    if (!adapter || typeof adapter.readInventory !== "function") return null;
    var core = window.ShareGuardCore;
    if (!core || typeof core.summarizeInventory !== "function") return null;
    var inv = adapter.readInventory(document);
    if (!inv || !inv.entries || inv.entries.length === 0) return null;
    return core.summarizeInventory(inv.entries);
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
    var verdict = window.ShareGuardCore.decide(result.signals);
    var inventorySummary = readInventorySummary(adapter);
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
    evaluate();
  }

  function watchUrl() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      restart();
    }
  }

  function start() {
    evaluate();
    setInterval(watchUrl, URL_WATCH_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
