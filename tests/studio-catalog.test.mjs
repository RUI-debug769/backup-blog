import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createCatalog,
  validateOverrides,
} from "../scripts/studio/catalog.mjs";
const catalog = JSON.parse(
  readFileSync(
    new URL("../scripts/studio/catalog.json", import.meta.url),
    "utf8",
  ),
);
test("registry covers declared config domains and remains reproducible", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(createCatalog())), catalog);
  assert.equal(
    catalog.modules.length,
    new Set(catalog.modules.map((m) => m.id)).size,
  );
  assert.ok(catalog.markdown.length > 20);
  assert.equal(Object.hasOwn(catalog, "dataSources"), false);
  assert.equal(Object.hasOwn(catalog, "routes"), false);
});
test("workspace configuration accepts typed approved settings only", () => {
  validateOverrides(
    {
      site: { title: "Example", themeColor: { hue: 231 } },
      article: { lastUpdated: { enable: false } },
    },
    catalog,
  );
  for (const bad of [
    { site: { themeColor: { hue: 361 } } },
    { site: { title: 42 } },
    { site: { token: "secret" } },
    { site: { base: "/other" } },
    { permalink: { enable: false } },
    { navBar: { anything: true } },
    { site: { title: { nested: true } } },
    JSON.parse('{"__proto__":{"polluted":true}}'),
  ]) {
    assert.throws(() => validateOverrides(bad, catalog));
  }
});
test("committed workspace config is valid", () => {
  validateOverrides(
    JSON.parse(
      readFileSync(
        new URL("../src/user/studio-config.json", import.meta.url),
        "utf8",
      ),
    ),
    catalog,
  );
});
test("sidebar controls support reordering and enable/disable while preserving widget data", () => {
  const field = catalog.modules
    .find((m) => m.id === "sidebar")
    .fields.find((f) => f.type === "widgets");
  const widgets = structuredClone(field.default);
  widgets[0].enable = false;
  widgets[0].column = "secondary";
  widgets.reverse();
  validateOverrides({ sidebar: { components: widgets } }, catalog);
  widgets[0].pages = ["unknown"];
  assert.throws(() =>
    validateOverrides({ sidebar: { components: widgets } }, catalog),
  );
});
