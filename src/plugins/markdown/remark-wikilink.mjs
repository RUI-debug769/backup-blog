/**
 * remark-wikilink：把 `[[目标]]` / `[[目标|显示文本]]` 渲染为站内双链。
 * 目标解析：thinking 优先，其次 posts（构建期扫描内容目录建立 slug→URL 映射）。
 * 断链渲染为 `.wikilink--broken`（虚线 + data 属性），用于后续 graph lint。
 */
import fs from "node:fs";
import path from "node:path";
import { SKIP, visit } from "unist-util-visit";

const catalogs = new Map();

function getCatalog(isEnglish) {
	const base = isEnglish ? "/en" : "";
	if (catalogs.has(base)) return catalogs.get(base);
	const wiki = new Map();
	const routes = new Map([["/thinking/00 index", `${base}/thinking/`]]);
	for (const [section, folder] of [
		["thinking", "thinking"],
		["posts", isEnglish ? "posts-en" : "posts"],
		["reports", isEnglish ? "reports-en" : "reports"],
	]) {
		const dir = path.join(process.cwd(), "src/content", folder);
		if (!fs.existsSync(dir)) continue;
		for (const file of fs.readdirSync(dir)) {
			if (!/\.mdx?$/.test(file)) continue;
			const slug = file.replace(/\.mdx?$/, "");
			const id = slug.toLowerCase().replace(/ /g, "-");
			const href = `${base}/${section}/${encodeURIComponent(id)}/`;
			routes.set(`/${section}/${id}`, href);
			routes.set(`/${section}/${slug.toLowerCase()}`, href);
			if (section !== "reports" && !wiki.has(slug.toLowerCase())) {
				wiki.set(slug.toLowerCase(), href);
				wiki.set(id, href);
			}
		}
	}
	const catalog = { wiki, routes };
	catalogs.set(base, catalog);
	return catalog;
}

function localizeLink(node, routes) {
	const match = node.url.match(
		/^(\/(?:thinking|posts|reports)\/[^?#]+?)(?:\/)?([?#].*)?$/,
	);
	if (!match) return;
	try {
		const localized = routes.get(decodeURIComponent(match[1]).toLowerCase());
		if (localized) node.url = localized + (match[2] ?? "");
	} catch {
		// Invalid escapes are left as authored.
	}
}

// CommonMark leaves the imported essay links with literal spaces in text
// nodes. Recover only recognized destinations, never images or external URLs.
const REFERENCE =
	/\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]|(?<![!\[])\[(?<label>[^\[\]\r\n]+)\]\((?<path>\/thinking\/[^()?#\r\n]+?)\/?(?<suffix>[?#][^()\s]*)?\)/g;

function essayReference(routes, { label, path, suffix = "" }) {
	if (!path.includes(" ")) return;
	const href = routes.get(path.toLowerCase());
	const text = { type: "text", value: label };
	if (href) return { type: "link", url: href + suffix, children: [text] };
	// These references point outside the published collection. Keep the
	// author's label without exposing an unusable local vault path as a URL.
	if (path.startsWith("/thinking/01 learning/")) return text;
}

export function remarkWikilink() {
	return (tree) => {
		const isEnglish = process.env.SITE_LANG === "en";
		const { wiki, routes } = getCatalog(isEnglish);
		visit(tree, (node, index, parent) => {
			// A label can contain any depth of emphasis. Never expand a link inside it.
			if (node.type === "link") localizeLink(node, routes);
			if (
				node.type === "link" ||
				node.type === "linkReference" ||
				node.type === "code" ||
				node.type === "inlineCode"
			)
				return SKIP;
			if (
				node.type !== "text" ||
				!parent ||
				index == null ||
				!(node.value.includes("[[") || node.value.includes("](/thinking/"))
			)
				return;
			const parts = [];
			let last = 0;
			for (const m of node.value.matchAll(REFERENCE)) {
				const essay = m.groups.path && essayReference(routes, m.groups);
				if (m.groups.path && !essay) continue;
				if (m.index > last)
					parts.push({ type: "text", value: node.value.slice(last, m.index) });
				last = m.index + m[0].length;
				if (essay) {
					parts.push(essay);
					continue;
				}
				const target = m[1].trim();
				const label = (m[2] ?? target).trim();
				const url = wiki.get(target.toLowerCase());
				parts.push({
					type: "link",
					url: url ?? `#missing-${encodeURIComponent(target)}`,
					title: null,
					children: [{ type: "text", value: label }],
					data: {
						hProperties: {
							className: [
								"wikilink",
								url ? "wikilink--ok" : "wikilink--broken",
							],
							"data-wikilink": target,
						},
					},
				});
			}
			if (last < node.value.length)
				parts.push({ type: "text", value: node.value.slice(last) });
			if (!last) return;
			parent.children.splice(index, 1, ...parts);
			return index + parts.length;
		});
	};
}
