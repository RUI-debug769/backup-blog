import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { remarkWikilink } from "../../src/plugins/markdown/remark-wikilink.mjs";
import { siteMarkdownProcessor } from "../../src/utils/markdown-processor.mjs";

const parser = unified().use(remarkParse);
function links(tree) {
	const urls = [];
	visit(tree, "link", (node) => {
		urls.push(node.url);
	});
	return urls;
}

for (const lang of ["zh_CN", "en"]) {
	test(`299746a/e63b077/b054105: all essay references canonicalize in ${lang}`, (t) => {
		const old = process.env.SITE_LANG;
		process.env.SITE_LANG = lang;
		t.after(() => {
			if (old === undefined) delete process.env.SITE_LANG;
			else process.env.SITE_LANG = old;
		});
		const transform = remarkWikilink();
		const files = readdirSync(
			new URL("../../src/content/thinking/", import.meta.url),
		).filter((file) => /\.mdx?$/.test(file));
		assert.ok(files.length);
		for (const file of files) {
			const title = file.replace(/\.mdx?$/, "");
			const slug = title.toLowerCase().replaceAll(" ", "-");
			const href =
				(lang === "en" ? "/en" : "") +
				"/thinking/" +
				encodeURIComponent(slug) +
				"/";
			for (const variant of [title, title.toUpperCase(), slug]) {
				const tree = parser.parse("[[" + variant + "|read]]");
				transform(tree);
				assert.deepEqual(links(tree), [href], file);
				for (const suffix of ["", "/", "?q=a%2Fb#正文", "/#a"]) {
					const url = "/thinking/" + encodeURIComponent(variant) + suffix;
					const root = {
						type: "root",
						children: [{ type: "link", url, children: [] }],
					};
					transform(root);
					transform(root);
					assert.deepEqual(
						links(root),
						[href + suffix.replace(/^\//, "")],
						url,
					);
				}
			}
		}
	});
}

test("existing link labels cannot generate a second destination under formatting", async () => {
	const renderer = await siteMarkdownProcessor.createRenderer({});
	for (const style of ["", "*", "**", "***"]) {
		for (const target of ["Dehaene-怎么学习", "missing"]) {
			const label = style + "[[" + target + "]]" + style;
			for (const md of [
				"[" + label + "](/wiki/)",
				"[" + label + "][ref]\n\n[ref]: /wiki/",
			]) {
				const { code } = await renderer.render(md);
				assert.equal(code.match(/<a\b/g)?.length, 1, md);
				assert.match(code, /href="\/wiki\/">[^]*\[\[.*\]\][^]*<\/a>/, md);
			}
		}
	}
});

test("all 512 directed graphs on three entries preserve the exact inverse, ignoring loops and duplicate citations", async () => {
	const { indexWiki } = await import("../../src/utils/wiki-index.ts");
	const vertices = [
		{ kind: "thinking", id: "same", url: "/thinking/same/" },
		{ kind: "post", id: "same", url: "/posts/same/" },
		{ kind: "thinking", id: "任意(一)", url: "/thinking/任意(一)/" },
	].map((v) => ({ ...v, title: v.id }));
	const keys = vertices.map((v) => v.kind + ":" + v.id);
	for (let mask = 0; mask < 512; mask++) {
		const edge = (i, j) => mask & (1 << (3 * i + j));
		const graph = indexWiki(
			vertices.map((v, i) => ({
				...v,
				body: vertices
					.map(({ url }, j) =>
						edge(i, j)
							? "[a](" + url + ") [b](/en" + encodeURI(url) + "?q=1#b)"
							: "`[a](" + url + ")`",
					)
					.join(" "),
			})),
		);
		assert.equal(graph.nodes.size, 3);
		assert.deepEqual(graph.broken, []);
		for (const [i, key] of keys.entries()) {
			assert.deepEqual(
				graph.outlinks.get(key),
				keys.filter((_, j) => i !== j && edge(i, j)),
				String(mask),
			);
			assert.deepEqual(
				graph.backlinks.get(key) ?? [],
				keys.filter((_, j) => i !== j && edge(j, i)),
				String(mask),
			);
		}
	}
});
