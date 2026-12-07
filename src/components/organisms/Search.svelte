<script lang="ts">
import IconButton from "@components/atoms/action/IconButton.svelte";
import SearchPanel from "@components/atoms/blog/SearchPanel.svelte";
import SearchBar from "@components/molecules/SearchBar.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { url } from "@utils/url-utils.ts";
import type { SearchResult } from "@/global";

let keywordDesktop = "";
let keywordMobile = "";
let result: SearchResult[] = [];
let statusMessage = "";
let latestSearch = 0;

$: panelResults = result.map((r) => ({
	url: r.url,
	title: r.meta.title,
	excerpt: r.excerpt,
}));

const fakeResult: SearchResult[] = [
	{
		url: url("/"),
		meta: {
			title: "This Is a Fake Search Result",
		},
		excerpt:
			"Because the search cannot work in the <mark>dev</mark> environment.",
	},
	{
		url: url("/"),
		meta: {
			title: "If You Want to Test the Search",
		},
		excerpt: "Try running <mark>npm build && npm preview</mark> instead.",
	},
];

const togglePanel = () => {
	const panel = document.getElementById("search-panel");
	if (!panel?.classList.toggle("float-panel-closed")) {
		panel?.querySelector("input")?.focus();
	}
};

const setPanelVisibility = (show: boolean, isDesktop: boolean): void => {
	if (isDesktop) {
		document.getElementById("search-panel")?.classList.toggle("float-panel-closed", !show);
	}
};

const search = async (value: string, isDesktop: boolean): Promise<void> => {
	const requestId = ++latestSearch;
	const keyword = value.trim();
	statusMessage = "";
	result = [];
	setPanelVisibility(Boolean(keyword), isDesktop);
	if (!keyword) return;

	try {
		let matches: SearchResult[];
		if (import.meta.env.DEV) {
			matches = fakeResult;
		} else {
			const engine = window.pagefind ?? await window.__loadPagefind?.();
			if (!engine) throw new Error("Pagefind is unavailable");
			const response = await engine.search(keyword);
			matches = await Promise.all(response.results.map((item) => item.data()));
		}
		if (requestId !== latestSearch) return;
		result = matches;
		if (!matches.length) statusMessage = i18n(I18nKey.searchNoResults);
	} catch {
		if (requestId === latestSearch) statusMessage = i18n(I18nKey.searchUnavailable);
	}
};

$: if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
	search(keywordDesktop, true);
}
$: if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
	search(keywordMobile, false);
}
</script>

<!-- 桌面搜索：SearchBar 分子（40px 图标按钮，hover/点击展开成胶囊搜索条） -->
<SearchBar
    bind:value={keywordDesktop}
    id="search-input-desktop"
    name="search-desktop"
    placeholder={i18n(I18nKey.search)}
    onfocus={() => search(keywordDesktop, true)}
    oncollapse={() => setPanelVisibility(false, true)}
/>

<!-- toggle btn for phone/tablet view -->
<IconButton
    icon="material-symbols:search"
    label={i18n(I18nKey.search)}
    id="search-switch"
    size="small"
    shape="round"
    onclick={togglePanel}
    class="lg:!hidden !w-10 !h-10 !text-[1.25rem]"
/>

<!-- search panel（blog/SearchPanel 原子；开合由调用方 classList 控制，与 DisplaySettings 同款） -->
<SearchPanel
    id="search-panel"
    class="float-panel float-panel-closed absolute md:w-[30rem] top-20 left-4 md:left-[unset] right-4"
    bind:query={keywordMobile}
    results={panelResults}
    {statusMessage}
    placeholder={i18n(I18nKey.search)}
    hideInputOnDesktop
/>
