import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { remarkWikilink } from "../plugins/markdown/remark-wikilink.mjs";

export interface WikiNode {
	id: string;
	title: string;
	url: string;
	kind: "thinking" | "post";
	school?: string;
}

export interface WikiGraph {
	nodes: Map<string, WikiNode>;
	backlinks: Map<string, string[]>;
	outlinks: Map<string, string[]>;
	broken: Array<{ source: string; target: string }>;
}

const markdown = unified().use(remarkParse);
const expand = remarkWikilink();

function decode(raw: string): string {
	try {
		return decodeURIComponent(raw);
	} catch {
		return raw;
	}
}

// Collection IDs are only unique within a collection.
export function wikiKey(kind: WikiNode["kind"], id: string): string {
	return `${kind}:${id}`;
}

export function indexWiki(entries: (WikiNode & { body: string })[]): WikiGraph {
	const nodes = new Map<string, WikiNode>();
	const targets = new Map<string, string>();
	const backlinks = new Map<string, string[]>();
	const outlinks = new Map<string, string[]>();
	const broken: WikiGraph["broken"] = [];

	for (const { body, ...node } of entries) {
		const id = wikiKey(node.kind, node.id);
		nodes.set(id, { ...node, id });
		targets.set(id.toLowerCase(), id);
	}
	for (const entry of entries) {
		const source = wikiKey(entry.kind, entry.id);
		const links = new Set<string>();
		const tree = markdown.parse(entry.body);
		expand(tree);
		visit(tree, "link", ({ url }) => {
			const match = url.match(/^(?:\/en)?\/(thinking|posts)\/([^#?]+)/);
			if (match) {
				const slug = decode(match[2]).replace(/\/+$/, "");
				const kind = match[1] === "thinking" ? "thinking" : "post";
				const key = wikiKey(kind, slug);
				const target = nodes.has(key) ? key : targets.get(key.toLowerCase());
				if (!target) broken.push({ source, target: url });
				else if (target !== source) links.add(target);
			} else if (url.startsWith("#missing-")) {
				const name = decode(url.slice(9));
				const target =
					targets.get(wikiKey("thinking", name.toLowerCase())) ??
					targets.get(wikiKey("post", name.toLowerCase()));
				if (!target) broken.push({ source, target: name });
				else if (target !== source) links.add(target);
			}
		});
		outlinks.set(source, [...links]);
		for (const target of links) {
			const incoming = backlinks.get(target);
			if (incoming) incoming.push(source);
			else backlinks.set(target, [source]);
		}
	}
	return { nodes, backlinks, outlinks, broken };
}
