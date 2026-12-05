// Options page: Step 1 exposes only the diagnostics toggle. The flag lives
// in chrome.storage.local (never synced: it is a per-device preference).
(function () {
  "use strict";

  var SETTINGS_KEY = "shareguard.settings.v1";
  var box = document.getElementById("diagnostics");

  chrome.storage.local.get(SETTINGS_KEY, function (items) {
    var saved = (items && items[SETTINGS_KEY]) || {};
    box.checked = !!saved.diagnostics;
  });

  box.addEventListener("change", function () {
    var update = {};
    update[SETTINGS_KEY] = { diagnostics: box.checked };
    chrome.storage.local.set(update);
  });
})();
