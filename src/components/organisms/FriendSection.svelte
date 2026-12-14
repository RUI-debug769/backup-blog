<script lang="ts">
import Chips from "@components/atoms/action/Chips.svelte";
import Card from "@components/atoms/display/Card.svelte";

import TextField from "@components/atoms/input/TextField.svelte";
import FriendCard from "@components/molecules/FriendCard.svelte";
import PageHeader from "@components/molecules/PageHeader.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte";
import { onMount } from "svelte";
import type { FriendItem } from "../../data/friends";

let {
	friends = [] as FriendItem[],
	title = i18n(I18nKey.friends),
	subtitle = i18n(I18nKey.friendsBanner),
}: {
	friends?: FriendItem[];
	title?: string;
	subtitle?: string;
} = $props();

let query = $state("");
let selectedTag = $state("");
let initialized = false;
let group = $state("");
const groups = [
	{ id: "sites", label: i18n(I18nKey.friendSites) },
	{ id: "blogs", label: i18n(I18nKey.friendBlogs) },
	{ id: "projects", label: i18n(I18nKey.friendProjects) },
];

const tagItems = $derived(
	Array.from(new Set(friends.flatMap((friend) => friend.tags)))
		.sort((a, b) => a.localeCompare(b))
		.map((tag) => ({ value: tag, label: tag })),
);

const filtered = $derived.by(() => {
	const normalizedQuery = query.trim().toLowerCase();

	return friends.filter((friend) => {
		if (selectedTag && !friend.tags.includes(selectedTag)) return false;
		if (!normalizedQuery) return true;

		let searchableHost = friend.siteurl;
		try {
			searchableHost = new URL(friend.siteurl).hostname;
		} catch {
			/* Keep the original URL when it cannot be parsed. */
		}

		return [friend.title, friend.desc, searchableHost, ...friend.tags].some(
			(value) => value.toLowerCase().includes(normalizedQuery),
		);
	});
});

const sections = $derived(groups.map(item => ({
	...item, entries: filtered.filter(friend => (friend.group ?? "sites") === item.id),
})));

function countLabel(count: number) {
	return `${count} ${i18n(count === 1 ? I18nKey.friendsCount : I18nKey.friendsCounts)}`;
}

// 筛选状态同步到 URL（?q= / ?tag=），刷新/分享/回退保留
$effect(() => {
	// 先读依赖（无论是否初始化都注册），避免首次 return 后不再追踪
	const q = query;
	const t = selectedTag;
	const g = group;
	if (!initialized) return;
	const params = new URLSearchParams(window.location.search);
	params.delete("q");
	params.delete("tag");
	if (q) params.set("q", q);
	if (g) params.set("group", g); else params.delete("group");
	if (t) params.set("tag", t);
	const qs = params.toString();
	const path = location.pathname + (qs ? `?${qs}` : "") + location.hash;
	if (path !== location.pathname + location.search + location.hash) {
		const state = history.state;
		history.replaceState(state?.source === "swup" ? { ...state, url: path } : state, "", path);
	}
});

onMount(() => {
	const params = new URLSearchParams(window.location.search);
	query = params.get("q") || "";
	selectedTag = tagItems.find(item => item.value === params.get("tag"))?.value ?? "";
	group = groups.find(item => item.id === params.get("group"))?.id ?? "";
	initialized = true;
});
</script>

<Card color="var(--card-bg)" radius="l" class="friend-section px-8 py-6">
	<PageHeader
		icon="material-symbols:handshake-outline-rounded"
		{title}
		{subtitle}
	/>

	{#if friends.length > 0}
		<div class="friend-section__tools">
			<div class="friend-section__search">
				<TextField
					type="search"
					bind:value={query}
					placeholder={i18n(I18nKey.search)}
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
						class="friend-section__search-clear"
						aria-label={i18n(I18nKey.clear)}
						onclick={() => (query = "")}
					>
						<Icon icon="material-symbols:close-rounded" aria-hidden="true" />
					</button>
				{/if}
			</div>

			{#if tagItems.length > 0}
				<div class="friend-section__chips">
					<Chips
						items={tagItems}
						variant="filter"
						bind:value={selectedTag}

					/>
				</div>
			{/if}
			<div class="group-tabs">
				<button type="button" aria-pressed={!group} onclick={() => group = ""}>{i18n(I18nKey.friendAll)} <sup>{filtered.length}</sup></button>
				{#each sections as section}
					<button type="button" aria-pressed={group === section.id} onclick={() => group = section.id}>{section.label} <sup>{section.entries.length}</sup></button>
				{/each}
			</div>
		</div>
	{/if}

	<p class="friend-section__count" role="status">{countLabel(group ? sections.find(item => item.id === group)?.entries.length ?? 0 : filtered.length)}</p>
	{#each sections.filter(item => group ? group === item.id : item.entries.length > 0) as section}
		<section class="friend-group">
			<h2>{section.label} <small>{section.entries.length}</small></h2>
			<div class="friend-section__list">
				{#each section.entries as friend (friend.id)}<FriendCard {friend} />{/each}
			</div>
		</section>
	{/each}
	{#if !sections.some(item => (!group || group === item.id) && item.entries.length)}
		<p class="friend-section__empty">{i18n(I18nKey.friendsNoResults)}</p>
	{/if}
</Card>

<style lang="stylus">
@import "../../styles/breakpoints.styl"

.friend-section
	display: block

	&__tools
		display: flex
		flex-direction: column
		gap: 0.875rem
		padding-bottom: 1.5rem
		border-bottom: 1px solid var(--outline-variant)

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

	&__chips
		width: 100%

	&__count
		margin: 0
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-small)


	&__list
		display: grid
		grid-template-columns: 1fr
		gap: 1rem
		padding-top: 1.5rem


		@media (min-width: bp-md)
			grid-template-columns: repeat(2, 1fr)

	&__empty
		display: flex
		flex-direction: column
		align-items: center
		justify-content: center
		gap: 0.75rem
		min-height: 11rem
		color: var(--on-surface-variant)
		font: var(--m3e-type-body-large)
		> :global(svg)
			width: 2.5rem
			height: 2.5rem

	@media (max-width: bp-sm - 1px)
		padding: 1rem 0.75rem

		&__list
			padding-top: 1.25rem

.group-tabs
	display: flex
	flex-wrap: wrap
	gap: .5rem
	button
		padding: .45rem .8rem
		border-radius: var(--shape-corner-full)
		background: var(--surface-container)
		color: var(--on-surface)
	button[aria-pressed=true]
		background: var(--primary-container)
		color: var(--on-primary-container)
.friend-group
	margin-block: 1.5rem
	h2
		font: var(--m3e-type-title-large)
	small
		font: var(--m3e-type-label-medium)
		color: var(--on-surface-variant)
</style>
