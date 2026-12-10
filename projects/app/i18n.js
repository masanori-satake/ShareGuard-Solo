// ShareGuard-Solo i18n helper: the single place UI strings are looked up.
//
// t(key, subs) asks chrome.i18n.getMessage first, so the browser picks
// the message matching the UI language from _locales/<lang>/messages.json
// (default_locale "en" covers languages without a translation). When
// chrome.i18n is unavailable — fixture pages and plain-browser previews
// load these scripts without the extension APIs — or when it returns no
// message for the key, t falls back to the Japanese dictionary below.
// That dictionary mirrors _locales/ja/messages.json exactly; the i18n
// tests compare the two and fail on any drift, so the copy cannot
// silently diverge (edit both, or the test says which side is stale).
//
// apply(root) localises static markup: [data-i18n] sets textContent,
// [data-i18n-attr="attr:key;attr:key"] sets attributes, and an element
// carrying [data-i18n-title] sets document.title. It also aligns the
// document's lang with chrome.i18n.getUILanguage() when available.
// Markup keeps the Japanese wording as its literal text, so the page is
// already correct before apply runs (and stays correct if it never does).
(function (global) {
  "use strict";

  var FALLBACK_JA = {
    appName: "ShareGuard-Solo",
    appDesc:
      "共有中のLoopページや会議メモが個人の場所にあるときに警告し、持ち主の異動・退職で失われる前に共有ワークスペースへのコピーを促します。",
    actionTitle: "ShareGuard-Solo の設定を開く",
    optTitle: "ShareGuard-Solo 設定",
    optDiagHeading: "診断モード",
    optDiagLabel: "診断モード（ページ上に検出結果と信号の生値を表示する）",
    optDiagNote:
      "診断モードは、実機で「何をどう検出したか」をスクリーンショットで持ち帰るためのものです。通常はオフにしてください。",
    optInventoryHeading: "棚卸し",
    optInventoryLabel:
      "「棚卸し」ボタンを表示する（個人の場所にあるページの一覧）",
    optInventoryNote:
      "マイ ワークスペースや Copilot Page など、個人側に置かれたページで、ページ一覧が読めるときに左下へ表示します。一覧は画面で見える情報だけから作り、保存はしません。各ページが共有中かどうかは画面からは判定できません。",
    optOrgHeading: "組織設定の配布",
    optOrgNote:
      "組織の設定（推奨のコピー先リスト、刻印文言、ガイドラインへのリンクなど）を、ファイルまたは URL から取り込みます。取り込んだ設定は検証してから適用します（未知の項目は捨て、URL は https のものだけを使います）。組織設定がある項目は、個人の設定より組織設定が優先します。",
    optOrgLoading: "読み込み中…",
    optImportLabel: "ファイルから読み込む（JSON）",
    optExportButton: "現在の組織設定をファイルに書き出す",
    optExportNote:
      "書き出しにトークンは含まれません。組織設定が未適用のときは空の設定を書き出します。",
    optUrlLabel: "URL から取得（組織が公開している設定 JSON の URL）",
    optUrlSaveButton: "URL を登録して今すぐ取得",
    optUrlRefetchButton: "今すぐ再取得",
    optUrlNote:
      "登録時に、そのサイトへのアクセス許可を確認します。登録後は12時間ごとに自動で再取得し、失敗したときは前回の設定を保持して、上の状態欄にその旨を表示します。ブラウザでそのサイトにサインイン済みなら、そのセッションで取得します。",
    optTokenHeading: "Web Access Token（認証が要る取得先用）",
    optTokenStatusLabel: "状態:",
    optTokenUnset: "未設定",
    optTokenNote:
      "サインインのセッションでは取得できない置き場（Git サーバの raw / API エンドポイントなど）向けに、その URL 専用のトークンを Authorization ヘッダーで送ります。トークンはこの端末内にだけ保存し、同期も書き出しもしません。送り先は登録した URL のオリジンに限り、リダイレクト先へは送りません。読み取り専用スコープのトークンで足ります。",
    optTokenModeLabel: "ヘッダー形式",
    optTokenModeBearer: "Bearer（Authorization: Bearer トークン）",
    optTokenModeTemplate: "テンプレート（{token} を置換）",
    optTokenTemplateLabel: "テンプレート（形式がテンプレートのとき）",
    optTokenTemplatePlaceholder: "例: Token {token}",
    optTokenValueLabel: "トークン",
    optTokenValuePlaceholder: "設定済みのときは空欄のままで変更されません",
    optTokenSaveButton: "トークンを保存",
    optTokenClearButton: "トークンを削除",
    optDestHeading: "コピー先リスト",
    optDestNote:
      "バナーから共有ワークスペースにコピーするときの候補です。標準（組織設定）の項目は編集できませんが、関係のないものは非表示にできます（再取得しても非表示は維持されます）。自分の会議体・プロジェクトの格納先は個人の追加として足せます。",
    optDestOrgHeading: "標準（組織設定）",
    optDestPersonalHeading: "個人の追加",
    optDestNameLabel: "名前",
    optDestNamePlaceholder: "例: プロジェクトA 共有ワークスペース",
    optDestUrlLabel: "URL（https）",
    optDestAddButton: "コピー先を追加",
    optDraftHeading: "配布用設定を作る（管理者向け）",
    optDraftNote:
      "組織設定の JSON を手書きせずに作るための画面です。ここで作ったファイルを、メンバーの端末で上の「ファイルから読み込む」から取り込むか、URL で配布します。下書きはこの端末に自動で保存されます。コピー先の id は自動で付けます。配布済みのファイルを読み込んで編集を続けると id が維持され、メンバー側の「非表示」の設定が引き継がれます。検証は取り込み側と共通で、ここで作れたファイルはそのまま取り込めます。",
    optDraftDestHeading: "コピー先",
    optDraftDestAddButton: "コピー先の行を追加",
    optDraftStampLabel: "刻印文言（コピー元に残す注意書き）",
    optDraftStampNoteIntro: "空欄なら既定文を使います。使える差し込み: ",
    optStampVarDate: "（日付）、",
    optStampVarTitle: "（ページ名）、",
    optStampVarDestinationName: "（コピー先名）、",
    optStampVarDestinationUrl: "（コピー先 URL）、",
    optStampVarSourceUrl: "（元ページのリンク）、",
    optStampVarLink: "（コピー先ページのリンクを貼る場所）。",
    optDraftGuidelineLabel: "ガイドラインの URL（https）",
    optDraftSurfacesLabel: "対象画面:",
    optDraftSurfacesNote: "全部オンのときは項目ごと省略します。",
    optDraftStrengthLabel: "バナーの強さ",
    optDraftStrengthStandard: "標準",
    optDraftStrengthQuiet: "控えめ",
    optDraftDownloadButton: "JSON をダウンロード",
    optDraftApplyButton: "この内容を自分の組織設定として取り込む",
    optDraftClearButton: "下書きを消す",
    optDraftImportLabel: "配布済みのファイルから読み込んで編集を続ける（JSON）",
    optDraftNamePlaceholder: "名前（例: プロジェクトA 共有ワークスペース）",
    optDeleteButton: "削除",
    optDraftRowsHint: "（下書きの $rows$ 行目を確認してください）",
    optDraftInvalid:
      "使えない項目があるため、まだ出力できません: $items$（コピー先は名前と https の URL が必要です）$hint$",
    optNone: "なし",
    optOrgNotApplied:
      "組織設定は未適用です。ファイルの読み込みか URL の登録をすると適用されます。",
    optOrgSourceUrl: "取得元: URL $url$",
    optOrgSourceFile: "取得元: ファイル $name$",
    optOrgSourceFileUnnamed: "(名前なし)",
    optOrgSourceUnknown: "取得元: 不明",
    optOrgFetchedAt: "最終取得: $time$",
    optOrgAppliedDest: "適用中の内容: コピー先 $count$ 件",
    optOrgAppliedNone:
      "適用中の内容: まだありません（初回の取得が成功していません）",
    optOrgRefetchFailedKept:
      "直近の再取得で失敗しました（前回の設定を保持しています）: $error$ / 試行 $time$",
    optOrgFetchFailed: "直近の取得で失敗しました: $error$ / 試行 $time$",
    optTokenSetForUrl: "設定済み（登録中の URL 用）",
    optTokenSetForOtherUrl:
      "設定済み（別の URL 用。現在の URL には使われません）",
    optTokenSet: "設定済み",
    optOrgDestEmpty: "（組織設定のコピー先はありません）",
    optDestHideLabel: "（非表示）",
    optPersonalDestEmpty: "（個人の追加はありません）",
    optImportInvalidJson: "JSON として読めませんでした。",
    optImportInvalidFormat: "設定ファイルの形式が正しくありません。",
    optImportApplied: "適用しました。",
    optImportAppliedDropped:
      " 使えない項目 $count$ 件を除きました（$items$）。",
    optImportReadFailed: "ファイルを読めませんでした。",
    optUrlHttpsRequired: "https の URL を入力してください。",
    optUrlPermissionDenied:
      "アクセス許可が得られなかったため、登録できませんでした。",
    optUrlFetchedApplied: "取得して適用しました。",
    optUrlRegisteredFetchFailed: "登録しましたが取得に失敗しました: $error$",
    optUrlRefetchedApplied: "再取得して適用しました。",
    optUrlNotRegistered: "URL が登録されていません。",
    optUrlRefetchFailed: "再取得に失敗しました: $error$",
    optTokenRegisterUrlFirst: "先に URL を登録してください。",
    optTokenEnterRequired: "トークンを入力してください。",
    optTokenHeaderFailed: "ヘッダーを組み立てられません: $error$",
    optTokenSaved: "保存しました。",
    optTokenDeleted: "削除しました。",
    optDestAddFailed:
      "追加できませんでした。名前と https の URL を確認してください。",
    optDraftDownloaded: "shareguard-settings.json をダウンロードしました。",
    optDraftAppliedFileName: "shareguard-settings.json（作成モード）",
    optDraftApplied:
      "この端末の組織設定として取り込みました。上の状態欄で確認できます。",
    optDraftCleared: "下書きを消しました。",
    optDraftImported: "読み込みました。id は元のファイルのまま維持されます。",
    optDraftImportedDropped:
      " 使えない項目 $count$ 件は読み込まれませんでした（$items$）。",
    optListSeparator: "、",
    bannerPersonalShared:
      "このページは個人用に保存されているため、紛失のリスクがあります。持ち主の状況が変わると、共有しているメンバー全員がアクセスできなくなるおそれがあります。",
    bannerMeetingNoteSelf:
      "この会議メモは、あなたの個人スペース（OneDrive）に保存されています。個人スペースの文書には紛失のリスクがあります。",
    bannerMeetingNoteOtherNamed:
      "この会議メモは $name$ さんの個人スペースに保存されています。持ち主の状況が変わると、参加者全員がアクセスできなくなるおそれがあります。",
    bannerMeetingNoteOther:
      "この会議メモは 他のメンバーの個人スペースに保存されています。持ち主の状況が変わると、参加者全員がアクセスできなくなるおそれがあります。",
    bannerMeetingNotePersonal:
      "この会議メモは個人の場所にあります。持ち主のアカウントが削除されると、共有している人全員がアクセスできなくなるおそれがあります（紛失リスク）。\n共有ワークスペースにコピーしてから共有すると、チームの資産として残ります。",
    bannerShareMoment:
      "このページは個人の場所にあります。このまま共有をすると、持ち主のアカウントが削除されると共有先の全員がアクセスできなくなるおそれがあります（紛失リスク）。\n共有ワークスペースにコピーしてから共有すると、チームの資産として残ります。",
    guideDestinationQuoted: "「$name$」",
    guideDestinationGeneric: "コピー先の共有ワークスペース",
    guideDestinationNote:
      "コピー先が未登録です。設定画面の「コピー先リスト」で共有ワークスペースを登録すると、ここで選べるようになります。未登録のままでも、下の一般形の手順は使えます。",
    guideStampNote:
      "刻印文は入れる前に編集できます。$placeholder$ の部分は、コピー先ページを開いてそのリンクに差し替えてください。",
    guideTitle: "共有ワークスペースにコピーする手順",
    guideIntro:
      "拡張はLoopの画面を自動操作しません。次の順に操作してください。",
    guideCaution:
      "「ワークスペースに追加」ではなく「ワークスペースにコピー」を選んでください。追加はリンク参照で、実体と持ち主は個人側に残るため、紛失リスクは解消しません。",
    guideStepOpenTreeMenu:
      "左の一覧（ページ一覧）で、このページの行の「…」を開きます。",
    guideStepChooseCopy:
      "「ワークスペースにコピー」を選びます（隣の「ワークスペースに追加」ではありません）。",
    guideStepChooseDestination: "コピー先として$destination$を選びます。",
    guideStepChooseDestinationGeneric:
      "コピー先の共有ワークスペースを選びます。",
    guideStepConfirmCopy:
      "コピー先ページを開き、内容がそろっていて、以後はそちらが正本になることを確認します。",
    guideStampStep:
      "パネルの「ページの先頭に挿入」を押すと、元ページの冒頭に下の刻印文が入り、タイトル先頭に「$mark$」も自動で付きます（入らなかった分は、刻印文をコピーして貼る、タイトルの印を手作業で付けるなど、不足している分だけ補ってください）。刻印文のリンク部分は、コピー先ページのリンクに差し替えます。",
    guideEditLockStep:
      "元ページの「…」メニューから「ページをロックする」を選び、すぐに編集を止めます。コピー元を誤って編集し続けると、コピー先と内容が食い違ってしまいます。",
    guideSharingLockStep:
      "あわせて元ページの共有権限を、他のメンバーが編集できない状態に変更します。こちらは共有の範囲の話で、上記の編集ロックとは別です。元ページは削除しません。",
    guideMeetingTitle: "会議メモを共有ワークスペースへ残す手順",
    guideMeetingIntro:
      "会議メモはページ一覧（ツリー）に入らず、コピー用UIの場所は未確認です。そのため、現時点では手作業で内容をコピーする案内です。拡張はLoopの画面を自動操作しません。",
    guideMeetingStepCreate: "$destination$に新しいページを作ります。",
    guideMeetingStepCopyContent:
      "この会議メモの内容を新しいページへコピーし、見出し・表・リンクなどが欠けていないか確認します。",
    guideMeetingStepConfirm:
      "コピー先ページを開き、以後はそちらが正本になることを確認します。",
    guideMeetingStampStep:
      "パネルの「ページの先頭に挿入」を押すと、元の会議メモの冒頭に下の刻印文が入り、タイトル先頭に「$mark$」も自動で付きます（入らなかった分は、刻印文をコピーして貼る、タイトルの印を手作業で付けるなど、不足している分だけ補ってください）。刻印文のリンク部分は、コピー先ページのリンクに差し替えます。",
    guideMeetingEditLockStep:
      "元の会議メモの編集を止めます。「…」メニューに「ページをロックする」があれば選びます（会議メモで使えるかは未確認です）。コピー元を誤って編集し続けると、コピー先と内容が食い違ってしまいます。",
    guideMeetingSharingLockStep:
      "あわせて元の会議メモの共有権限を、他のメンバーが編集できない状態に変更します。こちらは共有の範囲の話で、上記の編集を止める操作とは別です。元の会議メモは削除しません（Teamsの会議からのリンクが切れるため）。",
    stampTitleMark: "【複製済み】",
    stampLinkPlaceholder: "〈コピー先ページのリンクを貼る〉",
    stampDatePlaceholder: "（日付）",
    stampPageTitlePlaceholder: "（ページ名）",
    stampDestinationUrlPlaceholder: "〈コピー先ワークスペースのURL〉",
    stampSourceUrlPlaceholder: "〈元ページのリンク〉",
    stampTemplateWithDestination:
      "このページは {date} に共有ワークスペース「{destinationName}」へ複製されました。以後の編集は複製先で行ってください。複製先: {link}。このページはマスターではありません。",
    stampTemplateGeneric:
      "このページは {date} に共有ワークスペースへ複製されました。以後の編集は複製先で行ってください。複製先: {link}。このページはマスターではありません。",
    stampInsertFailed:
      "挿入できませんでした。刻印文をコピーして、ページの先頭に貼ってください。",
    stampInserting: "挿入しています…",
    stampInserted:
      "ページの先頭に挿入しました。リンク部分をコピー先ページのリンクに差し替えてください。",
    stampAlreadyPresent:
      "刻印文はすでにページの先頭に入っています。二重には入れませんでした。",
    stampEmpty: "刻印文が空です。",
    stampInsertUnconfirmed:
      "挿入を確認できませんでした。ページの先頭を確認し、入っていなければ刻印文をコピーして貼ってください。",
    titleMarkApplied: "タイトル先頭に「$mark$」を付けました。",
    titleMarkAlready: "タイトルにはすでに「$mark$」が付いています。",
    titleMarkManual:
      "タイトルの印「$mark$」は自動で付けられなかったため、タイトル先頭に手作業で付けてください。",
    stampCopied: "コピーしました。",
    stampCopyFailed:
      "コピーできませんでした。刻印文を選択してコピーしてください。",
    invNote:
      "各ページが共有中かどうかは画面からは判定できないため、気になるページは個別に確認してください。会議メモはこの一覧に含まれません。",
    invUntitled: "（無題）",
    invButton: "棚卸し",
    invTitle: "個人の場所にあるページ $count$件",
    invTypePage: "通常ページ",
    invTypeOther: "その他",
    invCounts:
      "通常ページ $page$件 / Copilot Page $copilot$件 / その他 $other$件",
    invCountsPartial:
      "表示中の内訳：通常ページ $page$件 / Copilot Page $copilot$件 / その他 $other$件",
    invPartial:
      "表示中の $rendered$件 / 全 $total$件（スクロールで読み込まれる分は未取得）",
    uiCopyProcedure: "コピーの手順",
    uiLater: "後で",
    uiClose: "閉じる",
    uiDestinationLabel: "コピー先",
    uiDestinationOrg: "組織設定",
    uiDestinationPersonal: "個人の追加",
    uiDestinationWithLayer: "$name$（$layer$）",
    uiOpenOptions: "設定画面を開く",
    uiOpenDestination: "コピー先を開く",
    uiSteps: "手順",
    uiStampHeading: "元ページの刻印",
    uiTitleMark: "タイトル先頭の印: $mark$",
    uiStampLabel: "冒頭に入れる刻印文",
    uiInsertStamp: "ページの先頭に挿入",
    uiCopyStamp: "刻印文をコピー",
    uiGuidelineLink: "ガイドラインを開く",
  };

  function chromeI18n() {
    var c = global.chrome;
    return c && c.i18n && typeof c.i18n.getMessage === "function"
      ? c.i18n
      : null;
  }

  // Substitute $name$ / $1 placeholders in a fallback message. Named
  // placeholders take substitutions in order of first appearance, which
  // matches the placeholders table in messages.json (content "$1", ...).
  function substitute(message, subs) {
    if (!subs || subs.length === 0) return message;
    var order = {};
    return message.replace(/\$([A-Za-z0-9_]+)\$/g, function (whole, name) {
      var index;
      if (/^[0-9]+$/.test(name)) {
        index = Number(name) - 1;
      } else {
        if (!(name in order)) order[name] = Object.keys(order).length;
        index = order[name];
      }
      return index < subs.length && subs[index] != null
        ? String(subs[index])
        : whole;
    });
  }

  function t(key, subs) {
    var list = subs == null ? undefined : Array.isArray(subs) ? subs : [subs];
    var i18n = chromeI18n();
    if (i18n) {
      var message = i18n.getMessage(key, list);
      if (message) return message;
    }
    var fallback = FALLBACK_JA[key];
    return fallback ? substitute(fallback, list) : "";
  }

  function uiLanguage() {
    var i18n = chromeI18n();
    if (i18n && typeof i18n.getUILanguage === "function") {
      var lang = i18n.getUILanguage();
      if (lang) return lang.replace(/_/g, "-");
    }
    // No extension API: t() is serving the Japanese fallback, so the
    // document language is Japanese too.
    return "ja";
  }

  function apply(root) {
    var scope = root || global.document;
    if (!scope || typeof scope.querySelectorAll !== "function") return;
    var doc =
      scope.nodeType === 9 ? scope : scope.ownerDocument || global.document;

    scope.querySelectorAll("[data-i18n]").forEach(function (el) {
      var message = t(el.getAttribute("data-i18n"));
      if (message) el.textContent = message;
    });
    scope.querySelectorAll("[data-i18n-attr]").forEach(function (el) {
      el.getAttribute("data-i18n-attr")
        .split(";")
        .forEach(function (pair) {
          var at = pair.indexOf(":");
          if (at < 0) return;
          var attr = pair.slice(0, at).trim();
          var key = pair.slice(at + 1).trim();
          var message = attr && key ? t(key) : "";
          if (message) el.setAttribute(attr, message);
        });
    });
    var titleEl =
      scope.querySelector("[data-i18n-title]") ||
      (doc && doc !== scope ? doc.querySelector("[data-i18n-title]") : null);
    if (doc && titleEl) {
      var title = t(titleEl.getAttribute("data-i18n-title"));
      if (title) doc.title = title;
    }
    if (doc && doc.documentElement) {
      doc.documentElement.lang = uiLanguage();
    }
  }

  global.ShareGuardI18n = {
    t: t,
    apply: apply,
    uiLanguage: uiLanguage,
    // Exposed for the drift test against _locales/ja/messages.json.
    fallbackJa: FALLBACK_JA,
  };
})(typeof window !== "undefined" ? window : globalThis);
