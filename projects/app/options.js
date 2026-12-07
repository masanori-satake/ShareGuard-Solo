// ShareGuard-Solo options page.
//
// State (all chrome.storage.local, never synced):
//   shareguard.settings.v1 — personal record: the diagnostics flag, the
//     inventory-button visibility preference, plus the personal layer
//     of the destination list (destinations, hiddenOrgIds, lastUsedId),
//     managed through ShareGuardSettings.
//   shareguard.org.v1 — org-state record written by file import here or
//     by the background worker's URL fetch (the worker owns fetching;
//     this page only edits records and asks it to refetch).
//   shareguard.token.v1 — the Web Access Token for the registered URL.
//     The token value is never rendered back into the page; the UI only
//     shows whether one is set.
//   shareguard.draft.v1 — the authoring-mode draft of a distributed
//     settings file (raw form values; converted and validated through
//     ShareGuardSettings when downloaded or applied).
(function () {
  "use strict";

  var S = window.ShareGuardSettings;
  var SETTINGS_KEY = "shareguard.settings.v1";
  var ORG_KEY = "shareguard.org.v1";
  var TOKEN_KEY = "shareguard.token.v1";
  var DRAFT_KEY = "shareguard.draft.v1";

  var state = {
    personalRecord: { diagnostics: false },
    personal: S.normalizePersonal(null),
    orgState: null,
    tokenRecord: null,
    draft: S.normalizeDraft(null),
  };

  function $(id) {
    return document.getElementById(id);
  }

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

  function persistPersonal() {
    var record = {
      diagnostics: !!state.personalRecord.diagnostics,
      inventoryButton: state.personal.inventoryButton !== false,
      destinations: state.personal.destinations,
      hiddenOrgIds: state.personal.hiddenOrgIds,
      lastUsedId: state.personal.lastUsedId,
    };
    state.personalRecord = record;
    var update = {};
    update[SETTINGS_KEY] = record;
    return storageSet(update);
  }

  function persistOrg() {
    var update = {};
    update[ORG_KEY] = state.orgState;
    return storageSet(update);
  }

  function persistDraft() {
    var update = {};
    update[DRAFT_KEY] = state.draft;
    return storageSet(update);
  }

  // ---- Authoring mode -------------------------------------------------
  // Rows are re-rendered only on structural changes (load, add, remove,
  // import, clear); typing updates state.draft in place so focus is
  // never lost mid-edit.

  function renderDraftRows() {
    var container = $("draft-dest-list");
    container.textContent = "";
    state.draft.destinations.forEach(function (d, index) {
      var row = document.createElement("div");
      row.className = "draft-row";
      var name = document.createElement("input");
      name.type = "text";
      name.placeholder = "名前（例: プロジェクトA 共有ワークスペース）";
      name.value = d.name;
      name.addEventListener("input", function () {
        state.draft.destinations[index].name = name.value;
        persistDraft();
      });
      var url = document.createElement("input");
      url.type = "url";
      url.placeholder = "URL（https）";
      url.value = d.url;
      url.addEventListener("input", function () {
        state.draft.destinations[index].url = url.value;
        persistDraft();
      });
      var del = document.createElement("button");
      del.type = "button";
      del.textContent = "削除";
      del.addEventListener("click", function () {
        state.draft.destinations.splice(index, 1);
        // Re-render synchronously: the rows hold their index in a
        // closure, so waiting for the save to finish would leave stale
        // rows that delete the wrong entry if clicked again meanwhile.
        renderDraftRows();
        persistDraft();
      });
      row.appendChild(name);
      row.appendChild(url);
      row.appendChild(del);
      container.appendChild(row);
    });
  }

  function renderDraft() {
    renderDraftRows();
    $("draft-stamp").value = state.draft.stampTemplate;
    $("draft-guideline").value = state.draft.guidelineUrl;
    $("draft-surface-loop").checked = !!state.draft.surfaces.loop;
    $("draft-surface-copilot").checked = !!state.draft.surfaces.copilot;
    $("draft-surface-teams").checked = !!state.draft.surfaces.teams;
    $("draft-strength").value = state.draft.bannerStrength;
  }

  function convertDraft() {
    var converted = S.draftToOrgSettings(state.draft);
    if (converted.dropped.length > 0) {
      // Dropped destination entries carry their original draft index;
      // point at the row (1-based) so the admin fixes the right one.
      var rows = converted.dropped
        .map(function (item) {
          var m = /^destinations\[(\d+)\]/.exec(item);
          return m ? Number(m[1]) + 1 : null;
        })
        .filter(function (n) {
          return n !== null;
        });
      var hint =
        rows.length > 0
          ? "（下書きの " + rows.join("、") + " 行目を確認してください）"
          : "";
      $("draft-result").textContent =
        "使えない項目があるため、まだ出力できません: " +
        converted.dropped.join(", ") +
        "（移動先は名前と https の URL が必要です）" +
        hint;
      return null;
    }
    $("draft-result").textContent = "";
    return converted.settings;
  }

  function downloadJson(json) {
    var blob = new Blob([JSON.stringify(json, null, 2)], {
      type: "application/json",
    });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "shareguard-settings.json";
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 5000);
  }

  function formatTime(ms) {
    if (!ms) return "なし";
    return new Date(ms).toLocaleString("ja-JP");
  }

  function renderOrgStatus() {
    var el = $("org-status");
    var org = state.orgState;
    if (!org) {
      el.textContent =
        "組織設定は未適用です。ファイルの読み込みか URL の登録をすると適用されます。";
      return;
    }
    var lines = [];
    if (org.source && org.source.type === "url") {
      lines.push("取得元: URL " + org.source.url);
    } else if (org.source && org.source.type === "file") {
      lines.push("取得元: ファイル " + (org.source.name || "(名前なし)"));
    } else {
      lines.push("取得元: 不明");
    }
    lines.push("最終取得: " + formatTime(org.fetchedAt));
    if (org.settings) {
      var count =
        org.settings.destinations && org.settings.destinations.length
          ? org.settings.destinations.length
          : 0;
      lines.push("適用中の内容: 移動先 " + count + " 件");
    } else {
      lines.push(
        "適用中の内容: まだありません（初回の取得が成功していません）",
      );
    }
    if (org.lastError) {
      lines.push(
        (org.settings
          ? "直近の再取得で失敗しました（前回の設定を保持しています）: "
          : "直近の取得で失敗しました: ") +
          org.lastError +
          " / 試行 " +
          formatTime(org.lastAttemptAt),
      );
    }
    el.textContent = lines.join("\n");
  }

  function renderTokenStatus() {
    var el = $("token-status");
    var rec = state.tokenRecord;
    var urlSource =
      state.orgState &&
      state.orgState.source &&
      state.orgState.source.type === "url"
        ? state.orgState.source.url
        : null;
    if (!rec || !rec.token) {
      el.textContent = "未設定";
      return;
    }
    if (urlSource && rec.forUrl === urlSource) {
      el.textContent = "設定済み（登録中の URL 用）";
    } else if (urlSource) {
      el.textContent = "設定済み（別の URL 用。現在の URL には使われません）";
    } else {
      el.textContent = "設定済み";
    }
    if (rec.mode) $("token-mode").value = rec.mode;
    if (rec.template) $("token-template").value = rec.template;
  }

  function renderDestinations() {
    var orgList = $("org-dest-list");
    orgList.textContent = "";
    var orgDests =
      state.orgState &&
      state.orgState.settings &&
      state.orgState.settings.destinations
        ? state.orgState.settings.destinations
        : [];
    if (orgDests.length === 0) {
      var empty = document.createElement("li");
      empty.textContent = "（組織設定の移動先はありません）";
      orgList.appendChild(empty);
    }
    orgDests.forEach(function (d) {
      var li = document.createElement("li");
      var label = document.createElement("label");
      label.className = "row";
      var box = document.createElement("input");
      box.type = "checkbox";
      box.checked = state.personal.hiddenOrgIds.indexOf(d.id) !== -1;
      box.addEventListener("change", function () {
        state.personal = S.setOrgDestinationHidden(
          state.personal,
          d.id,
          box.checked,
        );
        persistPersonal();
      });
      var name = document.createElement("span");
      name.textContent = d.name;
      label.appendChild(box);
      label.appendChild(name);
      label.appendChild(document.createTextNode("（非表示）"));
      var url = document.createElement("span");
      url.className = "url";
      url.textContent = d.url;
      li.appendChild(label);
      li.appendChild(url);
      orgList.appendChild(li);
    });

    var personalList = $("personal-dest-list");
    personalList.textContent = "";
    if (state.personal.destinations.length === 0) {
      var pEmpty = document.createElement("li");
      pEmpty.textContent = "（個人の追加はありません）";
      personalList.appendChild(pEmpty);
    }
    state.personal.destinations.forEach(function (d) {
      var li = document.createElement("li");
      var name = document.createElement("span");
      name.textContent = d.name;
      var url = document.createElement("span");
      url.className = "url";
      url.textContent = d.url;
      var spacer = document.createElement("span");
      spacer.className = "spacer";
      var del = document.createElement("button");
      del.type = "button";
      del.textContent = "削除";
      del.addEventListener("click", function () {
        state.personal = S.removePersonalDestination(state.personal, d.id);
        persistPersonal().then(renderAll);
      });
      li.appendChild(name);
      li.appendChild(url);
      li.appendChild(spacer);
      li.appendChild(del);
      personalList.appendChild(li);
    });
  }

  function renderAll() {
    $("diagnostics").checked = !!state.personalRecord.diagnostics;
    $("inventory-button").checked = state.personal.inventoryButton !== false;
    renderOrgStatus();
    renderTokenStatus();
    renderDestinations();
  }

  function load() {
    return storageGet([SETTINGS_KEY, ORG_KEY, TOKEN_KEY, DRAFT_KEY]).then(
      function (items) {
        state.personalRecord = items[SETTINGS_KEY] || { diagnostics: false };
        state.personal = S.normalizePersonal(state.personalRecord);
        state.orgState = items[ORG_KEY] || null;
        state.tokenRecord = items[TOKEN_KEY] || null;
        state.draft = S.normalizeDraft(items[DRAFT_KEY] || null);
        var urlSource =
          state.orgState &&
          state.orgState.source &&
          state.orgState.source.type === "url"
            ? state.orgState.source.url
            : "";
        if (urlSource) $("url-input").value = urlSource;
        renderAll();
        renderDraft();
      },
    );
  }

  function askWorkerRefetch() {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(
        { type: "shareguard-refetch" },
        function (res) {
          resolve(res || { status: "no-response" });
        },
      );
    });
  }

  function init() {
    $("diagnostics").addEventListener("change", function () {
      state.personalRecord.diagnostics = $("diagnostics").checked;
      persistPersonal();
    });

    $("inventory-button").addEventListener("change", function () {
      state.personal.inventoryButton = $("inventory-button").checked;
      persistPersonal();
    });

    $("import-file").addEventListener("change", function () {
      var file = $("import-file").files[0];
      if (!file) return;
      file
        .text()
        .then(function (text) {
          var data;
          try {
            data = JSON.parse(text);
          } catch (e) {
            $("import-result").textContent = "JSON として読めませんでした。";
            return;
          }
          var validated = S.validateOrgSettings(data);
          if (!validated.settings) {
            $("import-result").textContent =
              "設定ファイルの形式が正しくありません。";
            return;
          }
          state.orgState = S.applyFetchSuccess(
            state.orgState,
            validated.settings,
            { type: "file", name: file.name },
            Date.now(),
          );
          return persistOrg().then(function () {
            var note = "適用しました。";
            if (validated.dropped.length > 0) {
              note +=
                " 使えない項目 " +
                validated.dropped.length +
                " 件を除きました（" +
                validated.dropped.join(", ") +
                "）。";
            }
            $("import-result").textContent = note;
            renderAll();
          });
        })
        .catch(function () {
          $("import-result").textContent = "ファイルを読めませんでした。";
        });
    });

    $("export-btn").addEventListener("click", function () {
      var settings =
        state.orgState && state.orgState.settings
          ? state.orgState.settings
          : {};
      var blob = new Blob(
        [JSON.stringify(S.buildExportJson(settings), null, 2)],
        {
          type: "application/json",
        },
      );
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "shareguard-settings.json";
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 5000);
    });

    $("url-save").addEventListener("click", function () {
      var url = $("url-input").value.trim();
      if (!S.isHttpsUrl(url)) {
        $("url-result").textContent = "https の URL を入力してください。";
        return;
      }
      var origin = new URL(url).origin;
      chrome.permissions.request(
        { origins: [origin + "/*"] },
        function (granted) {
          if (!granted) {
            $("url-result").textContent =
              "アクセス許可が得られなかったため、登録できませんでした。";
            return;
          }
          var previous = state.orgState;
          state.orgState = {
            settings: previous ? previous.settings : null,
            source: { type: "url", url: url },
            fetchedAt: previous ? previous.fetchedAt : null,
            lastAttemptAt: null,
            lastError: null,
          };
          persistOrg()
            .then(function () {
              return askWorkerRefetch();
            })
            .then(function (res) {
              $("url-result").textContent =
                res.status === "ok"
                  ? "取得して適用しました。"
                  : "登録しましたが取得に失敗しました: " +
                    (res.error || res.status);
              return load();
            });
        },
      );
    });

    $("url-refetch").addEventListener("click", function () {
      askWorkerRefetch().then(function (res) {
        $("url-result").textContent =
          res.status === "ok"
            ? "再取得して適用しました。"
            : res.status === "no-url-source"
              ? "URL が登録されていません。"
              : "再取得に失敗しました: " + (res.error || res.status);
        return load();
      });
    });

    $("token-save").addEventListener("click", function () {
      var urlSource =
        state.orgState &&
        state.orgState.source &&
        state.orgState.source.type === "url"
          ? state.orgState.source.url
          : null;
      if (!urlSource) {
        $("token-result").textContent = "先に URL を登録してください。";
        return;
      }
      var entered = $("token-value").value;
      var existing =
        state.tokenRecord && state.tokenRecord.forUrl === urlSource
          ? state.tokenRecord.token
          : "";
      var token = entered || existing;
      if (!token) {
        $("token-result").textContent = "トークンを入力してください。";
        return;
      }
      var mode = $("token-mode").value;
      var template = $("token-template").value.trim();
      var check = S.buildAuthHeader({ mode: mode, template: template }, token);
      if (!check.header) {
        $("token-result").textContent =
          "ヘッダーを組み立てられません: " + (check.error || "unknown");
        return;
      }
      state.tokenRecord = {
        forUrl: urlSource,
        mode: mode,
        template: mode === "template" ? template : "",
        token: token,
      };
      var update = {};
      update[TOKEN_KEY] = state.tokenRecord;
      storageSet(update)
        .then(function () {
          $("token-value").value = "";
          $("token-result").textContent = "保存しました。";
          renderTokenStatus();
          return askWorkerRefetch();
        })
        .then(function () {
          return load();
        });
    });

    $("token-clear").addEventListener("click", function () {
      chrome.storage.local.remove(TOKEN_KEY, function () {
        state.tokenRecord = null;
        $("token-value").value = "";
        $("token-result").textContent = "削除しました。";
        renderTokenStatus();
      });
    });

    $("add-btn").addEventListener("click", function () {
      var result = S.addPersonalDestination(state.personal, {
        id: "p-" + Date.now().toString(36),
        name: $("add-name").value,
        url: $("add-url").value.trim(),
      });
      if (result.error) {
        $("add-error").textContent =
          "追加できませんでした。名前と https の URL を確認してください。";
        return;
      }
      $("add-error").textContent = "";
      $("add-name").value = "";
      $("add-url").value = "";
      state.personal = result.personal;
      persistPersonal().then(renderAll);
    });

    $("draft-dest-add").addEventListener("click", function () {
      var ids = state.draft.destinations.map(function (d) {
        return d.id;
      });
      state.draft.destinations.push({
        id: S.newDestinationId(ids, Date.now()),
        name: "",
        url: "",
      });
      persistDraft().then(function () {
        renderDraftRows();
        var inputs =
          $("draft-dest-list").querySelectorAll("input[type='text']");
        if (inputs.length > 0) inputs[inputs.length - 1].focus();
      });
    });

    $("draft-stamp").addEventListener("input", function () {
      state.draft.stampTemplate = $("draft-stamp").value;
      persistDraft();
    });
    $("draft-guideline").addEventListener("input", function () {
      state.draft.guidelineUrl = $("draft-guideline").value;
      persistDraft();
    });
    [
      ["draft-surface-loop", "loop"],
      ["draft-surface-copilot", "copilot"],
      ["draft-surface-teams", "teams"],
    ].forEach(function (pair) {
      $(pair[0]).addEventListener("change", function () {
        state.draft.surfaces[pair[1]] = $(pair[0]).checked;
        persistDraft();
      });
    });
    $("draft-strength").addEventListener("change", function () {
      state.draft.bannerStrength = $("draft-strength").value;
      persistDraft();
    });

    $("draft-download").addEventListener("click", function () {
      var settings = convertDraft();
      if (!settings) return;
      downloadJson(S.buildExportJson(settings));
      $("draft-result").textContent =
        "shareguard-settings.json をダウンロードしました。";
    });

    $("draft-apply").addEventListener("click", function () {
      var settings = convertDraft();
      if (!settings) return;
      state.orgState = S.applyFetchSuccess(
        state.orgState,
        settings,
        { type: "file", name: "shareguard-settings.json（作成モード）" },
        Date.now(),
      );
      persistOrg().then(function () {
        $("draft-result").textContent =
          "この端末の組織設定として取り込みました。上の状態欄で確認できます。";
        renderAll();
      });
    });

    $("draft-clear").addEventListener("click", function () {
      state.draft = S.normalizeDraft(null);
      persistDraft().then(function () {
        renderDraft();
        $("draft-result").textContent = "下書きを消しました。";
      });
    });

    $("draft-import-file").addEventListener("change", function () {
      var file = $("draft-import-file").files[0];
      if (!file) return;
      file
        .text()
        .then(function (text) {
          var data;
          try {
            data = JSON.parse(text);
          } catch (e) {
            $("draft-result").textContent = "JSON として読めませんでした。";
            return;
          }
          var validated = S.validateOrgSettings(data);
          if (!validated.settings) {
            $("draft-result").textContent =
              "設定ファイルの形式が正しくありません。";
            return;
          }
          state.draft = S.draftFromOrgSettings(validated.settings);
          return persistDraft().then(function () {
            renderDraft();
            var note = "読み込みました。id は元のファイルのまま維持されます。";
            if (validated.dropped.length > 0) {
              note +=
                " 使えない項目 " +
                validated.dropped.length +
                " 件は読み込まれませんでした（" +
                validated.dropped.join(", ") +
                "）。";
            }
            $("draft-result").textContent = note;
          });
        })
        .catch(function () {
          $("draft-result").textContent = "ファイルを読めませんでした。";
        });
    });

    load();
  }

  init();
})();
