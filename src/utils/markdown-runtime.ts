import { readerModuleEnabled } from "./studio-runtime";

type MarkdownRuntimeDescriptor = {
	selector: string;
	moduleId?: string;
	refreshOn?: string;
	dispose?: () => void;
	initialize: (root: ParentNode) => Promise<void>;
};

const RUNTIME_BOUND_KEY = "markdownRuntimeBound";

function hasMatch(root: ParentNode, selector: string): boolean {
	if (root instanceof Element && root.matches(selector)) return true;
	return root.querySelector(selector) !== null;
}

const runtimeDescriptors: MarkdownRuntimeDescriptor[] = [
	{
		selector: "[data-audio-reader]",
		moduleId: "markdown.audio",
		async initialize(root) {
			const { initAudioReaders, dispose } = await import("./audio-reader");
			if (this.moduleId && !readerModuleEnabled(this.moduleId)) return;
			this.dispose = dispose;
			initAudioReaders(root);
		},
	},
	{
		selector: "[data-acfun]",
		refreshOn: "markdown.video-preload",
		initialize: async (root) => {
			const { initAcFunEmbeds } = await import("./acfun");
			initAcFunEmbeds(root);
		},
	},
	{
		selector: "[data-bilibili]",
		refreshOn: "markdown.video-preload",
		initialize: async (root) => {
			const { initBilibiliEmbeds } = await import("./bilibili");
			initBilibiliEmbeds(root);
		},
	},
	{
		selector: "[data-youtube]",
		refreshOn: "markdown.video-preload",
		initialize: async (root) => {
			const { initYouTubeEmbeds } = await import("./youtube");
			initYouTubeEmbeds(root);
		},
	},
	{
		selector: ".expressive-code",
		moduleId: "markdown.collapse",
		async initialize(root) {
			const { initCodeBlockCollapsing, dispose } = await import(
				"./code-collapse"
			);
			if (this.moduleId && !readerModuleEnabled(this.moduleId)) return;
			this.dispose = dispose;
			initCodeBlockCollapsing(root);
		},
	},
	{
		selector: ".copy-btn",
		moduleId: "markdown.copy",
		initialize: async () => {
			if (document.documentElement.dataset.codeCopyBound !== "true")
				await import("./code-copy.js");
		},
	},
	{
		selector: ".m3-code-tree",
		initialize: async () => {
			const { initCodeTrees } = await import("./code-tree");
			initCodeTrees();
		},
	},
	{
		selector: ".m3-option-group[data-option-group]",
		initialize: async (root) => {
			const { initOptionGroups } = await import("./option-groups");
			initOptionGroups(root);
		},
	},
	{
		selector: "abbr.m3-abbreviation[data-abbreviation-expansion]",
		moduleId: "markdown.abbreviation",
		async initialize(root) {
			const { initAbbreviations, dispose } = await import("./abbreviations");
			if (this.moduleId && !readerModuleEnabled(this.moduleId)) return;
			this.dispose = dispose;
			initAbbreviations(root);
		},
	},
	{
		selector: ".m3-spoiler[data-spoiler]",
		initialize: async (root) => {
			const { initSpoilers } = await import("./spoilers");
			initSpoilers(root);
		},
	},
	{
		selector: ".katex-display",
		moduleId: "markdown.math",
		async initialize(root) {
			const { initKaTeXScrollbars, dispose } = await import("./katex-scroll");
			if (this.moduleId && !readerModuleEnabled(this.moduleId)) return;
			this.dispose = dispose;
			initKaTeXScrollbars(root);
		},
	},
	{
		selector: ".markdown-mermaid[data-mermaid]",
		moduleId: "markdown.mermaid",
		async initialize() {
			const { initMermaidDiagrams, dispose } = await import("./mermaid");
			if (this.moduleId && !readerModuleEnabled(this.moduleId)) return;
			this.dispose = dispose;
			await initMermaidDiagrams();
		},
	},
	{
		selector: "[data-github-card][data-github-repo]",
		refreshOn: "markdown.github-card",
		initialize: async (root) => {
			if (!readerModuleEnabled("markdown.github-card")) {
				root
					.querySelectorAll<HTMLElement>("[data-github-card]")
					.forEach((card) => {
						card.classList.remove("fetch-waiting");
						card.setAttribute("aria-busy", "false");
					});
				return;
			}
			const { initGithubCards } = await import("./github-cards");
			if (readerModuleEnabled("markdown.github-card")) initGithubCards(root);
		},
	},
];

/**
 * Loads interaction code only for Markdown syntax present inside `root`.
 * Generated HTML remains fully readable when an optional enhancement fails.
 */
export async function initMarkdownRuntime(
	root: ParentNode = document,
	changed?: Set<string>,
): Promise<void> {
	if (typeof document === "undefined") return;

	await Promise.all(
		runtimeDescriptors.map(async (descriptor) => {
			if (
				changed &&
				!changed.has(descriptor.moduleId ?? descriptor.refreshOn ?? "")
			)
				return;
			if (descriptor.moduleId && !readerModuleEnabled(descriptor.moduleId)) {
				descriptor.dispose?.();
				descriptor.dispose = undefined;
				return;
			}
			if (!hasMatch(root, descriptor.selector)) return;
			try {
				await descriptor.initialize(root);
			} catch (error) {
				console.error(
					`Failed to initialize Markdown runtime for ${descriptor.selector}`,
					error,
				);
			}
		}),
	);
}

/**
 * Installs one page-level lifecycle for server-rendered and Swup-replaced
 * Markdown. Call this from the Markdown content entry point only.
 */
export function bindMarkdownRuntime(): void {
	if (typeof document === "undefined") return;
	if (document.documentElement.dataset[RUNTIME_BOUND_KEY] === "true") return;
	document.documentElement.dataset[RUNTIME_BOUND_KEY] = "true";

	void initMarkdownRuntime();
	document.addEventListener(
		"reader-modules:change",
		(event) =>
			void initMarkdownRuntime(
				document,
				(event as CustomEvent<Set<string>>).detail,
			),
	);
	document.addEventListener("swup:content:replace", () => {
		queueMicrotask(() => {
			const container = document.getElementById("swup-container");
			void initMarkdownRuntime(container ?? document);
		});
	});
}
