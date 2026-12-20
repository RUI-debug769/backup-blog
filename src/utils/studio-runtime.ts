import manifest from "../user/studio-runtime.json";

export interface ReaderSettings {
	version: number;
	disabled: string[];
}

const known = new Set(manifest.modules.map(({ id }) => id));
const cacheKey = "murdo-reader-settings-v1";
let disabled = new Set<string>();
let initialized = false;
let observedVersion = -1;

export function parseReaderSettings(value: unknown): ReaderSettings | null {
	if (!value || typeof value !== "object") return null;
	const { version, disabled } = value as ReaderSettings;
	if (
		!Number.isSafeInteger(version) ||
		version < 0 ||
		!Array.isArray(disabled) ||
		disabled.some((id) => typeof id !== "string" || id.length > 100) ||
		new Set(disabled).size !== disabled.length
	)
		return null;
	return { version, disabled: disabled.filter((id) => known.has(id)) };
}

export function readerModuleEnabled(id: string): boolean {
	return !disabled.has(id);
}

// Only the controller owns this inline display override. Restoring the original
// value preserves responsive classes and each feature's native visibility state.
const originalDisplay = new WeakMap<HTMLElement, string>();
function setVisible(element: HTMLElement, visible: boolean) {
	if (!visible) {
		if (!originalDisplay.has(element))
			originalDisplay.set(element, element.style.display);
		element.style.display = "none";
		element.dataset.runtimeHidden = "true";
	} else if (originalDisplay.has(element)) {
		element.style.display = originalDisplay.get(element) ?? "";
		originalDisplay.delete(element);
		delete element.dataset.runtimeHidden;
	}
}

function applyVisibility() {
	document.documentElement.dataset.readerDisabled = [...disabled].join(" ");
	for (const link of document.querySelectorAll<HTMLElement>(
		"[data-nav-key], [data-drawer-key]",
	)) {
		const key = link.dataset.navKey ?? link.dataset.drawerKey;
		setVisible(link, !key || readerModuleEnabled(`nav.${key}`));
	}
	for (const group of document.querySelectorAll<HTMLElement>(
		"[data-nav-group], .site-drawer__group",
	)) {
		const links = [...group.querySelectorAll<HTMLElement>("a")];
		setVisible(
			group,
			!links.length || links.some((link) => !link.dataset.runtimeHidden),
		);
	}

	for (const node of document.querySelectorAll<HTMLElement>(
		"[data-fab-type]",
	)) {
		const target =
			node.dataset.fabType === "toc"
				? (node.closest<HTMLElement>("[data-fab-slot] > [data-fab-type]")
						?.parentElement ?? node)
				: node;
		setVisible(target, readerModuleEnabled(`fab.${node.dataset.fabType}`));
	}
}

export function applyReaderSettings(settings: ReaderSettings): void {
	if (settings.version < observedVersion) return;
	observedVersion = settings.version;
	const next = new Set(settings.disabled);
	const changed = new Set(
		[...disabled, ...next].filter((id) => disabled.has(id) !== next.has(id)),
	);
	disabled = next;
	applyVisibility();
	if (changed.size)
		document.dispatchEvent(
			new CustomEvent("reader-modules:change", { detail: changed }),
		);
}

// Keep existing SSR output and defaults when the service is unavailable. A single
// same-origin refresh is shared across navigations and visible-tab polling.
export function initReaderSettings(origin: string = manifest.site): void {
	if (initialized || location.origin !== origin) return;
	initialized = true;
	try {
		const cached = parseReaderSettings(
			JSON.parse(localStorage.getItem(cacheKey) ?? "null"),
		);
		if (cached) applyReaderSettings(cached);
	} catch {
		/* Storage is optional. */
	}
	let pending = false;
	async function refresh() {
		if (pending || document.visibilityState === "hidden") return;
		pending = true;
		const abort = new AbortController();
		const timeout = window.setTimeout(() => abort.abort(), 4000);
		try {
			const response = await fetch("/studio/public-settings", {
				signal: abort.signal,
				credentials: "omit",
				cache: "no-store",
			});
			if (!response.ok) return;
			const settings = parseReaderSettings(await response.json());
			if (!settings || settings.version < observedVersion) return;
			applyReaderSettings(settings);
			try {
				localStorage.setItem(cacheKey, JSON.stringify(settings));
			} catch {
				/* Optional. */
			}
		} catch {
			/* Retain the most recent valid settings while offline. */
		} finally {
			clearTimeout(timeout);
			pending = false;
		}
	}
	document.addEventListener("swup:page:view", () => {
		applyVisibility();
		void refresh();
	});
	document.addEventListener("visibilitychange", () => void refresh());
	window.addEventListener("storage", (event) => {
		if (event.key !== cacheKey || !event.newValue) return;
		try {
			const settings = parseReaderSettings(JSON.parse(event.newValue));
			if (settings) applyReaderSettings(settings);
		} catch {
			/* Ignore malformed values. */
		}
	});
	window.setInterval(refresh, 20000);
	void refresh();
}
