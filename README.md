# ShareGuard-Solo

[![version](https://img.shields.io/badge/version-0.7.0-blue)](projects/app/manifest.json)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Privacy: 100% Local](https://img.shields.io/badge/Privacy-100%25%20Local-brightgreen)](#privacy)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-orange)](projects/app/manifest.json)

<p align="center">
  <strong>Language / 言語:</strong> <a href="#english">English</a> | <a href="#japanese">日本語</a>
</p>

---

<a id="english"></a>

## English

ShareGuard-Solo watches over your shared Loop pages and Copilot Pages. A page that lives in a personal space — your My workspace, your personal container, your OneDrive — disappears when its owner's situation changes, even though the whole team uses it. ShareGuard-Solo notices "personal storage × shared with the team" and tells the owner, while there is still time to move the page to a shared workspace where it belongs.

## Overview

In Microsoft 365, where a Loop page or meeting note is stored is decided by where it was created, not by who uses it. Meeting notes for a non-channel meeting are created in the OneDrive of whoever opened them first — who may not even be the organiser. Pages in "My workspace" and Copilot Pages live in a personal container. All of these look like ordinary shared pages, but they follow their owner's account: when the owner transfers or leaves, the retention period passes quietly and the pages are gone, links and all.

ShareGuard-Solo is the user-side countermeasure. It detects, on the page itself, whether the page is stored personally while being shared, and shows a calm, factual banner: this page carries a loss risk, and moving it to a shared workspace is what makes it a team asset. It never moves, copies, or deletes anything on its own — every action stays one click by the owner.

State lives on the pages themselves (a mark in the title, a notice at the top, permissions), never in an extension-side ledger, so the marks survive reinstalls and are visible to members who do not use the extension.

## Features

- **Loss-risk banner at the share moment** — page-level sharing state is not exposed in the Loop page itself, so the warning fires when sharing starts: clicking Share on a personally stored page (My workspace, a Copilot Page) shows a banner explaining the risk in plain facts and offering the move to a shared workspace.
- **Meeting-note banner** — meeting notes are recognised from their URL shape and carry the banner on open: they live in one person's OneDrive, whoever that person is, and are shared with the participants by nature.
- **Inventory** — on a personally stored page, a quiet "棚卸し" (inventory) button lists the pages sitting in your personal space, read from Loop's page tree with a breakdown by type. Whether each page is shared cannot be determined from the screen, and meeting notes are not in the tree; the panel states both bounds instead of guessing. The button can be hidden in settings.
- **Departure mode (planned)** — the inventory as a step-by-step checklist for when a transfer or departure is decided.
- **Copy flow (planned)** — for pages that cannot be moved (such as .loop meeting notes): guided copy to a shared workspace, a stamp on the source marking it as no longer the master, and locking the source against further edits.
- **Organisation settings by distribution** — nothing organisation-specific is hardcoded. Recommended destinations, stamp wording, and guideline links arrive as a settings file: import a JSON file, or register a URL and the extension refetches it every 12 hours (with an optional per-URL access token for SSO-backed servers). Distributed settings are validated before use, and the standard destination list can be extended with your own entries and trimmed by hiding entries.
- **Diagnostics mode** — a panel showing exactly what was detected and from which signals, so real-machine checks can be reported with one screenshot.
- **100% local, zero tracking** — detection runs on the page in your own browser. Nothing about the pages you view is collected or sent anywhere; the only request the extension makes is fetching the settings file from a URL you registered yourself, which sends your browser session (cookies) and, when you set one, that URL's access token.

## Development status

Step 1 (0.1.0): project skeleton, the pure detection core with unit tests, a fixture adapter (signals via `data-*` attributes), the banner/subtle/diagnostics UI, and static fixture pages. The real Loop adapter's selectors are deliberately not written yet — they will be determined from real-machine diagnostics, never guessed.

S4 inventory mock (0.3.0): the detection core can now classify a whole list of pages at once, and the fixture adapter/UI render an inventory panel from a modelled list screen — at-risk pages first, with owner information, built only from what the list screen itself shows. The real Loop adapter does not read list screens yet; that waits for a real list screen to be observed at the workplace.

Settings distribution (0.4.0): a settings module validates distributed settings against a fixed schema (unknown keys dropped, https-only URLs, length caps) and merges the org destination list with personal additions; a background worker refetches a registered settings URL every 12 hours and keeps the previous settings when a fetch fails. The whole flow is verified at home with fixtures and a local settings server; the workplace round (Step 4) still covers the real Loop list screen and the banner-positive case.

Authoring (0.5.0): the options page also creates the distributed settings file — an administrator fills in a form (destinations, stamp template, guideline URL, surfaces, banner strength) instead of hand-writing JSON, and the form's output passes through the same validation as the import side. Clicking the toolbar icon opens the options page.

Inventory (0.7.0): workplace probing found the real list screen — Loop's page tree (`page-tree` treeitems carrying title, declared total, and a type icon; avatar groups are not a sharing signal). The 0.3.0 mock's at-risk classification is replaced by an honest personal-space inventory: a settings-toggleable button on personally stored pages opens a panel counting and listing those pages by type, saying plainly when only part of the tree rendered, that sharing state cannot be determined from the screen, and that meeting notes are excluded. Loop adapter 0.3.0.

Share moment and meeting notes (0.6.0): the workplace round (Step 4, 2026-12-07) proved that page-level sharing state is not exposed in the Loop page DOM — sharing a page never raises the member-count button, the unshared chip exists only on newly created pages, and the shared-locations flyout is identical either way — so warning on opening an already-shared page is impossible from page signals. Instead the banner fires at the share moment (Share button click or share dialog) on personally stored pages, and meeting notes, which are identifiable from their URL shape, banner on open with owner-neutral wording. The Loop adapter is now 0.2.0.

## Privacy

ShareGuard-Solo runs entirely in your browser. It reads only the page signals it needs for detection, and stores only your own settings on your device. The only network access it ever makes is fetching the settings file from a URL you registered yourself.

---

<a id="japanese"></a>

## 日本語

ShareGuard-Solo は、共有して使う Loop ページや Copilot Pages を見守る拡張機能です。個人の場所（マイ ワークスペース、個人用コンテナ、自分の OneDrive）に置かれたページは、チーム全員が使っていても、持ち主の状況が変わると消えてしまいます。ShareGuard-Solo は「個人の保管場所 × チームと共有中」を見つけて持ち主に知らせ、共有ワークスペースへ移す後押しをします。

## 概要

Microsoft 365 では、Loop ページや会議メモの保存先は「誰が使うか」ではなく「どこで作られたか」で決まります。チャネル以外の会議の会議メモは、最初に開いた人の OneDrive に作られます（主催者とは限りません）。マイ ワークスペースのページや Copilot Pages は個人用コンテナに入ります。どれも見た目は普通の共有ページですが、実体は持ち主のアカウントに従うため、持ち主が異動・退職すると保持期間が静かに過ぎ、リンクごと消えてしまいます。

ShareGuard-Solo は利用者側の対策です。ページが個人側に置かれたまま共有されていることをページ上で検出し、「このページには紛失のリスクがあります。チームの資産として残すには共有ワークスペースへの移動が必要です」と事実だけを伝えるバナーを出します。移動・複製・削除を勝手に行うことはありません。実行は常に対象ページの所有者のクリックです。

状態は拡張側の台帳ではなく、ページ自身（タイトルの印、先頭の文言、権限）に集約します。再インストールしても印は残り、拡張を入れていないメンバーにも意味が通ります。

## 機能

- **共有の瞬間の紛失リスクバナー** — ページ単位の共有状態は Loop のページ画面には出ていないため、警告は共有を始める瞬間に出ます。個人側に置かれたページ（マイ ワークスペース、Copilot Pages）で「共有」を押すと、リスクを事実として伝え、共有ワークスペースへの移動を案内するバナーが出ます。
- **会議メモのバナー** — 会議メモは URL の形から識別でき、開いた時点でバナーが出ます。誰のものかによらず個人の OneDrive にあり、参加者と共有されているのが前提だからです。
- **棚卸し** — 個人側に置かれたページで、静かな「棚卸し」ボタンから、個人の場所にあるページの一覧を Loop のページ一覧（ツリー）から読み取って種別ごとに示します。各ページが共有中かどうかは画面からは判定できず、会議メモは一覧に含まれません。推測せず、その限界をパネルに明記します。ボタンは設定で非表示にできます。
- **退職モード（予定）** — 異動・退職が決まったとき、棚卸しの一覧を順に処理するチェックリストとして使えます。
- **複製フロー（予定）** — 会議メモ（.loop）など直接「移動」できないもののために、共有ワークスペースへの複製、コピー元への刻印（マスターでないことの明示）、コピー元のロックを支援します。
- **組織設定の配布** — 組織依存の部分はハードコードしません。推奨の移動先リスト、刻印文言、ガイドラインへのリンクは設定ファイルで配ります。JSON ファイルの読み込み、または URL の登録（12時間ごとに自動で再取得。SSO の裏のサーバ向けに URL 専用のアクセストークンにも対応）。配布された設定は検証してから使い、標準の移動先リストには自分の格納先を足したり、不要な項目を非表示にしたりできます。
- **診断モード** — 何をどの信号から検出したかをパネルに表示し、実機確認をスクリーンショット1枚で報告できます。
- **100% ローカル、トラッキングなし** — 検出は自分のブラウザの中で完結します。見ているページの情報が収集・送信されることはありません。外部へのリクエストは、自分で登録した設定 URL からの取得だけで、その際にブラウザのセッション（Cookie）と、設定していればその URL 用のアクセストークンが送られます。

## 開発状況

Step 1（0.1.0）: プロジェクト骨格、単体テスト付きの検出コア、フィクスチャ用アダプタ（`data-*` 属性で信号を持つ）、バナー／控えめ表示／診断パネルの UI、静的フィクスチャページを用意しました。実 Loop 用アダプタのセレクタは意図的にまだ書いていません。実機の診断から確定させるもので、推測では書きません。

S4 棚卸しモック（0.3.0）: 検出コアがページの一覧をまとめて判定できるようになり、フィクスチャ用アダプタと UI で、一覧画面を模したページから棚卸しパネルを表示できるようになりました。紛失リスクのあるページを所有者情報つきで先に並べ、一覧は画面で見える情報だけから作ります。実 Loop 用アダプタの一覧読み取りはまだありません。職場で実際の一覧画面を確認してから実装します。

設定配布（0.4.0）: 設定モジュールが配布設定を固定スキーマで検証し（未知のキーは除去、URL は https のみ、長さ上限）、組織の移動先リストと個人の追加を合成します。バックグラウンドのワーカーが登録された設定 URL を12時間ごとに再取得し、失敗したら前回の設定を保持します。自宅ではフィクスチャとローカルの設定サーバで一連の流れを確認済みです。職場ラウンド（Step 4）では実 Loop の一覧画面と、バナーが出るケースを確認します。

設定の作成（0.5.0）: 設定画面では配布用設定ファイルも作れます。管理者が JSON を手書きせず、フォームで移動先・刻印文言・ガイドライン URL・対象画面・バナーの強さを入力すると、取り込み側と同じ検証を通したファイルが出力されます。ツールバーのアイコンをクリックすると設定画面が開きます。

棚卸し（0.7.0）: 職場での確認で実際の一覧画面が分かりました。Loop のページ一覧はツリー表示で、各行がタイトル・宣言された総数・種別アイコンを持ちます（アバター群は共有の信号ではありません）。0.3.0 モックの「紛失リスク」分類は、正直な個人スペース棚卸しに置き換えました。個人側に置かれたページに設定で切り替えられるボタンを出し、個人の場所にあるページを種別ごとに数えて一覧します。ツリーの一部しか描画されていない場合はその旨を明記し、共有状態は画面から判定できないこと、会議メモは含まれないことも明記します。Loop アダプタは 0.3.0 です。

共有の瞬間と会議メモ（0.6.0）: 職場ラウンド（Step 4、2026-12-07）で、ページ単位の共有状態が Loop のページ画面には出ていないことが確定しました（ページを共有してもメンバーボタンの人数は増えず、未共有チップは新規作成直後のページだけ、共有場所フライアウトも共有・未共有で同一）。そのため、共有済みページを開いた時点の警告は画面の信号からは不可能です。代わりに、個人側に置かれたページで共有を始める瞬間（「共有」ボタンのクリック、または共有ダイアログの出現）にバナーを出し、URL の形から識別できる会議メモは開いた時点で、所有者を前提にしない文言のバナーを出します。Loop アダプタは 0.2.0 になりました。

## プライバシー

ShareGuard-Solo はブラウザの中で完結します。検出に必要なページの信号だけを読み、設定は自分の端末の中にだけ保存します。外部へのアクセスは、自分で登録した設定 URL からの取得だけです。
