import type { CollectionEntry } from "astro:content";
import {
	articleConfig,
	resolveArticleDiscoveryOptions,
	seriesConfig,
} from "@/config";
import { discoverArticles } from "./article-discovery";
import {
	getSeriesCatalog,
	getSortedPosts,
	type PostForList,
} from "./content-utils";
import { buildSeriesContexts, type SeriesPostContext } from "./series-utils";

export interface ArticlePage {
	entry: CollectionEntry<"posts">;
	discovery: { related: PostForList[]; random: PostForList[] };
	series: SeriesPostContext | null;
}

/** Both route families use the same ordering, series and related-post policy. */
export async function articlePaths<P extends Record<string, string>>(
	paramsFor: (entry: ArticlePage["entry"]) => P[],
): Promise<{ params: P; props: ArticlePage }[]> {
	// getSortedPosts also initializes the numeric permalink IDs.
	const entries = await getSortedPosts();
	const routes = entries.map(paramsFor);
	if (!routes.some((params) => params.length)) return [];

	const candidates = entries.map(({ id, data }) => ({ slug: id, data }));
	const options = resolveArticleDiscoveryOptions(articleConfig);
	const series = seriesConfig.enable
		? buildSeriesContexts({
				catalog: await getSeriesCatalog(),
				posts: candidates.map(({ slug, data }) => ({
					slug,
					title: data.title,
					published: data.published,
					series: data.series,
					seriesOrder: data.seriesOrder,
				})),
			})
		: null;

	return entries.flatMap((entry, i) => {
		if (!routes[i].length) return [];
		const discovery = options
			? discoverArticles(
					candidates[i],
					candidates,
					options.relatedCount,
					options.randomCount,
				)
			: { related: [], random: [] };
		const props = { entry, discovery, series: series?.get(entry.id) ?? null };
		return routes[i].map((params) => ({ params, props }));
	});
}
