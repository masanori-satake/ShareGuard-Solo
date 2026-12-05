// Tests for the detection core (projects/app/core.js).
// The core is a plain script attaching ShareGuardCore to the global object,
// so it is loaded into a vm context, the same way MuseBell-Duo tests work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(
  new URL("../projects/app/core.js", import.meta.url),
  "utf8",
);
const ctx = vm.createContext({});
vm.runInContext(source, ctx);
const { decide, summarizeInventory } = ctx.ShareGuardCore;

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

test("meeting note with unknown owner -> nothing", () => {
  const v = decide({ ...base, surface: "meeting-note", shared: "unknown" });
  assert.equal(v.action, "none");
  assert.equal(v.reason, "owner-unknown");
});

test("missing signals -> nothing", () => {
  assert.equal(decide(null).action, "none");
  assert.equal(decide(undefined).action, "none");
  assert.equal(decide({}).action, "none");
});

// --- Inventory (S4) ---

const inventoryEntries = [
  { title: "自分の読書メモ", signals: { ...base, shared: false } },
  { title: "週次定例の議事録まとめ", signals: { ...base } },
  {
    title: "定例会議メモ（11/25）",
    signals: {
      ...base,
      surface: "meeting-note",
      owner: "other",
      ownerName: "田中",
      shared: "unknown",
    },
  },
  { title: "チーム共有ボード", signals: { ...base, storage: "shared" } },
  {
    title: "定例会議メモ（12/2）",
    signals: {
      ...base,
      surface: "meeting-note",
      owner: "self",
      shared: "unknown",
    },
  },
];

test("inventory: classifies each entry with the per-page verdict", () => {
  const s = summarizeInventory(inventoryEntries);
  assert.equal(s.total, 5);
  assert.equal(s.atRisk, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(s.counts)), {
    total: 5,
    banner: 2,
    subtle: 1,
    none: 2,
  });
});

test("inventory: banner first, then subtle, then none; order kept inside groups", () => {
  const s = summarizeInventory(inventoryEntries);
  assert.deepEqual(
    s.items.map((i) => i.title),
    [
      "週次定例の議事録まとめ",
      "定例会議メモ（12/2）",
      "定例会議メモ（11/25）",
      "自分の読書メモ",
      "チーム共有ボード",
    ],
  );
});

test("inventory: owner information is carried for the subtle item", () => {
  const s = summarizeInventory(inventoryEntries);
  const subtle = s.items.find((i) => i.action === "subtle");
  assert.equal(subtle.kind, "meeting-note-other");
  assert.equal(subtle.ownerName, "田中");
});

test("inventory: unknown signals stay silent, never counted at risk", () => {
  const s = summarizeInventory([
    { title: "判定できないページ", signals: { surface: "unknown" } },
    { title: "信号なし", signals: null },
    { title: null, signals: { ...base, shared: "unknown" } },
  ]);
  assert.equal(s.total, 3);
  assert.equal(s.atRisk, 0);
  assert.equal(s.items[2].title, "（無題）");
});

test("inventory: empty or missing input -> empty summary", () => {
  for (const input of [[], null, undefined, "nope"]) {
    const s = summarizeInventory(input);
    assert.equal(s.total, 0);
    assert.equal(s.atRisk, 0);
    // items was built inside the vm realm, so compare via JSON round-trip.
    assert.deepEqual(JSON.parse(JSON.stringify(s.items)), []);
  }
});
