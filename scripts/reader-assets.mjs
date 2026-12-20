import { readerFonts } from "./fonts/reader-ranges.mjs";
import { createHash } from "node:crypto";
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

// These originals live in public/ so Astro's asset pipeline cannot resize them.
// Keep the originals as fallbacks and for links outside the site shell.
const images = [
	["chars/murdo", [256, 512], "(min-width: 1024px) 256px, 176px"],
	["chars/ai", [80, 160, 240], "72px"],
	["figure-cut-ink", [96, 192, 288], "84px"],
];

export async function readerAssets(dist) {
	const variants = new Map();
	const applyFonts = await readerFonts(dist);
	for (const [name, widths, sizes] of images) {
		const src = `/assets/${name}.webp`;
		const input = await readFile(path.join(dist, src));
		const candidates = [];
		for (const width of widths) {
			const bytes = await sharp(input).resize({ width }).webp({ quality: 88 }).toBuffer();
			const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
			const url = `/assets/${name}.${hash}.webp`;
			await writeFile(path.join(dist, url), bytes);
			candidates.push(`${url} ${width}w`);
		}
		variants.set(src, { sizes, srcset: candidates.join(", ") });
	}

	for (const relative of await readdir(dist, { recursive: true })) {
		if (!relative.endsWith(".html")) continue;
		const filename = path.join(dist, relative);
		const html = await readFile(filename, "utf8");
		const result = applyFonts(html).replace(/<img\b[^>]*>/g, tag => {
			const source = tag.match(/\ssrc="([^"]+)"/)?.[1];
			const variant = variants.get(source);
			if (!variant || /\ssrcset=/.test(tag)) return tag;
			const sizes = /\ssizes=/.test(tag) ? "" : ` sizes="${variant.sizes}"`;
			return tag.replace("<img ", `<img srcset="${variant.srcset}"${sizes} `);
		});
		if (result !== html) await writeFile(filename, result);
	}
}
