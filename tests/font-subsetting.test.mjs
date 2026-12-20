import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createWoff2Subset } from "../scripts/fonts/subset-fonts.mjs";

const require = createRequire(import.meta.url);

test("creates a WOFF2 subset without a system Python dependency", async () => {
	const sourcePath = require.resolve(
		"@fontsource/outfit/files/outfit-latin-400-normal.woff2",
	);
	const sourceFont = await readFile(sourcePath);
	const subset = await createWoff2Subset(sourceFont, "Shirone 123");

	assert.equal(subset.subarray(0, 4).toString("ascii"), "wOF2");
	assert.ok(subset.length > 0);
	assert.ok(subset.length < sourceFont.length);
});

test("reader font buckets cover every collected character exactly once", async () => {
	const { partition } = await import("../scripts/fonts/reader-ranges.mjs");
	const input = "文网书页文A𠀀\u0301";
	const groups = partition(input, ["页", "网页", "书"]);
	assert.equal(groups.length, 4);
	assert.deepEqual([...groups.join("")].sort(), [...new Set(input)].sort());
	assert.ok(groups[0].includes("A") && groups[0].includes("\u0301"));
	assert.equal(groups[2], "书");
	assert.equal(groups[3], "文𠀀");
});
