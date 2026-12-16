import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import {
	loadingShapes,
	morphPath,
} from "../src/components/atoms/feedback/loadingShapes.ts";

test("all eight morphs retain the original SVG paths including spring overshoot", () => {
	const digest = createHash("sha256");
	for (const { scale, morphs } of Object.values(loadingShapes)) {
		for (const morph of morphs) {
			assert.equal(morph.from.length, morph.to.length);
			assert.equal(morph.from.length % 6, 0);
			for (let i = -4; i <= 36; i++) {
				const path = morphPath(morph, i / 32, scale * 38, 24);
				assert.equal(path.split("C").length - 1, morph.from.length / 6);
				assert.ok(path.endsWith(path.slice(1, path.indexOf("C")) + "Z"));
				digest.update(path);
			}
		}
	}
	// Recorded from 1370797's buildPath over the same ordered sample.
	assert.equal(
		digest.digest("hex"),
		"22a28c1b6e70c67c169d8014eefe5d1719cec6bc2c73b160bcfa8a5fbb6f3f9f",
	);
});

test("all compressed contours reconstruct the original cubic pairs exactly", () => {
	const restored = {};
	for (const [key, stage] of Object.entries(loadingShapes)) {
		restored[key] = {
			scale: stage.scale,
			morphs: stage.morphs.map(({ from, to }) => {
				const pairs = [];
				for (let i = 0; i < from.length; i += 6) {
					pairs.push(
						[from, to].map((side) => [
							side.at(i - 2),
							side.at(i - 1),
							...side.slice(i, i + 6),
						]),
					);
				}
				return pairs;
			}),
		};
	}
	// SHA-256 of JSON.stringify(loadingShapes) at 1370797, including all
	// segment boundaries and both scale factors before the data was compacted.
	assert.equal(
		createHash("sha256").update(JSON.stringify(restored)).digest("hex"),
		"5c6b8f0998273e114da44bc2dfd109a6cca06717f62259c45159f79ff2ba9647",
	);
});
