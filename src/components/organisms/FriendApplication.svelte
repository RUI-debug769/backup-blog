<script lang="ts">
	import Key from "@i18n/i18nKey";
	import { i18n } from "@i18n/translation";

	const fields = [
		{ name: "site", label: Key.friendSiteName, type: "text" },
		{ name: "owner", label: Key.friendOwner, type: "text" },
		{ name: "url", label: Key.friendUrl, type: "url" },
		{ name: "desc", label: Key.friendDescription, type: "text" },
		{ name: "image", label: Key.friendAvatar, type: "url" },
		{ name: "color", label: Key.friendColor, type: "color" },
	];
	let values = $state<Record<string,string>>({site:"", owner:"", url:"", desc:"", image:"", color:"#8069ad"});
	let message = $state("");
	const preview = $derived(fields.map(field => field.name + ": " + JSON.stringify(values[field.name])).join("\n"));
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
	<h2>{i18n(Key.friendApply)}</h2>
	<div class="columns">
		<div class="fields">
			{#each fields as field}
				<label>{i18n(field.label)}
					<input type={field.type} bind:value={values[field.name]} oninput={() => message = ""} />
				</label>
			{/each}
		</div>
		<div class="preview">
			<h3>{i18n(Key.friendPreview)}</h3>
			<pre>{preview}</pre>
			<button type="button" onclick={copy}>{i18n(Key.copySelection)}</button>
			<span role="status">{message}</span>
		</div>
	</div>
</section>

<style>
	.application {margin-block:1rem;padding:clamp(1rem,3vw,2rem);border-radius:var(--shape-corner-l);background:var(--card-bg);color:var(--on-surface)}
	h2 {font:var(--m3e-type-headline-small);margin-bottom:1rem}
	.columns,.fields {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
	label,h3 {font:var(--m3e-type-label-large)}
	input {display:block;width:100%;margin-top:.3rem;padding:.55rem;border:1px solid var(--outline);border-radius:var(--shape-corner-s);background:var(--surface);color:var(--on-surface)}
	input[type=color] {height:2.6rem}
	.preview {min-width:0;padding:1rem;background:var(--surface-container);border-radius:var(--shape-corner-m)}
	pre {white-space:pre-wrap;overflow-wrap:anywhere;margin:.7rem 0;font-family:monospace}
	button {padding:.5rem 1rem;border-radius:var(--shape-corner-full);background:var(--primary);color:var(--on-primary)}
	@media(max-width:700px){.columns{grid-template-columns:1fr}}
</style>
