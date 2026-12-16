<script lang="ts">
import ProjectCard from "@components/molecules/ProjectCard.svelte";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import type { ProjectCategory, ProjectItem } from "@/types/projectsConfig";
import CatalogSection from "./CatalogSection.svelte";

let {
	categories = [] as ProjectCategory[],
	items = [] as ProjectItem[],
	title = i18n(I18nKey.projects),
	subtitle = i18n(I18nKey.projectsBanner),
}: {
	categories?: ProjectCategory[];
	items?: ProjectItem[];
	title?: string;
	subtitle?: string;
} = $props();
</script>

<CatalogSection
	kind="projects"
	{title}
	{subtitle}
	{items}
	{categories}
	icon="material-symbols:deployed-code-outline-rounded"
	emptyIcon="material-symbols:folder-off-outline-rounded"
	placeholder={i18n(I18nKey.search)}
	categoryLabel={i18n(I18nKey.projectCategories)}
	countLabel={i18n(I18nKey.projectsCounts)}
	emptyLabel={i18n(I18nKey.projectsNoResults)}
	keyOf={item => item.key}
	fields={item => [item.title, item.summary, item.category, item.phase, item.year ?? "", ...item.technologies]}
>
	{#snippet children(project, delay)}
		<ProjectCard {project} {delay} />
	{/snippet}
</CatalogSection>
