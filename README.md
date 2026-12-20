# ShareGuard-Solo

[![version](https://img.shields.io/badge/version-0.8.10-blue)](projects/app/manifest.json)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Privacy: 100% Local](https://img.shields.io/badge/Privacy-100%25%20Local-brightgreen)](https://masanori-satake.github.io/ShareGuard-Solo/privacy.html)

<p align="center">
  <strong>Language / 言語:</strong> <a href="#english">English</a> | <a href="#japanese">日本語</a>
</p>

ストア掲載文の正本: [Chrome](store-listing/chrome.md) / [Edge](store-listing/edge.md)

---

<a id="english"></a>

## English

ShareGuard-Solo watches over your shared Loop pages and Copilot Pages. A page that lives in a personal space — your My workspace, your personal container, your OneDrive — disappears when its owner's situation changes, even though the whole team uses it. ShareGuard-Solo notices "personal storage × shared with the team" and tells the owner, while there is still time to copy the page into a shared workspace where it belongs.

## Overview

In Microsoft 365, where a Loop page or meeting note is stored is decided by where it was created, not by who uses it. Meeting notes for a non-channel meeting are created in the OneDrive of whoever opened them first — who may not even be the organiser. Pages in "My workspace" and Copilot Pages live in a personal container. All of these look like ordinary shared pages, but they follow their owner's account: when the owner transfers or leaves, the retention period passes quietly and the pages are gone, links and all.

ShareGuard-Solo is the user-side countermeasure. It detects, on the page itself, whether the page is stored personally while being shared, and shows a calm, factual banner: this page carries a loss risk, and copying it into a shared workspace is what makes it a team asset. It never copies or deletes anything on its own — every action stays one click by the owner, including inserting the stamp notice at the top of the source page.

State lives on the pages themselves (a mark in the title, a notice at the top, permissions), never in an extension-side ledger, so the marks survive reinstalls and are visible to members who do not use the extension.

## Features

- **Loss-risk banner at the share moment** — page-level sharing state is not exposed in the Loop page itself, so the warning fires when sharing starts: clicking Share on a personally stored page (My workspace, a Copilot Page) shows a banner explaining the risk in plain facts, with the remedy — copy it into a shared workspace before sharing — on its own line, and a button that opens the copy procedure.
- **Meeting-note banner** — meeting notes are recognised from their URL shape and carry the banner on open: they live in one person's OneDrive, whoever that person is, and are shared with the participants by nature.
- **Inventory** — on a personally stored page, a quiet "Inventory" button lists the pages sitting in your personal space, read from Loop's page tree with a breakdown by type. Whether each page is shared cannot be determined from the screen, and meeting notes are not in the tree; the panel states both bounds instead of guessing. The button can be hidden in settings.
- **Departure mode (planned)** — the inventory as a step-by-step checklist for when a transfer or departure is decided.
- **Guided copy flow** — the banner's "Copy procedure" button opens a panel with the configured copy destinations (organisation list plus your own additions, last used preselected), the exact procedure for the chosen copy destination, and the stamp text with an insert-at-the-top button (copying stays as the fallback). For Loop pages and Copilot Pages it points at the page tree's row menu and separates "Copy to workspace" (a real copy) from the neighbouring "Add to workspace" (a link reference that leaves the owner unchanged). Meeting notes, whose copy UI location is still unconfirmed, get an honest manual-copy procedure. The extension never operates Loop's menus itself; the only write it offers is inserting the stamp when you press that button, claimed as done only when reading the page back shows it there. The source is stamped and locked, never deleted.
- **Organisation settings by distribution** — nothing organisation-specific is hardcoded. Recommended copy destinations, stamp wording, and guideline links arrive as a settings file: import a JSON file, or register a URL and the extension refetches it every 12 hours (with an optional per-URL access token for SSO-backed servers). Distributed settings are validated before use, and the standard copy-destination list can be extended with your own entries and trimmed by hiding entries.
- **Diagnostics mode** — a panel showing exactly what was detected and from which signals, so real-machine checks can be reported with one screenshot.
- **English / Japanese UI** — the banner, panels, stamp text, and options page follow the browser UI language (other languages fall back to English).
- **100% local, zero tracking** — detection runs on the page in your own browser. Nothing about the pages you view is collected or sent anywhere; the only request the extension makes is fetching the settings file from a URL you registered yourself, which sends your browser session (cookies) and, when you set one, that URL's access token.

## Development status

Step 1 (0.1.0): project skeleton, the pure detection core with unit tests, a fixture adapter (signals via `data-*` attributes), the banner/subtle/diagnostics UI, and static fixture pages. The real Loop adapter's selectors are deliberately not written yet — they will be determined from real-machine diagnostics, never guessed.

S4 inventory mock (0.3.0): the detection core can now classify a whole list of pages at once, and the fixture adapter/UI render an inventory panel from a modelled list screen — at-risk pages first, with owner information, built only from what the list screen itself shows. The real Loop adapter does not read list screens yet; that waits for a real list screen to be observed at the workplace.

Settings distribution (0.4.0): a settings module validates distributed settings against a fixed schema (unknown keys dropped, https-only URLs, length caps) and merges the org destination list with personal additions; a background worker refetches a registered settings URL every 12 hours and keeps the previous settings when a fetch fails. The whole flow is verified at home with fixtures and a local settings server; the workplace round (Step 4) still covers the real Loop list screen and the banner-positive case.

Authoring (0.5.0): the options page also creates the distributed settings file — an administrator fills in a form (destinations, stamp template, guideline URL, surfaces, banner strength) instead of hand-writing JSON, and the form's output passes through the same validation as the import side. Clicking the toolbar icon opens the options page.

Inventory (0.7.0): workplace probing found the real list screen — Loop's page tree (`page-tree` treeitems carrying title, declared total, and a type icon; avatar groups are not a sharing signal). The 0.3.0 mock's at-risk classification is replaced by an honest personal-space inventory: a settings-toggleable button on personally stored pages opens a panel counting and listing those pages by type, saying plainly when only part of the tree rendered, that sharing state cannot be determined from the screen, and that meeting notes are excluded. Loop adapter 0.3.0.

Guided move flow (0.8.0): probing the real menus found "ワークスペースにコピー" only in the page tree's row menu, beside "ワークスペースに追加" — a link reference that leaves the owner unchanged — while page, Copilot Page, and meeting-note "…" menus have no copy item. The banner's move button therefore opens a guidance panel, not automation: choose a configured destination (last used preselected and recorded on change), follow the tree-row copy procedure with the add/copy distinction stated outright, then stamp and lock the source. The stamp text honours an organisation template and is copyable; meeting notes get a manual-copy procedure because their copy UI location is still unconfirmed, and the source is never deleted. With no destination registered, the panel shows the generic procedure and points at the options page.

Copy wording and stamp insertion (0.8.1): the banner no longer speaks of moving — Loop has no move operation, only copying — so the remedy sentence reads "copy it into a shared workspace before sharing", on its own line under the risk fact, and the button says "コピーの手順" (the copy procedure) because the panel is guidance, not the operation. The banner wraps as a whole, so at narrow widths the text keeps the full row and the buttons drop below it. The stamp's primary action is now inserting it at the top of the page body instead of copying it to the clipboard; success is claimed only when reading the page back shows the stamp there, an already-stamped page is never stamped twice, and copying remains as the fallback. The procedure also recommends locking the source page right after stamping so it is not edited on by mistake, separately from the sharing-permission change. Whether Loop's real editor accepts the synthetic insertion is still to be verified on a real page.

Share moment and meeting notes (0.6.0): the workplace round (Step 4, 2026-12-07) proved that page-level sharing state is not exposed in the Loop page DOM — sharing a page never raises the member-count button, the unshared chip exists only on newly created pages, and the shared-locations flyout is identical either way — so warning on opening an already-shared page is impossible from page signals. Instead the banner fires at the share moment (Share button click or share dialog) on personally stored pages, and meeting notes, which are identifiable from their URL shape, banner on open with owner-neutral wording. The Loop adapter is now 0.2.0.

## Privacy

ShareGuard-Solo runs entirely in your browser. It reads only the page signals it needs for detection, and stores only your own settings on your device. The only network access it ever makes is fetching the settings file from a URL you registered yourself. See the [privacy policy](https://masanori-satake.github.io/ShareGuard-Solo/privacy.html) for the details.

---

<a id="japanese"></a>

## 日本語

ShareGuard-Solo は、共有して使う Loop ページや Copilot Pages を見守る拡張機能です。個人の場所（マイ ワークスペース、個人用コンテナ、自分の OneDrive）に置かれたページは、チーム全員が使っていても、持ち主の状況が変わると消えてしまいます。ShareGuard-Solo は「個人の保管場所 × チームと共有中」を見つけて持ち主に知らせ、共有ワークスペースにコピーする後押しをします。

## 概要

Microsoft 365 では、Loop ページや会議メモの保存先は「誰が使うか」ではなく「どこで作られたか」で決まります。チャネル以外の会議の会議メモは、最初に開いた人の OneDrive に作られます（主催者とは限りません）。マイ ワークスペースのページや Copilot Pages は個人用コンテナに入ります。どれも見た目は普通の共有ページですが、実体は持ち主のアカウントに従うため、持ち主が異動・退職すると保持期間が静かに過ぎ、リンクごと消えてしまいます。

ShareGuard-Solo は利用者側の対策です。ページが個人側に置かれたまま共有されていることをページ上で検出し、「このページには紛失のリスクがあります。チームの資産として残すには、共有ワークスペースにコピーしてから共有することが必要です」と事実だけを伝えるバナーを出します。複製・削除を勝手に行うことはありません。元ページ先頭への刻印文の挿入も含め、実行は常に対象ページの所有者のクリックです。

状態は拡張側の台帳ではなく、ページ自身（タイトルの印、先頭の文言、権限）に集約します。再インストールしても印は残り、拡張を入れていないメンバーにも意味が通ります。

## 機能

- **共有の瞬間の紛失リスクバナー** — ページ単位の共有状態は Loop のページ画面には出ていないため、警告は共有を始める瞬間に出ます。個人側に置かれたページ（マイ ワークスペース、Copilot Pages）で「共有」を押すと、リスクを事実として伝え、対処（共有ワークスペースにコピーしてから共有すること）を独立した行で示し、コピーの手順を開くボタンを持つバナーが出ます。
- **会議メモのバナー** — 会議メモは URL の形から識別でき、開いた時点でバナーが出ます。誰のものかによらず個人の OneDrive にあり、参加者と共有されているのが前提だからです。
- **棚卸し** — 個人側に置かれたページで、静かな「棚卸し」ボタンから、個人の場所にあるページの一覧を Loop のページ一覧（ツリー）から読み取って種別ごとに示します。各ページが共有中かどうかは画面からは判定できず、会議メモは一覧に含まれません。推測せず、その限界をパネルに明記します。ボタンは設定で非表示にできます。
- **退職モード（予定）** — 異動・退職が決まったとき、棚卸しの一覧を順に処理するチェックリストとして使えます。
- **案内型のコピー手順** — バナーの「コピーの手順」ボタンで、設定済みのコピー先（組織のリスト＋個人の追加。前回使った先を初期選択）、選んだコピー先への手順、「ページの先頭に挿入」ボタン付きの刻印文（コピーはフォールバックとして残ります）をパネルに示します。Loop ページと Copilot Pages では、ページ一覧（ツリー）の行メニューを案内し、「ワークスペースにコピー」（実体のコピー）と隣の「ワークスペースに追加」（リンク参照で持ち主は変わらない）を区別して明示します。会議メモはコピー用UIの場所が未確認のため、手作業で内容をコピーする手順を正直に案内します。拡張が Loop のメニューを自動操作することはありません。書き込みは、ボタンを押したときの刻印文の先頭挿入だけで、入ったことをページを読み戻して確認できた場合にのみ成功と表示します。元ページは刻印とロックで残し、削除しません。
- **組織設定の配布** — 組織依存の部分はハードコードしません。推奨のコピー先リスト、刻印文言、ガイドラインへのリンクは設定ファイルで配ります。JSON ファイルの読み込み、または URL の登録（12時間ごとに自動で再取得。SSO の裏のサーバ向けに URL 専用のアクセストークンにも対応）。配布された設定は検証してから使い、標準のコピー先リストには自分の格納先を足したり、不要な項目を非表示にしたりできます。
- **診断モード** — 何をどの信号から検出したかをパネルに表示し、実機確認をスクリーンショット1枚で報告できます。
- **日英表示** — バナー、パネル、刻印文、設定画面はブラウザの UI 言語に合わせて表示します（対応言語以外は英語）。
- **100% ローカル、トラッキングなし** — 検出は自分のブラウザの中で完結します。見ているページの情報が収集・送信されることはありません。外部へのリクエストは、自分で登録した設定 URL からの取得だけで、その際にブラウザのセッション（Cookie）と、設定していればその URL 用のアクセストークンが送られます。

## 開発状況

Step 1（0.1.0）: プロジェクト骨格、単体テスト付きの検出コア、フィクスチャ用アダプタ（`data-*` 属性で信号を持つ）、バナー／控えめ表示／診断パネルの UI、静的フィクスチャページを用意しました。実 Loop 用アダプタのセレクタは意図的にまだ書いていません。実機の診断から確定させるもので、推測では書きません。

S4 棚卸しモック（0.3.0）: 検出コアがページの一覧をまとめて判定できるようになり、フィクスチャ用アダプタと UI で、一覧画面を模したページから棚卸しパネルを表示できるようになりました。紛失リスクのあるページを所有者情報つきで先に並べ、一覧は画面で見える情報だけから作ります。実 Loop 用アダプタの一覧読み取りはまだありません。職場で実際の一覧画面を確認してから実装します。

設定配布（0.4.0）: 設定モジュールが配布設定を固定スキーマで検証し（未知のキーは除去、URL は https のみ、長さ上限）、組織のコピー先リストと個人の追加を合成します。バックグラウンドのワーカーが登録された設定 URL を12時間ごとに再取得し、失敗したら前回の設定を保持します。自宅ではフィクスチャとローカルの設定サーバで一連の流れを確認済みです。職場ラウンド（Step 4）では実 Loop の一覧画面と、バナーが出るケースを確認します。

設定の作成（0.5.0）: 設定画面では配布用設定ファイルも作れます。管理者が JSON を手書きせず、フォームでコピー先・刻印文言・ガイドライン URL・対象画面・バナーの強さを入力すると、取り込み側と同じ検証を通したファイルが出力されます。ツールバーのアイコンをクリックすると設定画面が開きます。

棚卸し（0.7.0）: 職場での確認で実際の一覧画面が分かりました。Loop のページ一覧はツリー表示で、各行がタイトル・宣言された総数・種別アイコンを持ちます（アバター群は共有の信号ではありません）。0.3.0 モックの「紛失リスク」分類は、正直な個人スペース棚卸しに置き換えました。個人側に置かれたページに設定で切り替えられるボタンを出し、個人の場所にあるページを種別ごとに数えて一覧します。ツリーの一部しか描画されていない場合はその旨を明記し、共有状態は画面から判定できないこと、会議メモは含まれないことも明記します。Loop アダプタは 0.3.0 です。

案内型のコピー手順（0.8.0）: 実際のメニューを確認したところ、「ワークスペースにコピー」はページ一覧（ツリー）の行メニューにだけあり、隣にはリンク参照で持ち主が変わらない「ワークスペースに追加」が並んでいました。通常ページ、Copilot Page、会議メモの「…」メニューにはコピー系の項目がありません。そのため、バナーのボタンは自動操作ではなく案内パネルを開きます。設定済みのコピー先を選び（前回使った先を初期選択し、変更時に記録）、追加とコピーの区別を明示したツリー行メニューの手順に沿ってコピーし、元ページへ刻印してロックします。刻印文は組織設定のテンプレートに従い、コピーできます。会議メモはコピー用UIの場所が未確認のため手作業コピーの手順を示し、元ページは削除しません。コピー先が未登録の場合は一般形の手順と設定画面への案内を出します。

コピー前提の文言と刻印文の先頭挿入（0.8.1）: Loop に移動という操作は無く、あるのはコピーだけなので、バナーの対処文を「共有ワークスペースにコピーしてから共有すると」に直し、紛失リスクの事実の下に独立した行で示すようにしました。ボタンも、パネルが案内であることに合わせて「コピーの手順」に変更しました。バナーは全体で折り返すため、幅が狭くなっても本文は行幅いっぱいに読め、ボタンはその下に回ります。刻印文の主操作は、コピーバッファへのコピーではなく、表示中のページ本文の先頭への挿入にしました。成功と表示するのは、ページを読み戻して刻印文が先頭に入っていることを確認できた場合だけで、すでに入っている場合は二重に入れず、コピーはフォールバックとして残します。手順には、刻印の直後に元ページをロックして編集を止める推奨も明示しました（共有権限の変更とは別物として書き分けています）。実 Loop のエディタがこの挿入を受け付けるかは、実機確認が残っています。

共有の瞬間と会議メモ（0.6.0）: 職場ラウンド（Step 4、2026-12-07）で、ページ単位の共有状態が Loop のページ画面には出ていないことが確定しました（ページを共有してもメンバーボタンの人数は増えず、未共有チップは新規作成直後のページだけ、共有場所フライアウトも共有・未共有で同一）。そのため、共有済みページを開いた時点の警告は画面の信号からは不可能です。代わりに、個人側に置かれたページで共有を始める瞬間（「共有」ボタンのクリック、または共有ダイアログの出現）にバナーを出し、URL の形から識別できる会議メモは開いた時点で、所有者を前提にしない文言のバナーを出します。Loop アダプタは 0.2.0 になりました。

## プライバシー

ShareGuard-Solo はブラウザの中で完結します。検出に必要なページの信号だけを読み、設定は自分の端末の中にだけ保存します。外部へのアクセスは、自分で登録した設定 URL からの取得だけです。詳細は[プライバシーポリシー](https://masanori-satake.github.io/ShareGuard-Solo/privacy.html)を参照してください。
