<script lang="ts">
import Avatar from "@components/atoms/display/Avatar.svelte";
import type { FriendItem } from "../../data/friends";

let { friend }: { friend: FriendItem } = $props();

const host = $derived.by(() => {
	try {
		return new URL(friend.siteurl).hostname.replace(/^www\./, "");
	} catch {
		return friend.siteurl;
	}
});
</script>

<a
	class="friend-card m3-state-layer"
	href={friend.siteurl}
	target="_blank"
	rel="noopener noreferrer"
	aria-label={friend.title}
>
	<Avatar src={friend.imgurl} alt="" size={48} shape="circle" />
	<div class="friend-card__info">
		<strong class="friend-card__title">{friend.title}</strong>
		<span class="friend-card__host">{host}</span>
		{#if friend.desc}<p class="friend-card__desc">{friend.desc}</p>{/if}
	</div>
	<span class="friend-card__arrow" aria-hidden="true">↗</span>
</a>

<style>
	.friend-card {
		display: flex; align-items: center; gap: .85rem; min-width: 0;
		padding: 1rem; border: 1px solid var(--outline-variant);
		border-radius: var(--shape-corner-m); background: var(--surface-container-low);
		color: var(--on-surface); text-decoration: none;
		transition: border-color var(--m3e-duration-short), background-color var(--m3e-duration-short);
	}
	.friend-card:hover, .friend-card:focus-visible {border-color:var(--primary);background:var(--surface-container)}
	.friend-card__info {flex:1;min-width:0}
	.friend-card__title {display:block;font:var(--m3e-type-title-medium);overflow-wrap:anywhere}
	.friend-card__host,.friend-card__desc {color:var(--on-surface-variant);font:var(--m3e-type-body-small);overflow-wrap:anywhere}
	.friend-card__desc {margin:.35rem 0 0}
	.friend-card__arrow {align-self:flex-start;color:var(--primary)}
</style>
