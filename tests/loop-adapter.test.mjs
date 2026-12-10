// Tests for the real Loop adapter, personal-account profile
// (projects/app/adapters/loop.js). DOM access goes through
// querySelectorAll / textContent / getAttribute, so a stub document is a
// plain object. All ids in the URLs below are dummy values.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadScripts(files) {
  const ctx = vm.createContext({});
  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    vm.runInContext(source, ctx);
  }
  return ctx;
}

const ctx = loadScripts(["../projects/app/adapters/loop.js"]);
const loop = ctx.ShareGuardAdapters.loop;
const { decodePageUrl, parseMemberCount, classifySurface } = loop.internals;

function pageUrl(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return "https://loop.cloud.microsoft/p/" + encoded;
}

function btn(text, ariaLabel) {
  return {
    textContent: text,
    getAttribute(name) {
      return name === "aria-label" ? (ariaLabel ?? null) : null;
    },
  };
}

function stubDoc({
  url = "",
  title = "",
  buttons = [],
  headings = [],
  treeItems = [],
} = {}) {
  return {
    location: { href: url },
    URL: url,
    title,
    querySelectorAll(selector) {
      if (selector === "button") return buttons;
      if (selector === '[role="textbox"]') return [];
      if (selector === '[data-testid="page-tree"] [role="treeitem"]') {
        return treeItems;
      }
      if (selector.includes("h1")) return headings;
      return [];
    },
  };
}

function treeItem({
  title,
  level = "1",
  setsize = "125",
  icon = null,
  ariaLabel = null,
}) {
  return {
    getAttribute(name) {
      if (name === "title") return title;
      if (name === "aria-level") return level;
      if (name === "aria-setsize") return setsize;
      if (name === "aria-label") return ariaLabel;
      return null;
    },
    querySelectorAll(selector) {
      if (selector !== "img" || !icon) return [];
      return [
        {
          src:
            "https://res.cdn.office.net/files/fabric-cdn-prod/assets/item-types/20/" +
            icon +
            ".svg",
          getAttribute: () => null,
        },
      ];
    },
  };
}

// Payload shapes as decoded from real personal Loop URLs (2026-12-05).
// Issuing a share link does not change the payload at all, so the LINKED
// fixture differs from the plain one only in its dummy ids — that
// indistinguishability is the verified behaviour under test.
const WORKSPACE_PAGE = {
  w: { u: "https://home.microsoftpersonalcontent.com/ws-dummy", r: false },
  p: { u: "https://home.microsoftpersonalcontent.com/page-dummy", r: false },
  i: { i: "page-dummy-0001" },
};
const WORKSPACE_PAGE_LINKED = {
  w: { u: "https://home.microsoftpersonalcontent.com/ws-dummy", r: false },
  p: { u: "https://home.microsoftpersonalcontent.com/page-dummy", r: false },
  i: { i: "page-dummy-0001" },
};
const IDEAS_PAGE = {
  p: { u: "https://my.microsoftpersonalcontent.com/personal/person-dummy" },
};
// Meeting-notes payload shape as decoded on a real work tenant
// (2026-12-07): no "w", "p.u" on the personal-OneDrive host with
// "p.r" true, and an "m" meeting-metadata key. Ids are dummy values.
const MEETING_NOTES = {
  p: {
    u: "https://tenant-my.sharepoint.com/:fl:/g/personal/owner-dummy/file-dummy?nav=1",
    r: true,
  },
  m: { i: "meeting-dummy", d: "2026-12-07" },
};
// My-workspace / Copilot Page shape on a work tenant (2026-12-07):
// "w" present, "p.u" on the plain sharepoint.com host, "r" false.
const MY_WORKSPACE_PAGE = {
  w: { u: "https://tenant.sharepoint.com/ws-dummy", r: false },
  p: { u: "https://tenant.sharepoint.com/page-dummy", r: false },
  i: { i: "page-dummy-0002" },
};

// --- decodePageUrl --------------------------------------------------------

test("decodePageUrl decodes a workspace page payload", () => {
  const { ok, data } = decodePageUrl(pageUrl(WORKSPACE_PAGE));
  assert.equal(ok, true);
  assert.match(data.w.u, /microsoftpersonalcontent\.com/);
  assert.equal(data.w.r, false);
});

test("decodePageUrl decodes an Ideas page payload", () => {
  const { ok, data } = decodePageUrl(pageUrl(IDEAS_PAGE));
  assert.equal(ok, true);
  assert.equal(data.w, undefined);
  assert.match(data.p.u, /microsoftpersonalcontent\.com/);
});

test("decodePageUrl fails soft on a non-base64 payload", () => {
  const { ok, data } = decodePageUrl(
    "https://loop.cloud.microsoft/p/!!!not-base64!!!",
  );
  assert.equal(ok, false);
  assert.equal(data, null);
});

test("decodePageUrl fails soft on base64 that is not JSON", () => {
  const encoded = Buffer.from("hello world", "utf8").toString("base64url");
  const { ok } = decodePageUrl("https://loop.cloud.microsoft/p/" + encoded);
  assert.equal(ok, false);
});

test("decodePageUrl fails soft without a /p/ segment", () => {
  assert.equal(decodePageUrl("https://loop.cloud.microsoft/").ok, false);
  assert.equal(decodePageUrl("").ok, false);
  assert.equal(decodePageUrl(null).ok, false);
});

// --- parseMemberCount -----------------------------------------------------

test("parseMemberCount parses Japanese labels", () => {
  assert.equal(parseMemberCount("0 人のメンバー"), 0);
  assert.equal(parseMemberCount("1 人のメンバー"), 1);
  assert.equal(parseMemberCount("12 人のメンバー"), 12);
});

test("parseMemberCount parses the workspace invite/manage label", () => {
  // Confirmed on a real personal Loop page (2026-12-05): the workspace
  // member button reads "Nメンバーの招待と管理", not "N 人のメンバー".
  assert.equal(parseMemberCount("1メンバーの招待と管理"), 1);
  assert.equal(parseMemberCount("3メンバーの招待と管理"), 3);
  assert.equal(parseMemberCount("メンバーの招待と管理"), null);
});

test("parseMemberCount parses English labels", () => {
  assert.equal(parseMemberCount("1 member"), 1);
  assert.equal(parseMemberCount("2 members"), 2);
  assert.equal(parseMemberCount("5 Members"), 5);
});

test("parseMemberCount returns null for other labels", () => {
  assert.equal(parseMemberCount("共有"), null);
  assert.equal(parseMemberCount("メンバー"), null);
  assert.equal(parseMemberCount(""), null);
  assert.equal(parseMemberCount(null), null);
});

// --- classifySurface ------------------------------------------------------

test("classifySurface distinguishes page, home, and other", () => {
  assert.equal(classifySurface(pageUrl(WORKSPACE_PAGE)), "loop-page");
  assert.equal(classifySurface("https://loop.cloud.microsoft/"), "loop-home");
  assert.equal(
    classifySurface("https://loop.cloud.microsoft/other"),
    "unknown",
  );
});

// --- readSignals ----------------------------------------------------------

test("workspace page, owner only -> personal, shared unknown", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      title: "週次メモ",
      buttons: [
        btn("プロジェクトX に接続しました"),
        btn("1 人のメンバー"),
        btn("共有場所"),
        btn("共有"),
      ],
    }),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(signals)), {
    surface: "loop-page",
    storage: "personal",
    // Link sharing is undetectable on personal Loop, so a member count
    // of 1 cannot prove the page is unshared.
    shared: "unknown",
    owner: "unknown",
    ownerName: null,
  });
  assert.equal(raw.memberCount, 1);
  assert.equal(raw.memberButtonText, "1 人のメンバー");
  assert.equal(raw.hasWorkspace, true);
  assert.equal(raw.workspaceContentUrl, true);
  assert.equal(raw.workspaceName, "プロジェクトX");
  assert.equal(raw.pageTitle, "週次メモ");
  assert.equal(raw.addToWorkspaceButton, false);
});

test("workspace page, link-shared only -> shared stays unknown", () => {
  // The payload of a link-shared page is identical to an unshared one
  // (verified on a real account, 2026-12-05), so the adapter must not
  // claim the page is shared.
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE_LINKED),
      buttons: [btn("プロジェクトX"), btn("1 人のメンバー"), btn("共有")],
    }),
  );
  assert.equal(signals.storage, "personal");
  assert.equal(signals.shared, "unknown");
  assert.equal(raw.workspaceContentUrl, true);
});

test("real page shape: invite/manage member button on a linked page", () => {
  // Button set modelled on a real personal Loop page (2026-12-05): the
  // member signal is the sidebar's "1メンバーの招待と管理". The workspace
  // name comes only from the connection button ("…に接続しました") —
  // the sidebar toggle "ナビゲーション バーを折りたたむ" appears earlier
  // in DOM order and was really reported as the name by the previous
  // DOM-order scan. The page had a share link issued, but that is not
  // detectable, so shared stays "unknown".
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE_LINKED),
      buttons: [
        btn("MS"),
        btn("新規作成"),
        btn("検索"),
        btn("0 件の未読通知通知"),
        btn("ナビゲーション バーを折りたたむ"),
        btn("ShareGuard検証用"),
        btn("1メンバーの招待と管理"),
        btn("共有"),
        btn("ShareGuard検証用 に接続しました"),
      ],
    }),
  );
  assert.equal(raw.memberCount, 1);
  assert.equal(raw.memberButtonText, "1メンバーの招待と管理");
  assert.equal(raw.workspaceName, "ShareGuard検証用");
  assert.equal(signals.storage, "personal");
  assert.equal(signals.shared, "unknown");
});

test("no connection button -> workspace name is null, never a guess", () => {
  // The same real-page button set minus the connection button: plain
  // name-like buttons (a sidebar workspace entry) must not be picked
  // up as the workspace name.
  const { raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [
        btn("ナビゲーション バーを折りたたむ"),
        btn("ShareGuard検証用"),
        btn("1 人のメンバー"),
        btn("共有"),
      ],
    }),
  );
  assert.equal(raw.workspaceName, null);
});

test("workspace name may itself contain 接続", () => {
  const { raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("接続テスト に接続しました"), btn("1 人のメンバー")],
    }),
  );
  assert.equal(raw.workspaceName, "接続テスト");
});

test("the real connection button carries its label in aria-label only", () => {
  // Verified shape on a real page (2026-12-05): the connection button's
  // textContent is empty and "<name> に接続しました" lives in its
  // aria-label. The name must still be read.
  const { raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("1 人のメンバー"), btn("", "作業の開始 に接続しました")],
    }),
  );
  assert.equal(raw.workspaceName, "作業の開始");
  assert.equal(raw.memberCount, 1);
});

test("a longer unrelated textContent does not shadow the aria-label", () => {
  const { raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [
        btn(
          "これは接続ボタンの長い説明テキストです",
          "接続テスト に接続しました",
        ),
        btn("1 人のメンバー"),
      ],
    }),
  );
  assert.equal(raw.workspaceName, "接続テスト");
});

test("workspace page with 2+ members -> shared storage", () => {
  const { signals } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("プロジェクトX"), btn("3 人のメンバー"), btn("共有")],
    }),
  );
  assert.equal(signals.storage, "shared");
  // Member count is workspace membership, not page-sharing evidence
  // (workplace probing, 2026-12-07), so "shared" is not claimed.
  assert.equal(signals.shared, "unknown");
});

test("workspace page with an English member label -> shared storage", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("Project X"), btn("2 members"), btn("Share")],
    }),
  );
  assert.equal(signals.storage, "shared");
  assert.equal(raw.memberCount, 2);
  // No connection button in this set: the name is not guessed from the
  // plain "Project X" button (the English connection pattern is
  // unverified, and a non-match yields null).
  assert.equal(raw.workspaceName, null);
});

test("workspace page without the member button -> storage unknown", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("プロジェクトX"), btn("共有")],
    }),
  );
  assert.equal(signals.storage, "unknown");
  assert.equal(signals.shared, "unknown");
  assert.equal(raw.memberCount, null);
  assert.equal(raw.memberButtonText, null);
  assert.equal(raw.workspaceName, null);
});

test("Ideas page -> personal, shared unknown, add-to-workspace present", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(IDEAS_PAGE),
      title: "下書きメモ",
      buttons: [btn("ワークスペースに追加します"), btn("共有")],
    }),
  );
  assert.equal(signals.surface, "loop-page");
  assert.equal(signals.storage, "personal");
  assert.equal(signals.shared, "unknown");
  assert.equal(raw.hasWorkspace, false);
  assert.equal(raw.personalContentUrl, true);
  assert.equal(raw.addToWorkspaceButton, true);
  assert.equal(raw.workspaceName, null);
});

test("undecodable page URL -> signals unknown, no throw", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: "https://loop.cloud.microsoft/p/!!!broken!!!",
      buttons: [btn("共有")],
    }),
  );
  assert.equal(signals.surface, "loop-page");
  assert.equal(signals.storage, "unknown");
  assert.equal(signals.shared, "unknown");
  assert.equal(raw.urlDecoded, false);
  assert.equal(raw.hasWorkspace, null);
});

test("Loop home -> surface loop-home only", () => {
  const { signals } = loop.readSignals(
    stubDoc({ url: "https://loop.cloud.microsoft/", buttons: [] }),
  );
  assert.equal(signals.surface, "loop-home");
  assert.equal(signals.storage, "unknown");
});

test("adapter identity is the personal profile", () => {
  assert.equal(loop.name, "loop-personal");
  assert.equal(loop.version, "0.4.0");
});

// --- meeting notes (work tenant, 2026-12-07) ------------------------------

test("meeting notes URL shape -> meeting-note, personal, shared", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(MEETING_NOTES),
      title: "定例会議メモ",
      buttons: [btn("ワークスペースに追加します"), btn("共有")],
    }),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(signals)), {
    surface: "meeting-note",
    storage: "personal",
    shared: true,
    owner: "unknown",
    ownerName: null,
  });
  assert.equal(raw.hasMeetingKey, true);
  assert.equal(raw.personalHost, true);
  assert.equal(raw.hasWorkspace, false);
});

test("meeting key without the personal host -> not meeting notes", () => {
  const payload = {
    p: { u: "https://tenant.sharepoint.com/page-dummy", r: true },
    m: { i: "meeting-dummy" },
  };
  const { signals, raw } = loop.readSignals(
    stubDoc({ url: pageUrl(payload), buttons: [btn("共有")] }),
  );
  assert.equal(signals.surface, "loop-page");
  assert.equal(raw.hasMeetingKey, true);
  assert.equal(raw.personalHost, false);
});

test("personal host without the meeting key -> not meeting notes", () => {
  const payload = {
    p: {
      u: "https://tenant-my.sharepoint.com/personal/owner-dummy/file-dummy",
      r: true,
    },
  };
  const { signals, raw } = loop.readSignals(
    stubDoc({ url: pageUrl(payload), buttons: [btn("共有")] }),
  );
  assert.equal(signals.surface, "loop-page");
  assert.equal(raw.hasMeetingKey, false);
  assert.equal(raw.personalHost, true);
});

test("meeting shape with a workspace key -> not meeting notes", () => {
  const payload = {
    w: { u: "https://tenant.sharepoint.com/ws-dummy", r: false },
    p: {
      u: "https://tenant-my.sharepoint.com/personal/owner-dummy/file-dummy",
      r: true,
    },
    m: { i: "meeting-dummy" },
  };
  const { signals } = loop.readSignals(
    stubDoc({ url: pageUrl(payload), buttons: [btn("共有")] }),
  );
  assert.equal(signals.surface, "loop-page");
});

test("My workspace page on a work tenant -> personal, shared unknown", () => {
  const { signals, raw } = loop.readSignals(
    stubDoc({
      url: pageUrl(MY_WORKSPACE_PAGE),
      buttons: [
        btn("1 人のメンバー"),
        btn("マイ ワークスペース に接続しました"),
        btn("共有"),
      ],
    }),
  );
  assert.equal(signals.surface, "loop-page");
  assert.equal(signals.storage, "personal");
  assert.equal(signals.shared, "unknown");
  assert.equal(raw.workspaceName, "マイ ワークスペース");
  assert.equal(raw.hasMeetingKey, false);
  assert.equal(raw.personalHost, false);
});

// --- integration with the core --------------------------------------------

test("core integration: meeting notes -> banner on open", () => {
  const full = loadScripts([
    "../projects/app/i18n.js",
    "../projects/app/core.js",
    "../projects/app/adapters/loop.js",
  ]);
  const adapter = full.ShareGuardAdapters.loop;
  const { signals } = adapter.readSignals(
    stubDoc({
      url: pageUrl(MEETING_NOTES),
      buttons: [btn("ワークスペースに追加します"), btn("共有")],
    }),
  );
  const verdict = full.ShareGuardCore.decide(signals);
  assert.equal(verdict.action, "banner");
  assert.equal(verdict.kind, "meeting-note-personal");
});

test("core integration: member count alone never claims sharing", () => {
  // Superseded premise (2026-12-07): a member count of 2+ used to set
  // shared=true. Workplace probing proved page sharing never raises
  // that button, so the count is not sharing evidence.
  const full = loadScripts([
    "../projects/app/i18n.js",
    "../projects/app/core.js",
    "../projects/app/adapters/loop.js",
  ]);
  const adapter = full.ShareGuardAdapters.loop;
  const { signals } = adapter.readSignals(
    stubDoc({
      url: pageUrl(IDEAS_PAGE),
      buttons: [
        btn("2 人のメンバー"),
        btn("ワークスペースに追加します"),
        btn("共有"),
      ],
    }),
  );
  assert.equal(signals.shared, "unknown");
  assert.equal(full.ShareGuardCore.decide(signals).action, "none");
});

test("core integration: share moment on a My workspace page -> banner", () => {
  const full = loadScripts([
    "../projects/app/i18n.js",
    "../projects/app/core.js",
    "../projects/app/adapters/loop.js",
  ]);
  const adapter = full.ShareGuardAdapters.loop;
  const { signals } = adapter.readSignals(
    stubDoc({
      url: pageUrl(MY_WORKSPACE_PAGE),
      buttons: [
        btn("1 人のメンバー"),
        btn("マイ ワークスペース に接続しました"),
        btn("共有"),
      ],
    }),
  );
  // Silent on open, warning at the share moment.
  assert.equal(full.ShareGuardCore.decide(signals).action, "none");
  const verdict = full.ShareGuardCore.decideShareMoment(signals);
  assert.equal(verdict.action, "banner");
  assert.equal(verdict.kind, "share-moment");
});

test("core integration: workspace page, link-shared only -> silence", () => {
  const full = loadScripts([
    "../projects/app/i18n.js",
    "../projects/app/core.js",
    "../projects/app/adapters/loop.js",
  ]);
  const adapter = full.ShareGuardAdapters.loop;
  const { signals } = adapter.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE_LINKED),
      buttons: [
        btn("プロジェクトX"),
        btn("1メンバーの招待と管理"),
        btn("共有"),
      ],
    }),
  );
  const verdict = full.ShareGuardCore.decide(signals);
  assert.equal(verdict.action, "none");
});

test("core integration: owner-only workspace page -> silence", () => {
  const full = loadScripts([
    "../projects/app/i18n.js",
    "../projects/app/core.js",
    "../projects/app/adapters/loop.js",
  ]);
  const adapter = full.ShareGuardAdapters.loop;
  const { signals } = adapter.readSignals(
    stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("プロジェクトX"), btn("1 人のメンバー"), btn("共有")],
    }),
  );
  const verdict = full.ShareGuardCore.decide(signals);
  assert.equal(verdict.action, "none");
});

// --- inventory page tree (S4, work tenant 2026-12-07) ---------------------

test("readInventory reads titles, types, and the declared total", () => {
  const inv = loop.readInventory(
    stubDoc({
      treeItems: [
        treeItem({ title: "新規作成、未共有", icon: "loop" }),
        treeItem({ title: "AIで働き方を本質的に変える", icon: "aipage" }),
        treeItem({ title: "種別不明の項目", icon: null }),
      ],
    }),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(inv.entries)), [
    { title: "新規作成、未共有", type: "page", level: 1 },
    { title: "AIで働き方を本質的に変える", type: "copilot", level: 1 },
    { title: "種別不明の項目", type: "other", level: 1 },
  ]);
  assert.equal(inv.treeCount, 3);
  assert.equal(inv.setsize, 125);
  assert.equal(inv.total, 125);
});

test("readInventory falls back to the row aria-label without its suffix", () => {
  const inv = loop.readInventory(
    stubDoc({
      treeItems: [
        treeItem({
          title: null,
          setsize: "1",
          icon: "loop",
          ariaLabel: "タイトル属性なし ページ",
        }),
      ],
    }),
  );
  assert.equal(inv.entries[0].title, "タイトル属性なし");
  assert.equal(inv.setsize, 1);
});

test("readInventory without a page tree is empty, never throws", () => {
  const inv = loop.readInventory(stubDoc({}));
  assert.equal(inv.entries.length, 0);
  assert.equal(inv.treeCount, 0);
  assert.equal(inv.setsize, null);
  assert.equal(loop.readInventory(null).entries.length, 0);
});

test("core integration: partial tree stays honestly partial", () => {
  const full = loadScripts([
    "../projects/app/i18n.js",
    "../projects/app/core.js",
    "../projects/app/adapters/loop.js",
  ]);
  const inv = full.ShareGuardAdapters.loop.readInventory(
    stubDoc({
      treeItems: [
        treeItem({ title: "通常ページ", icon: "loop" }),
        treeItem({ title: "Copilot Page", icon: "aipage" }),
      ],
    }),
  );
  const summary = full.ShareGuardCore.summarizeInventory(
    inv.entries,
    inv.total,
  );
  assert.equal(summary.total, 125);
  assert.equal(summary.rendered, 2);
  assert.equal(summary.partial, true);
  assert.equal(summary.counts.page, 1);
  assert.equal(summary.counts.copilot, 1);
});

test("shared-locations flyout heading matches in Japanese and English", () => {
  function flyoutDoc(headingText) {
    const items = [
      { textContent: "Team workspace", getAttribute: () => null },
      { textContent: "Project X", getAttribute: () => null },
    ];
    const heading = {
      textContent: headingText,
      getAttribute: () => null,
      parentNode: {
        querySelectorAll: () => items,
        parentNode: null,
      },
    };
    return stubDoc({
      url: pageUrl(WORKSPACE_PAGE),
      buttons: [btn("3 members"), btn("Share")],
      headings: [heading],
    });
  }
  for (const heading of ["次の場所に共有", "Shared in", "Shared locations"]) {
    const { raw } = loop.readSignals(flyoutDoc(heading));
    assert.deepEqual(JSON.parse(JSON.stringify(raw.sharedLocations)), [
      "Team workspace",
      "Project X",
    ]);
  }
  // A near-miss heading is not the flyout: no signal, not a guess.
  const { raw } = loop.readSignals(flyoutDoc("Shared"));
  assert.equal(raw.sharedLocations, null);
});

// --- Title field identification (0.8.9) ---
// The title mark is applied automatically, so the adapter must find
// the title field — defensively, since its exact DOM shape is
// unmeasured: confident candidates in order, ambiguity yields null
// (the panel then asks for the mark by hand).

function editable({
  tag = "DIV",
  text = "",
  ariaLabel = null,
  role = null,
  contenteditable = "true",
} = {}) {
  return {
    tagName: tag,
    textContent: text,
    innerText: text,
    isContentEditable: contenteditable !== null,
    closest: () => null,
    getAttribute(name) {
      if (name === "aria-label") return ariaLabel;
      if (name === "role") return role;
      if (name === "contenteditable") return contenteditable;
      return null;
    },
  };
}

function titleDoc({ textboxes = [], editables = [], headings = [] } = {}) {
  return {
    location: { href: "" },
    URL: "",
    title: "",
    querySelectorAll(selector) {
      if (selector === '[role="textbox"]') return textboxes;
      if (selector.startsWith("input")) return editables;
      if (selector.includes("h1")) return headings;
      return [];
    },
  };
}

test("title field: verified タイトル textbox landmark wins", () => {
  const field = editable({
    text: "週次定例",
    ariaLabel: "タイトル",
    role: "textbox",
  });
  const body = editable({ text: "週次定例", ariaLabel: "ページ本文" });
  const found = loop.findTitleField(
    titleDoc({ textboxes: [field], editables: [field, body] }),
    "週次定例",
  );
  assert.equal(found.element, field);
  assert.equal(found.via, "textbox-label");
});

test("title field: aria-label naming the title, search excluded", () => {
  const search = editable({ text: "", ariaLabel: "タイトルを検索" });
  const field = editable({ text: "週次定例", ariaLabel: "ページのタイトル" });
  const found = loop.findTitleField(
    titleDoc({ editables: [search, field] }),
    "週次定例",
  );
  assert.equal(found.element, field);
  assert.equal(found.via, "aria-label");
});

test("title field: editable heading carrying the page title", () => {
  const heading = editable({ tag: "H1", text: "週次定例" });
  const body = editable({ text: "本文です" });
  const found = loop.findTitleField(
    titleDoc({ editables: [heading, body], headings: [heading] }),
    "週次定例",
  );
  assert.equal(found.element, heading);
  assert.equal(found.via, "heading-text");
});

test("title field: single editable with exactly the page title", () => {
  const field = editable({ text: "週次定例" });
  const body = editable({ text: "週次定例の本文がここに続きます" });
  const found = loop.findTitleField(
    titleDoc({ editables: [field, body] }),
    "週次定例",
  );
  assert.equal(found.element, field);
  assert.equal(found.via, "title-text");
});

test("title field: ambiguity or no candidate yields null, never a guess", () => {
  const a = editable({ text: "週次定例" });
  const b = editable({ text: "週次定例" });
  assert.equal(
    loop.findTitleField(titleDoc({ editables: [a, b] }), "週次定例"),
    null,
  );
  assert.equal(loop.findTitleField(titleDoc({}), "週次定例"), null);
  assert.equal(loop.findTitleField(titleDoc({ editables: [a] }), ""), null);
  // A non-editable title lookalike is never written into.
  const frozen = editable({
    text: "週次定例",
    ariaLabel: "タイトル",
    role: "textbox",
    contenteditable: null,
  });
  assert.equal(
    loop.findTitleField(
      titleDoc({ textboxes: [frozen], editables: [] }),
      "週次定例",
    ),
    null,
  );
});
