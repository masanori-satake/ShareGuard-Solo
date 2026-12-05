// Tests for the fixture adapter (projects/app/adapters/fixture.js).
// The adapter reads data-* attributes through getAttribute, so a stub
// document is just an object with a documentElement exposing getAttribute.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadAdapter() {
  const source = readFileSync(
    new URL("../projects/app/adapters/fixture.js", import.meta.url),
    "utf8",
  );
  const ctx = vm.createContext({});
  vm.runInContext(source, ctx);
  return ctx.ShareGuardAdapters.fixture;
}

function stubDoc(attrs) {
  return {
    documentElement: {
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attrs, name)
          ? attrs[name]
          : null;
      },
    },
  };
}

const fixture = loadAdapter();

test("reads and normalises a full signal set", () => {
  const { signals, raw } = fixture.readSignals(
    stubDoc({
      "data-sg-surface": "loop-page",
      "data-sg-storage": "personal",
      "data-sg-shared": "true",
      "data-sg-owner": "self",
    }),
  );
  // signals was built inside the vm realm, so compare via JSON round-trip.
  assert.deepEqual(JSON.parse(JSON.stringify(signals)), {
    surface: "loop-page",
    storage: "personal",
    shared: true,
    owner: "self",
    ownerName: null,
  });
  assert.equal(raw.surface, "loop-page");
});

test("shared=false normalises to boolean false", () => {
  const { signals } = fixture.readSignals(
    stubDoc({
      "data-sg-surface": "loop-page",
      "data-sg-storage": "personal",
      "data-sg-shared": "false",
    }),
  );
  assert.equal(signals.shared, false);
});

test("owner name is carried through", () => {
  const { signals } = fixture.readSignals(
    stubDoc({
      "data-sg-surface": "meeting-note",
      "data-sg-storage": "personal",
      "data-sg-owner": "other",
      "data-sg-owner-name": "田中",
    }),
  );
  assert.equal(signals.owner, "other");
  assert.equal(signals.ownerName, "田中");
});

test("missing attributes normalise to unknown", () => {
  const { signals } = fixture.readSignals(stubDoc({}));
  assert.equal(signals.surface, "unknown");
  assert.equal(signals.storage, "unknown");
  assert.equal(signals.shared, "unknown");
  assert.equal(signals.owner, "unknown");
});

test("unrecognised values normalise to unknown, raw values are kept", () => {
  const { signals, raw } = fixture.readSignals(
    stubDoc({ "data-sg-surface": "banana", "data-sg-shared": "yes" }),
  );
  assert.equal(signals.surface, "unknown");
  assert.equal(signals.shared, "unknown");
  assert.equal(raw.surface, "banana");
});

test("looksLikeFixture detects fixture attributes", () => {
  assert.equal(
    fixture.looksLikeFixture(stubDoc({ "data-sg-surface": "loop-page" })),
    true,
  );
  assert.equal(fixture.looksLikeFixture(stubDoc({})), false);
  assert.equal(fixture.looksLikeFixture(null), false);
});

// --- Inventory rows (S4) ---

function stubRow(attrs) {
  return {
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrs, name)
        ? attrs[name]
        : null;
    },
  };
}

function stubListDoc(rows) {
  return {
    documentElement: { getAttribute: () => null },
    querySelectorAll(selector) {
      assert.equal(selector, "[data-sg-page]");
      return rows;
    },
  };
}

test("readInventory parses rows into titled, normalised entries", () => {
  const { entries } = fixture.readInventory(
    stubListDoc([
      stubRow({
        "data-sg-title": "週次定例の議事録まとめ",
        "data-sg-surface": "loop-page",
        "data-sg-storage": "personal",
        "data-sg-shared": "true",
      }),
      stubRow({
        "data-sg-title": "定例会議メモ（11/25）",
        "data-sg-surface": "meeting-note",
        "data-sg-storage": "personal",
        "data-sg-owner": "other",
        "data-sg-owner-name": "田中",
      }),
    ]),
  );
  assert.equal(entries.length, 2);
  assert.equal(entries[0].title, "週次定例の議事録まとめ");
  assert.deepEqual(JSON.parse(JSON.stringify(entries[0].signals)), {
    surface: "loop-page",
    storage: "personal",
    shared: true,
    owner: "unknown",
    ownerName: null,
  });
  assert.equal(entries[1].signals.owner, "other");
  assert.equal(entries[1].signals.ownerName, "田中");
});

test("readInventory tolerates documents without querySelectorAll", () => {
  // entries is built inside the vm realm, so compare lengths, not arrays.
  assert.equal(fixture.readInventory({}).entries.length, 0);
  assert.equal(fixture.readInventory(null).entries.length, 0);
});

test("readInventory of a page without rows is empty", () => {
  assert.equal(fixture.readInventory(stubListDoc([])).entries.length, 0);
});
