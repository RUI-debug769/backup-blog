import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import subsetFont from "subset-font";
import { parse } from "yaml";

// Both editions share a cacheable subset. Include only public epigraphs.
export async function epigraphFont(root) {
	const text = new Set();
	for (const collection of ["posts", "posts-en"]) {
		const dir = join(root, "src/content", collection);
		for (const file of await readdir(dir, { recursive: true })) {
			if (!/\.mdx?$/i.test(file)) continue;
			const source = await readFile(join(dir, file), "utf8");
			const header = source.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\s*$/m);
			if (!header || !/^epigraph:/m.test(header[1])) continue;
			const { draft, encrypted, epigraph } = parse(header[1]);
			if (draft || encrypted || !epigraph) continue;
			for (const line of [epigraph.original, epigraph.translation]) {
				for (const char of line) if (/[^\x00-\x7F]/.test(char)) text.add(char);
			}
		}
	}
	const fonts = join(root, "src/assets/fonts");
	const out = join(fonts, ".subset");
	await mkdir(out, { recursive: true });
	const data = await subsetFont(await readFile(join(fonts, "MaShanZheng-Regular.ttf")),
		" " + [...text].sort().join(""), { targetFormat: "woff2" });
	await writeFile(join(out, "epigraph.woff2"), data);
}
