// ShareGuard-Solo background service worker: owns the org-settings URL
// fetch pipeline (the options page only edits records and asks the
// worker to refetch, so the fetch logic lives in exactly one place).
// It also gives the toolbar icon its one job: the extension has no
// popup — the banner is the on-page UI — so clicking the icon opens
// the options page, which is where everything is configured.
//
// - On install/startup it registers an hourly alarm; when the alarm
//   fires (or the worker starts) and the stored URL source is stale
//   (11 hours, so a successful fetch is never more than 12 hours after
//   the previous one), it refetches.
// - The fetch sends the browser session (cookies) by default, so SSO
//   portals work when the user is signed in. When a Web Access Token is
//   stored for exactly this URL, its Authorization header is added.
// - Redirects are never followed (redirect: "manual"): a token must
//   never travel to a different origin, and a redirected settings file
//   is treated as a failed fetch, keeping the previous settings.
// - Whatever happens, the outcome is written back to the org-state
//   record: success replaces the settings; failure keeps them and
//   records the error for the options page to show.
importScripts("settings.js");

var ORG_KEY = "shareguard.org.v1";
var TOKEN_KEY = "shareguard.token.v1";
var ALARM_NAME = "shareguard-refetch";
// Hourly checks against the 11-hour staleness threshold in settings.js
// keep the success-to-success gap under 12 hours, including right after
// a manual fetch (a 12-hour alarm could otherwise drift to ~24 hours).
var ALARM_PERIOD_MINUTES = 60;

function storageGet(keys) {
  return new Promise(function (resolve) {
    chrome.storage.local.get(keys, resolve);
  });
}

function storageSet(update) {
  return new Promise(function (resolve) {
    chrome.storage.local.set(update, resolve);
  });
}

async function refetchNow() {
  var S = self.ShareGuardSettings;
  var items = await storageGet([ORG_KEY, TOKEN_KEY]);
  var orgState = items[ORG_KEY] || null;
  if (!orgState || !orgState.source || orgState.source.type !== "url") {
    return { status: "no-url-source" };
  }
  var url = orgState.source.url;
  var now = Date.now();
  // Generation marker of the state this fetch started from. The fetch
  // can take seconds; if the record changed meanwhile (a new source was
  // registered, a file was imported, another fetch landed), this result
  // is stale and must not overwrite the newer state — on the failure
  // path either, whose write-back carries the old record with it.
  var startKey = stateKey(orgState);

  var headers = {};
  var tokenRecord = items[TOKEN_KEY] || null;
  if (tokenRecord && tokenRecord.forUrl === url && tokenRecord.token) {
    var built = S.buildAuthHeader(
      { mode: tokenRecord.mode, template: tokenRecord.template },
      tokenRecord.token,
    );
    if (built.header) headers["Authorization"] = built.header;
  }

  var next;
  try {
    var response = await fetch(url, {
      credentials: "include",
      redirect: "manual",
      headers: headers,
    });
    if (response.type === "opaqueredirect" || response.status === 0) {
      next = S.applyFetchFailure(orgState, "redirected", now);
    } else if (!response.ok) {
      next = S.applyFetchFailure(orgState, "http-" + response.status, now);
    } else {
      var data = await response.json();
      var validated = S.validateOrgSettings(data);
      if (!validated.settings) {
        next = S.applyFetchFailure(orgState, "invalid-settings", now);
      } else {
        next = S.applyFetchSuccess(
          orgState,
          validated.settings,
          { type: "url", url: url },
          now,
        );
      }
    }
  } catch (e) {
    next = S.applyFetchFailure(
      orgState,
      "network-error: " + (e && e.message ? e.message : String(e)),
      now,
    );
  }
  // Single write path for fetch results, guarded by the generation
  // marker: re-read the record and write only if it is still the state
  // this fetch started from.
  var current = await storageGet([ORG_KEY]);
  if (stateKey(current[ORG_KEY] || null) !== startKey) {
    return { status: "superseded" };
  }
  var update = {};
  update[ORG_KEY] = next;
  await storageSet(update);
  return {
    status: next.lastError ? "failed" : "ok",
    error: next.lastError,
    fetchedAt: next.fetchedAt,
  };
}

function stateKey(orgState) {
  if (!orgState) return "none";
  return JSON.stringify([
    orgState.source || null,
    orgState.fetchedAt || null,
    orgState.lastAttemptAt || null,
  ]);
}

async function refetchIfStale() {
  var S = self.ShareGuardSettings;
  var items = await storageGet([ORG_KEY]);
  if (S.isStale(items[ORG_KEY] || null, Date.now())) {
    return refetchNow();
  }
  return { status: "fresh" };
}

function ensureAlarm() {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: ALARM_PERIOD_MINUTES });
}

chrome.runtime.onInstalled.addListener(function () {
  ensureAlarm();
  refetchIfStale();
});

chrome.runtime.onStartup.addListener(function () {
  ensureAlarm();
  refetchIfStale();
});

chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name === ALARM_NAME) refetchIfStale();
});

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message && message.type === "shareguard-refetch") {
    refetchNow().then(sendResponse);
    return true;
  }
  if (message && message.type === "shareguard-open-options") {
    // The move panel's no-destination form asks for the options page;
    // content scripts cannot open it themselves.
    chrome.runtime.openOptionsPage();
    sendResponse({ status: "ok" });
    return false;
  }
  return false;
});

chrome.action.onClicked.addListener(function () {
  chrome.runtime.openOptionsPage();
});
