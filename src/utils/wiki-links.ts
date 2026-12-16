import { getCollection } from "astro:content";
import { getPostUrl, url } from "./url-utils";
import {
	indexWiki,
	type WikiGraph,
	type WikiNode,
	wikiKey,
} from "./wiki-index";

export type { WikiGraph, WikiNode } from "./wiki-index";

async function loadWiki(): Promise<WikiGraph> {
	const [thinking, posts] = await Promise.all([
		getCollection("thinking"),
		getCollection("posts", ({ data }) => !data.draft),
	]);
	return indexWiki([
		...thinking.map(({ id, data, body }) => ({
			id,
			title: data.title,
			body: body ?? "",
			school: data.school || "",
			url: url(`/thinking/${encodeURIComponent(id)}/`),
			kind: "thinking" as const,
		})),
		...posts.map((entry) => ({
			id: entry.id,
			title: entry.data.title,
			body: entry.body ?? "",
			url: getPostUrl(entry),
			kind: "post" as const,
		})),
	]);
}

let cache: Promise<WikiGraph> | undefined;

export function buildWikiGraph(): Promise<WikiGraph> {
	cache ??= loadWiki().catch((error) => {
		cache = undefined;
		throw error;
	});
	return cache;
}

export async function getWikiConnections(
	id: string,
	kind: WikiNode["kind"] = "thinking",
): Promise<{
	backlinks: WikiNode[];
	outlinks: WikiNode[];
}> {
	const graph = await buildWikiGraph();
	const key = wikiKey(kind, id);
	const resolve = (map: Map<string, string[]>) =>
		(map.get(key) ?? []).map((target) => graph.nodes.get(target)!);
	return {
		backlinks: resolve(graph.backlinks),
		outlinks: resolve(graph.outlinks),
	};
}
