// Tests for the detection core (projects/app/core.js).
// The core is a plain script attaching ShareGuardCore to the global object,
// so it is loaded into a vm context, the same way MuseBell-Duo tests work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// core.js reads its display copy through ShareGuardI18n, so i18n.js
// loads first (the manifest order). Without chrome.i18n the Japanese
// fallback dictionary serves, keeping the Japanese assertions below.
const ctx = vm.createContext({});
for (const file of ["../projects/app/i18n.js", "../projects/app/core.js"]) {
  vm.runInContext(readFileSync(new URL(file, import.meta.url), "utf8"), ctx);
}
const {
  decide,
  decideShareMoment,
  isShareTriggerLabel,
  buildMoveGuide,
  stampPresentNearTop,
  buildStampInsertText,
  stampAttemptOutcome,
  titleMarkPresent,
  summarizeInventory,
} = ctx.ShareGuardCore;

const base = {
  surface: "loop-page",
  storage: "personal",
  shared: true,
  owner: "unknown",
  ownerName: null,
};

test("personal x shared -> warning banner", () => {
  const v = decide({ ...base });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "personal-shared");
  assert.match(v.message, /紛失のリスクがあります/);
});

test("copilot page, personal x shared -> warning banner", () => {
  const v = decide({ ...base, surface: "copilot-page" });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "personal-shared");
});

test("personal x unshared -> nothing (do not disturb private memos)", () => {
  const v = decide({ ...base, shared: false });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "personal-unshared");
});

test("shared storage -> nothing, even when shared", () => {
  const v = decide({ ...base, storage: "shared" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "shared-storage");
});

test("meeting note owned by self -> banner with the self copy", () => {
  const v = decide({
    ...base,
    surface: "meeting-note",
    owner: "self",
    shared: "unknown",
  });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "meeting-note-self");
  assert.match(v.message, /あなたの個人スペース（OneDrive）に保存されています/);
});

test("meeting note owned by the organiser -> banner, same copy (no presumption)", () => {
  const v = decide({
    ...base,
    surface: "meeting-note",
    owner: "organizer",
    shared: "unknown",
  });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "meeting-note-self");
});

test("meeting note owned by someone else -> subtle note naming the owner", () => {
  const v = decide({
    ...base,
    surface: "meeting-note",
    owner: "other",
    ownerName: "田中",
    shared: "unknown",
  });
  assert.equal(v.action, "subtle");
  assert.equal(v.kind, "meeting-note-other");
  assert.match(v.message, /田中 さんの個人スペースに保存されています/);
});

test("meeting note on shared storage (channel meeting) -> nothing", () => {
  const v = decide({
    ...base,
    surface: "meeting-note",
    storage: "shared",
    owner: "other",
    ownerName: "田中",
  });
  assert.equal(v.action, "none");
});

test("unknown surface -> nothing", () => {
  const v = decide({ ...base, surface: "unknown" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "surface-unknown");
});

test("unknown storage -> nothing", () => {
  const v = decide({ ...base, storage: "unknown" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "storage-unknown");
});

test("unknown shared state -> nothing (never warn on a guess)", () => {
  const v = decide({ ...base, shared: "unknown" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "shared-unknown");
});

test("meeting note with unknown owner -> banner, owner-neutral copy", () => {
  // Superseded premise (2026-12-07): the adapter now identifies meeting
  // notes from the URL shape, so personal storage is certain even when
  // the owner is not. The copy must not presume the viewer owns it.
  const v = decide({ ...base, surface: "meeting-note", shared: true });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "meeting-note-personal");
  assert.equal(v.reason, "meeting-note-personal");
  assert.match(v.message, /この会議メモは個人の場所にあります/);
  assert.match(v.message, /紛失リスク/);
  assert.doesNotMatch(v.message, /あなたの|主催者/);
  // The remedy is its own line, worded as copying: Loop has no move
  // operation, so the banner must not promise one.
  const lines = v.message.split("\n");
  assert.equal(lines.length, 2);
  assert.equal(
    lines[0],
    "この会議メモは個人の場所にあります。持ち主のアカウントが削除されると、共有している人全員がアクセスできなくなるおそれがあります（紛失リスク）。",
  );
  assert.equal(
    lines[1],
    "共有ワークスペースにコピーしてから共有すると、チームの資産として残ります。",
  );
  assert.doesNotMatch(v.message, /移して|移動/);
});

test("missing signals -> nothing", () => {
  assert.equal(decide(null).action, "none");
  assert.equal(decide(undefined).action, "none");
  assert.equal(decide({}).action, "none");
});

// --- Share moment (S3) ---

test("isShareTriggerLabel matches the share button/dialog labels exactly", () => {
  assert.equal(isShareTriggerLabel("共有"), true);
  assert.equal(isShareTriggerLabel("Share"), true);
  assert.equal(isShareTriggerLabel(" share "), true);
  assert.equal(isShareTriggerLabel("共有場所"), false);
  assert.equal(isShareTriggerLabel("共有ワークスペースへ移動"), false);
  assert.equal(isShareTriggerLabel("コピーの手順を見る"), false);
  assert.equal(isShareTriggerLabel("コピーの手順"), false);
  assert.equal(isShareTriggerLabel("SharePoint"), false);
  assert.equal(isShareTriggerLabel(""), false);
  assert.equal(isShareTriggerLabel(null), false);
  assert.equal(isShareTriggerLabel(undefined), false);
});

test("share moment on a personal page -> banner", () => {
  const v = decideShareMoment({ ...base, shared: "unknown" });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "share-moment");
  assert.equal(v.reason, "share-moment-personal");
  assert.match(v.message, /このまま共有をすると/);
  assert.match(v.message, /紛失リスク/);
  // Risk fact on line 1, remedy on its own line 2, worded as
  // copying — "移してから" implied a move operation Loop lacks.
  const lines = v.message.split("\n");
  assert.equal(lines.length, 2);
  assert.equal(
    lines[0],
    "このページは個人の場所にあります。このまま共有をすると、持ち主のアカウントが削除されると共有先の全員がアクセスできなくなるおそれがあります（紛失リスク）。",
  );
  assert.equal(
    lines[1],
    "共有ワークスペースにコピーしてから共有すると、チームの資産として残ります。",
  );
  assert.doesNotMatch(v.message, /移して|移動/);
});

test("share moment on a copilot page -> banner", () => {
  const v = decideShareMoment({
    ...base,
    surface: "copilot-page",
    shared: "unknown",
  });
  assert.equal(v.action, "banner");
  assert.equal(v.kind, "share-moment");
});

test("share moment on shared storage -> nothing", () => {
  const v = decideShareMoment({ ...base, storage: "shared" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "shared-storage");
});

test("share moment with unknown storage -> nothing (never warn on a guess)", () => {
  const v = decideShareMoment({ ...base, storage: "unknown" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "storage-unknown");
});

test("share moment on a meeting note -> nothing (it already banners)", () => {
  const v = decideShareMoment({ ...base, surface: "meeting-note" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "meeting-note-banner");
});

test("share moment with unknown surface or no signals -> nothing", () => {
  assert.equal(
    decideShareMoment({ ...base, surface: "unknown" }).action,
    "none",
  );
  assert.equal(decideShareMoment(null).action, "none");
  assert.equal(decideShareMoment({}).action, "none");
});

// --- Guided move flow ---
// Probe K (workplace tenant, 2026-12-07): "ワークスペースにコピー"
// exists only in the page tree's row menu, beside "ワークスペースに
// 追加" (a link reference that leaves the owner unchanged). Page and
// Copilot Page "…" menus have no copy item; meeting notes are not in
// the tree and their copy UI location is unconfirmed.

const moveDestination = {
  id: "team-ws",
  name: "プロジェクト共有ワークスペース",
  url: "https://loop.cloud.microsoft/example-workspace",
  layer: "org",
};

test("move guide: page steps use the tree row copy item, never add", () => {
  const g = buildMoveGuide({
    surface: "loop-page",
    destination: moveDestination,
    date: "2026-12-07",
    pageTitle: "週次定例の議事録まとめ",
  });
  assert.equal(g.destinationRegistered, true);
  assert.equal(g.isMeetingNote, false);
  const steps = g.steps.join("\n");
  assert.match(steps, /左の一覧（ページ一覧）で、このページの行の「…」/);
  assert.match(steps, /「ワークスペースにコピー」を選びます/);
  assert.match(steps, /コピー先として「プロジェクト共有ワークスペース」/);
  assert.match(steps, /タイトル先頭に「【複製済み】」/);
  assert.match(steps, /元ページは削除しません/);
  // Edit lock right after stamping, named apart from the sharing
  // permission change: copy -> confirm master -> stamp -> lock.
  const stampAt = steps.indexOf("刻印文が入り");
  const editLockAt = steps.indexOf(
    "「ページをロックする」を選び、すぐに編集を止めます",
  );
  const sharingLockAt = steps.indexOf(
    "共有権限を、他のメンバーが編集できない状態",
  );
  assert.ok(stampAt >= 0 && editLockAt > stampAt && sharingLockAt > editLockAt);
  assert.match(steps, /コピー元を誤って編集し続けると、コピー先と内容が食い違/);
  assert.match(steps, /上記の編集ロックとは別です/);
  assert.match(g.caution, /「ワークスペースに追加」ではなく/);
  assert.match(g.caution, /実体と持ち主は個人側に残る/);
  assert.match(g.caution, /紛失リスクは解消しません/);
  assert.match(g.stampText, /2026-12-07/);
  assert.match(
    g.stampText,
    /共有ワークスペース「プロジェクト共有ワークスペース」/,
  );
  assert.match(g.stampText, /〈コピー先ページのリンクを貼る〉/);
  assert.match(g.stampText, /このページはマスターではありません/);
});

test("move guide: copilot page follows the same tree-row procedure", () => {
  const g = buildMoveGuide({
    surface: "copilot-page",
    destination: moveDestination,
    date: "2026-12-07",
  });
  assert.equal(g.surface, "copilot-page");
  assert.match(g.steps.join("\n"), /「ワークスペースにコピー」/);
  assert.match(g.caution, /「ワークスペースに追加」ではなく/);
});

test("move guide: meeting note is an honest manual copy, source kept", () => {
  const g = buildMoveGuide({
    surface: "meeting-note",
    destination: moveDestination,
    date: "2026-12-07",
  });
  assert.equal(g.isMeetingNote, true);
  assert.match(g.intro, /コピー用UIの場所は未確認/);
  assert.match(g.intro, /手作業で内容をコピーする/);
  const steps = g.steps.join("\n");
  assert.match(steps, /「プロジェクト共有ワークスペース」に新しいページ/);
  assert.match(steps, /内容を新しいページへコピー/);
  assert.match(steps, /タイトル先頭に「【複製済み】」も自動で付きます/);
  assert.match(steps, /元の会議メモの編集を止めます/);
  assert.match(
    steps,
    /「ページをロックする」があれば選びます（会議メモで使えるかは未確認です）/,
  );
  assert.match(steps, /上記の編集を止める操作とは別です/);
  assert.match(steps, /元の会議メモは削除しません/);
  assert.match(steps, /Teamsの会議からのリンクが切れる/);
  assert.doesNotMatch(steps, /ワークスペースにコピー/);
});

test("move guide: no destination registered -> generic steps plus how to register", () => {
  const g = buildMoveGuide({
    surface: "loop-page",
    destination: null,
    date: "2026-12-07",
  });
  assert.equal(g.destinationRegistered, false);
  assert.equal(g.destination, null);
  assert.match(g.destinationNote, /コピー先が未登録です/);
  assert.match(g.destinationNote, /設定画面の「コピー先リスト」/);
  assert.match(g.steps.join("\n"), /コピー先の共有ワークスペースを選びます/);
  assert.match(g.stampText, /共有ワークスペースへ複製されました/);
});

test("move guide: stamp template placeholders expand, unknown ones stay", () => {
  const g = buildMoveGuide({
    surface: "loop-page",
    destination: moveDestination,
    date: "2026-12-07",
    pageTitle: "企画ドラフト",
    sourceUrl: "https://loop.cloud.microsoft/example-source",
    stampTemplate:
      "{date} {title} -> {destinationName} ({destinationUrl} / {url}) 正本: {link} 元: {sourceUrl} {unknown}",
  });
  assert.equal(
    g.stampText,
    "2026-12-07 企画ドラフト -> プロジェクト共有ワークスペース " +
      "(https://loop.cloud.microsoft/example-workspace / " +
      "https://loop.cloud.microsoft/example-workspace) " +
      "正本: 〈コピー先ページのリンクを貼る〉 " +
      "元: https://loop.cloud.microsoft/example-source {unknown}",
  );
});

test("move guide: guideline URL is kept only when https", () => {
  const ok = buildMoveGuide({
    surface: "loop-page",
    destination: moveDestination,
    guidelineUrl: "https://example.com/guide",
  });
  assert.equal(ok.guidelineUrl, "https://example.com/guide");
  const bad = buildMoveGuide({
    surface: "loop-page",
    destination: moveDestination,
    guidelineUrl: "http://example.com/guide",
  });
  assert.equal(bad.guidelineUrl, null);
});

test("move guide: unknown surface -> no guide (never guess)", () => {
  assert.equal(buildMoveGuide({ surface: "unknown" }), null);
  assert.equal(buildMoveGuide(null), null);
  assert.equal(buildMoveGuide({}), null);
});

test("move guide: wording promises copying, never a move operation", () => {
  for (const surface of ["loop-page", "copilot-page", "meeting-note"]) {
    const g = buildMoveGuide({
      surface,
      destination: moveDestination,
      date: "2026-12-07",
    });
    const text = [g.title, g.intro, g.caution || "", ...g.steps].join("\n");
    assert.doesNotMatch(text, /移す|移して|へ移動|移動先/);
    // The stamp step names the insert button, the automatic title
    // mark, and the copy/manual fallback (0.8.9 wording).
    assert.match(text, /「ページの先頭に挿入」/);
    assert.match(text, /自動で付きます/);
    assert.match(text, /不足している分だけ補ってください/);
  }
  const page = buildMoveGuide({
    surface: "loop-page",
    destination: moveDestination,
    date: "2026-12-07",
  });
  assert.equal(page.title, "共有ワークスペースにコピーする手順");
});

test("move guide: the edit-lock step is marked for emphasis", () => {
  // Real-machine feedback (2026-12-10): the edit-lock
  // recommendation sat late in a long procedure and was easy to
  // skim past, so the guide names its index for the panel to
  // emphasise. It must be the edit-lock step itself — not the
  // sharing-permission step after it, which stays plain so the
  // two locks remain visually distinct too.
  for (const surface of ["loop-page", "copilot-page", "meeting-note"]) {
    const g = buildMoveGuide({
      surface,
      destination: moveDestination,
      date: "2026-12-10",
    });
    assert.equal(g.emphasisStepIndex, g.steps.length - 2);
    assert.match(g.steps[g.emphasisStepIndex], /ページをロックする/);
    assert.match(g.steps[g.steps.length - 1], /共有権限/);
  }
});

test("stamp attempt: present stops, absent retries until the cap", () => {
  // One press, several attempts: the first press on a real page
  // only focused the editor (2026-12-10), so an absent read-back
  // retries within the same press instead of reporting failure.
  assert.equal(stampAttemptOutcome(true, 1, 3), "inserted");
  assert.equal(stampAttemptOutcome(true, 3, 3), "inserted");
  assert.equal(stampAttemptOutcome(false, 1, 3), "retry");
  assert.equal(stampAttemptOutcome(false, 2, 3), "retry");
  assert.equal(stampAttemptOutcome(false, 3, 3), "failed");
});

// --- Stamp insertion judgement ---
// The panel inserts the stamp at the top of the page body; content.js
// owns the DOM write and only claims success when reading the page
// back shows the stamp. These pure predicates decide both the
// no-double-insert guard and the read-back verdict.

const stamp =
  "このページは 2026-12-07 に共有ワークスペース「チーム」へ複製されました。" +
  "以後の編集は複製先で行ってください。複製先: 〈コピー先ページのリンクを貼る〉。";

test("stamp present: exact head at the top of the page", () => {
  assert.equal(stampPresentNearTop(stamp + "\n\n本文の最初の行", stamp), true);
});

test("stamp present: editor reflow (line breaks, spacing) still matches", () => {
  const reflowed =
    "このページは 2026-12-07 に共有ワークスペース「チーム」へ\n複製されました。 以後の編集は複製先で\n行ってください。複製先: 〈コピー先ページのリンクを貼る〉。\n\n本文の最初の行";
  assert.equal(stampPresentNearTop(reflowed, stamp), true);
});

test("stamp present: absent stamp is not reported present", () => {
  assert.equal(
    stampPresentNearTop("本文の最初の行です。\n2行目です。", stamp),
    false,
  );
  assert.equal(stampPresentNearTop("", stamp), false);
  assert.equal(stampPresentNearTop(null, stamp), false);
  assert.equal(stampPresentNearTop(stamp, ""), false);
  assert.equal(stampPresentNearTop(stamp, null), false);
});

test("stamp present: the same words deep in the body are not the stamp", () => {
  const deep = "あ".repeat(2000) + stamp;
  assert.equal(stampPresentNearTop(deep, stamp), false);
});

test("stamp present: a short first line falls back to the whole stamp", () => {
  const short = "複製済み\nこのページの正本は共有ワークスペースにあります。";
  assert.equal(
    stampPresentNearTop(
      "複製済み このページの正本は共有ワークスペースにあります。",
      short,
    ),
    true,
  );
  // The short first line alone, in unrelated text, must not match.
  assert.equal(stampPresentNearTop("複製済みの資料一覧", short), false);
});

test("stamp present: an existing stamp is recognised on a later day", () => {
  const stampedYesterday = stamp.replace("2026-12-07", "2026-12-06");
  assert.equal(
    stampPresentNearTop(stampedYesterday + "\n\n本文の最初の行", stamp),
    true,
  );
});

test("stamp present: a short stamp must stand as its own line", () => {
  // The same words inside unrelated body text are not the stamp.
  assert.equal(stampPresentNearTop("複製済みの資料一覧", "複製済み"), false);
  assert.equal(stampPresentNearTop("資料は複製済みです", "複製済み"), false);
  // As its own line at the top, it is.
  assert.equal(
    stampPresentNearTop("複製済み\n\n本文の最初の行", "複製済み"),
    true,
  );
});

test("stamp present: a line break inside the date still matches", () => {
  const broken = stamp.replace("2026-12-07", "2026-\n12-06");
  assert.equal(stampPresentNearTop(broken + "\n\n本文の最初の行", stamp), true);
});

test("stamp present: short first line matches on the whole stamp", () => {
  const multi =
    "複製済みのお知らせ\nこのページの正本は共有ワークスペースにあります。";
  // Read back with the line break turned into a space.
  const readBack =
    "複製済みのお知らせ このページの正本は共有ワークスペースにあります。\n本文";
  assert.equal(stampPresentNearTop(readBack, multi), true);
});

test("stamp present: short stamp ending at the search limit", () => {
  const page = "あ".repeat(996) + "\n複製済み\n本文";
  assert.equal(stampPresentNearTop(page, "複製済み"), true);
});

test("move guide: detection text is the unedited stamp", () => {
  const g = buildMoveGuide({
    surface: "loop-page",
    destination: moveDestination,
    date: "2026-12-07",
  });
  assert.equal(g.stampDetectionText, g.stampText);
});

test("stamp insert text: trimmed stamp, paragraph break added at insert", () => {
  // No trailing blank lines are baked in: content.js ends the
  // insert with insertParagraph so the stamp is its own paragraph
  // (2026-12-10: plain newlines ran into the following text).
  assert.equal(buildStampInsertText("  刻印文です。\n"), "刻印文です。");
  assert.equal(buildStampInsertText(""), null);
  assert.equal(buildStampInsertText("  \n "), null);
  assert.equal(buildStampInsertText(null), null);
});

// --- Inventory (S4) ---
// The page tree exposes title and type only (workplace probing,
// 2026-12-07): sharing state is not in the screen, and meeting notes
// are not in the tree. The summary therefore counts personal-space
// pages honestly instead of claiming an at-risk subset.

const inventoryEntries = [
  { title: "週次定例の議事録まとめ", type: "page", level: 1 },
  { title: "企画ドラフト", type: "copilot", level: 1 },
  { title: "自分の読書メモ", type: "page", level: 1 },
  { title: "種別不明の項目", type: "banana", level: 1 },
  { title: null, type: null, level: null },
];

test("inventory: counts pages by type, tree order kept", () => {
  const s = summarizeInventory(inventoryEntries, 5);
  assert.equal(s.total, 5);
  assert.equal(s.rendered, 5);
  assert.equal(s.treeCount, 5);
  // The declared total is reported as read even when the whole tree
  // rendered; null would make a complete read look like a missing
  // signal in diagnostics (real-machine check, 2026-12-07).
  assert.equal(s.setsize, 5);
  assert.equal(s.partial, false);
  assert.deepEqual(JSON.parse(JSON.stringify(s.counts)), {
    page: 2,
    copilot: 1,
    other: 2,
  });
  assert.deepEqual(
    s.items.map((i) => i.title),
    [
      "週次定例の議事録まとめ",
      "企画ドラフト",
      "自分の読書メモ",
      "種別不明の項目",
      "（無題）",
    ],
  );
  assert.match(s.note, /共有中かどうかは画面からは判定できない/);
  assert.match(s.note, /会議メモはこの一覧に含まれません/);
});

test("inventory: rendered fewer than the declared total -> partial", () => {
  const s = summarizeInventory(inventoryEntries.slice(0, 2), 125);
  assert.equal(s.total, 125);
  assert.equal(s.rendered, 2);
  assert.equal(s.treeCount, 2);
  assert.equal(s.setsize, 125);
  assert.equal(s.partial, true);
});

test("inventory: a declared total below the rendered count never shrinks it", () => {
  const s = summarizeInventory(inventoryEntries, 2);
  assert.equal(s.total, 5);
  // setsize still reports the tree's own declaration; only the
  // displayed total refuses to shrink below what rendered.
  assert.equal(s.setsize, 2);
  assert.equal(s.partial, false);
});

test("inventory: no declared total -> setsize stays null", () => {
  for (const declared of [null, undefined, 0, -1, "125"]) {
    const s = summarizeInventory(inventoryEntries, declared);
    assert.equal(s.total, 5);
    assert.equal(s.setsize, null);
    assert.equal(s.partial, false);
  }
});

test("inventory: empty or missing input -> empty summary", () => {
  for (const input of [[], null, undefined, "nope"]) {
    const s = summarizeInventory(input);
    assert.equal(s.total, 0);
    assert.equal(s.rendered, 0);
    assert.equal(s.partial, false);
    // items was built inside the vm realm, so compare via JSON round-trip.
    assert.deepEqual(JSON.parse(JSON.stringify(s.items)), []);
  }
});

test("title mark: present only at the very start of the title", () => {
  assert.equal(titleMarkPresent("【複製済み】週次定例", "【複製済み】"), true);
  assert.equal(
    titleMarkPresent("  【複製済み】週次定例", "【複製済み】"),
    true,
  );
  assert.equal(titleMarkPresent("週次定例【複製済み】", "【複製済み】"), false);
  assert.equal(titleMarkPresent("週次定例", "【複製済み】"), false);
  assert.equal(titleMarkPresent("", "【複製済み】"), false);
  assert.equal(titleMarkPresent(null, "【複製済み】"), false);
  assert.equal(titleMarkPresent("【複製済み】週次定例", ""), false);
  assert.equal(titleMarkPresent("[Copied] Weekly", "[Copied]"), true);
});

test("move guide: stamp step says the title mark is automatic", () => {
  for (const surface of ["loop-page", "meeting-note"]) {
    const g = buildMoveGuide({
      surface,
      destination: moveDestination,
      date: "2026-12-10",
    });
    const step = g.steps.find((s) => s.includes("ページの先頭に挿入"));
    assert.ok(step, surface);
    assert.match(step, /自動で付きます/);
    assert.match(step, /不足している分だけ補ってください/);
  }
});
