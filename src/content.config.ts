import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const localized = (dir: string) =>
	process.env.SITE_LANG === "en" ? dir + "-en" : dir;

const postsCollection = defineCollection({
	loader: glob({
		base: localized("./src/content/posts"),
		pattern: "**/*.{md,mdx}",
	}),
	schema: z.object({
		title: z.string(),
		epigraph: z
			.object({
				original: z.string().trim().min(1),
				translation: z.string().trim().min(1),
				author: z.string().trim().min(1),
				work: z.string().optional(),
				url: z.url({ protocol: /^https$/ }).optional(),
				lang: z.string().default("en"),
			})
			.optional(),
		published: z.date(),
		publishedAt: z.date().optional(),
		updated: z.date().optional(),
		updatedAt: z.date().optional(),
		pinned: z.boolean().optional().default(false),
		draft: z.boolean().optional().default(false),
		comment: z.boolean().optional().default(true),
		description: z.string().optional().default(""),
		image: z.string().optional().default(""),
		tags: z.array(z.string()).optional().default([]),
		category: z.string().optional().nullable().default(""),
		/** 所属系列 slug（空 = 不属于任何系列；单归属；落库前统一 trim） */
		series: z
			.string()
			.optional()
			.default("")
			.transform((value) => value.trim()),
		/** 系列内顺序；缺省回退为按发布日期排 */
		seriesOrder: z.number().int().optional(),
		lang: z.string().optional().default(""),

		/* Post Encryption */
		encrypted: z.boolean().optional().default(false),
		password: z
			.union([z.string(), z.number()])
			.transform((v) => String(v))
			.optional(),
		passwordHint: z.string().optional().default(""),
		hideHomeContent: z.boolean().optional().default(true),

		/* Post alias & custom permalink */
		alias: z.string().optional(),
		permalink: z.string().optional(),

		/* For internal use */
		prevUrl: z.string().optional(),
		nextUrl: z.string().optional(),
		prevTitle: z.string().default(""),
		prevSlug: z.string().default(""),
		nextTitle: z.string().default(""),
		nextSlug: z.string().default(""),
	}),
});

const specCollection = defineCollection({
	loader: glob({
		base: localized("./src/content/spec"),
		pattern: "**/*.{md,mdx}",
	}),
	schema: z.object({}),
});

/**
 * 系列实体集合：每篇 = 一个系列。body 是可选总览，未写则系列页仅列文章。
 * defaultCategory 是回退值（显式 category 优先），解析见 utils/series-utils.ts。
 */
const seriesCollection = defineCollection({
	loader: glob({ base: localized("./src/content/series"), pattern: "**/*.md" }),
	schema: z.object({
		title: z.string(),
		status: z.enum(["ongoing", "completed"]).optional().default("ongoing"),
		defaultCategory: z.string().optional().default(""),
	}),
});

const momentsCollection = defineCollection({
	loader: glob({
		base: localized("./src/content/moments"),
		pattern: "**/*.md",
	}),
	schema: z.object({
		published: z.date(),
		pinned: z.boolean().optional().default(false),
		location: z.string().optional().default(""),
		/** Mood icon (Iconify name, e.g. `material-symbols:sentiment-excited-outline-rounded`). */
		mood: z.string().optional().default(""),
		tags: z.array(z.string()).optional().default([]),
		images: z
			.array(
				z.object({
					src: z.string(),
					alt: z.string().optional().default(""),
				}),
			)
			.optional()
			.default([]),
		draft: z.boolean().optional().default(false),
	}),
});

// Keep the output shapes of the two additional collections nameable for declaration emit.
type IndexedEntry = {
	title: string;
	published: Date;
	description: string;
	tags: string[];
	lang: string;
};
type IndexedCollection<T> = ReturnType<
	typeof defineCollection<z.ZodType<IndexedEntry & T>, ReturnType<typeof glob>>
>;

const thinkingCollection: IndexedCollection<{
	school: string;
	voice: string;
	source: string;
}> = defineCollection({
	loader: glob({ base: "./src/content/thinking", pattern: "**/*.md" }),
	schema: z.object({
		title: z.string(),
		published: z.date(),
		description: z.string().optional().default(""),
		tags: z.array(z.string()).optional().default([]),
		school: z.string().optional().default(""),
		voice: z.string().optional().default(""),
		source: z.string().optional().default(""),
		lang: z.string().optional().default(""),
	}),
});

/**
 * 前沿日报/周报专栏：内容由 scripts/sync-reports.mjs 从 frontier-report 项目同步，
 * 文件名 daily-YYYY-MM-DD.md / weekly-YYYY-MM-DD.md，category 区分「前沿日报 / 前沿周报」。
 */
const reportsCollection: IndexedCollection<{
	category: string;
	draft: boolean;
	image: string;
}> = defineCollection({
	loader: glob({
		base: localized("./src/content/reports"),
		pattern: "**/*.md",
	}),
	schema: z.object({
		title: z.string(),
		published: z.date(),
		description: z.string().optional().default(""),
		tags: z.array(z.string()).optional().default([]),
		category: z.string().optional().default(""),
		lang: z.string().optional().default(""),
		draft: z.boolean().optional().default(false),
		image: z.string().optional().default(""),
	}),
});

export const collections = {
	posts: postsCollection,
	spec: specCollection,
	series: seriesCollection,
	moments: momentsCollection,
	thinking: thinkingCollection as typeof thinkingCollection,
	reports: reportsCollection as typeof reportsCollection,
} as const;
