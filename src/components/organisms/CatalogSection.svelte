<script lang="ts" generics="T extends { category: string; enable?: boolean }">
import Chips from "@components/atoms/action/Chips.svelte";
import Card from "@components/atoms/display/Card.svelte";
import Icon from "@components/atoms/display/Icon.svelte";
import LoadingIndicator from "@components/atoms/feedback/LoadingIndicator.svelte";
import TextField from "@components/atoms/input/TextField.svelte";
import PageHeader from "@components/molecules/PageHeader.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { replaceFilters } from "@utils/filter-url";
import { packMasonry, setupMasonry } from "@utils/masonry";
import { onMount, type Snippet } from "svelte";

let {
	kind,
	items,
	categories,
	title,
	subtitle,
	icon,
	emptyIcon,
	placeholder,
	categoryLabel,
	countLabel,
	emptyLabel,
	keyOf,
	fields,
	children,
}: {
	kind: "devices" | "games" | "projects";
	items: T[];
	categories: { key: string; label: string; icon?: string }[];
	title: string;
	subtitle: string;
	icon: string;
	emptyIcon: string;
	placeholder: string;
	categoryLabel: string;
	countLabel: string;
	emptyLabel: string;
	keyOf: (item: T) => string;
	fields: (item: T) => string[];
	children: Snippet<[T, number]>;
} = $props();

let query = $state("");
let selectedCategory = $state("");
let initialized = $state(false);
let gridEl: HTMLElement | undefined = $state();

/** 筛选过渡三段态：loading 展示指示器 → out 指示器淡出 → idle 列表 stagger 揭幕 */
type FilterPhase = "idle" | "loading" | "out";
let phase = $state<FilterPhase>("idle");
let phaseTimers: ReturnType<typeof setTimeout>[] = [];

const enabledItems = $derived(items.filter((item) => item.enable !== false));
const available = $derived(new Set(enabledItems.map((item) => item.category)));
const categoryChipItems = $derived(
	categories
		.filter((category) => available.has(category.key))
		.map(({ key, label, icon }) => ({
			value: key,
			label,
			leadingIcon: icon ?? "",
		})),
);

const searchIndex = $derived(
	enabledItems.map((item) => ({
		item,
		terms: fields(item).map((field) => field.toLowerCase()),
	})),
);
const filteredItems = $derived.by(() => {
	const needle = query.trim().toLowerCase();
	return searchIndex.filter(
		({ item, terms }) =>
			(!selectedCategory || item.category === selectedCategory) &&
			(!needle || terms.some((term) => term.includes(needle))),
	);
});

function onFilterChange() {
	phaseTimers.forEach(clearTimeout);
	phase = "loading";
	phaseTimers = [
		setTimeout(() => (phase = "out"), 300),
		setTimeout(() => (phase = "idle"), 450),
	];
}

onMount(() => {
	const params = new URLSearchParams(window.location.search);
	selectedCategory = params.get("category") || "";
	query = params.get("q") || "";
	initialized = true;
	return () => phaseTimers.forEach(clearTimeout);
});

$effect(() => {
	if (initialized)
		replaceFilters({ category: selectedCategory, q: query.trim() });
});

// Filtering replaces the keyed grid. Each element owns exactly one observer.
$effect(() => {
	const grid = gridEl;
	if (!grid || kind === "games") return;
	document.fonts?.ready.then(() => {
		if (grid.isConnected) packMasonry(grid);
	});
	return setupMasonry(grid);
});
</script>

<Card color="var(--card-bg)" radius="l" class="catalog {kind}-section px-8 py-6">
	<PageHeader
		{icon}
		{title}
		{subtitle}
	/>

	{#if enabledItems.length > 0}
		<div class="catalog__tools {kind}-section__tools" class:catalog__tools--projects={kind === "projects"}>
			<div class="catalog__search-row {kind}-section__search-row">
				<div class="catalog__search {kind}-section__search">
					<TextField
						type="search"
						bind:value={query}
						placeholder={placeholder}
						label={i18n(I18nKey.search)}
						hideLabel
						variant="outlined"
						class="!rounded-(--shape-corner-l)"
					>
						<Icon slot="leading" icon="material-symbols:search-rounded" aria-hidden="true" />
					</TextField>
					{#if query}
						<button
							type="button"
							class="catalog__search-clear {kind}-section__search-clear"
							aria-label={i18n(I18nKey.clear)}
							onclick={() => (query = "")}
						>
							<Icon icon="material-symbols:close-rounded" aria-hidden="true" />
						</button>
					{/if}
				</div>
			</div>

			<div class="catalog__filter-row {kind}-section__filter-row">
				{#if kind !== "projects" || categoryChipItems.length > 1}
					<div class="catalog__chips {kind}-section__chips" aria-label={categoryLabel}>
						<Chips
							items={categoryChipItems}
							variant="filter"
							bind:value={selectedCategory}
							onchange={onFilterChange}
						/>
					</div>
				{/if}
				{#if filteredItems.length > 0}
					<p class="catalog__count {kind}-section__count" aria-live="polite">
						{filteredItems.length} {countLabel}
					</p>
				{/if}
			</div>
		</div>
	{/if}

	{#if phase !== "idle"}
		<!-- 筛选过渡：contained 指示器展示后淡出，再由网格 stagger 揭幕 -->
		<div
			class="catalog__loading {kind}-section__loading"
			class:catalog__loading--out={phase === "out"}
		>
			<LoadingIndicator contained size={64} />
		</div>
	{:else if filteredItems.length > 0}
		{#key `${selectedCategory}|${query}`}
			<div
				class="catalog__grid {kind}-section__grid"
				aria-live="polite"
				class:catalog__grid--masonry={kind !== "games"}
				bind:this={gridEl}
			>
				{#each filteredItems as { item }, index (keyOf(item))}
					{@render children(item, Math.min(index, 7) * 45)}
				{/each}
			</div>
		{/key}
	{:else}
		<div class="catalog__empty {kind}-section__empty">
			<Icon icon={emptyIcon} aria-hidden="true" />
			<span>{emptyLabel}</span>
		</div>
	{/if}
</Card>

<style lang="stylus">
@import "../../styles/breakpoints.styl"

.catalog
	display: block

	@media (max-width: bp-sm - 1px)
		padding: 1rem 0.75rem

	&__tools
		display: flex
		flex-direction: column
		gap: 0.75rem
		padding-bottom: 1.25rem
		border-bottom: 1px solid var(--outline-variant)

		&--projects
			gap: 0.875rem
			.catalog__filter-row
				justify-content: space-between
			.catalog__chips
				max-width: none

	&__search-row
		display: flex
		align-items: center
		width: 100%

	&__search
		position: relative
		width: 100%
		max-width: 32rem

		:global(.m3-text-field)
			width: 100%

	&__search-clear
		position: absolute
		right: 0.5rem
		top: 50%
		transform: translateY(-50%)
		display: inline-flex
		flex-shrink: 0
		align-items: center
		justify-content: center
		width: 1.75rem
		height: 1.75rem
		padding: 0.25rem
		border: none
		background: none
		color: var(--on-surface-variant)
		cursor: pointer
		border-radius: var(--shape-corner-full)
		> :global(svg)
			width: 1.25rem
			height: 1.25rem
		&:hover
			background: unquote("color-mix(in oklab, var(--on-surface-variant) 8%, transparent)")

	&__filter-row
		display: flex
		flex-wrap: wrap
		align-items: center
		gap: 0.75rem
		width: 100%

	&__chips
		flex: 1
		min-width: 0
		max-width: 100%
		overflow-x: auto
		scrollbar-width: none
		&::-webkit-scrollbar
			display: none

	&__count
		margin: 0
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-small)
		white-space: nowrap

	/* 筛选过渡：大号 contained LoadingIndicator（out = 淡出退场） */
	&__loading
		display: flex
		align-items: center
		justify-content: center
		min-height: 11rem
		padding-top: 1.5rem

		&--out
			animation: catalog-loading-out var(--m3e-duration-short) var(--m3e-easing-emphasized-accelerate) both

	&__empty
		display: flex
		flex-direction: column
		align-items: center
		justify-content: center
		gap: 0.875rem
		min-height: 12rem
		padding-top: 1.5rem
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-large)

		> :global(svg)
			width: 2.75rem
			height: 2.75rem
			color: var(--outline)

	&__grid
		display: grid
		grid-template-columns: minmax(0, 1fr)
		gap: var(--m3e-space-4)
		margin-top: 1.25rem
		align-items: stretch

		@media (min-width: bp-md)
			grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr))

		&--masonry
			gap: 0.75rem
			/* Keep these rows in sync with packMasonry, including single-column desktop grids. */
			@media (min-width: bp-md)
				grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr))
				align-items: start
				grid-auto-rows: 8px
				row-gap: 0
				column-gap: var(--m3e-space-4)

/* 指示器退场：淡出 + 轻微收拢（reduced-motion 由全局规则压至终态） */
@keyframes catalog-loading-out
	from
		opacity: 1
		transform: none
	to
		opacity: 0
		transform: scale(0.96)
</style>
