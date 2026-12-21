import { readerFonts } from "./fonts/reader-ranges.mjs";
import { createHash } from "node:crypto";
import { readFile, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import sharp from "sharp";

// These originals live in public/ so Astro's asset pipeline cannot resize them.
// Keep the originals as fallbacks and for links outside the site shell.
const images = [
	["chars/murdo", [256, 512], "(min-width: 1024px) 256px, 176px"],
	["chars/ai", [80, 160, 240], "72px"],
	["figure-cut-ink", [96, 192, 288], "84px"],
];

// A cold #blog navigation should not need a second wave of connections
// before it can paint. Keep the cascade in place and leave dependencies
// with stylesheet-relative URLs, special attributes or imports external.
async function inlineHomeStyles(dist, html) {
	const links = html.matchAll(/<link rel="stylesheet" href="(\/(?:en\/)?_astro\/[\w.-]+\.css)">/g);
	for (const [tag, href] of links) {
		const css = await readFile(path.join(dist, href), "utf8");
		if (/<\/style|@import|url\(\s*["']?(?!(?:data:|https?:|\/))[^"'\s]/i.test(css)) continue;
		html = html.replace(tag, () => `<style data-home-css="${href}">${css}</style>`);
	}
	return html;
}

// The standalone room has one small stylesheet. Keep the native reading
// link and terminal paint independent of another network round trip.
async function roomAssets(dist, locale, compact) {
	const filename = path.join(dist, locale, "room/index.html");
	let html = await readFile(filename, "utf8");
	const style = html.match(/<link rel="stylesheet" href="(\/(?:en\/)?_astro\/room\.[\w-]+\.css)">/);
	if (style) {
		const css = await readFile(path.join(dist, style[1]), "utf8");
		html = html.replace(style[0], () => `<style>${css}</style>`);
	}
	for (const { suffix, name, url } of compact) {
		const src = `data-${suffix ? "srcset" : "src"}="/${locale}assets/room/${name}"`;
		html = html.replace(src, `${src} data-compact="${url}"`);
	}
	await writeFile(filename, html);
}

export async function readerAssets(dist) {
	const compact = [];
	for (const [suffix, width] of [["", 896], ["-mobile", 480]]) {
		const name = `intro-manga-ink${suffix}.webp`;
		const input = path.join(dist, "assets/room", name);
		const bytes = await sharp(input).resize(width).webp({ quality: 73 }).toBuffer();
		const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
		const url = `/assets/room/compact-${hash}-${name}`;
		await writeFile(path.join(dist, url), bytes);
		compact.push({ suffix, name, url });
	}
	await roomAssets(dist, "", compact);
	await roomAssets(dist, "en/", compact);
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
		const original = await readFile(filename, "utf8");
		const home = relative === "index.html" || relative === path.join("en", "index.html");
		const html = home ? await inlineHomeStyles(dist, original) : original;
		const result = applyFonts(html).replace(/<img\b[^>]*>/g, tag => {
			const source = tag.match(/\ssrc="([^"]+)"/)?.[1];
			const variant = variants.get(source);
			if (!variant || /\ssrcset=/.test(tag)) return tag;
			const sizes = /\ssizes=/.test(tag) ? "" : ` sizes="${variant.sizes}"`;
			return tag.replace("<img ", `<img srcset="${variant.srcset}"${sizes} `);
		});
		if (result !== original) await writeFile(filename, result);
	}

	// Compress only the four entry documents, after all HTML rewrites.
	// Keep the originals available for gzip, identity and local previews.
	for (const route of ["", "en", "room", "en/room"]) {
		const file = path.join(dist, route, "index.html");
		const html = await readFile(file);
		const encoded = brotliCompressSync(html, {
			params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT },
		});
		if (encoded.length >= html.length || !brotliDecompressSync(encoded).equals(html)) {
			throw new Error(`Invalid Brotli variant for ${file}`);
		}
		await writeFile(`${file}.br`, encoded);
	}
}
