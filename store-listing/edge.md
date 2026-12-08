# ShareGuard-Solo — Microsoft Edge アドオン掲載文（正本）

> **ストア未提出です。** このファイルは初回提出に向けた掲載文の正本です。
> 2026-12-08 に README と `projects/app/_locales/` から起こしました。
> 初回提出時は、この正本をそのまま登録するか、登録内容に合わせてこのファイルを直してください。
> 名前と短い説明は `_locales` の値と一致させます（変更する場合は `_locales` とこのファイルを同時に直します）。

- ストア: Microsoft Edge アドオン（未提出）
- 製品 ID（Partner Center）: 未発行
- カテゴリ: Productivity（仕事効率化）※提出時に確定する
- 対応言語: 日本語 / English

## 日本語

### 名前（`_locales/ja` の `appName`）

ShareGuard-Solo

### 短い説明（`_locales/ja` の `appDesc`、68字）

共有中のLoopページや会議メモが個人の場所にあるときに警告し、持ち主の異動・退職で失われる前に共有ワークスペースへのコピーを促します。

### 詳細説明

チームで使っている Loop ページが、実は誰か一人の個人の場所に置かれている——そのページは、持ち主の状況が変わると、リンクごと消えてしまいます。

Microsoft Loop では、ページや会議メモの保存先は「誰が使うか」ではなく「どこで作られたか」で決まります。マイ ワークスペースのページや Copilot Pages は個人用コンテナに、チャネル以外の会議メモは最初に開いた人の OneDrive に入ります。見た目は普通の共有ページでも、実体は持ち主のアカウントに従うため、異動・退職のあと保持期間が過ぎれば、チーム全員がアクセスできなくなります。

ShareGuard-Solo は、この紛失リスクをページの上で知らせる拡張機能です。

主な機能:

- 共有の瞬間の警告: 個人の場所にあるページ（マイ ワークスペース、Copilot Pages）で「共有」を押したときに、紛失リスクと対処（共有ワークスペースにコピーしてから共有すること）を伝えるバナーを出します。ページ単位の共有状態は Loop の画面に出ていないため、警告は共有を始める瞬間に出ます。
- 会議メモのバナー: 会議メモは URL の形から識別でき、開いた時点でバナーが出ます。誰の OneDrive にあっても、参加者と共有されているのが前提だからです。
- 案内型のコピー手順: 「コピーの手順」ボタンで、設定済みのコピー先と手順、元ページ先頭へ入れる刻印文を案内します。「ワークスペースにコピー」（実体のコピー）と「ワークスペースに追加」（リンク参照で持ち主は変わらない）の違いも明示します。コピー後は元ページへ刻印してロックすることを勧めます。元ページは削除しません。
- 棚卸し: 個人の場所にあるページを、Loop のページ一覧から種別ごとに数えて一覧します。共有中かどうかは画面から判定できないこと、会議メモは一覧に含まれないことも、正直に明記します。
- 組織設定の配布: 推奨のコピー先、刻印文言、ガイドラインへのリンクは、JSON ファイルの読み込み、または登録した URL からの取得（12時間ごとに再取得）で配れます。組織依存の情報は拡張機能にハードコードされていません。
- 日英表示: バナー、手順パネル、設定画面はブラウザの UI 言語に合わせて表示します。

ShareGuard-Solo が勝手にコピーや削除を行うことはありません。実行は常に対象ページの持ち主のクリックです。状態は拡張側の台帳ではなく、ページ自身（タイトルの印、先頭の文言、権限）に残るため、再インストールしても印は消えず、拡張を入れていないメンバーにも意味が通ります。

プライバシー:

検出は自分のブラウザの中で完結します。見ているページの情報が収集・送信されることはありません。外部へのアクセスは、自分で登録した組織設定 URL からの取得だけで、その際にブラウザのセッション（Cookie）と、設定していればその URL 専用のアクセストークンが、その取得先にのみ送られます。設定とトークンは端末内の `chrome.storage.local` にのみ保存され、同期も書き出しもされません。トラッキングはありません。

## English

### Name (`appName` in `_locales/en`)

ShareGuard-Solo

### Short description (`appDesc` in `_locales/en`, 122 characters)

Warns when a shared Loop page or meeting note lives in a personal space, so it is not lost when its owner moves or leaves.

### Detailed description

A Loop page your whole team uses may actually live in one person's personal space — and when that person's situation changes, the page disappears, links and all.

In Microsoft Loop, where a page or meeting note is stored is decided by where it was created, not by who uses it. Pages in My workspace and Copilot Pages live in a personal container; meeting notes for non-channel meetings land in the OneDrive of whoever opened them first. They look like ordinary shared pages, but they follow their owner's account: after a transfer or departure, the retention period passes quietly and the whole team loses access.

ShareGuard-Solo surfaces that loss risk on the page itself.

Key features:

- Warning at the share moment: clicking Share on a personally stored page (My workspace, a Copilot Page) shows a banner explaining the risk and the remedy — copy it into a shared workspace before sharing. Page-level sharing state is not exposed in the Loop page, so the warning fires when sharing starts.
- Meeting-note banner: meeting notes are recognised from their URL shape and carry the banner on open, whoever's OneDrive they live in.
- Guided copy procedure: the "Copy procedure" button shows your configured copy destinations, the exact steps, and the stamp text for the top of the source page. It spells out the difference between "Copy to workspace" (a real copy) and "Add to workspace" (a link reference that leaves the owner unchanged), and recommends stamping and locking the source afterwards. The source is never deleted.
- Inventory: list the pages sitting in your personal space, counted by type from Loop's page tree. The panel states its bounds honestly: whether each page is shared cannot be determined from the screen, and meeting notes are not in the tree.
- Organisation settings by distribution: recommended copy destinations, stamp wording, and guideline links arrive as a JSON file you import, or from a URL you register (refetched every 12 hours). Nothing organisation-specific is hardcoded.
- English / Japanese UI: the banner, procedure panel, and options page follow your browser UI language.

ShareGuard-Solo never copies or deletes anything on its own — every action stays one click by the page owner. State lives on the pages themselves (a mark in the title, a notice at the top, permissions), never in an extension-side ledger, so the marks survive reinstalls and make sense to members who do not use the extension.

Privacy:

Detection runs entirely in your own browser. Nothing about the pages you view is collected or sent anywhere. The only network access is fetching the organisation settings file from a URL you registered yourself, which sends your browser session (cookies) and, when you set one, that URL's access token — to that destination only. Settings and tokens live only in `chrome.storage.local` on your device: never synced, never exported. No tracking.

## プライバシー関連の申告メモ

初回提出時に現行の申告フォームで確認すること。実態と異なる申告はしない。

- 単一目的: 個人の場所に置かれたまま共有されている Loop ページ・会議メモの紛失リスクを知らせ、共有ワークスペースへのコピーを案内すること。
- 権限の理由:
  - `storage`: 設定（コピー先、刻印文言、組織設定 URL とトークン等）を端末内に保存するため。
  - `alarms`: 登録した組織設定 URL を12時間ごとに再取得するため。
  - content script（Loop のドメインのみ）: ページの保存場所の信号を読み、バナーと手順パネルを表示するため。対象は `loop.cloud.microsoft`、`loop.cloud.microsoft.com`、`loop.microsoft.com` のみ。
  - 任意 host permission（`https://*/*`、任意）: ユーザーが組織設定 URL を登録したときに、その取得先についてのみ許可を求めるため。初期状態では保持しない。
- データ収集: 開発者による収集・送信はなし。ページの内容・タイトル等はブラウザ内で検出に使うだけで外部へ送らない。唯一の外部通信は、ユーザーが登録した組織設定 URL からの取得で、セッション Cookie とその URL 専用トークンがその取得先にのみ送られる（リダイレクトは追跡しない）。
- リモートコード: 使用しない。組織設定は検証済みの JSON データであり、コードとして実行しない。
- トラッキング / 解析: なし。
- プライバシーポリシー: リポジトリ内 `projects/web/privacy.html` が原稿。提出時は Partner Center に登録する公開 URL を用意し、現行ページを指しているか確認する。
- Edge 固有: 認証担当者向けメモが必要な場合は、単一目的と権限の理由（上記）をそのまま転記する。掲載文は Chrome 版と同一内容を正とし、片方だけ直さない。
