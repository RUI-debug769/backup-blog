<script lang="ts">
import Key from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import { onMount } from "svelte";

import { siteConfig } from "@/config";

const { defaultColor }: { defaultColor: string } = $props();
const zh = siteConfig.lang.toLowerCase().startsWith("zh");
const examples: Record<string, string> = {
	site: zh ? "我的博客" : "My blog",
	owner: zh ? "你的昵称" : "Your nickname",
	url: "https://example.com",
	desc: zh ? "一句话描述…" : "A short description…",
	image: "https://example.com/avatar.jpg",
};
const fields = [
	{ name: "site", label: Key.friendSiteName, type: "text" },
	{ name: "owner", label: Key.friendOwner, type: "text" },
	{ name: "url", label: Key.friendUrl, type: "url" },
	{ name: "desc", label: Key.friendDescription, type: "text" },
	{ name: "image", label: Key.friendAvatar, type: "url" },
	{ name: "color", label: Key.friendColor, type: "color" },
];
let values = $state<Record<string, string>>({
	site: "",
	owner: "",
	url: "",
	desc: "",
	image: "",
	color: defaultColor,
});
let message = $state("");
let themeObserver: MutationObserver | undefined;
onMount(() => {
	const root = document.documentElement;
	function syncColor() {
		const primary = getComputedStyle(root)
			.getPropertyValue("--mc-primary")
			.trim()
			.toLowerCase();
		if (primary && primary !== values.color) {
			values.color = primary;
			message = "";
		}
	}
	syncColor();
	themeObserver = new MutationObserver(syncColor);
	themeObserver.observe(root, { attributeFilter: ["class", "style"] });
	return () => themeObserver?.disconnect();
});

function handleInput(name: string) {
	message = "";
	if (name === "color") themeObserver?.disconnect();
}

const preview = $derived(
	["site", "url", "owner", "desc", "image", "color"]
		.map((key) => key + ": " + JSON.stringify(values[key] || examples[key]))
		.join("\n"),
);
async function copy() {
	try {
		await navigator.clipboard.writeText(preview);
		message = i18n(Key.copySuccess);
	} catch {
		message = i18n(Key.copyFailed);
	}
}
</script>
<section class="application">
	<div>
		<h2><span aria-hidden="true">✿</span> {i18n(Key.friendApply)}</h2>
		<p>{zh ? "在本页留言，格式如下" : "Leave a comment using the format below."}</p>
		<div class="fields">
			{#each fields as field}
				<label class:wide={field.name === "url" || field.name === "desc"}>
					{i18n(field.label)}
					<span class="control">
						<input data-field={field.name} type={field.type} placeholder={examples[field.name]} bind:value={values[field.name]} oninput={() => handleInput(field.name)} />
						{#if field.name === "color"}<output>{values.color}</output>{/if}
					</span>
				</label>
			{/each}
		</div>
	</div>
	<div class="preview">
		<header><h3>{i18n(Key.friendPreview)}</h3><button type="button" onclick={copy}>{zh ? "复制配置" : "Copy config"}</button></header>
		<pre>{preview}</pre>
		<p class="hint" role="status">{message || (zh ? "复制上方配置，粘贴到下方评论区即可申请友链。" : "Copy the configuration and paste it into a comment below to request a link.")}</p>
	</div>
</section>
<style>
	.application {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(1rem,4vw,3.5rem);margin-block:1rem;padding:clamp(1rem,3vw,2rem);border-radius:var(--shape-corner-l);background:color-mix(in srgb,var(--card-bg) 75%,transparent);color:var(--on-surface)}
	h2,h3 {font-size:clamp(1.2rem,2vw,1.65rem);font-weight:750}
	h2 span {color:var(--primary)}
	p,label {color:var(--on-surface-variant)}
	.fields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin-top:1.5rem}
	label {font-weight:650;font-size:.9rem}
	.wide {grid-column:1/-1}
	.control,header {display:flex;align-items:center;gap:.65rem}
	.control {margin-top:.35rem}
	input,output {width:100%;min-width:0;padding:.7rem;border:2px solid var(--outline-variant);border-radius:var(--shape-corner-m);background:var(--surface);color:var(--on-surface)}
	input[type=color] {width:3rem;height:2.75rem;padding:.12rem;flex:none}
	.preview {display:flex;flex-direction:column;gap:1rem;min-width:0;padding:clamp(1rem,2.5vw,1.7rem);background:var(--surface-container);border-radius:var(--shape-corner-l)}
	header {justify-content:space-between;flex-wrap:wrap}
	button {color:var(--primary);padding:.45rem .8rem;border:2px dashed currentColor;border-radius:var(--shape-corner-m);font-weight:700}
	pre {flex:1;min-height:11rem;padding:1rem;white-space:pre-wrap;overflow-wrap:anywhere;border:2px solid var(--outline-variant);border-radius:var(--shape-corner-m);background:var(--surface);color:var(--on-surface);line-height:1.65}
	.hint {padding:1rem;background:var(--primary-container);color:var(--on-primary-container);border-radius:var(--shape-corner-m)}
	@media(max-width:760px){.application{grid-template-columns:1fr}}
	@media(max-width:420px){.fields{grid-template-columns:1fr}}
</style>
