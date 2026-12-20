import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";

let observed = new WeakSet<HTMLElement>();
const scrollbars = new WeakMap<HTMLElement, { destroy(): void }>();

async function enhanceKaTeXDisplay(element: HTMLElement): Promise<void> {
	if (!element.parentNode || element.dataset.scrollbarInitialized === "true") {
		return;
	}

	const generation = observed;
	const { OverlayScrollbars } = await import("overlayscrollbars");
	if (!element.isConnected || generation !== observed) return;
	const existingContainer = element.parentElement?.classList.contains(
		"katex-display-container",
	)
		? element.parentElement
		: null;
	const container = existingContainer ?? document.createElement("div");
	if (!existingContainer) {
		container.className = "katex-display-container";
		element.parentNode.insertBefore(container, element);
		container.appendChild(element);
	}
	container.setAttribute("aria-label", i18n(I18nKey.formulaScrollable));

	const scrollbar = OverlayScrollbars(container, {
		scrollbars: {
			theme: "scrollbar-base scrollbar-auto",
			autoHide: "leave",
			autoHideDelay: 500,
			autoHideSuspend: false,
		},
	});
	scrollbars.set(element, scrollbar);
	element.dataset.scrollbarInitialized = "true";
}

const observer =
	typeof IntersectionObserver === "undefined"
		? null
		: new IntersectionObserver(
				(entries, currentObserver) => {
					for (const entry of entries) {
						if (
							!observed.has(entry.target as HTMLElement) ||
							!entry.isIntersecting
						)
							continue;
						void enhanceKaTeXDisplay(entry.target as HTMLElement);
						currentObserver.unobserve(entry.target);
					}
				},
				{ root: null, rootMargin: "100px", threshold: 0.1 },
			);

export function initKaTeXScrollbars(root: ParentNode = document): void {
	for (const element of root.querySelectorAll<HTMLElement>(".katex-display")) {
		if (
			element.dataset.scrollbarInitialized === "true" ||
			observed.has(element)
		) {
			continue;
		}
		observed.add(element);
		if (observer) observer.observe(element);
		else void enhanceKaTeXDisplay(element);
	}
}

export function dispose() {
	observer?.disconnect();
	observed = new WeakSet();
	for (const element of document.querySelectorAll<HTMLElement>(
		".katex-display",
	)) {
		scrollbars.get(element)?.destroy();
		scrollbars.delete(element);
		delete element.dataset.scrollbarInitialized;
	}
}
