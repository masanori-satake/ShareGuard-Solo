// Fixture adapter: reads signals from data-* attributes on the root element
// of a static fixture page. This is the reference implementation of the
// adapter interface, used for development and tests while no real Loop
// tenant is available at home.
//
// Adapter interface:
//   {
//     name: string,
//     version: string,
//     readSignals(doc) -> { signals, raw }
//     readInventory(doc) -> { entries }   (optional; list screens, S4)
//   }
// - signals: the normalised signal object consumed by ShareGuardCore.decide
// - raw:     the raw observed values, kept for the diagnostics panel
//
// Fixture attributes (on <html>):
//   data-sg-surface   loop-page | copilot-page | meeting-note
//   data-sg-storage   personal | shared
//   data-sg-shared    true | false
//   data-sg-owner     self | organizer | other
//   data-sg-owner-name  display name of the owner (when owner = other)
// Missing or unrecognised values normalise to "unknown", which the core
// treats as "show nothing".
(function (global) {
  "use strict";

  var SURFACES = ["loop-page", "copilot-page", "meeting-note"];
  var STORAGES = ["personal", "shared"];
  var OWNERS = ["self", "organizer", "other"];

  function pick(value, allowed) {
    return allowed.indexOf(value) >= 0 ? value : "unknown";
  }

  function normalise(raw) {
    return {
      surface: pick(raw.surface, SURFACES),
      storage: pick(raw.storage, STORAGES),
      shared:
        raw.shared === "true"
          ? true
          : raw.shared === "false"
            ? false
            : "unknown",
      owner: pick(raw.owner, OWNERS),
      ownerName: raw.ownerName || null,
    };
  }

  function readSignals(doc) {
    var root = doc && doc.documentElement;
    function attr(name) {
      if (!root || typeof root.getAttribute !== "function") return null;
      return root.getAttribute(name);
    }
    var raw = {
      surface: attr("data-sg-surface"),
      storage: attr("data-sg-storage"),
      shared: attr("data-sg-shared"),
      owner: attr("data-sg-owner"),
      ownerName: attr("data-sg-owner-name"),
    };
    return { signals: normalise(raw), raw: raw };
  }

  // Inventory (S4): a list screen is modelled as row elements carrying the
  // [data-sg-page] marker plus the same data-* attributes as a page, and a
  // data-sg-title. Returns one entry per row: { title, signals }.
  function readRow(row) {
    function attr(name) {
      if (!row || typeof row.getAttribute !== "function") return null;
      return row.getAttribute(name);
    }
    var raw = {
      surface: attr("data-sg-surface"),
      storage: attr("data-sg-storage"),
      shared: attr("data-sg-shared"),
      owner: attr("data-sg-owner"),
      ownerName: attr("data-sg-owner-name"),
    };
    return { title: attr("data-sg-title"), signals: normalise(raw), raw: raw };
  }

  function readInventory(doc) {
    if (!doc || typeof doc.querySelectorAll !== "function") {
      return { entries: [] };
    }
    var rows = doc.querySelectorAll("[data-sg-page]");
    var entries = [];
    for (var i = 0; i < rows.length; i++) {
      entries.push(readRow(rows[i]));
    }
    return { entries: entries };
  }

  function looksLikeFixture(doc) {
    var root = doc && doc.documentElement;
    if (!root || typeof root.getAttribute !== "function") return false;
    return (
      root.getAttribute("data-sg-surface") !== null ||
      root.getAttribute("data-sg-storage") !== null
    );
  }

  global.ShareGuardAdapters = global.ShareGuardAdapters || {};
  global.ShareGuardAdapters.fixture = {
    name: "fixture",
    version: "1.1",
    readSignals: readSignals,
    readInventory: readInventory,
    looksLikeFixture: looksLikeFixture,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
