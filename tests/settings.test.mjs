// Tests for the settings logic (projects/app/settings.js): schema
// validation of distributed org settings, the two-layer destination
// list, the Web Access Token header builder, and the fetch-state
// reducer. Pure functions loaded into a vm context, like the core tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(
  new URL("../projects/app/settings.js", import.meta.url),
  "utf8",
);
const ctx = vm.createContext({ URL });
vm.runInContext(source, ctx);
const S = ctx.ShareGuardSettings;

// Objects built inside the vm context carry that realm's prototypes, so
// deepStrictEqual rejects them; compare JSON-round-tripped copies instead.
function deep(actual, expected) {
  assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);
}

const orgInput = {
  shareguardSettings: 1,
  destinations: [
    {
      id: "hq-loop",
      name: "本社 共有ワークスペース",
      url: "https://example.com/hq",
    },
    {
      id: "lab-loop",
      name: "ラボ 共有ワークスペース",
      url: "https://example.com/lab",
    },
  ],
  stampTemplate: "複製元: {title}",
  guidelineUrl: "https://example.com/guide",
  surfaces: { loop: true, copilot: false },
  bannerStrength: "standard",
};

test("valid org settings pass through with known keys only", () => {
  const { settings, dropped } = S.validateOrgSettings({
    ...orgInput,
    unknownKey: "x",
    script: "alert(1)",
  });
  assert.equal(settings.destinations.length, 2);
  assert.equal(settings.stampTemplate, "複製元: {title}");
  assert.equal(settings.guidelineUrl, "https://example.com/guide");
  deep(settings.surfaces, { loop: true, copilot: false });
  deep(dropped.sort(), ["key:script", "key:unknownKey"]);
  assert.equal("unknownKey" in settings, false);
});

test("wrapped { settings: ... } input is accepted", () => {
  const { settings } = S.validateOrgSettings({ settings: orgInput });
  assert.equal(settings.destinations.length, 2);
});

test("non-object input yields null settings", () => {
  assert.equal(S.validateOrgSettings("nope").settings, null);
  assert.equal(S.validateOrgSettings(null).settings, null);
  assert.equal(S.validateOrgSettings([1, 2]).settings, null);
});

test("non-https destinations and guideline URLs are dropped", () => {
  const { settings, dropped } = S.validateOrgSettings({
    destinations: [
      { id: "ok", name: "OK", url: "https://example.com/a" },
      { id: "http", name: "HTTP", url: "http://example.com/b" },
      { id: "js", name: "JS", url: "javascript:alert(1)" },
    ],
    guidelineUrl: "http://example.com/guide",
  });
  deep(
    settings.destinations.map((d) => d.id),
    ["ok"],
  );
  assert.equal(settings.guidelineUrl, undefined);
  assert.ok(dropped.includes("guidelineUrl"));
});

test("duplicate destination ids keep the first entry", () => {
  const { settings } = S.validateOrgSettings({
    destinations: [
      { id: "dup", name: "First", url: "https://example.com/1" },
      { id: "dup", name: "Second", url: "https://example.com/2" },
    ],
  });
  assert.equal(settings.destinations.length, 1);
  assert.equal(settings.destinations[0].name, "First");
});

test("overlong strings and bad ids are dropped", () => {
  const { settings } = S.validateOrgSettings({
    destinations: [
      { id: "bad id!", name: "X", url: "https://example.com" },
      { id: "ok", name: "n".repeat(101), url: "https://example.com" },
    ],
    stampTemplate: "t".repeat(501),
    bannerStrength: "loud",
  });
  deep(settings.destinations, []);
  assert.equal(settings.stampTemplate, undefined);
  assert.equal(settings.bannerStrength, undefined);
});

test("ids colliding with Object.prototype members stay safe (Set-based)", () => {
  const { settings } = S.validateOrgSettings({
    destinations: [
      { id: "__proto__", name: "P1", url: "https://example.com/1" },
      { id: "__proto__", name: "P2", url: "https://example.com/2" },
      { id: "constructor", name: "C", url: "https://example.com/3" },
    ],
  });
  // With a plain {} dictionary the first "__proto__" would already read
  // as a duplicate (it resolves to Object.prototype); a Set keeps the
  // first entry and drops only the true duplicate.
  deep(
    settings.destinations.map((d) => d.id),
    ["__proto__", "constructor"],
  );
  const personal = S.normalizePersonal({
    destinations: [
      { id: "__proto__", name: "Mine", url: "https://example.com/m" },
      { id: "__proto__", name: "Mine2", url: "https://example.com/m2" },
    ],
    hiddenOrgIds: ["__proto__"],
  });
  assert.equal(personal.destinations.length, 1);
  const merged = S.mergeDestinations(settings, personal);
  // The hidden org entry is excluded; the personal entry with the same
  // id is a different layer's own item and still shows.
  deep(
    merged.items.map((d) => d.id + ":" + d.layer),
    ["constructor:org", "__proto__:personal"],
  );
});

test("export JSON carries the format marker and no token-shaped fields", () => {
  const { settings } = S.validateOrgSettings(orgInput);
  const out = S.buildExportJson(settings);
  assert.equal(out.shareguardSettings, 1);
  assert.equal(out.destinations.length, 2);
  const text = JSON.stringify(out).toLowerCase();
  assert.equal(text.includes("token"), false);
  assert.equal(text.includes("authorization"), false);
});

const personal0 = S.normalizePersonal(null);

test("normalizePersonal sanitizes a stored record", () => {
  const p = S.normalizePersonal({
    destinations: [
      { id: "mine", name: "自分の会議体", url: "https://example.com/mine" },
      { id: "bad", name: "x", url: "http://example.com" },
    ],
    hiddenOrgIds: ["hq-loop", "hq-loop", 42],
    lastUsedId: "mine",
  });
  deep(
    p.destinations.map((d) => d.id),
    ["mine"],
  );
  deep(p.hiddenOrgIds, ["hq-loop"]);
  assert.equal(p.lastUsedId, "mine");
});

test("inventory button preference defaults on, explicit off is kept", () => {
  assert.equal(S.normalizePersonal(null).inventoryButton, true);
  assert.equal(S.normalizePersonal({}).inventoryButton, true);
  assert.equal(
    S.normalizePersonal({ inventoryButton: false }).inventoryButton,
    false,
  );
  // Personal-layer operations preserve the preference.
  const off = S.normalizePersonal({ inventoryButton: false });
  const added = S.addPersonalDestination(off, {
    id: "p1",
    name: "プロジェクトA",
    url: "https://example.com/a",
  });
  assert.equal(added.personal.inventoryButton, false);
});

test("addPersonalDestination validates and appends immutably", () => {
  const ok = S.addPersonalDestination(personal0, {
    id: "p1",
    name: "プロジェクトA",
    url: "https://example.com/a",
  });
  assert.equal(ok.error, null);
  assert.equal(ok.personal.destinations.length, 1);
  assert.equal(personal0.destinations.length, 0);
  const bad = S.addPersonalDestination(personal0, {
    id: "p2",
    name: "x",
    url: "http://example.com",
  });
  assert.equal(bad.error, "invalid-destination");
  const dup = S.addPersonalDestination(ok.personal, {
    id: "p1",
    name: "again",
    url: "https://example.com/b",
  });
  assert.equal(dup.error, "duplicate-id");
});

test("merge: org first, hidden excluded, personal appended", () => {
  const { settings } = S.validateOrgSettings(orgInput);
  let personal = S.normalizePersonal({
    destinations: [
      { id: "mine", name: "自分の会議体", url: "https://example.com/mine" },
    ],
    hiddenOrgIds: ["lab-loop"],
    lastUsedId: "mine",
  });
  const merged = S.mergeDestinations(settings, personal);
  deep(
    merged.items.map((d) => d.id + ":" + d.layer),
    ["hq-loop:org", "mine:personal"],
  );
  assert.equal(merged.initialId, "mine");
});

test("merge: org wins an id collision; stale lastUsed falls back to null", () => {
  const { settings } = S.validateOrgSettings(orgInput);
  const personal = S.normalizePersonal({
    destinations: [
      { id: "hq-loop", name: "偽物", url: "https://example.com/fake" },
    ],
    lastUsedId: "gone",
  });
  const merged = S.mergeDestinations(settings, personal);
  assert.equal(
    merged.items.find((d) => d.id === "hq-loop").name,
    "本社 共有ワークスペース",
  );
  assert.equal(merged.initialId, null);
});

test("hide/unhide and lastUsed round-trip through the personal layer", () => {
  let p = S.setOrgDestinationHidden(personal0, "hq-loop", true);
  deep(p.hiddenOrgIds, ["hq-loop"]);
  p = S.setOrgDestinationHidden(p, "hq-loop", false);
  deep(p.hiddenOrgIds, []);
  p = S.recordLastUsedDestination(p, "hq-loop");
  assert.equal(p.lastUsedId, "hq-loop");
  const removed = S.removePersonalDestination(
    S.addPersonalDestination(p, {
      id: "tmp",
      name: "tmp",
      url: "https://example.com/t",
    }).personal,
    "tmp",
  );
  assert.equal(removed.destinations.length, 0);
});

test("auth header: bearer preset", () => {
  deep(S.buildAuthHeader({ mode: "bearer" }, "abc123"), {
    header: "Bearer abc123",
  });
});

test("auth header: template preset replaces every {token}", () => {
  deep(
    S.buildAuthHeader(
      { mode: "template", template: "Token {token} ({token})" },
      "xyz",
    ),
    { header: "Token xyz (xyz)" },
  );
});

test("auth header: template without {token} and empty token are errors", () => {
  assert.equal(
    S.buildAuthHeader({ mode: "template", template: "Token" }, "xyz").error,
    "template-missing-token",
  );
  assert.equal(
    S.buildAuthHeader({ mode: "bearer" }, "  ").error,
    "token-empty",
  );
  deep(S.buildAuthHeader({ mode: "none" }, "xyz"), { header: null });
  deep(S.buildAuthHeader(null, "xyz"), { header: null });
});

test("fetch success replaces settings and stamps provenance", () => {
  const next = S.applyFetchSuccess(
    null,
    { destinations: [] },
    { type: "url", url: "https://example.com/s.json" },
    1000,
  );
  assert.equal(next.fetchedAt, 1000);
  assert.equal(next.lastError, null);
  assert.equal(next.source.type, "url");
});

test("fetch failure keeps the previous settings and records the error", () => {
  const prev = S.applyFetchSuccess(
    null,
    { destinations: [{ id: "a", name: "A", url: "https://example.com" }] },
    { type: "url", url: "https://example.com/s.json" },
    1000,
  );
  const failed = S.applyFetchFailure(prev, "http-500", 2000);
  assert.equal(failed.settings.destinations.length, 1);
  assert.equal(failed.fetchedAt, 1000);
  assert.equal(failed.lastAttemptAt, 2000);
  assert.equal(failed.lastError, "http-500");
});

test("isStale only applies to URL sources past the interval", () => {
  const urlState = S.applyFetchSuccess(
    null,
    {},
    { type: "url", url: "https://example.com/s.json" },
    0,
  );
  assert.equal(S.isStale(urlState, S.FETCH_INTERVAL_MS - 1), false);
  assert.equal(S.isStale(urlState, S.FETCH_INTERVAL_MS), true);
  const fileState = S.applyFetchSuccess(null, {}, { type: "file" }, 0);
  assert.equal(S.isStale(fileState, S.FETCH_INTERVAL_MS * 10), false);
  assert.equal(S.isStale(null, 0), false);
});

test("newDestinationId is unique against existing ids", () => {
  const now = 1762000000000;
  const first = S.newDestinationId([], now);
  assert.match(first, /^d-[a-z0-9]+$/);
  assert.notEqual(S.newDestinationId([first], now), first);
  const third = S.newDestinationId(
    [first, S.newDestinationId([first], now)],
    now,
  );
  assert.ok(third.endsWith("-3"));
});

test("draft conversion keeps only the fields the admin set", () => {
  const result = S.draftToOrgSettings({
    destinations: [
      { id: "d-a", name: "共有WS", url: "https://example.com/ws" },
      { id: "", name: "", url: "" },
    ],
    stampTemplate: "  共有先: {url}  ",
    guidelineUrl: "",
    surfaces: { loop: true, copilot: true, teams: true },
    bannerStrength: "standard",
  });
  deep(result.dropped, []);
  deep(result.settings, {
    destinations: [
      { id: "d-a", name: "共有WS", url: "https://example.com/ws" },
    ],
    stampTemplate: "共有先: {url}",
  });
});

test("draft conversion names invalid destination rows as dropped", () => {
  const result = S.draftToOrgSettings({
    destinations: [
      { id: "d-a", name: "OK", url: "https://example.com/ws" },
      { id: "d-b", name: "壊れた行", url: "http://example.com/insecure" },
    ],
    stampTemplate: "",
    guidelineUrl: "",
    surfaces: { loop: true, copilot: true, teams: true },
    bannerStrength: "standard",
  });
  assert.equal(result.settings.destinations.length, 1);
  assert.ok(result.dropped.includes("destinations[1]"));
});

test("draft conversion emits surfaces only when something is off", () => {
  const result = S.draftToOrgSettings({
    destinations: [],
    stampTemplate: "",
    guidelineUrl: "",
    surfaces: { loop: true, copilot: false, teams: true },
    bannerStrength: "quiet",
  });
  deep(result.settings, {
    surfaces: { loop: true, copilot: false, teams: true },
    bannerStrength: "quiet",
  });
});

test("draft round-trips through the distribution format unchanged", () => {
  const draft = {
    destinations: [
      { id: "d-a", name: "共有WS", url: "https://example.com/ws" },
      { id: "d-b", name: "予備WS", url: "https://example.com/ws2" },
    ],
    stampTemplate: "原本はこちら: {url}",
    guidelineUrl: "https://example.com/guide",
    surfaces: { loop: true, copilot: false, teams: true },
    bannerStrength: "quiet",
  };
  const converted = S.draftToOrgSettings(draft);
  deep(converted.dropped, []);
  const fileJson = JSON.parse(
    JSON.stringify(S.buildExportJson(converted.settings)),
  );
  const revalidated = S.validateOrgSettings(fileJson);
  deep(revalidated.dropped, []);
  deep(revalidated.settings, JSON.parse(JSON.stringify(converted.settings)));
  const backToDraft = S.draftFromOrgSettings(revalidated.settings);
  deep(backToDraft.destinations, draft.destinations);
  assert.equal(backToDraft.stampTemplate, draft.stampTemplate);
  assert.equal(backToDraft.guidelineUrl, draft.guidelineUrl);
  assert.equal(backToDraft.bannerStrength, "quiet");
  assert.equal(backToDraft.surfaces.copilot, false);
});

test("normalizeDraft coerces stray values into the draft shape", () => {
  const draft = S.normalizeDraft({
    destinations: [{ id: 7, name: "x", url: null }, "junk"],
    stampTemplate: 42,
    surfaces: { loop: "yes", teams: false },
    bannerStrength: "loud",
  });
  deep(draft.destinations, [{ id: "", name: "x", url: "" }]);
  assert.equal(draft.stampTemplate, "");
  assert.equal(draft.surfaces.loop, true);
  assert.equal(draft.surfaces.teams, false);
  assert.equal(draft.bannerStrength, "standard");
});

test("draft conversion names dropped rows by their original index", () => {
  const result = S.draftToOrgSettings({
    destinations: [
      { id: "", name: "", url: "" },
      { id: "d-ok", name: "OK", url: "https://example.com/ws" },
      { id: "d-bad", name: "壊れた行", url: "http://example.com/insecure" },
    ],
    stampTemplate: "",
    guidelineUrl: "",
    surfaces: { loop: true, copilot: true, teams: true },
    bannerStrength: "standard",
  });
  assert.equal(result.settings.destinations.length, 1);
  // The empty first row must not shift the bad row's index.
  deep(result.dropped, ["destinations[2]"]);
});

test("draft conversion names duplicate ids by their original index", () => {
  const result = S.draftToOrgSettings({
    destinations: [
      { id: "d-a", name: "一つ目", url: "https://example.com/one" },
      { id: "d-a", name: "重複", url: "https://example.com/two" },
    ],
    stampTemplate: "",
    guidelineUrl: "",
    surfaces: { loop: true, copilot: true, teams: true },
    bannerStrength: "standard",
  });
  assert.equal(result.settings.destinations.length, 1);
  deep(result.dropped, ["destinations[1] (duplicate id)"]);
});
