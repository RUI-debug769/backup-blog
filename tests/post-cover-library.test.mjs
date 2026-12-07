import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import test from "node:test";
import {
	postCoverAssignments,
	postCoverLibrary,
} from "../src/data/post-covers.ts";
import {
	validatePostCoverAssignments,
	validatePostCoverLibrary,
} from "../src/utils/post-covers.ts";

test("curated covers have unique IDs and traceable sources", () => {
	validatePostCoverLibrary(postCoverLibrary);
	for (const cover of postCoverLibrary) {
		assert.equal(cover.file, `${cover.id}.webp`);
	}
});

test("cover assignments reference existing posts and distinct curated covers", () => {
	const postIds = readdirSync(new URL("../src/content/posts/", import.meta.url))
		.filter((file) => /\.mdx?$/.test(file))
		.map((file) => file.replace(/\.mdx?$/, ""));
	assert.ok(Object.keys(postCoverAssignments).length > 0);
	validatePostCoverAssignments(postIds, postCoverLibrary, postCoverAssignments);
});
