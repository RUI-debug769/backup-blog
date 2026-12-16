<script lang="ts">
import DeviceCard from "@components/molecules/DeviceCard.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { DeviceCategory, DeviceItem } from "@/types/devicesConfig";
import CatalogSection from "./CatalogSection.svelte";

let {
	categories = [] as DeviceCategory[],
	items = [] as DeviceItem[],
	title = i18n(I18nKey.devices),
	subtitle = i18n(I18nKey.devicesBanner),
}: {
	categories?: DeviceCategory[];
	items?: DeviceItem[];
	title?: string;
	subtitle?: string;
} = $props();
</script>

<CatalogSection
	kind="devices"
	{title}
	{subtitle}
	{items}
	{categories}
	icon="material-symbols:devices-rounded"
	emptyIcon="material-symbols:devices-off-outline-rounded"
	placeholder={i18n(I18nKey.devicesSearchPlaceholder)}
	categoryLabel={i18n(I18nKey.devicesCategoryLabel)}
	countLabel={i18n(I18nKey.devicesCounts)}
	emptyLabel={i18n(I18nKey.devicesNoResults)}
	keyOf={item => item.id}
	fields={item => [item.name, item.brand, item.specs, item.description, item.year ?? ""]}
>
	{#snippet children(device, delay)}
		<DeviceCard {device} {delay} />
	{/snippet}
</CatalogSection>
