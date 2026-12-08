import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const manifest = JSON.parse(
  readFileSync(new URL("../projects/app/manifest.json", import.meta.url)),
);
const locales = {};
for (const locale of ["en", "ja"]) {
  locales[locale] = JSON.parse(
    readFileSync(
      new URL(
        `../projects/app/_locales/${locale}/messages.json`,
        import.meta.url,
      ),
    ),
  );
}

test("manifest name, description, and action title are localised", () => {
  assert.equal(manifest.default_locale, "en");
  assert.equal(manifest.name, "__MSG_appName__");
  assert.equal(manifest.description, "__MSG_appDesc__");
  assert.equal(manifest.action.default_title, "__MSG_actionTitle__");
  for (const locale of ["en", "ja"]) {
    for (const key of ["appName", "appDesc", "actionTitle"]) {
      assert.ok(locales[locale][key]?.message, `${locale}/${key}`);
    }
  }
});

test("store descriptions fit the 132-character limit", () => {
  for (const locale of ["en", "ja"]) {
    assert.ok(
      locales[locale].appDesc.message.length <= 132,
      `${locale}: ${locales[locale].appDesc.message.length}`,
    );
  }
});

test("content scripts run only on Loop hosts, never localhost", () => {
  const matches = manifest.content_scripts.flatMap((entry) => entry.matches);
  assert.ok(matches.length > 0);
  for (const match of matches) {
    assert.ok(!match.includes("localhost"), match);
    assert.ok(!match.includes("127.0.0.1"), match);
  }
  assert.equal(manifest.host_permissions, undefined);
});
