import { readerAssets } from "./reader-assets.mjs";
import { checkBuiltLinks, writeEssayAliases } from "./check-built-links.mjs";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
function run(command, env = {}) {
	execSync(`pnpm ${command}`, {
		cwd: root,
		stdio: "inherit",
		env: { ...process.env, ...env },
	});
}

function build(lang) {
	const directory = lang === "en" ? "dist-en" : "dist";
	const env = { SITE_LANG: lang };
	// Render Markdown with this edition’s URL catalog even after switching languages.
	run("exec astro build --force", env);
	run(`exec pagefind --site ${directory}`, env);
	run("fonts:check", env);
	return path.join(root, directory);
}

const locs = (xml) => Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), ([, loc]) => loc);
const switchLink = /(<a\b[^>]*\bdata-language-switch="true"[^>]*\bhref=")([^"]+)"/;
const translationKey = /<main\b[^>]*\bdata-translation-key="([^"]+)"/;
const unavailableNotice = /(<aside\b[^>]*?) hidden(?=[^>]*\bdata-translation-unavailable="true")/;
const englishThinkingArticle = /^\/en\/thinking\/.+\/$/;
const localizedIndexes = new Set(["page:", "page:about/", "page:reports/"]);

function inventory(directory, base) {
	const indexFile = path.join(directory, "sitemap-index.xml");
	const index = readFileSync(indexFile, "utf8");
	const children = locs(index);
	const pages = new Map();
	for (const child of readdirSync(directory).filter((name) => /^sitemap-\d+\.xml$/.test(name))) {
		const sitemap = path.join(directory, child);
		let xml = readFileSync(sitemap, "utf8");
		const published = locs(xml);
		if (base === "/en/") {
			// The English shell can display these essays, but their body is the Chinese original.
			xml = xml.replace(/<url>[\s\S]*?<\/url>/g, (item) => {
				const [address] = locs(item);
				return address && englishThinkingArticle.test(new URL(address).pathname) ? "" : item;
			});
			writeFileSync(sitemap, xml);
		}
		for (const address of published) {
			const url = new URL(address);
			if (!url.pathname.startsWith(base)) continue;
			const relative = decodeURIComponent(url.pathname.slice(base.length));
			const file = path.join(directory, relative, "index.html");
			const html = readFileSync(file, "utf8");
			if (!switchLink.test(html)) continue;
			const explicitKey = html.match(translationKey)?.[1];
			const key = relative.startsWith("thinking/") && relative !== "thinking/" ? `thinking:${relative}` : explicitKey ?? `page:${relative}`;
			assert(!pages.has(key), `Duplicate translation key ${key}: ${address}`);
			pages.set(key, { address, pathname: url.pathname, file, html, explicitKey });
		}
	}
	return { pages, index, indexFile, children };
}

function linkLanguages(zh, en) {
	const routes = new Set([...zh.pages.values(), ...en.pages.values()].map((page) => page.pathname));
	for (const [source, target] of [[zh, en], [en, zh]]) {
		for (const [key, page] of source.pages) {
			const alternate = target.pages.get(key);
			let html = page.html;
			if (alternate) {
				html = html.replace(switchLink, (_, prefix) => `${prefix}${alternate.pathname}"`);
				if (!key.startsWith("thinking:") && (page.explicitKey || localizedIndexes.has(key))) {
					const chinese = zh.pages.get(key).address;
					const english = en.pages.get(key).address;
					html = html.replace("</head>",
						`<link rel="alternate" hreflang="zh-CN" href="${chinese}"><link rel="alternate" hreflang="en" href="${english}"></head>`);
				}
			} else if (page.explicitKey) {
				assert(unavailableNotice.test(html), `Missing translation notice: ${page.pathname}`);
				html = html.replace(unavailableNotice, "$1");
			}
			const href = html.match(switchLink)?.[2];
			assert(href && routes.has(href), `Invalid language link on ${page.pathname}: ${href}`);
			if (html !== page.html) writeFileSync(page.file, html);
		}
	}

	const entries = en.children.map((loc) => `<sitemap><loc>${loc}</loc></sitemap>`).join("");
	writeFileSync(zh.indexFile, zh.index.replace("</sitemapindex>", `${entries}</sitemapindex>`));
	console.log(`Linked language editions and sitemap entries from ${routes.size} published routes`);
}

run("content:sync");
if (process.argv.includes("--single")) {
	const english = process.env.SITE_LANG === "en";
	writeEssayAliases(build(english ? "en" : "zh_CN"), english ? "/en/" : "/");
} else {
	const dist = build("zh_CN");
	const distEn = build("en");
	linkLanguages(inventory(dist, "/"), inventory(distEn, "/en/"));
	rmSync(path.join(dist, "en"), { recursive: true, force: true });
	cpSync(distEn, path.join(dist, "en"), { recursive: true });
	if (process.env.STUDIO_LIVE_PAGES === "true") {
		const registry = JSON.parse(readFileSync(path.join(root, "src/user/studio-runtime.json"), "utf8"));
		const overrides = JSON.parse(readFileSync(path.join(root, "src/user/studio-config.json"), "utf8"));
		const defaults = [];
		for (const module of registry.modules.filter(item => item.fallback)) {
			const name = module.id.slice(4);
			for (const locale of ["", "en"]) {
				const html = readFileSync(path.join(dist, locale, name, "index.html"), "utf8");
				assert(html.includes(`data-current-page="${name}"`), `Missing runtime page: ${locale}/${name}`);
			}
			if (overrides[name]?.enable === true) defaults.push(name);
		}
		writeFileSync(path.join(dist, "reader-page-defaults.json"), JSON.stringify(defaults));
	}
	await readerAssets(dist);
	run("fonts:check", { SITE_LANG: "zh_CN" });
	checkBuiltLinks(dist);
	writeEssayAliases(dist, "/");
	writeEssayAliases(path.join(dist, "en"), "/en/");
	for (const directory of [dist, path.join(dist, "en")]) {
		const entry = JSON.parse(readFileSync(path.join(directory, "pagefind", "pagefind-entry.json"), "utf8"));
		assert(Object.values(entry.languages).some(({ page_count }) => page_count > 0), `Empty search index: ${directory}`);
	}
	console.log("Built Chinese and English pages and their search indexes");
}
