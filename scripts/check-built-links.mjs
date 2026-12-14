import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fromHtml } from "hast-util-from-html";
import { visit } from "unist-util-visit";

// Validate against the merged editions before emitting legacy redirects so a
// newly authored mixed-case link cannot accidentally pass through an alias.
export function checkBuiltLinks(directory, base = "/") {
	const errors = new Set();
	const origin = "https://murdok.me";
	const files = readdirSync(directory, { recursive: true, withFileTypes: true })
		.filter(entry => entry.isFile())
		.map(entry => path.relative(directory, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
	const paths = new Set(files);
	for (const file of files.filter(name => name.endsWith(".html"))) {
		const source = new URL(base + file.replace(/index\.html$/, ""), origin);
		const tree = fromHtml(readFileSync(path.join(directory, file), "utf8"));
		visit(tree, "element", ({ tagName, properties }) => {
			if (tagName !== "a" || !properties.href || properties.href.startsWith("#")) return;
			const target = new URL(properties.href, source);
			if (target.origin !== origin || !target.pathname.startsWith(base)) return;
			const relative = decodeURIComponent(target.pathname.slice(base.length));
			const index = path.posix.join(relative, "index.html");
			if (!paths.has(relative) && !paths.has(index)) {
				errors.add(file + " → " + target.pathname);
			}
		});
	}
	if (errors.size) throw new Error([...errors].join("\n"));
}

export function writeEssayAliases(directory, base) {
	for (const file of readdirSync(new URL("../src/content/thinking/", import.meta.url))) {
		const name = file.replace(/\.mdx?$/, "");
		const slug = name.toLowerCase().replaceAll(" ", "-");
		const alias = name.replaceAll(" ", "-");
		if (alias === slug || !existsSync(path.join(directory, "thinking", slug, "index.html"))) continue;
		const folder = path.join(directory, "thinking", alias);
		const href = base + "thinking/" + encodeURIComponent(slug) + "/";
		const legacy = path.join(folder, "index.html");
		if (existsSync(legacy)) {
			// An NTFS alias shares the article itself. Keep its HTML intact and
			// normalize the URL before the client router records the first entry.
			const canonical = path.join(directory, "thinking", slug, "index.html");
			if (realpathSync.native(legacy) !== realpathSync.native(canonical)) continue;
			const html = readFileSync(canonical, "utf8");
			if (!html.includes("data-essay-alias")) {
				const script = `<script data-essay-alias>if(location.pathname!==${JSON.stringify(href)})history.replaceState(history.state,"",${JSON.stringify(href)}+location.search+location.hash)</script>`;
				writeFileSync(canonical, html.replace("<head>", "<head>" + script));
			}
			continue;
		}
		mkdirSync(folder, { recursive: true });
		writeFileSync(path.join(folder, "index.html"), `<!doctype html><meta charset="utf-8"><link rel="canonical" href="${href}"><script>location.replace(${JSON.stringify(href)}+location.search+location.hash)</script><meta http-equiv="refresh" content="0;url=${href}"><a href="${href}">${href}</a>`);
	}
}
