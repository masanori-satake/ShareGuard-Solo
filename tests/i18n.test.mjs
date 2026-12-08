// Tests for the i18n helper (projects/app/i18n.js) and the string
// inventory of both UI surfaces (options page and content scripts):
// en/ja message tables must stay in lockstep, every key referenced
// from options.html / options.js / core.js / ui.js must exist in
// both with no orphans, the Japanese fallback dictionary inside
// i18n.js must mirror _locales/ja/messages.json exactly, and no
// Japanese display copy may remain in the app scripts (detection
// labels matching Loop's own screen are the one exception) or in
// the English messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function read(path) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}
const locales = {};
for (const locale of ["en", "ja"]) {
  locales[locale] = JSON.parse(
    read(`../projects/app/_locales/${locale}/messages.json`),
  );
}
const optionsHtml = read("../projects/app/options.html");
const optionsJs = read("../projects/app/options.js");
const manifest = JSON.parse(read("../projects/app/manifest.json"));
const JAPANESE = /[぀-ヿ一-鿿]/;

function loadI18n(extra) {
  const ctx = vm.createContext(extra || {});
  vm.runInContext(read("../projects/app/i18n.js"), ctx);
  return ctx.ShareGuardI18n;
}

test("en and ja message tables have identical keys and placeholders", () => {
  assert.deepEqual(
    Object.keys(locales.en).sort(),
    Object.keys(locales.ja).sort(),
  );
  for (const [key, entry] of Object.entries(locales.en)) {
    assert.ok(entry.message, `en/${key} is empty`);
    assert.ok(locales.ja[key].message, `ja/${key} is empty`);
    assert.deepEqual(
      entry.placeholders || null,
      locales.ja[key].placeholders || null,
      `${key} placeholders differ between en and ja`,
    );
    // Every $name$ in the message must be declared, and vice versa.
    const used = [...entry.message.matchAll(/\$([A-Za-z0-9_]+)\$/g)].map(
      (m) => m[1],
    );
    assert.deepEqual(
      [...new Set(used)].sort(),
      Object.keys(entry.placeholders || {}).sort(),
      `${key} placeholder usage`,
    );
  }
});

test("English messages contain no Japanese", () => {
  for (const [key, entry] of Object.entries(locales.en)) {
    assert.ok(!JAPANESE.test(entry.message), `en/${key}: ${entry.message}`);
  }
});

test("options page keys all exist in both locales", () => {
  const htmlKeys = [
    ...optionsHtml.matchAll(/data-i18n(?:-title)?="([A-Za-z0-9_]+)"/g),
  ].map((m) => m[1]);
  const attrKeys = [
    ...optionsHtml.matchAll(/data-i18n-attr="([^"]+)"/g),
  ].flatMap((m) => m[1].split(";").map((pair) => pair.split(":")[1].trim()));
  // Quoted opt keys anywhere (covers t(cond ? "optA" : "optB", ...)).
  const jsKeys = [...optionsJs.matchAll(/"(opt[A-Za-z0-9]+)"/g)].map(
    (m) => m[1],
  );
  assert.ok(htmlKeys.length > 0 && attrKeys.length > 0 && jsKeys.length > 0);
  for (const key of [...htmlKeys, ...attrKeys, ...jsKeys]) {
    assert.ok(key.startsWith("opt"), `${key} should use the opt prefix`);
    assert.ok(locales.en[key], `en missing ${key}`);
    assert.ok(locales.ja[key], `ja missing ${key}`);
  }
  // No orphan opt keys: everything defined is referenced by the page.
  const referenced = new Set([...htmlKeys, ...attrKeys, ...jsKeys]);
  for (const key of Object.keys(locales.en)) {
    if (key.startsWith("opt")) {
      assert.ok(referenced.has(key), `${key} is defined but never used`);
    }
  }
});

test("no Japanese string literals remain in options.js", () => {
  assert.ok(!JAPANESE.test(optionsJs));
});

test("the ja fallback dictionary mirrors _locales/ja exactly", () => {
  const i18n = loadI18n();
  const expected = {};
  for (const [key, entry] of Object.entries(locales.ja)) {
    expected[key] = entry.message;
  }
  assert.deepEqual(JSON.parse(JSON.stringify(i18n.fallbackJa)), expected);
});

test("t falls back to Japanese without chrome.i18n, with substitution", () => {
  const i18n = loadI18n();
  assert.equal(i18n.t("optDestHeading"), locales.ja.optDestHeading.message);
  assert.equal(
    i18n.t("optOrgAppliedDest", ["3"]),
    "適用中の内容: コピー先 3 件",
  );
  assert.equal(
    i18n.t("optOrgRefetchFailedKept", ["boom", "2026/12/08"]),
    "直近の再取得で失敗しました（前回の設定を保持しています）: boom / 試行 2026/12/08",
  );
  assert.equal(i18n.t("noSuchKey"), "");
  assert.equal(i18n.uiLanguage(), "ja");
});

test("t prefers chrome.i18n.getMessage when available", () => {
  const calls = [];
  const i18n = loadI18n({
    chrome: {
      i18n: {
        getMessage(key, subs) {
          calls.push([key, subs]);
          return key === "optTitle" ? "ShareGuard-Solo Settings" : "";
        },
        getUILanguage() {
          return "en_US";
        },
      },
    },
  });
  assert.equal(i18n.t("optTitle"), "ShareGuard-Solo Settings");
  // A key chrome cannot resolve still falls back to Japanese, not blank.
  assert.equal(i18n.t("optDestHeading"), locales.ja.optDestHeading.message);
  assert.equal(i18n.uiLanguage(), "en-US");
  assert.deepEqual(calls[0], ["optTitle", undefined]);
});

test("apply localises text, attributes, title, and lang", () => {
  const en = {
    optTitle: "ShareGuard-Solo Settings",
    optDestHeading: "Copy destinations",
    optDestNamePlaceholder: "Example: Project A shared workspace",
  };
  const i18n = loadI18n({
    chrome: {
      i18n: {
        getMessage: (key) => en[key] || "",
        getUILanguage: () => "en",
      },
    },
  });
  function fakeEl(attrs) {
    return {
      attrs,
      textContent: "日本語",
      getAttribute(name) {
        return this.attrs[name] ?? null;
      },
      setAttribute(name, value) {
        this.attrs[name] = value;
      },
    };
  }
  const heading = fakeEl({ "data-i18n": "optDestHeading" });
  const input = fakeEl({
    "data-i18n-attr": "placeholder:optDestNamePlaceholder",
    placeholder: "例: プロジェクトA 共有ワークスペース",
  });
  const html = fakeEl({ "data-i18n-title": "optTitle" });
  const doc = {
    nodeType: 9,
    title: "ShareGuard-Solo 設定",
    documentElement: { lang: "ja" },
    querySelectorAll(selector) {
      if (selector === "[data-i18n]") return [heading];
      if (selector === "[data-i18n-attr]") return [input];
      return [];
    },
    querySelector(selector) {
      return selector === "[data-i18n-title]" ? html : null;
    },
  };
  i18n.apply(doc);
  assert.equal(heading.textContent, "Copy destinations");
  assert.equal(input.attrs.placeholder, en.optDestNamePlaceholder);
  assert.equal(doc.title, "ShareGuard-Solo Settings");
  assert.equal(doc.documentElement.lang, "en");
});

test("i18n.js loads before the other app scripts", () => {
  assert.equal(manifest.content_scripts[0].js[0], "i18n.js");
  const scripts = [...optionsHtml.matchAll(/<script src="([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(scripts, ["i18n.js", "settings.js", "options.js"]);
});

// --- content-script side (banner / guide / stamp / inventory / UI) ---

const contentFiles = {
  core: read("../projects/app/core.js"),
  ui: read("../projects/app/ui.js"),
  content: read("../projects/app/content.js"),
  settings: read("../projects/app/settings.js"),
  background: read("../projects/app/background.js"),
  loop: read("../projects/app/adapters/loop.js"),
};
const CONTENT_PREFIX = /^(banner|guide|stamp|inv|ui)[A-Z]/;

test("content-script keys all exist in both locales, with no orphans", () => {
  const referenced = new Set();
  for (const source of [contentFiles.core, contentFiles.ui]) {
    for (const m of source.matchAll(
      /"((?:banner|guide|stamp|inv|ui)[A-Za-z0-9]+)"/g,
    )) {
      referenced.add(m[1]);
    }
  }
  assert.ok(referenced.size > 0);
  for (const key of referenced) {
    assert.ok(locales.en[key], `en missing ${key}`);
    assert.ok(locales.ja[key], `ja missing ${key}`);
  }
  for (const key of Object.keys(locales.en)) {
    if (CONTENT_PREFIX.test(key)) {
      assert.ok(referenced.has(key), `${key} is defined but never used`);
    }
  }
});

test("no Japanese display copy remains in the content scripts", () => {
  // ui.js is display-only: no Japanese at all.
  assert.ok(!JAPANESE.test(contentFiles.ui));
  // The other files keep Japanese only where it matches Loop's own
  // screen (detection labels, the stamp-date pattern) or in comments
  // quoting those labels. Any other Japanese line is display copy
  // that escaped the dictionaries.
  const detection =
    /共有|ワークスペースに追加します|次の場所に共有|人のメンバー|メンバー|に接続しました|タイトル|検索|ページ|\\d\{4\}/;
  for (const [name, source] of Object.entries(contentFiles)) {
    for (const line of source.split("\n")) {
      if (!JAPANESE.test(line)) continue;
      const trimmed = line.trim();
      if (trimmed.startsWith("//")) continue;
      assert.ok(
        detection.test(line),
        `${name}: Japanese outside detection labels: ${trimmed}`,
      );
    }
  }
});

test("core copy renders in English with no Japanese left", () => {
  // A chrome.i18n stub serving the English dictionary, substituting
  // $name$ placeholders the way Chrome does.
  const ctx = vm.createContext({
    chrome: {
      i18n: {
        getMessage(key, subs) {
          const entry = locales.en[key];
          if (!entry) return "";
          let message = entry.message;
          for (const [name, ph] of Object.entries(entry.placeholders || {})) {
            const index = Number(ph.content.slice(1)) - 1;
            message = message.split(`$${name}$`).join(subs?.[index] ?? "");
          }
          return message;
        },
        getUILanguage: () => "en",
      },
    },
  });
  for (const file of ["../projects/app/i18n.js", "../projects/app/core.js"]) {
    vm.runInContext(read(file), ctx);
  }
  const core = ctx.ShareGuardCore;
  const destination = {
    id: "team-ws",
    name: "Project shared workspace",
    url: "https://loop.cloud.microsoft/example-workspace",
    layer: "org",
  };
  const texts = [
    core.decide({
      surface: "loop-page",
      storage: "personal",
      shared: true,
      owner: "unknown",
    }).message,
    core.decide({
      surface: "meeting-note",
      storage: "personal",
      shared: true,
      owner: "other",
      ownerName: "Tanaka",
    }).message,
    core.decideShareMoment({
      surface: "loop-page",
      storage: "personal",
      shared: "unknown",
      owner: "unknown",
    }).message,
  ];
  for (const surface of ["loop-page", "meeting-note"]) {
    for (const dest of [destination, null]) {
      const guide = core.buildMoveGuide({
        surface,
        destination: dest,
        date: "2026-12-08",
      });
      texts.push(
        guide.title,
        guide.intro,
        ...(guide.caution ? [guide.caution] : []),
        ...(guide.destinationNote ? [guide.destinationNote] : []),
        guide.titleMark,
        guide.stampText,
        guide.stampNote,
        ...guide.steps,
      );
    }
  }
  const summary = core.summarizeInventory([{ title: null, type: "page" }], 1);
  texts.push(summary.note, summary.items[0].title);
  for (const text of texts) {
    assert.ok(text, "empty English copy");
    assert.ok(!JAPANESE.test(text), `Japanese left in: ${text}`);
  }
  const joined = texts.join("\n");
  assert.match(joined, /risk of loss/);
  assert.match(joined, /Copy to workspace/);
  assert.match(joined, /\[Copied\]/);
  assert.match(joined, /not the master copy/);
  // Copy-based wording throughout: no move operation is promised.
  assert.doesNotMatch(joined, /\bmove[sd]?\b/i);
});
