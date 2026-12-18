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

test("visual navigation and content adapters preserve types and stable identities", () => {
	const navigation = structuredClone(
		catalog.modules
			.find((m) => m.id === "navBar")
			.fields.find((f) => f.type === "navigation").default,
	);
	navigation.find((x) => x.preset === "Friends").enable = false;
	navigation.find((x) => x.preset === "Skills").enable = true;
	validateOverrides({ navBar: { layout: navigation } }, catalog);
	navigation.find((x) => x.preset === "Home").enable = false;
	assert.throws(() =>
		validateOverrides({ navBar: { layout: navigation } }, catalog),
	);
	for (const module of catalog.modules)
		for (const field of module.fields.filter((f) => f.type === "records")) {
			validateOverrides(
				{ [module.id]: { [field.path[0]]: field.default } },
				catalog,
			);
		}
	const friends = structuredClone(
		catalog.modules
			.find((m) => m.id === "friends")
			.fields.find((f) => f.type === "records").default,
	);
	friends[0].siteurl = "javascript:alert(1)";
	assert.throws(() =>
		validateOverrides({ friends: { items: friends } }, catalog),
	);
	const runtimeIds = catalog.runtime.map((x) => x.id);
	assert.equal(new Set(runtimeIds).size, runtimeIds.length);
	assert.ok(runtimeIds.includes("widget.music"));
	assert.ok(runtimeIds.includes("markdown.github-card"));
	validateOverrides(
		{
			profile: { avatar: "/assets/chars/murdo.webp" },
			announcement: { link: { url: "https://example.org/" } },
			anime: { source: { provider: "kazumi", file: "kazumi.json" } },
		},
		catalog,
	);
	assert.throws(() =>
		validateOverrides(
			{ announcement: { link: { url: "javascript:alert(1)" } } },
			catalog,
		),
	);
	assert.throws(() =>
		validateOverrides(
			{ anime: { source: { file: "../../private.json" } } },
			catalog,
		),
	);
});
