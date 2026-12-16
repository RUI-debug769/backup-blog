import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import {
	checkBuiltLinks,
	writeEssayAliases,
} from "../../scripts/check-built-links.mjs";

const essays = readdirSync(
	new URL("../../src/content/thinking/", import.meta.url),
)
	.filter((file) => /\.mdx?$/.test(file))
	.map((file) => file.replace(/\.mdx?$/, "").replaceAll(" ", "-"))
	.filter((name) => name !== name.toLowerCase());

for (const base of ["/", "/en/"]) {
	test(
		"b054105: every case alias preserves the article, query and fragment at " +
			base,
		(t) => {
			const root = mkdtempSync(join(tmpdir(), "essay-"));
			t.after(() => rmSync(root, { recursive: true, force: true }));
			assert.ok(essays.length > 1);
			for (const [i, name] of essays.entries()) {
				const folder = join(root, "thinking", name.toLowerCase());
				mkdirSync(folder, { recursive: true });
				writeFileSync(
					join(folder, "index.html"),
					"<head></head><body>" + i + "</body>",
				);
				// Model two spellings mapping to one physical directory even on Linux.
				if (
					i % 2 &&
					process.platform !== "win32" &&
					!existsSync(join(root, "thinking", name))
				) {
					symlinkSync(folder, join(root, "thinking", name), "dir");
				}
			}
			const links = essays.map(
				(name) =>
					'<a href="' +
					base +
					"thinking/" +
					encodeURIComponent(name.toLowerCase()) +
					'/?tag=a#b">read</a>',
			);
			writeFileSync(join(root, "index.html"), links.join(""));
			checkBuiltLinks(root, base);
			writeFileSync(
				join(root, "index.html"),
				links.join("") + '<a href="' + base + 'thinking/absent/">x</a>',
			);
			assert.throws(() => checkBuiltLinks(root, base), /thinking\/absent/);
			writeEssayAliases(root, base);
			writeEssayAliases(root, base);
			for (const [i, name] of essays.entries()) {
				const article = readFileSync(
					join(root, "thinking", name.toLowerCase(), "index.html"),
					"utf8",
				);
				assert.ok(article.includes("<body>" + i + "</body>"));
				const alias = readFileSync(
					join(root, "thinking", name, "index.html"),
					"utf8",
				);
				const programs = [...alias.matchAll(/<script[^>]*>([^]*?)<\/script>/g)];
				assert.equal(programs.length, 1);
				const canonical =
					base + "thinking/" + encodeURIComponent(name.toLowerCase()) + "/";
				const state = { index: 11 };
				for (const [search, hash] of [
					["", ""],
					["?x=%26&x=2", "#%E4%B8%AD"],
				]) {
					const moves = [];
					const env = {
						location: {
							pathname: base + "thinking/" + encodeURIComponent(name) + "/",
							search,
							hash,
							replace: (dest) => moves.push(dest),
						},
						history: {
							state,
							replaceState(value, _, dest) {
								assert.equal(value, state);
								moves.push(dest);
							},
						},
					};
					runInNewContext(programs[0][1], env);
					assert.deepEqual(moves, [canonical + search + hash]);
					if (alias === article) {
						env.location.pathname = canonical;
						runInNewContext(programs[0][1], env);
						assert.equal(moves.length, 1);
					}
				}
			}
		},
	);
}
