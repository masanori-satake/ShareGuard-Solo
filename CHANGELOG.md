# Changelog

All notable changes to ShareGuard-Solo are documented here.
このプロジェクトの notable な変更はここに記録します。

## [0.8.10] - 2026-12-20

### English

- Rewrote the privacy policy (`projects/web/privacy.html`) in the series' unified format: English first, then Japanese, with the same eight sections in both languages (basic policy; data handled and where it is stored; external transmission; permissions; retention and deletion; disclosure to third parties; policy changes; contact), plus the existing disclaimer. The text states the actual behaviour verified against the code: settings, organisation settings, the authoring draft, and the Web Access Token live only in `chrome.storage.local` (never synced, token never exported or shown); the only network access is fetching the organisation settings file from an HTTPS URL the user optionally registers, with that origin's permission requested at registration time (`optional_host_permissions`), session cookies and that URL's token sent to that destination only, and redirects never followed. The README privacy badge wording is unchanged and now links to the public policy URL; publishing that URL still needs GitHub Pages to be enabled for this repository (the deploy-pages caller workflow is restored in this change so `projects/web` is published once Pages is on). No functional change, and no store submission for this version. The version bump accompanies this pull request because the shared version-bump check runs on it.

### 日本語

- プライバシーポリシー（`projects/web/privacy.html`）をシリーズ共通の型に書き換えた。英語→日本語の順で、日英とも同じ8節（基本方針、扱うデータと保存場所、外部送信、権限の利用目的、保持と削除、第三者提供、ポリシーの変更、問い合わせ）に、既存の免責事項を添えた。文面は実コードで裏を取った実態を述べている。設定、組織設定、配布用設定の下書き、Web Access Token は `chrome.storage.local` にのみ保存され（同期なし、トークンは書き出し対象外で画面にも表示されない）、外部通信は利用者が任意で登録した HTTPS URL からの組織設定ファイル取得だけで、その取得先のオリジンへの許可は登録時に確認し（`optional_host_permissions`）、セッション Cookie とその URL 専用トークンはその取得先にのみ送られ、リダイレクトは追跡しない。README の Privacy バッヂの文言は現行のまま、リンク先を公開ポリシー URL にした。その URL の公開には、このリポジトリで GitHub Pages を有効化することが別途必要である（Pages を有効化すれば `projects/web` が公開されるよう、deploy-pages の呼び出し側ワークフローを本変更で復活させた）。機能の変更はなく、この版はストアへ提出しない。共通の版数チェックがこのプルリクエストで走るため、版上げを合わせて行う。

## [0.8.9] - 2026-12-10

### English

- The "Insert at top of page" press now also adds the title mark ("[Copied]" / 【複製済み】) to the start of the page title automatically, and the stamp stands as its own paragraph. A real-machine check of 0.8.8 (2026-12-10) found the stamp inserting on the first press, but the title mark — until now a manual step in the procedure — was not there, and text typed after the stamp ran into it instead of forming a separate paragraph/component. The title field's exact DOM shape is unmeasured, so the Loop adapter (now 0.4.0) identifies it defensively, in order of confidence: the verified "タイトル"/"Title" textbox landmark, an editable element whose aria-label names the title, an editable heading carrying the page title, or the single editable element whose text is exactly the page title; ambiguity or no candidate means nothing is written, and the panel then asks for the mark to be added by hand. Which candidate matched is shown in diagnostics as `titleField`. The mark is never doubled, pressing the button on an already-stamped page still completes a missing mark, and a title-mark failure never fails the stamp — the panel reports both outcomes. The stamp insert now ends with the editor's own paragraph break (`insertParagraph`) instead of baked-in blank lines, and the caret steps to the following paragraph; where an editor ignores the break, the stamp still lands and only the separation is lost. The procedure's stamp step now says the mark is added automatically, with the copy/manual fallback kept. Seven unit tests pin the title-mark guard, the automatic-mark wording, and the title-field candidates including the ambiguous case (145 tests in total). No store submission for this version.

### 日本語

- 「ページの先頭に挿入」の押下で、タイトル先頭への印（【複製済み】／[Copied]）も自動で付くようになり、刻印文は独立した段落として入るようになった。0.8.8 の実機確認（2026-12-10）で、刻印文は1回目の押下で入るようになった一方、従来は手順文で手作業案内だったタイトルの印は付いておらず、刻印文の後に書いた文章も段落（コンポーネント）として分かれず地続きになることが分かった。タイトル欄の正確な DOM 形状は未実測のため、Loop アダプタ（0.4.0）は確信の高い順に防御的に特定する。確認済みの「タイトル」／"Title" テキストボックス、aria-label がタイトルを名指しする編集可能要素、ページタイトルを持つ編集可能な見出し、テキストがページタイトルとちょうど一致する唯一の編集可能要素の順で、曖昧な場合や候補が無い場合は何も書かず、パネルが手作業で付けるよう案内する。どの候補で特定したかは診断表示に `titleField` として出る。印は二重に付けず、刻印済みのページでボタンを押しても不足している印だけを補い、タイトル印の失敗が刻印文の失敗になることはない。パネルは両方の結果を表示する。刻印文の挿入は、埋め込んだ空行ではなくエディタ自身の段落区切り（`insertParagraph`）で終えるようにし、キャレットは次の段落へ進む。段落区切りを無視するエディタでは、刻印文自体は入り、分離だけが失われる。手順の刻印ステップは、印が自動で付く旨に書き換え、コピー／手作業の fallback は残した。タイトル印の二重防止、自動付与の手順文、曖昧な場合を含むタイトル欄候補を固定する単体テストを7件追加した（テスト合計145件）。この版はストアへ提出しない。

## [0.8.8] - 2026-12-10

### English

- The stamp now inserts on the first press of "insert at top". A real-machine check (2026-12-10) found the first press only focused the page body and the stamp appeared on the second press, on empty and non-empty pages alike: focus, caret placement, and the synthetic `insertText` ran synchronously, so the insert landed before the editor's editing surface became active and was dropped. One press now waits briefly for the focus to settle, inserts, verifies by reading the page back as before, and retries within the same press (up to three attempts) while the stamp is not there yet; each attempt re-checks for an existing stamp before writing, so a late-landing insert is never duplicated, and a stamp that still does not land reports failure and points at the copy fallback exactly as before. After a verified insert the caret is left just after the stamp, so typing continues below it instead of snapping back to its first character on an empty page. The edit-lock step in the copy procedure is now rendered bold on a highlighted ground: the same check found it easy to skim past late in the long procedure. Its wording is unchanged, and the sharing-permission step after it stays plain so the two locks remain distinct. The README's development-status notes now also say "コピー先" (copy destination), finishing the terminology unification; the remaining "移動" there is the factual statement that Loop has no move operation. Two unit tests pin the retry decision and the emphasised step (138 tests in total). No store submission for this version.

### 日本語

- 刻印文が「ページの先頭に挿入」の1回目の押下で入るようにした。実機確認（2026-12-10）で、空ページでも通常の文書でも、1回目は本文先頭にフォーカスが入るだけで、刻印文は2回目で初めて入ることが分かった。フォーカス、キャレット配置、合成の `insertText` が同期的に走っていたため、挿入がエディタ側の編集面が有効になる前に届いて捨てられていた。1回の押下の中で、フォーカスが落ち着くのを短く待ってから挿入し、従来通りページを読み戻して確認し、まだ入っていなければ同じ押下の中で再試行する（最大3回）。各試行は書き込む前に既存の刻印文を再確認するため、遅れて着地した挿入を二重に入れることはない。それでも入らない場合は従来通り失敗と表示し、コピーへの案内に落ちる。挿入を確認できた後はキャレットを刻印文の直後に置くため、空ページで刻印文の先頭にキャレットが戻らず、その下から書き続けられる。あわせて、コピー手順の編集ロックの手順を太字＋ハイライト表示にした。同じ確認で、長い手順の後半にあって気づかれにくいという指摘があったためである。文言は変えず、続く共有権限の手順は通常表示のままにして、2つのロックの区別を保った。README の開発状況の記述も「コピー先」に揃え、用語統一を完了した。残る「移動」は、Loop に移動という操作が無いという事実の説明である。再試行の判定と強調される手順を固定する単体テストを2件追加した（テスト合計138件）。この版はストアへ提出しない。

## [0.8.7] - 2026-12-08

### English

- Added the canonical store listing text under `store-listing/` (`chrome.md` and `edge.md`) ahead of the first store submission: name and short description matching `_locales`, detailed descriptions in Japanese and English, the planned category, and privacy-declaration notes. The extension is not yet submitted to either store. The root allowlist now permits `store-listing/`, and the README links to both files. No functional change, and no store submission for this version.

### 日本語

- 初回ストア提出に向け、掲載文の正本を `store-listing/`（`chrome.md` と `edge.md`）に置いた。名前と短い説明（`_locales` と一致）、日英の詳細説明、予定カテゴリ、プライバシー関連の申告メモを含む。両ストアとも未提出である。ルート許可リストに `store-listing/` を追加し、README から両ファイルへリンクした。機能の変更はなく、この版はストアへ提出しない。

## [0.8.6] - 2026-12-08

### English

- The in-page UI is now localised in English and Japanese (second of the UI i18n passes, after the options page in 0.8.5). All 70 content-script strings — the banner and subtle-note copy, the guided copy procedure for pages and meeting notes, the stamp text with its title mark and link placeholder, the stamp panel's insert/copy status lines, and the inventory button, panel, counts, and type labels — moved to `banner*` / `guide*` / `stamp*` / `inv*` / `ui*` keys in `_locales/en` and `_locales/ja`, read through the same `ShareGuardI18n.t` helper; the Japanese fallback dictionary in `i18n.js` mirrors the new keys exactly, as the drift test requires. The English wording keeps the established framing: the loss risk first, the remedy worded as copying into a shared workspace (never a move operation), and the stamp in English too ("[Copied]" title mark, a paste-the-link placeholder, and the not-the-master-copy notice). The last Japanese wording change from the terminology unification rides along: the in-page UI now says "コピー先" (copy destination) instead of "移動先", matching the options page since 0.8.5; apart from that, the Japanese rendering is unchanged. Detection labels are not display copy and stay out of the dictionaries — they match Loop's own screen — but the shared-locations flyout heading, previously matched in Japanese only, now also matches its English forms, joining the share button, member count, connection button, and title box, which already matched in both languages; a non-match still yields no signal rather than a guess. The fixture pages now load `i18n.js` first, mirroring the manifest order. The i18n tests grew by three (content-script keys exist in both locales with no orphans, no Japanese display copy remains in the content scripts outside detection labels and comments, and the core copy renders in English with no Japanese left and no move wording), plus an English/Japanese flyout-heading test (136 tests in total). A headless-Chromium harness with a `chrome.i18n` stub serving the English dictionary rendered the banner, the guided copy panel, the inventory button and panel, and the subtle note with no Japanese left; the Japanese rendering matches the previous wording apart from the "コピー先" change. No store submission for this version.

### 日本語

- ページ内 UI を日英化した（UI i18n 化の第2弾。設定画面は 0.8.5 で済んでいる）。content script 側の文字列70件すべて——バナーと控えめ表示の文言、ページと会議メモの案内手順、タイトル印とリンク差し込みを含む刻印文、刻印パネルの挿入／コピーの状態表示、棚卸しボタン・パネル・件数・種別ラベル——を `_locales/en`・`_locales/ja` の `banner*` / `guide*` / `stamp*` / `inv*` / `ui*` キーへ移し、同じ `ShareGuardI18n.t` 経由で読むようにした。`i18n.js` の日本語フォールバック辞書も新しいキーを含めて完全一致を保ち、ずれ検出テストがそれを固定する。英語文言は従来の方針を維持した。紛失リスクを前面に出し、対処は共有ワークスペースへのコピーとして書き（移動操作とは言わない）、刻印文も英語版を用意した（タイトル印 "[Copied]"、リンクを貼る場所の差し込み、正本ではない旨の注意書き）。あわせて用語統一の最後の1件として、ページ内 UI の「移動先」を「コピー先」に揃えた（設定画面は 0.8.5 から）。それ以外、日本語表示は従来文言と一致する。検出用ラベルは表示文言ではないため辞書には入れず、Loop 自身の画面への照合のままにした。ただし共有場所フライアウトの見出しは従来日本語のみの照合だったため、英語表記も照合対象に加えた（共有ボタン、メンバー数、接続ボタン、タイトル欄は従来から両対応）。一致しない場合は推測せず、信号なしのままである。フィクスチャページも manifest の順序に合わせて `i18n.js` を先頭に読み込むようにした。i18n テストを3件増やし（content script のキーが両ロケールに存在して孤児キーが無いこと、検出ラベルとコメント以外に日本語の表示文言が残っていないこと、コアの文言が英語で描画されて日本語も移動表現も残らないこと）、共有場所フライアウト見出しの日英照合テストも追加した（テスト合計136件）。英語辞書を返す `chrome.i18n` スタブ付きのヘッドレス Chromium ハーネスでバナー、案内パネル、棚卸しボタンとパネル、控えめ表示を描画し、日本語が残らないことを確認した。日本語表示は「コピー先」への変更を除いて従来文言と一致する。この版はストアへ提出しない。

## [0.8.5] - 2026-12-08

### English

- The options page is now localised in English and Japanese (first of the UI i18n passes; the in-page banner and panels follow later). A new `i18n.js` helper (`ShareGuardI18n.t` / `apply`) loads before the other app scripts in both the options page and the manifest's content scripts: `t` asks `chrome.i18n.getMessage`, so the browser picks the UI language from `_locales` (with `default_locale: en` covering other languages), and `apply` fills `[data-i18n]` text, `[data-i18n-attr]` attributes, the document title, and the `lang` attribute. When `chrome.i18n` is unavailable (fixture pages, plain-browser previews), `t` falls back to a Japanese dictionary inside `i18n.js` that mirrors `_locales/ja/messages.json` exactly — a test compares the two and fails on drift, so the copy cannot silently diverge. All 106 options strings moved to `opt*` keys in `_locales/en` and `_locales/ja`; the markup keeps the Japanese wording as its literal text, so the page reads correctly before `apply` runs. The English wording keeps the copy-based framing ("copy destinations", never a move operation) and the loss-risk emphasis. One Japanese wording change rides along, as decided earlier: "移動先" becomes "コピー先" throughout the options page, matching the banner's copy procedure; the in-page UI still says "移動先" until its own i18n pass. Fetch timestamps now format in the UI language instead of always `ja-JP`. Nine new i18n tests pin the en/ja key and placeholder lockstep, that every key referenced from `options.html`/`options.js` exists in both locales with no orphans, that no Japanese remains in `options.js` or the English messages, the fallback dictionary's exact match with `_locales/ja`, substitution, and `apply`'s text/attribute/title/lang handling (132 tests in total). A headless-Chromium harness with a `chrome.i18n` stub serving the English dictionary rendered the options page — including the dynamic organisation-status, token, destination, and draft rows — with no Japanese left, and the Japanese rendering matches the previous wording apart from the "コピー先" change. No store submission for this version.

### 日本語

- 設定画面を日英化した（UI i18n 化の第1弾。ページ内バナーとパネルは後続）。新しい `i18n.js`（`ShareGuardI18n.t` / `apply`）を設定画面と manifest の content scripts の両方で先頭に読み込む。`t` は `chrome.i18n.getMessage` に聞くため、ブラウザが UI 言語に合わせて `_locales` から文言を選び（対応言語以外は `default_locale: en` が受ける）、`apply` は `[data-i18n]` の本文、`[data-i18n-attr]` の属性、ドキュメントタイトル、`lang` 属性を置換する。`chrome.i18n` が無い環境（フィクスチャページや通常ブラウザでのプレビュー）では、`t` は `i18n.js` 内の日本語フォールバック辞書に落ちる。この辞書は `_locales/ja/messages.json` と完全一致させ、テストが両者を比較してずれを検出するため、二重管理が黙って食い違うことはない。設定画面の文字列106件をすべて `_locales/en`・`_locales/ja` の `opt*` キーへ移し、マークアップ側には日本語文言を literal のまま残したので、`apply` 前でも正しく読める。英語文言はコピーに基づく表現（"copy destinations"。移動操作とは言わない）と紛失リスク前面の方針を維持した。あわせて、決定済みだった用語統一として、設定画面の「移動先」を「コピー先」に揃えた（バナーのコピー手順に合わせたもの。ページ内 UI の「移動先」は、その i18n 化のときに揃える）。取得時刻の表示も固定の `ja-JP` から UI 言語に合わせた。i18n テスト9件を新設し、日英のキーとプレースホルダの対応、`options.html`/`options.js` から参照されるキーが両ロケールに存在して孤児キーが無いこと、`options.js` と英語メッセージに日本語が残っていないこと、フォールバック辞書と `_locales/ja` の完全一致、差し込み、`apply` の本文・属性・タイトル・lang の置換を固定した（テスト合計132件）。英語辞書を返す `chrome.i18n` スタブ付きのヘッドレス Chromium ハーネスで設定画面を描画し、動的な組織設定状態・トークン・コピー先・下書き行を含めて日本語が残らないことを確認した。日本語表示は「コピー先」への変更を除いて従来文言と一致する。この版はストアへ提出しない。

## [0.8.4] - 2026-12-08

### English

- Series-consistency fixes (audit item B3). The content script no longer matches `http://localhost/*`: that match dated from the initial skeleton, and the fixture pages load the app scripts themselves, so local verification keeps working without the extension injecting into every localhost page. There was never a `host_permissions` entry; the optional host permission stays, requested per destination only when an organisation-settings URL is registered. The manifest is now localised (`_locales/en` and `_locales/ja`, `default_locale: en`): name, description, and the action title come from `appName` / `appDesc` / `actionTitle`, the series-majority key names. The English description shrinks from 156 to 122 characters to fit the store's 132-character limit ("Warns when a shared Loop page or meeting note lives in a personal space, so it is not lost when its owner moves or leaves."), and a Japanese description (68 characters) joins it; neither carries a "Fully local" tagline, because the optional organisation-settings fetch is real network access and the wording must not claim otherwise. A privacy page (`projects/web/privacy.html`, the series' usual location, Japanese and English on one page) states the actual behaviour: detection is local, settings and the Web Access Token live only in `chrome.storage.local` (never synced, never exported), the only network access is the optional fetch from a user-registered settings URL (session cookies and that URL's token go to that destination only, redirects are never followed), and there is no tracking. New manifest tests pin the localisation, the 132-character limit, and the absence of localhost matches. The in-page and options UI remains Japanese-only for now; its string inventory was measured for a later i18n pass.

### 日本語

- シリーズ不統一の是正（監査 B3）。content script の matches から `http://localhost/*` を外した。この match は初期骨格の頃のもので、フィクスチャページはアプリのスクリプトを自前で読み込むため、拡張が localhost の全ページへ注入しなくてもローカル検証はそのまま動く。`host_permissions` は元々無く、任意 host permission は組織設定 URL の登録時に取得先ごとに確認する形のまま残した。manifest を i18n 化した（`_locales/en` と `_locales/ja`、`default_locale: en`）。名前・説明文・アクションタイトルはシリーズ多数派のキー名 `appName` / `appDesc` / `actionTitle` から引く。英語の説明文はストアの132字上限に収めるため156字から122字へ短縮し（"Warns when a shared Loop page or meeting note lives in a personal space, so it is not lost when its owner moves or leaves."）、日本語の説明文（68字）も追加した。どちらにも「完全ローカル／Fully local」型の文言は付けていない。組織設定 URL の任意取得は実在する外部通信であり、それが無いかのような言い方はしないためである。プライバシーページ（`projects/web/privacy.html`。シリーズの定位置に、日英を1ページに併記）を追加し、実態を明記した。検出はローカル完結、設定と Web Access Token は `chrome.storage.local` にのみ保存（同期なし、書き出し対象外）、外部通信はユーザーが任意で登録した設定 URL からの取得だけで、セッション Cookie とその URL 専用トークンはその取得先にのみ送られ、リダイレクトは追跡しない。トラッキングは無い。manifest のテストを新設し、i18n 化・132字上限・localhost match の不在を固定した。ページ内 UI と設定画面は当面日本語のままで、文字列の棚卸しは後日の i18n 化に向けて計測済みである。

## [0.8.3] - 2026-12-08

### English

- README badges now follow the series standard set (Version / License / Privacy: 100% Local); the extra Manifest V3 badge was removed. There is no store badge yet, so none was added. The manifest description was left unchanged: it already exceeds Chrome's 132-character short-description limit, and an unqualified "Fully local" would hide the one network access the extension can make — fetching the organisation settings file from a URL the user registered (see Privacy). No functional change.

### 日本語

- READMEのバッヂをシリーズ標準セット（Version / License / Privacy: 100% Local）に揃え、余分な Manifest V3 バッヂを削除しました。ストアバッヂはまだ無いため追加していません。manifest の説明文は変更していません。既に Chrome の短い説明の上限132字を超えているうえ、無条件の「Fully local」は、拡張が行いうる唯一のネットワークアクセス（利用者が登録したURLからの組織設定ファイル取得。Privacy参照）を隠してしまうためです。機能の変更はありません。

## [0.8.2] - 2026-12-08

### English

- The options page now reserves the scrollbar gutter (`scrollbar-gutter: stable`), matching the series-wide fix so the layout does not shift into a horizontal scrollbar. No functional change.

### 日本語

- 設定画面でスクロールバーの幅を常に確保するようにしました（`scrollbar-gutter: stable`）。シリーズ共通の横スクロール対策で、レイアウトが崩れて横スクロールが生じるのを防ぎます。機能の変更はありません。

## [0.8.1] - 2026-12-07

### English

- Banner wording now promises copying, never moving, and the stamp inserts at the top of the page. User feedback on the 0.8.0 banner: "共有ワークスペースへ移してから共有すると" implied a move operation Loop does not have — the only operation is "ワークスペースにコピー" — so the remedy sentence reads "共有ワークスペースにコピーしてから共有すると、チームの資産として残ります", the meeting-note banner says the same, and the button is "コピーの手順" (the copy procedure) because the panel is guidance, not the operation itself. The same sweep aligned the guidance panel title ("共有ワークスペースにコピーする手順"), the meeting-note manual-copy wording, the stamp step, the options page, and the README (both languages); "移動先" stays as the destination noun in settings, where it names where the copy goes rather than an operation. The remedy sentence is its own block line under the risk fact, and the banner wraps as a whole — text first, buttons after — so at narrow widths the text keeps the full row and the buttons drop below it, still full-size. The stamp's primary action is now "ページの先頭に挿入": inserting the stamp at the top of the page body is more intuitive than copy-then-paste. The title field is excluded, the largest editable region (the body) receives it, an already-stamped page is detected and never stamped twice, and success is claimed only when reading the page back shows the stamp near the top — an editor that refuses or reverts the synthetic insertion reports failure and points at the copy button, which remains as the fallback. The procedure now recommends locking the source page ("ページをロックする" in its "…" menu) immediately after stamping, so the source is not edited on by mistake and diverged from the copy; the edit lock and the sharing-permission change are named as separate things, and the meeting-note guidance says to stop editing the source without asserting that its lock is available (unconfirmed). The banner's risk line now names the concrete event — the owner's account being deleted. The title mark stays a manual step. Whether Loop's real editor accepts the insertion is unverified and heads the real-machine checklist; the fixture gained an editable page (title plus body) for the insert, double-insert, and fallback branches. Unit tests cover the wording, the two-line banner copy, and the stamp-presence judgement; a headless-Chromium run checks the banner at wide and narrow widths and the insertion flow on the fixture.

### 日本語

- バナーの文言をコピー前提に直し、刻印文はページの先頭に挿入するようにした。0.8.0 のバナーへの本人の指摘による。「共有ワークスペースへ移してから共有すると」は、Loop に無い「移動」という操作ができる誤解を招く。あるのは「ワークスペースにコピー」だけなので、対処文を「共有ワークスペースにコピーしてから共有すると、チームの資産として残ります」に直し、会議メモのバナーも同じ言い方に揃え、ボタンはパネルが案内であることに合わせて「コピーの手順」に変更した。同じ掃きで、案内パネルの題名（「共有ワークスペースにコピーする手順」）、会議メモの手作業コピーの文言、刻印の手順、設定画面、README（英日とも）を揃えた。「移動先」は、操作ではなくコピーの宛先を指す語として、設定まわりでは残している。対処文は紛失リスクの事実の下に独立した行で示し、バナーは全体で折り返すため、幅が狭くなっても本文は行幅いっぱいに読め、ボタンはその下に回って押しにくくならない。刻印文の主操作は「ページの先頭に挿入」にした。コピーバッファにコピーして貼るより、表示中のページ本文の先頭に入れる方が直感的だからである。タイトル欄は除外し、最も大きい編集可能領域（本文）に入れる。すでに入っている場合は検出して二重に入れず、成功と表示するのはページを読み戻して刻印文が先頭付近にあることを確認できた場合だけである。エディタが挿入を受け付けない、または書き換えを戻す場合は失敗と表示し、フォールバックとして残したコピーボタンへ案内する。手順には、刻印の直後に元ページの「…」メニューの「ページをロックする」で編集を止める推奨を明示した。コピー元を誤って編集し続けてコピー先と食い違わせないためで、編集ロックと共有権限の変更は別物として書き分けた。会議メモの案内では、元の会議メモの編集を止める旨を、ロックの可否は未確認として断定せずに書いた。バナーのリスク文は、持ち主のアカウントが削除されるという具体的な事象を名指しする形にした。タイトル印は今回も手作業のままである。実 Loop のエディタがこの挿入を受け付けるかは未検証で、実機確認項目の先頭に置いた。フィクスチャには編集可能ページ（タイトル＋本文）を追加し、挿入・二重挿入防止・フォールバックの分岐を確認できるようにした。単体テストで文言、バナーの2行構成、刻印の有無判定を押さえ、ヘッドレス Chromium で広い幅・狭い幅のバナーとフィクスチャでの挿入の流れを確認した。

## [0.8.0] - 2026-12-07

### English

- Added the banner's guided move flow. Workplace probing of the real menus (2026-12-07) found that neither a normal page's nor a Copilot Page's "…" menu has a copy item, and neither does a meeting note's: "ワークスペースにコピー" exists only in the page tree's row menu, immediately beside "ワークスペースに追加" — a link reference that leaves the entity and its owner on the personal side, so choosing it would look like a move while the loss risk stayed. The banner's move button (previously a placeholder) now opens a non-modal guidance panel on the right, opposite the page tree it asks the user to operate: choose from the configured destinations (organisation layer minus hidden, plus personal additions; the last used destination is preselected and recorded when changed), follow the tree-row copy procedure with the add/copy distinction stated outright, confirm the copy as the new master, stamp the source (title mark plus a copyable head notice), and lock the source's sharing permissions. The source is never deleted. The stamp text honours an organisation `stampTemplate` with `{date}`, `{title}`, `{destinationName}`, `{destinationUrl}`, `{sourceUrl}`, and `{link}` placeholders — `{link}` expands to an instruction to paste the copied page's link, because that link does not exist until the copy is made — and a configured guideline URL is linked from the panel. Meeting notes are not in the page tree and their copy UI location is still unconfirmed, so their guidance is an honest manual copy into a new page at the destination, followed by the same stamp and lock, with the source kept so the Teams meeting link survives. With no destination registered, the panel shows the generic procedure and offers to open the options page. The extension still never operates Loop's UI, and nothing is recorded beyond the last-used destination preference. Also fixed diagnostics reporting the inventory `setsize` as null whenever the whole tree rendered: the declared total is now reported as read, even when it equals the rendered count. Fixture pages now load `settings.js` first, mirroring the manifest order. 107 unit tests, plus a headless-Chromium run of the real extension covering destination preselection and change, stamp copying, last-used recording, the meeting-note guidance, and the no-destination form.

### 日本語

- バナーの移動フローを案内型で実装した。実際のメニューの確認（2026-12-07）で、通常ページと Copilot Page の「…」メニューにも、会議メモの「…」メニューにも、コピー系の項目が無いことが分かった。「ワークスペースにコピー」はページ一覧（ツリー）の行メニューにだけあり、すぐ隣には「ワークスペースに追加」が並んでいる。追加はリンク参照で、実体と持ち主は個人側に残るため、選ぶと移したつもりでも紛失リスクは解消しない。バナーの移動ボタン（従来はプレースホルダ）は、操作対象のページ一覧と反対側の右側に、モーダルでない案内パネルを開くようになった。設定済みの移動先（組織レイヤーから非表示を除いたもの＋個人の追加。前回使った先を初期選択し、変更時に記録する）を選び、追加とコピーの区別を明示したツリー行メニューの手順に沿ってコピーし、コピー先が正本になったことを確認して、元ページへ刻印（タイトル印＋コピーボタン付きの冒頭注記）し、共有権限をロックする。元ページは削除しない。刻印文は組織設定の `stampTemplate` に従い、`{date}`、`{title}`、`{destinationName}`、`{destinationUrl}`、`{sourceUrl}`、`{link}` の差し込みが使える。`{link}` は、コピー先ページのリンクがコピー前には存在しないため、リンクを貼る場所を示す文言に展開する。ガイドライン URL が設定されていればパネルからリンクする。会議メモはページ一覧に入らず、コピー用UIの場所も未確認のため、移動先に新規ページを作って手作業で内容を移す手順を正直に案内し、その後の刻印とロックは同じで、Teams の会議からのリンクを切らないよう元ページは残す。移動先が未登録の場合は一般形の手順を示し、設定画面を開くボタンも出す。拡張が Loop の画面を自動操作することはなく、保存するのは前回使った移動先の好みだけである。あわせて、ツリー全体が描画されたときに診断の棚卸し `setsize` が null になる問題を修正した。宣言された総数は、取得件数と等しい場合も読み取ったまま報告する。フィクスチャページはマニフェストの順序に合わせて `settings.js` を先に読み込むようにした。単体テスト107件に加え、実拡張をヘッドレス Chromium で動かし、移動先の初期選択と変更、刻印文のコピー、前回移動先の記録、会議メモの案内、移動先未登録時の表示を確認した。

## [0.7.0] - 2026-12-07

### English

- Added the S4 inventory against the real Loop page tree, replacing the 0.3.0 mock. Workplace probing (2026-12-07) found the list screen: a Fluent UI tree whose items carry the page title, the declared total (`aria-setsize`; My workspace showed 125), and a type icon distinguishing normal pages from Copilot Pages, while row avatar groups are not a sharing or owner signal. On a personally stored page (My workspace / Copilot Page context) with a readable tree, a quiet "棚卸し" button now sits in the bottom-left dock; it can be hidden in settings (default on). Clicking reads the tree at that moment and opens a panel headed "個人の場所にあるページ N件" with a breakdown by type and the titles in tree order. Because sharing state is not exposed anywhere in the screen, the panel never calls the listed pages at-risk: its footnote says sharing cannot be determined from the screen and that meeting notes are not included. When fewer rows rendered than the declared total, the panel says so instead of presenting a partial list as complete. Nothing is persisted beyond the button-visibility preference; no new permissions and no network access. Diagnostics gain the inventory tree count and declared total. Loop adapter 0.3.0; 99 unit tests. The 0.3.0 mock's inventory tests were replaced with the honest personal-space model they superseded.

### 日本語

- S4 棚卸しを、実際の Loop のページ一覧（ツリー）に対して実装し、0.3.0 のモックを置き換えた。職場での確認（2026-12-07）で一覧画面の実形が分かったためである。Fluent UI のツリーで、各行がページタイトル、宣言された総数（`aria-setsize`。マイ ワークスペースでは125件）、通常ページと Copilot Page を区別する種別アイコンを持つ。行のアバター群は共有・所有者の信号ではない。個人側に置かれたページ（マイ ワークスペース／Copilot Pages）で一覧が読めるとき、左下に静かな「棚卸し」ボタンを表示する（設定で非表示にでき、既定は表示）。押すとその時点のツリーを読み取り、「個人の場所にあるページ N件」の見出しで、種別の内訳とタイトルをツリー順に一覧する。共有状態は画面のどこにも出ていないため、一覧のページを紛失リスクありとは呼ばない。注記で、共有中かどうかは画面から判定できないこと、会議メモは含まれないことを明記する。描画された行数が宣言された総数より少ない場合は、一部だけの一覧を完全なものとして見せず、その旨を表示する。保存するのはボタンの表示設定だけで、新しい権限もネットワークアクセスもない。診断には棚卸しのツリー件数と宣言された総数を追加した。Loop アダプタは 0.3.0、単体テスト99件。0.3.0 モックの棚卸しテストは、置き換えた正直な個人スペース棚卸しのモデルに合わせて更新した。

## [0.6.0] - 2026-12-07

### English

- Share-moment warning (S3) and meeting-notes detection, from the workplace-tenant round (Step 4). Probing on a real work tenant proved page-level sharing state is not exposed in the Loop page DOM: sharing a page never raises the member-count button (My workspace is always 1), the "新規作成、未共有" chip exists only on newly created unshared pages, the "共有場所" flyout is identical shared/unshared, and the URL payload does not change. Warning on opening an already-shared personal page is therefore impossible from page signals, so the banner now fires at the moment sharing starts — a click on the "共有"/"Share" button or the share dialog appearing — on pages known to sit in personal storage (My workspace, Copilot Pages, workspace-less personal pages). It shows once per page view, dismissal is in-memory only, and unknown storage stays silent. Meeting notes are identifiable from their URL shape alone (an "m" meeting-metadata key, no "w", and "p.u" on the personal-OneDrive host), so they banner on open with owner-neutral wording — self versus other organiser is not distinguishable and is not presumed. Member count is no longer treated as sharing evidence anywhere. Loop adapter 0.2.0; diagnostics gain `hasMeetingKey`, `personalHost`, and `shareMomentTrigger`. 95 unit tests. Two existing tests that encoded the old premise (member count as sharing evidence; owner-unknown meeting notes staying silent) were updated to the new behaviour.

### 日本語

- 共有の瞬間の警告（S3）と会議メモ検出を追加した。職場テナントでの確認（Step 4）で、ページ単位の共有状態が Loop のページ画面には出ていないことが確定したためである。ページを共有してもメンバーボタンの人数は増えず（マイ ワークスペースは常に1人）、「新規作成、未共有」チップは新規作成直後の未共有ページだけに表示され、「共有場所」フライアウトは共有・未共有で同一、URL の中身も変わらない。共有済みの個人ページを開いた時点での警告は画面の信号からは不可能なので、バナーは共有を始める瞬間に出すようにした。「共有」ボタンのクリック、または共有ダイアログの出現を検知し、個人側に置かれていると判定できたページ（マイ ワークスペース、Copilot Pages、ワークスペース無しの個人ページ）で警告する。表示はページ表示ごとに1回まで、「後で」で閉じた状態はメモリ上だけに持ち、判定できないときは出さない。会議メモは URL の形（会議メタデータの `m` キーがあり、`w` が無く、`p.u` が個人用 OneDrive 側のホスト）から識別できるため、開いた時点でバナーを出す。自分が主催者か他者が主催者かは区別できないので、文言は所有者を前提にしない。メンバー数を共有の証拠として扱う判定は全廃した。Loop アダプタは 0.2.0。診断に `hasMeetingKey`、`personalHost`、`shareMomentTrigger` を追加した。単体テスト95件。旧前提を符号化していた既存テスト2件（メンバー数を共有の証拠とするもの、所有者不明の会議メモで沈黙するもの）は新しい挙動に合わせて更新した。

## [0.5.2] - 2026-12-05

### English

- Fixed the diagnostics `workspaceName` staying null on real Loop pages (Loop adapter 0.1.4). Root cause, established with the user's help by inspecting a real page's DOM: the connection button — the name's only source — renders later than the member-count landmarks, and the content script stopped re-reading as soon as the member count was known, so the name was never picked up. The read now stays provisional until the name resolves on workspace pages (within the existing retry budget). The inspection also established the button's real shape: its textContent is empty and the whole "<name> に接続しました" label lives in aria-label; the matcher now tests the merged element text, the aria-label, and the textContent as separate candidates so a longer unrelated text can never shadow a correct label. 81 unit tests, including the real button shape as a regression case.

### 日本語

- 実機の Loop ページで診断の `workspaceName` が null のままになる問題を修正した（Loop アダプタ 0.1.4）。原因は、本人の協力で実ページの DOM を調べ切って特定した: 名前の唯一の出所である接続ボタンは、メンバー数の目印より遅れて描画される。ところがコンテンツスクリプトはメンバー数が分かった時点で「読み取り完了」とみなして再試行を止めていたため、名前を拾う機会が無かった。ワークスペースのページでは名前が取れるまで読み取りを未完了とし、既存の再試行の枠内で読み直すようにした。調査ではボタンの実形も判明した: textContent は空で、「<名前> に接続しました」の文言全体が aria-label に入っている。照合は、要素の統合テキスト・aria-label・textContent を別々の候補として試す形にし、無関係に長い textContent が正しい aria-label を覆い隠さないようにした。単体テスト81件。実物のボタンの形を回帰ケースとして追加した。

## [0.5.1] - 2026-12-05

### English

- Fixed the Loop adapter's workspace-name reading (adapter 0.1.3). The diagnostics panel could show a wrong `workspaceName`: the adapter scanned the page's buttons in DOM order and returned the first that did not look like a toolbar label, and on a real page that was the sidebar toggle ("ナビゲーション バーを折りたたむ") — the same failure shape that previously produced the settings button and the account-manager label. The name is now read only from the toolbar's connection button, whose label is a formatted string ("<name> に接続しました", verified on a real page); when no such button is present the name is null rather than a guess, and the DOM-order scan and its exclusion list are removed. The adapter header's stale note about `w.u` (it is the workspace's own content URL, not sharing evidence) is corrected as well. 79 unit tests, including the real-page button set as a regression case, a no-connection-button case (name stays null), and a name that itself contains 接続.

### 日本語

- Loop アダプタのワークスペース名の読み取りを修正した（アダプタ 0.1.3）。診断パネルの `workspaceName` に誤った文字列が出ることがあった。ページ内のボタンを DOM 順に走査し、ツールバーらしくない最初のものを名前としていたため、実ページではサイドバーの開閉ボタン（「ナビゲーション バーを折りたたむ」）が拾われていた（以前に設定ボタンやアカウント マネージャーの文言が拾われたのと同じ形）。名前はツールバーの接続ボタン（「<名前> に接続しました」という定型文。実ページで確認済み）からのみ読むようにし、そのボタンが無ければ推測せず null とする。DOM 順の走査と除外リストは削除した。あわせて、アダプタ冒頭の `w.u` に関する古い注記（ワークスペース自身のコンテンツ URL であり、共有の証拠ではない）も訂正した。単体テスト79件。実ページのボタン構成を回帰ケースとして追加し、接続ボタンが無い場合は名前が null のままであること、名前に「接続」を含む場合も正しく取れることを確認した。

## [0.5.0] - 2026-12-05

### English

- Added the creation side of org settings: an authoring mode on the options page. An administrator builds the distributed settings file with a form — destination rows (ids are assigned automatically), the stamp template, a guideline URL, the target surfaces, and the banner strength — and the draft is kept on the device as they work. Conversion runs through the same `validateOrgSettings` the import side uses, so a file the form produces is a file the import side accepts; rows that would not validate are named and block the output instead of being silently dropped. A distributed file can be loaded back into the form to keep editing it, and the destination ids survive the round trip, so members' hidden choices carry over. The finished file can be downloaded, or applied directly as this device's org settings to try it. The toolbar icon also gains its job: the extension has no popup, so clicking the icon now opens the options page. 75 unit tests, plus a headless-Chromium run of the real extension for the authoring flow (fill the form, apply, reload and confirm the draft persisted).

### 日本語

- 組織設定の「作る側」を追加した。設定画面に作成モードを設け、管理者がフォームで配布用設定を作れるようにした（移動先の行（id は自動採番）、刻印文言、ガイドライン URL、対象画面、バナーの強さ）。下書きは作業中に端末へ自動保存される。変換は取り込み側と同じ `validateOrgSettings` を通すため、フォームで作れたファイルはそのまま取り込める。検証を通らない行は名前を挙げて出力を止める（黙って落とさない）。配布済みのファイルをフォームに読み戻して編集を続けることもでき、移動先の id が維持されるので、メンバー側の「非表示」の設定が引き継がれる。完成したファイルはダウンロードするか、この端末の組織設定としてそのまま取り込んで試せる。あわせて、ツールバーのアイコンに役割を与えた。ポップアップを持たない拡張なので、アイコンのクリックで設定画面を開くようにした。単体テスト75件と、実拡張をヘッドレス Chromium で動かした作成フローの確認（フォーム入力→取り込み→再読み込みで下書きが残っていること）。

## [0.4.0] - 2026-12-05

### English

- Added org-settings distribution and URL fetch (Steps 2 and 3). A new pure settings module (`settings.js`) validates distributed settings against a fixed schema before anything is stored — unknown keys are dropped, URLs must be https, strings have length caps — and merges the destination list's two layers: org destinations (never editable, but individually hideable, with the hiding kept across refetches) plus personal additions, with the last used destination as the initial selection. The options page imports and exports settings as JSON files, registers a settings URL (asking for that origin's host permission at registration), shows the fetch status (source, last fetch, last error), and manages the destination list. A background service worker owns the fetch pipeline: it refetches every 12 hours and on demand, sends the browser session (cookies) and — when one is set — the registered URL's Web Access Token as an Authorization header (the two can travel together; the header uses a Bearer preset or a `{token}` template), never follows redirects, and keeps the previous settings when a fetch fails. Tokens live only in chrome.storage.local under their own key, are never exported or synced, and the UI shows only whether one is set. The diagnostics panel gains a destinations line (merged count and source). Verified end to end at home: 69 unit tests, plus a headless-Chromium run of the real extension (file import, destination add/hide, worker refetch against a local settings server with the token header observed, and the diagnostics line on a fixture page). The banner's move flow remains a later step; the workplace round (Step 4) still covers the real Loop list screen.

### 日本語

- 組織設定の配布と URL 取得を追加（Step 2・3）。新しい設定モジュール（`settings.js`、純粋なロジック）が、配布された設定を固定スキーマで検証してから保存する（未知のキーは除去、URL は https のみ、文字列には長さ上限）。移動先リストは2層を合成する：組織の移動先（編集はできないが個別に非表示にでき、再取得しても非表示は維持される）と個人の追加で、初期選択は最後に使った移動先。設定画面では、設定 JSON の読み込み／書き出し、設定 URL の登録（登録時にそのオリジンへのアクセス許可を確認）、取得状態の表示（取得元・最終取得・直近のエラー）、移動先リストの管理ができるようになった。取得のパイプラインはバックグラウンドのサービスワーカーが担い、12時間ごとと要求時に再取得する。ブラウザのセッション（Cookie）で取得し、トークンが設定されていれば Authorization ヘッダーも併せて送り（両方が同時に送られる場合がある。ヘッダーは Bearer プリセット、または `{token}` テンプレート）、リダイレクトには決して追随せず、取得に失敗したら前回の設定を保持する。トークンは専用キーで chrome.storage.local にだけ保存し、書き出しにも同期にも含めず、画面では設定済みかどうかだけを示す。診断パネルには移動先の行（合成後の件数と取得元）を追加。自宅での確認：単体テスト69件に加え、実拡張をヘッドレス Chromium で動かして一連の流れを確認した（ファイル読み込み、移動先の追加／非表示、ローカルの設定サーバへのトークン付き再取得、フィクスチャ画面での診断行）。バナーの移動フローは後続ステップのまま。職場ラウンド（Step 4）では実 Loop の一覧画面を確認する。

## [0.3.1] - 2026-12-05

### English

- Removed the GitHub Pages deploy caller workflow (`.github/workflows/deploy-pages.yml`). This repository has no Pages site and no web content to publish; the caller only ran once — triggered by its own addition in the bootstrap commit — and failed because Pages is not enabled. No change to the extension itself. (The version bump accompanies this pull request: the shared version-bump check ran on this pull request and failed because the manifest version was unchanged.)

### 日本語

- GitHub Pages デプロイの呼び出し側ワークフロー（`.github/workflows/deploy-pages.yml`）を削除した。このリポジトリには Pages のサイトも公開する Web コンテンツもなく、呼び出しはブートストラップでファイル自体を追加したときに1回だけ走って、Pages が有効でないため失敗していた。拡張機能本体への変更はない。（このプルリクエストでは共通の版数チェックが走り、マニフェストの版が据え置きのため失敗したので、版上げを合わせて行う。）

## [0.3.0] - 2026-12-05

### English

- Added the S4 inventory mock. The detection core gains `summarizeInventory`, which classifies a list of pages in one pass — reusing the per-page verdicts, ordering banner first, then subtle, then the rest — and reports counts of at-risk pages. The fixture adapter gains `readInventory`, which reads modelled list-screen rows (`[data-sg-page]` elements carrying the usual `data-*` signals plus a title), and the UI gains an inventory panel that lists at-risk pages with their kind and owner information, followed by the count of pages that need nothing. A new fixture (`fixtures/inventory.html`) models a list screen with six pages: 3 banner, 1 subtle, 2 clear. The diagnostics panel now also carries the inventory totals, so one screenshot shows both. The design constraints hold: the inventory is built only from what the list screen itself shows (no Graph), and nothing is stored on the extension side (stateless). The real Loop adapter does not read list screens yet — that waits until a real list screen is observed at the workplace. Fixture adapter 1.1; 50 tests.

### 日本語

- S4 棚卸しのモックを追加。検出コアに `summarizeInventory` を追加し、ページの一覧をまとめて判定できるようにした（個別ページの判定を再利用し、バナー→控えめ表示→問題なしの順に並べ、紛失リスク件数を数える）。フィクスチャ用アダプタに `readInventory` を追加し、一覧画面を模した行（`[data-sg-page]` 要素に通常の `data-*` 信号とタイトルを持たせたもの）を読み取る。UI には棚卸しパネルを追加し、紛失リスクのあるページを種別と所有者情報つきで並べ、問題ないページの件数を続けて示す。新しいフィクスチャ（`fixtures/inventory.html`）は6ページの一覧画面を模し、バナー3件・控えめ表示1件・問題なし2件。診断パネルにも棚卸しの合計を載せ、スクリーンショット1枚で両方を確認できる。設計の制約は維持：一覧は画面で見える情報だけから作り（Graph は使わない）、拡張側には何も保存しない（ステートレス）。実 Loop 用アダプタの一覧読み取りはまだない。職場で実際の一覧画面を確認してから実装する。フィクスチャ用アダプタ 1.1、テスト50件。

## [0.2.4] - 2026-12-05

### English

- Corrected the sharing signal after a real-machine false positive: a freshly created, never-shared page showed the banner. Comparing an unshared page with a link-shared one on a real account showed their URL payloads are identical — "w.u" is the workspace's own content URL, present either way — and link sharing leaves no trace in the DOM at load (the share dialog is a cross-origin iframe). The adapter no longer treats "w.u" as sharing evidence (it is reported as workspaceContentUrl, diagnostics only); below a member count of 2 the shared signal is now "unknown" instead of a claim either way, so unshared pages stay silent. Consequence: on personal Loop, link-only sharing is undetectable and no longer raises the banner; the banner-positive case moves to the workplace-tenant round, where storage and sharing signals differ. Also fixed the diagnostics workspace name picking up the account button's "…のアカウント マネージャー" label. Adapter version 0.1.2; 42 tests.

### 日本語

- 実機の誤検出を受けて共有の信号を是正。作ったばかりの未共有ページにバナーが出たため、未共有ページとリンク共有済みページを実機で比べたところ、URL の中身は完全一致だった（`w.u` は共有の印ではなくワークスペース自体のコンテンツ URL で、どちらにも入っている）。リンク共有は読み込み時の画面にも痕跡が残らず、共有ダイアログは別ドメインの iframe で読めない。アダプタは `w.u` を共有の証拠として扱うのをやめ（診断専用の workspaceContentUrl として表示）、メンバー数2未満では shared を「不明」に倒すようにしたため、未共有ページではバナーが出なくなる。帰結として、個人用 Loop ではリンク共有だけのページは検出できず、バナーも出なくなる。バナーが出るケースの確認は、保管場所と共有の信号が異なる職場テナント側の回に移る。診断のワークスペース名がアカウントボタンの「…のアカウント マネージャー」を拾う問題も修正。アダプタ 0.1.2、テスト42件。

## [0.2.3] - 2026-12-05

### English

- Fixed member-count detection against a real personal Loop page: the workspace member button there reads "1メンバーの招待と管理" (invite and manage members), not the toolbar form "1 人のメンバー" the adapter expected, so the count was never found and the storage signal stayed "unknown". The parser now accepts both Japanese forms. Also fixed the workspace-name heuristic swallowing names that start with "Share" (such as "ShareGuard検証用") and skipping the app chrome buttons (create / search / notifications / settings) and the account-initials button; an untitled page's title box no longer reports its own "タイトル" label as the title. Adapter version 0.1.1; 41 tests.

### 日本語

- 個人用 Loop の実ページに合わせてメンバー数の検出を修正。実ページのワークスペースのメンバーボタンは「1メンバーの招待と管理」という文言で、アダプタが想定していたツールバー形式「1 人のメンバー」は無かったため、数が取れず保管場所が「不明」のままだった。日本語の両形式に対応した。あわせて、ワークスペース名の推定が「Share」で始まる名前（「ShareGuard検証用」など）を共有ボタンと誤認して吞む問題、アプリ側のボタン（新規作成／検索／通知／設定）やアカウントのイニシャルボタンを拾う問題、無題ページでタイトル欄のラベル「タイトル」自体をタイトルとして返す問題を修正。アダプタ 0.1.1、テスト41件。

## [0.2.2] - 2026-12-05

### English

- Fixed the read timing on real Loop pages: the content script read the page once at load, but Loop's toolbar (including the member-count button) can render seconds later, so the storage signal stayed "unknown" and nothing was shown. Evaluation now retries with backoff (about 19 seconds in total) until the adapter's DOM landmarks appear, re-renders from the latest read each time, and re-runs when the URL changes, so moving between Loop pages no longer needs a manual reload.

### 日本語

- 実 Loop ページでの読み取りタイミングを修正。コンテンツスクリプトは読み込み時に1回だけ読んでいたが、Loop のツールバー（メンバー数ボタン含む）は数秒遅れて描画されることがあり、保管場所の信号が「不明」のまま何も表示されなかった。アダプタの目印が現れるまで最大約19秒、間隔を空けて読み直し、その都度最新の読み取りで再描画するようにした。URL の変化でも再判定するので、Loop 内の画面遷移で F5 は不要になった。

## [0.2.1] - 2026-12-05

### English

- Fixed the content-script host matching: the real personal Loop lives on `loop.cloud.microsoft`, but the manifest and the adapter selection only named `loop.cloud.microsoft.com`, so the extension never ran on Loop pages at all (no banner, no diagnostics panel). The manifest now matches `loop.cloud.microsoft` (the `.com` and `loop.microsoft.com` hosts are kept), and the adapter selection accepts the same hosts.

### 日本語

- コンテンツスクリプトのホスト指定を修正。個人用 Loop の実ドメインは `loop.cloud.microsoft` だが、マニフェストとアダプタ選択は `loop.cloud.microsoft.com` しか見ていなかったため、Loop のページで拡張が一切動いていなかった（バナーも診断パネルも出ない）。マニフェストに `loop.cloud.microsoft` を追加し（`.com` と `loop.microsoft.com` は併記）、アダプタ選択も同じホストを受け付けるようにした。

## [0.2.0] - 2026-12-05

### English

- Real Loop adapter (personal-account profile), written from landmarks confirmed on a real personal Loop tenant: the page URL payload (`/p/<Base64url(JSON)>`) tells whether the page belongs to a workspace (`w`) and whether a share link exists (`w.u`); the member-count button ("N 人のメンバー" / "N member(s)") is the quantitative membership signal; pages outside any workspace are personal storage ("Ideas"), identified by the "ワークスペースに追加します" button.
- Signal mapping: no workspace in the URL means personal storage; in a workspace, 2 or more members means shared storage, 1 or fewer means personal, and an unreadable member button stays "unknown" (the core then shows nothing). A share link (`w.u`) marks the page shared even when the member count is 1. The owner signal stays "unknown" on personal Loop.
- Diagnostics raw values now include the URL decode summary, the member button's text and count, the add-to-workspace button's presence, the workspace name, and the page title. The share dialog (cross-origin iframe) is never read.
- The content script now selects the real Loop adapter on the Loop hosts; fixtures keep using the fixture adapter.
- Remaining adapter TODOs are the workplace-tenant differences only: "My workspace" (personal container) landmarks, Copilot Pages, and meeting notes.

### 日本語

- 実 Loop アダプタ（個人アカウント版プロファイル）を、個人用 Loop の実物で確認したランドマークから実装。ページ URL のペイロード（`/p/<Base64url(JSON)>`）でワークスペース所属（`w`）と共有リンクの有無（`w.u`）が分かり、メンバー数ボタン（「N 人のメンバー」/「N member(s)」）がメンバー数の定量シグナル。ワークスペース外のページは「ワークスペースに追加します」ボタンで識別できる個人領域（アイデア）。
- 信号マッピング: URL にワークスペースが無ければ個人保管。ワークスペース内ではメンバー数 2 以上で共有保管、1 以下で個人保管、メンバー数ボタンが取れなければ「不明」（コアは何も出さない）。共有リンク（`w.u`）があればメンバー数が 1 でも共有中とする。所有者の信号は個人版では確定できないため「不明」のまま。
- 診断の生値に、URL デコードの要約、メンバー数ボタンのテキストと数値、「ワークスペースに追加します」ボタンの有無、ワークスペース名、ページタイトルが入るようになった。共有ダイアログ（クロスオリジン iframe）は読まない。
- コンテンツスクリプトは Loop のホストでは実アダプタを選ぶようになった。フィクスチャは従来どおりフィクスチャ用アダプタ。
- アダプタに残る TODO は職場テナントとの差分のみ: 「マイ ワークスペース」（個人用コンテナ）のランドマーク、Copilot Pages、会議メモ。

## [0.1.0] - 2026-12-05

### English

- Project skeleton (Step 1): manifest (MV3, `storage` permission only), content script, and a minimal options page with a diagnostics toggle.
- Detection core: pure functions mapping page signals (surface, storage location, sharing state, owner) to a display decision — warning banner, subtle note, or nothing. When any needed signal is unknown, the decision is always "nothing".
- Adapter layer: the fixture adapter reads signals from `data-*` attributes on static fixture pages. The real Loop adapter is a stub that reports everything as unknown; its selectors will be written from real-machine diagnostics, not guessed.
- UI: a top banner in the extension's own DOM with the agreed loss-risk copy and two buttons (move — placeholder in this step; dismiss), a subtle note for meeting notes owned by someone else, and a diagnostics panel showing the verdict, the normalised signals, and the raw values.
- Fixtures: three static pages (personal × shared, personal × unshared, shared workspace) for checking banner behaviour locally.

### 日本語

- プロジェクト骨格（Step 1）: manifest（MV3、権限は `storage` のみ）、コンテンツスクリプト、診断トグルだけを持つ最小のオプションページ。
- 検出コア: ページの信号（表面の種別、保管場所、共有状態、所有者）から表示の判定（警告バナー／控えめな表示／何も出さない）を決める純粋関数。必要な信号が取れないときは必ず「何も出さない」。
- アダプタ層: フィクスチャ用アダプタは静的フィクスチャページの `data-*` 属性から信号を読む。実 Loop 用アダプタは全信号を「不明」と返すスタブで、セレクタは実機の診断から確定させる（推測で書かない）。
- UI: 拡張自身の DOM による上部バナー（合意済みの紛失リスク文言、ボタン2つ。移動はこのステップでは仮、閉じるは動作する）、他人が所有する会議メモ向けの控えめな表示、判定結果と信号の生値を出す診断パネル。
- フィクスチャ: ローカルでバナーの挙動を確認するための静的ページ3枚（個人×共有中／個人×未共有／共有側）。
