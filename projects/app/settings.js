// ShareGuard-Solo settings logic: pure functions, no DOM and no chrome.*
// access, so the same code runs in the options page, the background
// service worker, the content script, and the Node test suite.
//
// Three layers of state (all in chrome.storage.local, never synced):
//   personal  (shareguard.settings.v1): the diagnostics flag plus the
//             personal layer of the destination list (own additions,
//             hidden org ids, last used destination).
//   org state (shareguard.org.v1): the org settings as distributed by
//             file import or URL fetch, with their provenance. Only
//             validated data is ever stored here.
//   token     (shareguard.token.v1): the Web Access Token for the
//             registered settings URL. Kept apart from the settings so
//             it can never leak into an export or a distributed file.
//
// Distributed settings are data only: they are validated against a fixed
// schema, unknown keys are dropped, URLs must be https, and strings have
// length caps. Org settings win per item; the personal layer only holds
// what the org layer does not decide (spec memo, settings section).
(function (global) {
  "use strict";

  var FORMAT_VERSION = 1;
  // Refetch staleness threshold. The background worker checks hourly, so
  // an 11-hour threshold keeps the success-to-success gap under the
  // promised 12 hours even when the last fetch was a manual one.
  var FETCH_INTERVAL_MS = 11 * 60 * 60 * 1000;

  var LIMITS = {
    name: 100,
    url: 2048,
    stampTemplate: 500,
    id: 64,
    destinations: 200,
  };

  var ID_PATTERN = /^[A-Za-z0-9._-]+$/;

  function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function isHttpsUrl(value) {
    if (typeof value !== "string" || value.length > LIMITS.url) return false;
    try {
      var parsed = new URL(value);
      return parsed.protocol === "https:" && !!parsed.hostname;
    } catch (e) {
      return false;
    }
  }

  function cleanString(value, max) {
    if (typeof value !== "string") return null;
    var trimmed = value.trim();
    if (trimmed.length === 0 || trimmed.length > max) return null;
    return trimmed;
  }

  // One destination entry: { id, name, url }. Returns null when invalid.
  function validateDestination(item) {
    if (!isPlainObject(item)) return null;
    var id = cleanString(item.id, LIMITS.id);
    if (!id || !ID_PATTERN.test(id)) return null;
    var name = cleanString(item.name, LIMITS.name);
    if (!name) return null;
    if (!isHttpsUrl(item.url)) return null;
    return { id: id, name: name, url: item.url };
  }

  // Validate distributed org settings. Returns
  //   { settings, dropped, errors }
  // settings is null only when the input is not an object at all;
  // individual bad fields/items are dropped and named in `dropped`.
  function validateOrgSettings(input) {
    var dropped = [];
    var errors = [];
    var raw = input;
    if (isPlainObject(raw) && isPlainObject(raw.settings)) {
      raw = raw.settings;
    }
    if (!isPlainObject(raw)) {
      return { settings: null, dropped: dropped, errors: ["not-an-object"] };
    }

    var known = {
      destinations: true,
      stampTemplate: true,
      guidelineUrl: true,
      surfaces: true,
      bannerStrength: true,
      shareguardSettings: true,
    };
    Object.keys(raw).forEach(function (key) {
      if (!known[key]) dropped.push("key:" + key);
    });

    var settings = {};

    if (raw.destinations !== undefined) {
      var list = [];
      var seenIds = new Set();
      if (Array.isArray(raw.destinations)) {
        raw.destinations.forEach(function (item, index) {
          if (list.length >= LIMITS.destinations) {
            dropped.push("destinations[" + index + "]");
            return;
          }
          var valid = validateDestination(item);
          if (!valid) {
            dropped.push("destinations[" + index + "]");
            return;
          }
          if (seenIds.has(valid.id)) {
            dropped.push("destinations[" + index + "] (duplicate id)");
            return;
          }
          seenIds.add(valid.id);
          list.push(valid);
        });
      } else {
        dropped.push("destinations (not an array)");
      }
      settings.destinations = list;
    }

    if (raw.stampTemplate !== undefined) {
      var stamp = cleanString(raw.stampTemplate, LIMITS.stampTemplate);
      if (stamp) settings.stampTemplate = stamp;
      else dropped.push("stampTemplate");
    }

    if (raw.guidelineUrl !== undefined && raw.guidelineUrl !== null) {
      if (isHttpsUrl(raw.guidelineUrl)) {
        settings.guidelineUrl = raw.guidelineUrl;
      } else {
        dropped.push("guidelineUrl");
      }
    }

    if (raw.surfaces !== undefined) {
      if (isPlainObject(raw.surfaces)) {
        var surfaces = {};
        ["loop", "copilot", "teams"].forEach(function (key) {
          if (typeof raw.surfaces[key] === "boolean") {
            surfaces[key] = raw.surfaces[key];
          }
        });
        settings.surfaces = surfaces;
      } else {
        dropped.push("surfaces");
      }
    }

    if (raw.bannerStrength !== undefined) {
      if (raw.bannerStrength === "standard" || raw.bannerStrength === "quiet") {
        settings.bannerStrength = raw.bannerStrength;
      } else {
        dropped.push("bannerStrength");
      }
    }

    return { settings: settings, dropped: dropped, errors: errors };
  }

  // The file shape used for import/export and URL distribution.
  function buildExportJson(orgSettings) {
    var out = { shareguardSettings: FORMAT_VERSION };
    var source = orgSettings || {};
    Object.keys(source).forEach(function (key) {
      out[key] = source[key];
    });
    return out;
  }

  // Sanitize a stored personal record into a known shape. The personal
  // layer holds only: own destination additions, the org destination ids
  // the user hid, and the last used destination id.
  function normalizePersonal(raw) {
    var personal = { destinations: [], hiddenOrgIds: [], lastUsedId: null };
    if (!isPlainObject(raw)) return personal;
    if (Array.isArray(raw.destinations)) {
      var seen = new Set();
      raw.destinations.forEach(function (item) {
        var valid = validateDestination(item);
        if (valid && !seen.has(valid.id)) {
          seen.add(valid.id);
          personal.destinations.push(valid);
        }
      });
    }
    if (Array.isArray(raw.hiddenOrgIds)) {
      raw.hiddenOrgIds.forEach(function (id) {
        if (typeof id === "string" && ID_PATTERN.test(id)) {
          if (personal.hiddenOrgIds.indexOf(id) === -1) {
            personal.hiddenOrgIds.push(id);
          }
        }
      });
    }
    if (typeof raw.lastUsedId === "string" && ID_PATTERN.test(raw.lastUsedId)) {
      personal.lastUsedId = raw.lastUsedId;
    }
    return personal;
  }

  function clonePersonal(personal) {
    return {
      destinations: personal.destinations.slice(),
      hiddenOrgIds: personal.hiddenOrgIds.slice(),
      lastUsedId: personal.lastUsedId,
    };
  }

  // Personal-layer operations return { personal, error } and never mutate
  // their input. The caller supplies new destination ids (kept out of the
  // pure layer so tests stay deterministic).
  function addPersonalDestination(personal, candidate) {
    var valid = validateDestination(candidate);
    if (!valid) {
      return { personal: personal, error: "invalid-destination" };
    }
    var exists = personal.destinations.some(function (d) {
      return d.id === valid.id;
    });
    if (exists) return { personal: personal, error: "duplicate-id" };
    var next = clonePersonal(personal);
    next.destinations.push(valid);
    return { personal: next, error: null };
  }

  function removePersonalDestination(personal, id) {
    var next = clonePersonal(personal);
    next.destinations = next.destinations.filter(function (d) {
      return d.id !== id;
    });
    if (next.lastUsedId === id) next.lastUsedId = null;
    return next;
  }

  function setOrgDestinationHidden(personal, orgId, hidden) {
    var next = clonePersonal(personal);
    var has = next.hiddenOrgIds.indexOf(orgId) !== -1;
    if (hidden && !has) next.hiddenOrgIds.push(orgId);
    if (!hidden && has) {
      next.hiddenOrgIds = next.hiddenOrgIds.filter(function (id) {
        return id !== orgId;
      });
    }
    return next;
  }

  function recordLastUsedDestination(personal, id) {
    var next = clonePersonal(personal);
    next.lastUsedId = id;
    return next;
  }

  // The displayed destination list: org destinations (minus the ones the
  // user hid) first, then personal additions. Org entries win id
  // collisions — the org layer owns its stable ids. The initial selection
  // is the last used destination when it is still in the list.
  function mergeDestinations(orgSettings, personal) {
    var items = [];
    var seen = new Set();
    var orgList =
      orgSettings && Array.isArray(orgSettings.destinations)
        ? orgSettings.destinations
        : [];
    var hidden = new Set(personal.hiddenOrgIds || []);
    orgList.forEach(function (d) {
      if (hidden.has(d.id) || seen.has(d.id)) return;
      seen.add(d.id);
      items.push({ id: d.id, name: d.name, url: d.url, layer: "org" });
    });
    (personal.destinations || []).forEach(function (d) {
      if (seen.has(d.id)) return;
      seen.add(d.id);
      items.push({ id: d.id, name: d.name, url: d.url, layer: "personal" });
    });
    var initialId = null;
    if (
      personal.lastUsedId &&
      items.some(function (d) {
        return d.id === personal.lastUsedId;
      })
    ) {
      initialId = personal.lastUsedId;
    }
    return { items: items, initialId: initialId };
  }

  // Build the Authorization header value for a settings fetch.
  // tokenConfig: { mode: "bearer" | "template", template?: string }.
  // The token is only ever placed into this header, for the registered
  // URL; it is never part of the settings data itself.
  function buildAuthHeader(tokenConfig, token) {
    if (!tokenConfig || tokenConfig.mode === "none") return { header: null };
    if (typeof token !== "string" || token.trim() === "") {
      return { header: null, error: "token-empty" };
    }
    if (tokenConfig.mode === "bearer") {
      return { header: "Bearer " + token };
    }
    if (tokenConfig.mode === "template") {
      var template = tokenConfig.template;
      if (typeof template !== "string" || template.indexOf("{token}") === -1) {
        return { header: null, error: "template-missing-token" };
      }
      return { header: template.split("{token}").join(token) };
    }
    return { header: null, error: "unknown-mode" };
  }

  // Org-state records: { settings, source, fetchedAt, lastAttemptAt,
  // lastError }. A failed fetch keeps the previous settings and only
  // records the attempt (spec: 取得に失敗したら前回分を保持してその旨を出す).
  function applyFetchSuccess(previous, settings, source, now) {
    return {
      settings: settings,
      source: source,
      fetchedAt: now,
      lastAttemptAt: now,
      lastError: null,
    };
  }

  function applyFetchFailure(previous, message, now) {
    var base = previous || {
      settings: null,
      source: null,
      fetchedAt: null,
      lastAttemptAt: null,
      lastError: null,
    };
    return {
      settings: base.settings,
      source: base.source,
      fetchedAt: base.fetchedAt,
      lastAttemptAt: now,
      lastError: String(message || "fetch-failed"),
    };
  }

  function isStale(orgState, now) {
    if (!orgState || !orgState.source || orgState.source.type !== "url") {
      return false;
    }
    if (orgState.fetchedAt === null || orgState.fetchedAt === undefined) {
      return true;
    }
    return now - orgState.fetchedAt >= FETCH_INTERVAL_MS;
  }

  global.ShareGuardSettings = {
    FORMAT_VERSION: FORMAT_VERSION,
    FETCH_INTERVAL_MS: FETCH_INTERVAL_MS,
    LIMITS: LIMITS,
    isHttpsUrl: isHttpsUrl,
    validateDestination: validateDestination,
    validateOrgSettings: validateOrgSettings,
    buildExportJson: buildExportJson,
    normalizePersonal: normalizePersonal,
    addPersonalDestination: addPersonalDestination,
    removePersonalDestination: removePersonalDestination,
    setOrgDestinationHidden: setOrgDestinationHidden,
    recordLastUsedDestination: recordLastUsedDestination,
    mergeDestinations: mergeDestinations,
    buildAuthHeader: buildAuthHeader,
    applyFetchSuccess: applyFetchSuccess,
    applyFetchFailure: applyFetchFailure,
    isStale: isStale,
  };
})(typeof window !== "undefined" ? window : globalThis);
