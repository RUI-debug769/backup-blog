import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import subsetFont from "subset-font";

// Break only the site's generated Yozai subset into disjoint faces. Keep other
// font families, user replacements and single-language builds unchanged.
const facePattern = /@font-face\{font-family:"Yozai Medium-[^"]+";src:url\("(\/(?:en\/)?_astro\/fonts\/[\w.-]+\.woff2)"\)[^}]*\}/;
const cache = new URL("../../src/assets/fonts/.subset/", import.meta.url);

export function partition(charset, pages) {
	const groups = pages.map(text => new Set(text));
	const buckets = Array.from({ length: pages.length + 1 }, () => []);
	for (const char of new Set(charset)) {
		// Don't split combining marks and non-CJK shaping runs across faces.
		const group = /\p{Script=Han}/u.test(char) ? groups.findIndex(set => set.has(char)) : 0;
		buckets[group < 0 ? pages.length : group].push(char);
	}
	return buckets.filter(group => group.length).map(group => group.join(""));
}

function ranges(chars) {
	const result = [];
	for (const n of Array.from(chars, c => c.codePointAt(0)).sort((a,b) => a-b)) {
		const last = result.at(-1);
		if (last && last[1] + 1 === n) last[1] = n;
		else result.push([n,n]);
	}
	return result.map(([a,b]) => "U+" + a.toString(16) + (a === b ? "" : "-" + b.toString(16))).join(",");
}

export async function readerFonts(dist) {
	const home = await readFile(path.join(dist, "index.html"), "utf8");
	const match = home.match(facePattern);
	if (!match) return html => html;
	const source = await readFile(path.join(dist, match[1]));
	const cached = await readFile(new URL("Yozai-Medium.subset.woff2", cache));
	if (!cached.equals(source)) return html => html;
	const charset = await readFile(new URL("Yozai-Medium.stamp", cache), "utf8");
	const texts = [];
	for (const section of ["", "wiki/", "books/"]) {
		const editions = await Promise.all(["", "en/"].map(lang =>
			readFile(path.join(dist, lang, section, "index.html"), "utf8")));
		texts.push(editions.join("").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<[^>]+>/gi, ""));
	}
	// Display settings and live search labels are hydrated after the HTML.
	const labels = await readFile(new URL("../../src/i18n/languages/zh_CN.ts", import.meta.url), "utf8");
	texts[0] += labels.split("\n").filter(line =>
		/\[Key\.(reduceMotion|wallpaperMode|texture|layout|resultCount|search|lightMode|darkMode|systemMode)/.test(line)).join("");
	const pieces = [];
	for (const chars of partition(charset, texts)) {
		const bytes = await subsetFont(source, chars, { targetFormat: "woff2" });
		const name = createHash("sha256").update(bytes).digest("hex").slice(0, 16) + ".woff2";
		const url = "/_astro/fonts/" + name;
		await writeFile(path.join(dist, url), bytes);
		pieces.push({ url, range: ranges(chars) });
	}
	console.log("Shared reader font groups:", pieces.length);
	return html => html.replace(facePattern, (face, original) =>
		pieces.map(({ url, range }) => face.replace(original, url).replace("}", `unicode-range:${range};}`)).join(""));
}
