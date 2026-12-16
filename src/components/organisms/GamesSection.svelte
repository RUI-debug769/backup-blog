<script lang="ts">
import GameCard from "@components/molecules/GameCard.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { GameCategory, GameItem } from "@/types/gamesConfig";
import CatalogSection from "./CatalogSection.svelte";

let {
	categories = [] as GameCategory[],
	items = [] as GameItem[],
	title = i18n(I18nKey.games),
	subtitle = i18n(I18nKey.gamesBanner),
}: {
	categories?: GameCategory[];
	items?: GameItem[];
	title?: string;
	subtitle?: string;
} = $props();
</script>

<CatalogSection
	kind="games"
	{title}
	{subtitle}
	{items}
	{categories}
	icon="material-symbols:sports-esports-outline-rounded"
	emptyIcon="material-symbols:sports-esports-outline-rounded"
	placeholder={i18n(I18nKey.gamesSearchPlaceholder)}
	categoryLabel={i18n(I18nKey.gamesCategoryLabel)}
	countLabel={i18n(I18nKey.gamesCounts)}
	emptyLabel={i18n(I18nKey.gamesNoResults)}
	keyOf={item => item.id}
	fields={item => [item.name, item.developer, item.platform ?? "", item.year ?? "", item.description, ...(item.tags ?? [])]}
>
	{#snippet children(game, delay)}
		<GameCard {game} {delay} />
	{/snippet}
</CatalogSection>
